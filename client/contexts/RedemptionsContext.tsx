import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useFamily } from './FamilyContext';
import { getApiUrl } from '@/lib/query-client';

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
  const [lastFetchKey, setLastFetchKey] = useState("");
  
  const isFetchingRef = React.useRef(false);

  const fetchKey = `${user?.usr}_${selectedMemberId}_${groupId}`;

  const startFetch = useCallback(async () => {
    if (!user?.usr || !user?.pwd) return;
    if (isFetchingRef.current) return;
    
    isFetchingRef.current = true;
    setIsLoading(true);
    setIsError(false);
    setData(null);
    setLastFetchKey(fetchKey);

    try {
      const baseUrl = getApiUrl();
      const url = new URL("/api/redemptions", baseUrl);
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      
      if (selectedMemberId === 0 || selectedMemberId === "0") {
        if (groupId) url.searchParams.set("group_id", String(groupId));
      } else if (selectedMemberId !== null && selectedMemberId !== undefined) {
        url.searchParams.set("invid", String(selectedMemberId));
      }

      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch redemptions");
      const result = await response.json();
      setData(result);
    } catch (error) {
      console.error("Redemptions fetch error:", error);
      setIsError(true);
    } finally {
      setIsLoading(false);
      isFetchingRef.current = false;
    }
  }, [user?.usr, user?.pwd, selectedMemberId, groupId, fetchKey]);

  const refresh = useCallback(() => {
    isFetchingRef.current = false;
    setIsError(false);
    startFetch();
  }, [startFetch]);

  useEffect(() => {
    if (!user?.usr || !user?.pwd) return;
    
    if (fetchKey !== lastFetchKey && !isFetchingRef.current) {
      startFetch();
    }
  }, [fetchKey, lastFetchKey, startFetch, user?.usr, user?.pwd]);

  return (
    <RedemptionsContext.Provider value={{
      data,
      isLoading,
      isError,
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
