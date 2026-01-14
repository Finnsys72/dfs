import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./AuthContext";
import { getApiUrl } from "@/lib/query-client";

export type FamilyMember = {
  invid: number;
  invname: string;
  invpan?: string;
  invdob?: string;
  invemail?: string;
  invmob?: string;
};

type FamilyContextType = {
  members: FamilyMember[];
  groupName: string | null;
  groupId: number | null;
  isGroupHead: boolean;
  selectedMemberId: number | string | null;
  setSelectedMemberId: (id: number | string | null) => void;
  isLoading: boolean;
  selectedMemberName: string;
};

const FamilyContext = createContext<FamilyContextType | undefined>(undefined);

export function FamilyProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [selectedMemberId, setSelectedMemberId] = useState<number | string | null>(null);

  const { data: familyData, isLoading } = useQuery({
    queryKey: ["/api/family", user?.usr],
    queryFn: async () => {
      if (!user?.usr || !user?.pwd) return null;
      const url = new URL("/api/family", getApiUrl());
      url.searchParams.set("usr", user.usr);
      url.searchParams.set("pwd", user.pwd);
      const response = await fetch(url.toString());
      if (!response.ok) throw new Error("Failed to fetch family");
      return response.json();
    },
    enabled: isAuthenticated && !!user?.usr,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (familyData?.isGroupHead && selectedMemberId === null) {
      setSelectedMemberId(0);
    } else if (familyData?.members?.length === 1 && selectedMemberId === null) {
      setSelectedMemberId(familyData.members[0].invid);
    }
  }, [familyData, selectedMemberId]);

  const members = familyData?.members || [];
  const isGroupHead = familyData?.isGroupHead || false;
  const groupName = familyData?.groupName || null;
  const groupId = familyData?.groupId || null;

  const selectedMemberName = (() => {
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      return groupName || "Consolidated";
    }
    const member = members.find((m: FamilyMember) => m.invid === selectedMemberId);
    return member?.invname || user?.invname || "";
  })();

  return (
    <FamilyContext.Provider
      value={{
        members,
        groupName,
        groupId,
        isGroupHead,
        selectedMemberId,
        setSelectedMemberId,
        isLoading,
        selectedMemberName,
      }}
    >
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily() {
  const context = useContext(FamilyContext);
  if (context === undefined) {
    throw new Error("useFamily must be used within a FamilyProvider");
  }
  return context;
}
