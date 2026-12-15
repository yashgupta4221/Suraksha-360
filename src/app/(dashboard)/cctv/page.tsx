"use client";

import { useQuery } from "@tanstack/react-query";

const VISION = process.env.NEXT_PUBLIC_VISION_URL ?? "http://localhost:8000";

type Camera = {
  id: string;
  online: boolean;
  persons?: number;
  seen?: number;
  fps?: number;
  poses?: Record<string, number>;
  genders?: { female: number; male: number; uncertain: number } | null;
  alerts?: string[];
};

type VisionToken = { token: string; expiresAt: number };

// The vision service only answers requests carrying a short-lived token,
// which /api/vision/token issues to authority accounts. Tokens last 10 min;
// we refresh every 5 so the stream URL never goes stale mid-shift.
function useVisionToken() {
  return useQuery<VisionToken>({
    queryKey: ["vision-token"],
    queryFn: async () => {
      const res = await fetch("/api/vision/token", { cache: "no-store" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Could not get camera access token");
      }
      return res.json();
    },
    refetchInterval: 5 * 60 * 1000,
    staleTime: 4 * 60 * 1000,
    retry: 1,
  });
}

export default function CctvPage() {
  const tokenQuery = useVisionToken();
  const token = tokenQuery.data?.token;
  const { data: cams = [], isLoading, isError } = useQuery<Camera[]>({
    queryKey: ["cameras", token],
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await fetch(`${VISION}/cameras`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error("Vision service unreachable");
      return res.json();
    },
    refetchInterval: 1500,
  });

  const totalPersons = cams.reduce((sum, c) => sum + (c.persons ?? 0), 0);
  const alertCams = cams.filter((c) => c.online && (c.alerts?.length ?? 0) > 0);

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">CCTV Monitoring</h1>
          <p className="text-sm text-muted-foreground">
            Live feeds with AI person detection, tracking and pose analysis
          </p>
        </div>
        {cams.length > 0 && (
          <div className="flex gap-3 text-sm">
            <span className="rounded-lg border bg-card px-3 py-1.5">
              Cameras online: <b>{cams.filter((c) => c.online).length}/{cams.length}</b>
            </span>
            <span className="rounded-lg border bg-card px-3 py-1.5">
              People now: <b>{totalPersons}</b>
            </span>
          </div>
        )}
      </div>

      {alertCams.length > 0 && (
        <div className="rounded-xl border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          ⚠️ Attention needed:{" "}
          {alertCams.map((c) => `${c.id} (${c.alerts!.join(", ")})`).join(" · ")}
        </div>
      )}

      {tokenQuery.isError && (
        <p className="text-sm text-red-500">{(tokenQuery.error as Error).message}</p>
      )}
      {token && isLoading && <p className="text-sm text-muted-foreground">Connecting to cameras…</p>}
      {isError && (
        <p className="text-sm text-red-500">
          Vision service is not reachable. Make sure it is running and that VISION_SHARED_SECRET matches on both sides.
        </p>
      )}
      {!isLoading && !isError && cams.length === 0 && (
        <p className="text-sm text-muted-foreground">No cameras configured.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cams.map((c) => {
          const hasAlert = c.online && (c.alerts?.length ?? 0) > 0;
          return (
            <div
              key={c.id}
              className={`overflow-hidden rounded-xl border bg-card ${hasAlert ? "border-red-500" : ""}`}
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="font-medium">{c.id}</span>
                <div className="flex items-center gap-3">
                  {c.online && typeof c.persons === "number" && (
                    <span className="text-muted-foreground">
                      👤 {c.persons} now · {c.seen ?? 0} seen
                    </span>
                  )}
                  <span className={c.online ? "text-green-500" : "text-red-500"}>
                    ● {c.online ? "Live" : "Offline"}
                  </span>
                </div>
              </div>
              {/* <img> can't send headers, so the stream takes the token as a query param. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${VISION}/stream/${encodeURIComponent(c.id)}?token=${encodeURIComponent(token ?? "")}`}
                alt={`Camera ${c.id}`}
                className="aspect-video w-full bg-black object-contain"
              />
              {c.online && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                  {Object.entries(c.poses ?? {}).map(([pose, n]) => (
                    <span
                      key={pose}
                      className={`rounded-full border px-2 py-0.5 ${
                        c.alerts?.includes(pose) ? "border-red-500 text-red-400" : ""
                      }`}
                    >
                      {pose}: {n}
                    </span>
                  ))}
                  {c.genders && (
                    <span
                      className="rounded-full border px-2 py-0.5"
                      title="Experimental appearance-based estimate. Not used to trigger any alert."
                    >
                      ♀ {c.genders.female} · ♂ {c.genders.male} · ? {c.genders.uncertain} (est.)
                    </span>
                  )}
                  {typeof c.fps === "number" && <span className="ml-auto">{c.fps} FPS</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
