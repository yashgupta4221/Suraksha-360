"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import type { CctvAlertRow, SosAlertRow } from "@/types/database";

type Status = "new" | "acknowledged" | "resolved";

const WINDOW_MS = 24 * 60 * 60 * 1000;

function upsert<T extends { id: string }>(list: T[], row: T): T[] {
  const i = list.findIndex((r) => r.id === row.id);
  if (i === -1) return [row, ...list];
  const next = list.slice();
  next[i] = row;
  return next;
}

// Open (not resolved) SOS and CCTV alerts from the last 24 h, kept live via
// Supabase Realtime. RLS limits these tables to authority accounts, so the
// hook returns nothing for ordinary users.
export function useLiveAlerts() {
  const supabase = React.useMemo(() => createClient(), []);
  const [sos, setSos] = React.useState<SosAlertRow[]>([]);
  const [cctv, setCctv] = React.useState<CctvAlertRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const since = new Date(Date.now() - WINDOW_MS).toISOString();

    (async () => {
      const [sosRes, cctvRes] = await Promise.all([
        supabase.from("sos_alerts").select("*").neq("status", "resolved").gte("created_at", since).order("created_at", { ascending: false }).limit(100),
        supabase.from("cctv_alerts").select("*").neq("status", "resolved").gte("occurred_at", since).order("occurred_at", { ascending: false }).limit(100),
      ]);
      if (cancelled) return;
      if (sosRes.error || cctvRes.error) setError((sosRes.error ?? cctvRes.error)!.message);
      setSos(sosRes.data ?? []);
      setCctv(cctvRes.data ?? []);
      setLoading(false);
    })();

    const channel = supabase
      .channel("authority-alerts")
      .on("postgres_changes", { event: "*", schema: "public", table: "sos_alerts" }, (payload) => {
        const row = payload.new as SosAlertRow;
        if (!row?.id) return;
        setSos((list) => (row.status === "resolved" ? list.filter((r) => r.id !== row.id) : upsert(list, row)));
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "cctv_alerts" }, (payload) => {
        const row = payload.new as CctvAlertRow;
        if (!row?.id) return;
        setCctv((list) => (row.status === "resolved" ? list.filter((r) => r.id !== row.id) : upsert(list, row)));
      })
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [supabase]);

  const setSosStatus = React.useCallback(
    async (id: string, status: Status) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("sos_alerts").update({ status, handled_by: user?.id ?? null }).eq("id", id);
      if (error) throw error;
      setSos((list) => (status === "resolved" ? list.filter((r) => r.id !== id) : list.map((r) => (r.id === id ? { ...r, status } : r))));
    },
    [supabase]
  );

  const setCctvStatus = React.useCallback(
    async (id: string, status: Status) => {
      const { data: { user } } = await supabase.auth.getUser();
      const { error } = await supabase.from("cctv_alerts").update({ status, handled_by: user?.id ?? null }).eq("id", id);
      if (error) throw error;
      setCctv((list) => (status === "resolved" ? list.filter((r) => r.id !== id) : list.map((r) => (r.id === id ? { ...r, status } : r))));
    },
    [supabase]
  );

  return { sos, cctv, loading, error, setSosStatus, setCctvStatus };
}
