export function resolveMemberParams(
  selectedMemberId: string | number | null | undefined,
  groupId: string | number | null | undefined
): Record<string, string> {
  if (selectedMemberId === 0 || selectedMemberId === "0") {
    if (groupId) return { group_id: String(groupId) };
    return {};
  }
  if (selectedMemberId !== null && selectedMemberId !== undefined) {
    return { invid: String(selectedMemberId) };
  }
  return {};
}

export function isConsolidatedView(
  selectedMemberId: string | number | null | undefined
): boolean {
  return selectedMemberId === 0 || selectedMemberId === "0";
}

export function applyMemberParams(
  url: URL,
  selectedMemberId: string | number | null | undefined,
  groupId: string | number | null | undefined
): void {
  const params = resolveMemberParams(selectedMemberId, groupId);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
}
