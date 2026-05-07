import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  const { user, isAuthenticated, isMpinLocked } = useAuth();
  const [selectedMemberId, setSelectedMemberIdRaw] = useState<number | string | null>(null);
  const queryClient = useQueryClient();
  const isInitialMount = useRef(true);
  const lastUsrRef = useRef<string | null>(null);
  const lastMpinLockedRef = useRef<boolean>(true);

  // Reset the member selection whenever the logged-in user changes
  // (e.g. logout → login as someone else). Otherwise the previous user's
  // selectedMemberId would leak into the new session — for example, JK
  // Sehgal's invid (2524) was being applied to Sajal Garg's session, which
  // made the new user see "No portfolio to show" because that invid does
  // not belong to anyone in their family.
  useEffect(() => {
    const currentUsr = user?.usr ?? null;
    if (lastUsrRef.current !== currentUsr) {
      lastUsrRef.current = currentUsr;
      setSelectedMemberIdRaw(null);
      console.log("[FamilyContext] User changed → reset to Group Head view");
    }
  }, [user?.usr]);

  // Reset to Group Head whenever the user re-enters the app via MPIN unlock.
  // Without this, if the user previously selected "Consolidated" (slow to load)
  // or a specific family member, that selection persists across MPIN unlocks
  // because React state stays in memory while the app is backgrounded.
  // Defaulting to GH on every unlock keeps the dashboard fast and predictable.
  useEffect(() => {
    if (lastMpinLockedRef.current === true && isMpinLocked === false) {
      // Just unlocked
      setSelectedMemberIdRaw(null);
      console.log("[FamilyContext] MPIN unlocked → reset to Group Head view");
    }
    lastMpinLockedRef.current = isMpinLocked;
  }, [isMpinLocked]);

  const setSelectedMemberId = useCallback((id: number | string | null) => {
    setSelectedMemberIdRaw(prev => {
      if (prev === id) return prev;
      if (!isInitialMount.current) {
        queryClient.removeQueries({ queryKey: ["/api/portfolio"] });
        queryClient.removeQueries({ queryKey: ["/api/sip"] });
        queryClient.removeQueries({ queryKey: ["/api/xirr"] });
        queryClient.removeQueries({ queryKey: ["/api/portfolio-summary"] });
        queryClient.removeQueries({ queryKey: ["/api/goals"] });
        queryClient.removeQueries({ queryKey: ["/api/goals/mapped-investments"] });
        queryClient.removeQueries({ queryKey: ["/api/redemptions"] });
        queryClient.removeQueries({ queryKey: ["/api/goal-investments"] });
        queryClient.removeQueries({ queryKey: ["/api/capital-gain"] });
        queryClient.removeQueries({ queryKey: ["/api/sip-report"] });
        queryClient.removeQueries({ queryKey: ["/api/stp-report"] });
        queryClient.removeQueries({ queryKey: ["/api/swp-report"] });
        queryClient.removeQueries({ queryKey: ["/api/cart"] });
        console.log(`[FamilyContext] Member switched from ${prev} to ${id} — frontend caches cleared`);
      }
      return id;
    });
  }, [queryClient]);

  useEffect(() => {
    isInitialMount.current = false;
  }, []);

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
    // Default to group head's own view (null means self/group head's own portfolio).
    // The user can then switch to consolidated (0) or a specific member.
    //
    // IMPORTANT: We deliberately do NOT auto-select a single family member for
    // group heads. `members` is the filtered list (group head excluded), so a GH
    // with one dependent (spouse/child) would otherwise auto-switch into that
    // dependent's view — which is almost always empty since dependents rarely
    // hold folios under the GH's login. That made every such client see
    // "No portfolio to show" on fresh app opens. The auto-select is only safe
    // for non-group-head users who legitimately have a single member context.
    if (familyData?.isGroupHead && selectedMemberId === null) {
      setSelectedMemberId(null);
    } else if (
      !familyData?.isGroupHead &&
      familyData?.members?.length === 1 &&
      selectedMemberId === null
    ) {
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
