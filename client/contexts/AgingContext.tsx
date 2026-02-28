import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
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

interface SchemeAging {
  schemeName: string;
  folio: string;
  assetType: string;
  subAssetType: string;
  currentUnits: number;
  currentValue: number;
  currentNav: number;
  units3M: number; value3M: number; profit3M: number;
  units6M: number; value6M: number; profit6M: number;
  units1Y: number; value1Y: number; profit1Y: number;
  units3Y: number; value3Y: number; profit3Y: number;
}

interface AgingData {
  success: boolean;
  totalSchemes: number;
  totalUnits: number;
  totalValue: number;
  units3M: number; value3M: number; cost3M: number; profit3M: number;
  units6M: number; value6M: number; cost6M: number; profit6M: number;
  units1Y: number; value1Y: number; cost1Y: number; profit1Y: number;
  units3Y: number; value3Y: number; cost3Y: number; profit3Y: number;
  schemes: SchemeAging[];
  asOfDate: string;
}

interface AgingContextType {
  data: AgingData | null;
  isLoading: boolean;
  isError: boolean;
  statusMessage: string;
  folioProgress: FolioProgress;
  progressAnim: Animated.Value;
  refresh: () => void;
  lastFetchKey: string;
}

const AgingContext = createContext<AgingContextType | null>(null);

export function AgingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  
  const [data, setData] = useState<AgingData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Loading transactions...");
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
  const sessionIdRef = useRef<string | null>(null);
  const retryCountRef = useRef(0);
  const MAX_RETRIES = 2;

  const buildQueryParams = useCallback(() => {
    const params: Record<string, string> = {};
    if (user?.usr) params.usr = user.usr;
    if (user?.pwd) params.pwd = user.pwd;
    
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      if (groupId) params.group_id = String(groupId);
    } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
      params.invid = String(selectedMemberId);
    }
    return params;
  }, [user?.usr, user?.pwd, selectedMemberId, groupId]);

  const fetchKey = `aging_${user?.usr}_${selectedMemberId}_${groupId}`;

  const startFetch = useCallback(async () => {
    if (!user?.usr || !user?.pwd) return;
    if (isFetchingRef.current) return;
    
    isFetchingRef.current = true;
    setIsLoading(true);
    setIsError(false);
    setData(null);
    setStatusMessage("Loading transactions...");
    setFolioProgress({ total: 0, completed: 0, current: "", completedList: [] });
    progressAnim.setValue(0);
    setLastFetchKey(fetchKey);

    try {
      const baseUrl = getApiUrl();
      const startUrl = new URL("/api/aging-start", baseUrl);
      const params = buildQueryParams();
      
      const startResponse = await fetch(startUrl.toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });

      if (!startResponse.ok) throw new Error("Failed to start");
      const { sessionId } = await startResponse.json();

      const pollProgress = async () => {
        try {
          const progressUrl = new URL("/api/aging-progress", baseUrl);
          progressUrl.searchParams.set("sessionId", sessionId);
          
          const progressResponse = await fetch(progressUrl.toString());
          const progress = await progressResponse.json();

          if (progress.status === "not_found") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setIsError(true);
            setStatusMessage("Session expired. Pull down to retry.");
            setIsLoading(false);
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
  }, [user?.usr, user?.pwd, buildQueryParams, fetchKey, progressAnim]);

  const refresh = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    retryCountRef.current = 0;
    isFetchingRef.current = false;
    setIsError(false);
    startFetch();
  }, [startFetch]);

  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!user?.usr || !user?.pwd) return;
    
    if (fetchKey !== lastFetchKey) {
      retryCountRef.current = 0;
      startFetch();
    } else if (!data && !isLoading && !isError && !isFetchingRef.current && retryCountRef.current < MAX_RETRIES) {
      retryCountRef.current++;
      startFetch();
    }
  }, [user?.usr, user?.pwd, fetchKey, lastFetchKey, startFetch, data, isLoading, isError]);

  return (
    <AgingContext.Provider value={{
      data,
      isLoading,
      isError,
      statusMessage,
      folioProgress,
      progressAnim,
      refresh,
      lastFetchKey,
    }}>
      {children}
    </AgingContext.Provider>
  );
}

export function useAging() {
  const context = useContext(AgingContext);
  if (!context) {
    throw new Error('useAging must be used within an AgingProvider');
  }
  return context;
}
