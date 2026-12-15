"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { fromRow } from "@/lib/community/reports";
import { useCommunityStore } from "@/store/use-community-store";
import type { CommunityReportRow } from "@/types/database";

// Loads the last 30 days of community reports and keeps them live through
// Supabase Realtime, so a report filed by one user appears on everyone's map.
export function CommunityReportsSync() {
  const setReports = useCommunityStore((s) => s.setReports);
  const upsertReport = useCommunityStore((s) => s.upsertReport);
  const removeReport = useCommunityStore((s) => s.removeReport);

  React.useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    supabase
      .from("community_reports")
      .select("*")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(500)
      .then(({ data }) => {
        if (!cancelled && data) setReports(data.map(fromRow));
      });

    const channel = supabase
      .channel("community-reports")
      .on("postgres_changes", { event: "*", schema: "public", table: "community_reports" }, (payload) => {
        if (payload.eventType === "DELETE") {
          const id = (payload.old as Partial<CommunityReportRow>)?.id;
          if (id) removeReport(id);
          return;
        }
        upsertReport(fromRow(payload.new as CommunityReportRow));
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [setReports, upsertReport, removeReport]);

  return null;
}
