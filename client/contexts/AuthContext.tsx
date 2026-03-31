import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "@/lib/query-client";

export type UserData = {
  invid: number;
  invname: string;
  invemail?: string;
  invmobile?: string;
  invdob?: string;
  invpan?: string;
  kycstat?: string;
  usr: string;
  pwd: string;
  hasPortfolio?: boolean;
};

export type CachedPortfolioData = {
  data: any[];
  timestamp: number;
};

type AuthContextType = {
  user: UserData | null;
  isLoading: boolean;
  hasPortfolio: boolean;
  needsProfileSetup: boolean;
  cachedPortfolioData: CachedPortfolioData | null;
  hasMpin: boolean;
  isMpinLocked: boolean;
  needsMpinSetup: boolean;
  login: (userData: UserData, hasPortfolio?: boolean, skipProfileSetup?: boolean, portfolioData?: any[]) => Promise<void>;
  logout: () => Promise<void>;
  setHasPortfolio: (value: boolean) => Promise<void>;
  completeProfileSetup: () => void;
  setCachedPortfolioData: (data: any[]) => void;
  clearCachedPortfolioData: () => void;
  setMpinStatus: (hasMpin: boolean) => void;
  unlockMpin: () => void;
  completeMpinSetup: () => void;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "@durga_user_data";
const PORTFOLIO_STATUS_KEY = "@durga_has_portfolio";
const MPIN_STATUS_KEY = "@durga_has_mpin";
const MPIN_UNLOCK_TS_KEY = "@durga_mpin_unlock_ts";
const MPIN_SESSION_DURATION = 7 * 24 * 60 * 60 * 1000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [hasPortfolio, setHasPortfolioState] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [cachedPortfolioData, setCachedPortfolioDataState] = useState<CachedPortfolioData | null>(null);
  const [hasMpin, setHasMpin] = useState(false);
  const [isMpinLocked, setIsMpinLocked] = useState(false);
  const [needsMpinSetup, setNeedsMpinSetup] = useState(false);

  useEffect(() => {
    loadStoredUser();
  }, []);

  const loadStoredUser = async () => {
    try {
      const storedData = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      const portfolioStatus = await AsyncStorage.getItem(PORTFOLIO_STATUS_KEY);
      const mpinStatus = await AsyncStorage.getItem(MPIN_STATUS_KEY);
      const unlockTs = await AsyncStorage.getItem(MPIN_UNLOCK_TS_KEY);
      if (storedData) {
        const parsedUser = JSON.parse(storedData);
        setUser(parsedUser);
        setHasPortfolioState(portfolioStatus !== "false");
        const userHasMpin = mpinStatus === "true";
        setHasMpin(userHasMpin);
        if (userHasMpin) {
          const recentlyUnlocked = unlockTs && (Date.now() - parseInt(unlockTs, 10)) < MPIN_SESSION_DURATION;
          setIsMpinLocked(!recentlyUnlocked);

          if (!recentlyUnlocked) {
            try {
              const baseUrl = getApiUrl();
              const url = new URL("/api/mpin/check", baseUrl);
              const resp = await fetch(url.toString(), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ usr: parsedUser.usr }),
              });
              const checkData = await resp.json();
              if (checkData.success && !checkData.hasMpin) {
                setHasMpin(false);
                setIsMpinLocked(false);
                setNeedsMpinSetup(true);
                await AsyncStorage.setItem(MPIN_STATUS_KEY, "false");
              }
            } catch (_) {}
          }
        }
      }
    } catch (error) {
      console.error("Failed to load stored user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (userData: UserData, portfolioStatus: boolean = true, skipProfileSetup: boolean = false, portfolioData?: any[]) => {
    try {
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userData));
      await AsyncStorage.setItem(PORTFOLIO_STATUS_KEY, portfolioStatus.toString());
      setUser(userData);
      setHasPortfolioState(portfolioStatus);
      setNeedsProfileSetup(!skipProfileSetup);
      setIsMpinLocked(false);
      if (portfolioData && portfolioData.length > 0) {
        setCachedPortfolioDataState({
          data: portfolioData,
          timestamp: Date.now(),
        });
      }
      const mpinStatus = await AsyncStorage.getItem(MPIN_STATUS_KEY);
      if (mpinStatus !== "true") {
        setNeedsMpinSetup(true);
      }
    } catch (error) {
      console.error("Failed to store user data:", error);
      throw error;
    }
  };

  const setCachedPortfolioData = (data: any[]) => {
    setCachedPortfolioDataState({
      data,
      timestamp: Date.now(),
    });
  };

  const clearCachedPortfolioData = () => {
    setCachedPortfolioDataState(null);
  };

  const completeProfileSetup = () => {
    setNeedsProfileSetup(false);
  };

  const setHasPortfolio = async (value: boolean) => {
    try {
      await AsyncStorage.setItem(PORTFOLIO_STATUS_KEY, value.toString());
      setHasPortfolioState(value);
    } catch (error) {
      console.error("Failed to update portfolio status:", error);
      throw error;
    }
  };

  const setMpinStatus = async (status: boolean) => {
    try {
      await AsyncStorage.setItem(MPIN_STATUS_KEY, status.toString());
      setHasMpin(status);
    } catch (error) {
      console.error("Failed to update MPIN status:", error);
    }
  };

  const unlockMpin = async () => {
    setIsMpinLocked(false);
    try {
      await AsyncStorage.setItem(MPIN_UNLOCK_TS_KEY, Date.now().toString());
    } catch {}
  };

  const completeMpinSetup = () => {
    setNeedsMpinSetup(false);
  };

  const logout = async () => {
    try {
      if (user) {
        try {
          const baseUrl = getApiUrl();
          fetch(new URL("/api/logout", baseUrl).toString(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ invid: user.invid, usr: user.usr, clientName: user.invname || "" }),
          }).catch(() => {});
        } catch {}
      }
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      await AsyncStorage.removeItem(PORTFOLIO_STATUS_KEY);
      await AsyncStorage.removeItem(MPIN_STATUS_KEY);
      await AsyncStorage.removeItem(MPIN_UNLOCK_TS_KEY);
      setUser(null);
      setHasPortfolioState(true);
      setHasMpin(false);
      setIsMpinLocked(false);
      setNeedsMpinSetup(false);
    } catch (error) {
      console.error("Failed to remove user data:", error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        hasPortfolio,
        needsProfileSetup,
        cachedPortfolioData,
        hasMpin,
        isMpinLocked,
        needsMpinSetup,
        login,
        logout,
        setHasPortfolio,
        completeProfileSetup,
        setCachedPortfolioData,
        clearCachedPortfolioData,
        setMpinStatus,
        unlockMpin,
        completeMpinSetup,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
