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

interface ChartDataPoint {
  date: string;
  dateTimestamp: number;
  amountAdded: number;
  amountWithdrawn: number;
  netChange: number;
  cumulativeInvested: number;
}

interface WealthChartData {
  success: boolean;
  chartData: ChartDataPoint[];
  summary?: {
    investedNet: number;
    totalAdded: number;
    totalWithdrawn: number;
  };
}

interface WealthChartContextType {
  data: WealthChartData | null;
  isLoading: boolean;
  isError: boolean;
  statusMessage: string;
  folioProgress: FolioProgress;
  progressAnim: Animated.Value;
  refresh: () => void;
  enable: () => void;
  enabled: boolean;
  lastFetchKey: string;
}

const WealthChartContext = createContext<WealthChartContextType | null>(null);

let wealthFetchCounter = 0;

export function WealthChartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { selectedMemberId, groupId } = useFamily();
  
  const [data, setData] = useState<WealthChartData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isError, setIsError] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Loading chart data...");
  const [folioProgress, setFolioProgress] = useState<FolioProgress>({
    total: 0,
    completed: 0,
    current: "",
    completedList: [],
  });
  const [lastFetchKey, setLastFetchKey] = useState("");
  
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeFetchIdRef = useRef(0);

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

  const fetchKey = `wealthchart_${user?.usr}_${selectedMemberId}_${groupId}`;

  const cancelCurrentFetch = useCallback(() => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    wealthFetchCounter += 1;
    activeFetchIdRef.current = wealthFetchCounter;
  }, []);

  const startFetch = useCallback(async () => {
    if (!user?.usr || !user?.pwd) return;

    cancelCurrentFetch();
    
    wealthFetchCounter += 1;
    const myFetchId = wealthFetchCounter;
    activeFetchIdRef.current = myFetchId;
    
    setIsLoading(true);
    setIsError(false);
    setData(null);
    setStatusMessage("Loading chart data...");
    setFolioProgress({ total: 0, completed: 0, current: "", completedList: [] });
    progressAnim.setValue(0);
    setLastFetchKey(fetchKey);

    try {
      const params = buildQueryParams();
      const baseUrl = getApiUrl();
      
      const startUrl = new URL("/api/wealth-chart-start", baseUrl);
      Object.entries(params).forEach(([k, v]) => startUrl.searchParams.set(k, v));
      
      const startResponse = await fetch(startUrl.toString(), { method: "POST" });
      
      if (activeFetchIdRef.current !== myFetchId) return;
      
      const startData = await startResponse.json();
      
      if (!startData.sessionId) {
        throw new Error("Failed to start wealth chart loading");
      }
      
      const sessionId = startData.sessionId;
      
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
      
      pollIntervalRef.current = setInterval(async () => {
        if (activeFetchIdRef.current !== myFetchId) {
          if (pollIntervalRef.current) {
            clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
          }
          return;
        }

        try {
          const progressUrl = new URL("/api/wealth-chart-progress", baseUrl);
          progressUrl.searchParams.set("sessionId", sessionId);
          
          const progressResponse = await fetch(progressUrl.toString());
          const progressData = await progressResponse.json();

          if (activeFetchIdRef.current !== myFetchId) return;

          if (!progressResponse.ok || progressData.status === "not_found") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setIsError(true);
            setIsLoading(false);
            setStatusMessage("Session expired. Pull down to retry.");
            return;
          }
          
          if (progressData.total > 0) {
            setFolioProgress({
              total: progressData.total,
              completed: progressData.completed,
              current: progressData.current || "",
              completedList: progressData.completedList || [],
            });
            setStatusMessage(`Processing folio ${progressData.current}...`);
            
            const progress = progressData.completed / progressData.total;
            Animated.timing(progressAnim, {
              toValue: progress,
              duration: 200,
              useNativeDriver: false,
            }).start();
          }
          
          if (progressData.status === "complete") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setData(progressData.data);
            setIsLoading(false);
            setStatusMessage("Complete");
          } else if (progressData.status === "error") {
            if (pollIntervalRef.current) {
              clearInterval(pollIntervalRef.current);
              pollIntervalRef.current = null;
            }
            setIsError(true);
            setIsLoading(false);
            setStatusMessage(progressData.message || "Error loading chart data");
          }
        } catch (err) {
          console.error("Progress poll error:", err);
        }
      }, 500);
      
    } catch (error) {
      if (activeFetchIdRef.current !== myFetchId) return;
      console.error("Wealth chart fetch error:", error);
      setIsError(true);
      setIsLoading(false);
      setStatusMessage("Failed to load chart data");
    }
  }, [user?.usr, user?.pwd, buildQueryParams, fetchKey, progressAnim, cancelCurrentFetch]);

  const refresh = useCallback(() => {
    cancelCurrentFetch();
    setIsError(false);
    setTimeout(() => {
      startFetch();
    }, 0);
  }, [startFetch, cancelCurrentFetch]);

  const [enabled, setEnabled] = useState(false);

  const enable = useCallback(() => {
    setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled || !user?.usr || !user?.pwd) return;
    
    if (fetchKey !== lastFetchKey) {
      startFetch();
    }
  }, [enabled, user?.usr, user?.pwd, fetchKey, lastFetchKey, startFetch]);

  useEffect(() => {
    return () => {
      cancelCurrentFetch();
    };
  }, [cancelCurrentFetch]);

  return (
    <WealthChartContext.Provider value={{
      data,
      isLoading,
      isError,
      statusMessage,
      folioProgress,
      progressAnim,
      refresh,
      enable,
      enabled,
      lastFetchKey,
    }}>
      {children}
    </WealthChartContext.Provider>
  );
}

export function useWealthChart() {
  const context = useContext(WealthChartContext);
  if (!context) {
    throw new Error("useWealthChart must be used within WealthChartProvider");
  }
  return context;
}
