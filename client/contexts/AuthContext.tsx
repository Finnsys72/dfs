import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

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

type AuthContextType = {
  user: UserData | null;
  isLoading: boolean;
  hasPortfolio: boolean;
  needsProfileSetup: boolean;
  login: (userData: UserData, hasPortfolio?: boolean, skipProfileSetup?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  setHasPortfolio: (value: boolean) => Promise<void>;
  completeProfileSetup: () => void;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEY = "@durga_user_data";
const PORTFOLIO_STATUS_KEY = "@durga_has_portfolio";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [hasPortfolio, setHasPortfolioState] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);

  useEffect(() => {
    loadStoredUser();
  }, []);

  const loadStoredUser = async () => {
    try {
      const storedData = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      const portfolioStatus = await AsyncStorage.getItem(PORTFOLIO_STATUS_KEY);
      if (storedData) {
        setUser(JSON.parse(storedData));
        setHasPortfolioState(portfolioStatus !== "false");
      }
    } catch (error) {
      console.error("Failed to load stored user:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (userData: UserData, portfolioStatus: boolean = true, skipProfileSetup: boolean = false) => {
    try {
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userData));
      await AsyncStorage.setItem(PORTFOLIO_STATUS_KEY, portfolioStatus.toString());
      setUser(userData);
      setHasPortfolioState(portfolioStatus);
      setNeedsProfileSetup(!skipProfileSetup);
    } catch (error) {
      console.error("Failed to store user data:", error);
      throw error;
    }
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

  const logout = async () => {
    try {
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      await AsyncStorage.removeItem(PORTFOLIO_STATUS_KEY);
      setUser(null);
      setHasPortfolioState(true);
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
        login,
        logout,
        setHasPortfolio,
        completeProfileSetup,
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
