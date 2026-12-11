import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api-client";

export function useCommandSummary(opts?: { area?: string; limit?: number }) {
  const limit = opts?.limit ?? 5;
  const query = useQuery({
    queryKey: ["command-summary", opts?.area ?? "all", limit],
    queryFn: ({ signal }) => api.commandSummary.get({ area: opts?.area, limit, signal }),
    staleTime: 20_000,
    refetchInterval: 60_000,
    retry: 1,
  });

  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!query.isFetching) {
      setIsSlow(false);
      return;
    }
    const timer = window.setTimeout(() => setIsSlow(true), 2_500);
    return () => window.clearTimeout(timer);
  }, [query.isFetching]);

  return { ...query, isSlow };
}
