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

interface RedeemedScheme {
  schemeName: string;
  folio: string;
  units: number;
  costValue: number;
  currentValue: number;
  redeemedValue: number;
  profitLoss: number;
  absoluteReturn: number;
  xirr: number;
  latestNav: number;
  latestNavDate: string;
  currentValueIfHeld: number;
  opportunityLoss: number;
  days: number;
  opportunityReturnType: string;
  opportunityReturnValue: number;
  assetType: string;
}

interface RedemptionsData {
  success: boolean;
  totalRedeemedValue: number;
  totalCurrentValue: number;
  totalCostValue: number;
  totalProfitLoss: number;
  overallAbsoluteReturn: number;
  totalOpportunityLoss: number;
  totalCurrentValueIfHeld: number;
  weightedAvgDays: number;
  schemeCount: number;
  redemptions: RedeemedScheme[];
}

interface RedemptionsContextType {
  data: RedemptionsData | null;
  isLoading: boolean;
  isError: boolean;
  statusMessage: string;
  folioProgress: FolioProgress;
  progressAnim: Animated.Value;
  refresh: () => void;
  lastFetchKey: string;
}

const RedemptionsContext = createContext<RedemptionsContextType | null>(null);

export function RedemptionsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  
  const [data, setData] = useState<RedemptionsData | null>(null);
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

  const fetchKey = `${user?.usr}_${selectedMemberId}_${groupId}`;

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
      const startUrl = new URL("/api/redemptions-start", baseUrl);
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
          const progressUrl = new URL("/api/redemptions-progress", baseUrl);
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
  }, [user?.usr, user?.pwd, buildQueryParams, fetchKey, progressAnim]);

  const refresh = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    isFetchingRef.current = false;
    startFetch();
  }, [startFetch]);

  useEffect(() => {
    if (!user?.usr || !user?.pwd) return;
    
    // Fetch if: key changed (different user/member) OR we have no data and not already fetching
    const shouldFetch = (fetchKey !== lastFetchKey) || (!data && !isLoading && !isFetchingRef.current);
    
    if (shouldFetch && !isFetchingRef.current) {
      startFetch();
    }

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [fetchKey, lastFetchKey, startFetch, user?.usr, user?.pwd, data, isLoading]);

  return (
    <RedemptionsContext.Provider value={{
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
    </RedemptionsContext.Provider>
  );
}

export function useRedemptions() {
  const context = useContext(RedemptionsContext);
  if (!context) {
    throw new Error('useRedemptions must be used within a RedemptionsProvider');
  }
  return context;
}
