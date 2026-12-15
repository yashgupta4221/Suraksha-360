"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";

// The signed-in user's role, for showing or hiding UI only. Access itself is
// enforced on the server (middleware + RLS), never by this hook.
export function useRole() {
  return useQuery({
    queryKey: ["role"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      return data?.role ?? "user";
    },
  });
}
