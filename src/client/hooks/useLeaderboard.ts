// ABOUT: React Query hooks for leaderboard and profile data fetching and mutation.

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchLeaderboard,
  fetchMyProfile,
  fetchMyRecentGames,
  patchMyProfile,
  type ProfileData,
} from "../lib/api";

export function useLeaderboard() {
  return useQuery({
    queryKey: ["leaderboard"],
    queryFn: fetchLeaderboard,
    staleTime: 60_000,
  });
}

// No staleTime on profile hooks — user data must always reflect the latest saved state.
// Contrast with useLeaderboard which uses staleTime: 60_000 to match the server-side edge cache.
export function useMyProfile() {
  return useQuery({
    queryKey: ["profile", "me"],
    queryFn: fetchMyProfile,
  });
}

export function useMyRecentGames() {
  return useQuery({
    queryKey: ["profile", "me", "recent-games"],
    queryFn: fetchMyRecentGames,
  });
}

export function usePatchProfile(onSuccess?: (updated: ProfileData) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: patchMyProfile,
    onSuccess: (result) => {
      if ("error" in result) return;
      queryClient.setQueryData(["profile", "me"], result);
      onSuccess?.(result);
    },
  });
}
