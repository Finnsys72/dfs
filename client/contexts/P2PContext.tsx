import React, { createContext, useContext, useState, useRef, useCallback } from 'react';
import { Animated } from 'react-native';
import { useAuth } from './AuthContext';
import { useFamily } from './FamilyContext';
import { getApiUrl } from '@/lib/query-client';

interface FolioProgress {
  total: number;
  completed: number;
  current: string;
  completedList: string[];
}

interface ChartDataPoint {
  month: string;
  purchase: number;
  redemption: number;
}

interface P2PData {
  success: boolean;
  openingBalance: number;
  closingBalance: number;
  newAdditions: number;
  redemptions: number;
  xirr: number;
  days: number;
  chartData: ChartDataPoint[];
  fromDate: string;
  toDate: string;
  totalFolios?: number;
  totalSchemes: number;
  totalTransactions: number;
  firstTransactionDate?: string;
}

interface P2PContextType {
  data: P2PData | null;
  isLoading: boolean;
  isError: boolean;
  statusMessage: string;
  folioProgress: FolioProgress;
  progressAnim: Animated.Value;
  fetchP2P: (fromDate: string, toDate: string) => void;
  lastFetchKey: string;
}

const P2PContext = createContext<P2PContextType | null>(null);

export function P2PProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  
  const [data, setData] = useState<P2PData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Select date range and generate report");
  const [folioProgress, setFolioProgress] = useState<FolioProgress>({
    total: 0,
    completed: 0,
    current: "",
    completedList: [],
  });
  const [lastFetchKey, setLastFetchKey] = useState("");
  
  const progressAnim = useRef(new Animated.Value(0)).current;
  const isFetchingRef = useRef(false);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const buildQueryParams = useCallback((fromDate: string, toDate: string) => {
    const params: Record<string, string> = {
      fromDate,
      toDate,
    };
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
      params.invid = String(selectedMemberId);
    }
    return params;
  }, [user?.usr, user?.pwd, selectedMemberId, groupId]);

  const fetchP2P = useCallback(async (fromDate: string, toDate: string) => {
    if (!user?.usr || !user?.pwd) return;
    if (isFetchingRef.current) return;
    
    const fetchKey = `p2p_${user?.usr}_${selectedMemberId}_${groupId}_${fromDate}_${toDate}`;
    
    isFetchingRef.current = true;
    setIsLoading(true);
    setIsError(false);
    setData(null);
    setStatusMessage("Fetching folio list...");
    setFolioProgress({ total: 0, completed: 0, current: "", completedList: [] });
    progressAnim.setValue(0);
    setLastFetchKey(fetchKey);

    try {
      const baseUrl = getApiUrl();
      const startUrl = new URL("/api/p2p-start", baseUrl);
      const params = buildQueryParams(fromDate, toDate);
      
      const startResponse = await fetch(startUrl.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });

      if (!startResponse.ok) throw new Error("Failed to start");
      const { sessionId } = await startResponse.json();

      const pollProgress = async () => {
        try {
          const progressUrl = new URL("/api/p2p-progress", baseUrl);
          progressUrl.searchParams.set("sessionId", sessionId);
          
          const progressResponse = await fetch(progressUrl.toString());
          const progress = await progressResponse.json();

          if (progress.status === "not_found") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            isFetchingRef.current = false;
            return;
          }

          if (progress.message) {
            setStatusMessage(progress.message);
          }

          if (progress.total > 0) {
            setFolioProgress({
              total: progress.total,
              completed: progress.completed,
              current: progress.current,
              completedList: progress.completedList || [],
            });

            const progressPct = progress.total > 0 ? progress.completed / progress.total : 0;
            Animated.timing(progressAnim, {
              toValue: progressPct,
              duration: 200,
              useNativeDriver: false,
            }).start();
          }

          if (progress.status === "complete") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setData(progress.data);
            setIsLoading(false);
            isFetchingRef.current = false;
          } else if (progress.status === "error") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setIsError(true);
            setStatusMessage(progress.message || "Failed to load data");
            setIsLoading(false);
            isFetchingRef.current = false;
          }
        } catch (e) {
          console.error("Poll error:", e);
        }
      };

      pollIntervalRef.current = setInterval(pollProgress, 500);
      pollProgress();
    } catch (error) {
      console.error("Start error:", error);
      setIsError(true);
      setStatusMessage("Failed to load data");
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [user?.usr, user?.pwd, buildQueryParams, selectedMemberId, groupId, progressAnim]);

  return (
    <P2PContext.Provider value={{
      data,
      isLoading,
      isError,
      statusMessage,
      folioProgress,
      progressAnim,
      fetchP2P,
      lastFetchKey,
    }}>
      {children}
    </P2PContext.Provider>
  );
}

export function useP2P() {
  const context = useContext(P2PContext);
  if (!context) {
    throw new Error('useP2P must be used within a P2PProvider');
  }
  return context;
}
