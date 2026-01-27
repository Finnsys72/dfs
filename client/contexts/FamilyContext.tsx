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
    staleTime: 30 * 60 * 1000, // 30 minutes - backend caches family data for 24 hours
  });

  useEffect(() => {
    // Default to group head's own view (null means self/group head's own portfolio)
    // User can then switch to consolidated (0) or specific member
    if (familyData?.isGroupHead && selectedMemberId === null) {
      // Default to "self" (group head's own portfolio) - represented by null
      setSelectedMemberId(null);
    } else if (familyData?.members?.length === 1 && selectedMemberId === null) {
      setSelectedMemberId(familyData.members[0].invid);
    }
  }, [familyData, selectedMemberId]);

  const allMembers = familyData?.members || [];
  const isGroupHead = familyData?.isGroupHead || false;
  const groupName = familyData?.groupName || null;
  const groupId = familyData?.groupId || null;
  
  // Filter out the group head from members list to avoid duplication
  // The group head is shown separately as "Self (GH)" option
  const members = isGroupHead && user?.invid 
    ? allMembers.filter((m: FamilyMember) => m.invid !== user.invid)
    : allMembers;

  const selectedMemberName = (() => {
    // null = group head's own portfolio (self)
    if (selectedMemberId === null) {
      return `${user?.invname || "My Portfolio"} (GH)`;
    }
    // 0 = consolidated group view
    if (selectedMemberId === 0 || selectedMemberId === "0") {
      return `${groupName} (Consolidated)` || "Consolidated";
    }
    // specific member
    const member = allMembers.find((m: FamilyMember) => m.invid === selectedMemberId);
    return member ? `${member.invname} (Member)` : "";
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
