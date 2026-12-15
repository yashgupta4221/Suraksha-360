"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, Cctv, Check, CheckCheck, LogOut, Moon, Radio, ShieldHalf, Sun, Users } from "lucide-react";
import { toast } from "sonner";
import { useTheme } from "next-themes";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AuthorityMapClient } from "@/components/authority/authority-map-client";
import { EmergencyNumbersCard } from "@/components/dashboard/emergency-numbers-card";
import { useLiveAlerts } from "@/hooks/use-live-alerts";
import { createClient } from "@/lib/supabase/client";
import { useJourneyStore } from "@/store/use-journey-store";
import { useJourneyTracking } from "@/hooks/use-journey-tracking";
import { MOCK_TRACKED_TRAVELLERS, STATUS_META, type TrackedTraveller } from "@/lib/mock-authority-data";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-t";

const MUJ_AREA_CENTER = { lat: 26.8408, lng: 75.5581 };
// Simulated travellers make the map demoable without real users. They are
// only shown when NEXT_PUBLIC_DEMO_MODE=1 and are clearly labelled.
const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

function timeAgo(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

export default function AuthorityDashboardPage() {
  // Access is enforced in middleware (role read from the database); this
  // page only needs the officer's email for display.
  const router = useRouter();
  const supabase = React.useMemo(() => createClient(), []);
  const [officerEmail, setOfficerEmail] = React.useState<string | null>(null);
  const { theme, setTheme } = useTheme();
  const { status: journeyStatus, route } = useJourneyStore();
  const { sos, cctv, error: alertsError, setSosStatus, setCctvStatus } = useLiveAlerts();
  const { t } = useT();

  React.useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setOfficerEmail(data.user?.email ?? null));
  }, [supabase]);

  async function signOut() {
    await supabase.auth.signOut();
    router.push("/authority/login");
    router.refresh();
  }

  async function updateStatus(kind: "sos" | "cctv", id: string, status: "acknowledged" | "resolved") {
    try {
      await (kind === "sos" ? setSosStatus(id, status) : setCctvStatus(id, status));
    } catch {
      toast.error("Could not update the alert. Check your connection and try again.");
    }
  }

  // Same real live-GPS + route-deviation / abnormal-stop tracking the
  // traveller's own app and the Guardian screen use — so this "anonymized"
  // control-room dot genuinely moves and genuinely reflects live anomalies,
  // instead of sitting frozen at the journey's start point.
  const active = journeyStatus === "active" || journeyStatus === "escalated";
  const tracking = useJourneyTracking(active, route?.path);

  const travellers: TrackedTraveller[] = React.useMemo(() => {
    const list: TrackedTraveller[] = DEMO_MODE
      ? MOCK_TRACKED_TRAVELLERS.map((m) => ({ ...m, label: `${m.label} (simulated)` }))
      : [];
    // Every open SOS alert in the database shows up as an escalated marker.
    for (const a of sos) {
      list.push({
        id: `sos-${a.id}`,
        label: `SOS — ${a.area_label}`,
        position: { lat: a.lat, lng: a.lng },
        status: "escalated",
        mode: a.status === "acknowledged" ? "acknowledged" : "awaiting response",
        lastPing: timeAgo(a.created_at),
      });
    }
    // Fold the real, currently-active journey (if any) into the same feed —
    // anonymized, since a real control room shouldn't see a raw user name,
    // only an opaque id and its live position/status.
    if (active && route) {
      const livePosition = tracking.position ?? { lat: route.originLat, lng: route.originLng };
      const status: TrackedTraveller["status"] =
        journeyStatus === "escalated"
          ? "escalated"
          : tracking.hadAbnormalStopAlert
            ? "overdue"
            : tracking.hadRouteDeviationAlert
              ? "deviated"
              : "normal";
      list.unshift({
        id: "LIVE",
        label: "Unverified signal — LIVE",
        position: livePosition,
        status,
        mode: "live",
        lastPing: tracking.position ? "just now" : "awaiting GPS fix",
      });
    }
    return list;
  }, [sos, active, route, tracking.position, tracking.hadAbnormalStopAlert, tracking.hadRouteDeviationAlert, journeyStatus]);

  const flagged = travellers.filter((t) => t.status !== "normal");

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-gradient-brand text-white">
            <ShieldHalf className="size-5" />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">{t("authority.controlRoom")} — Suraksha360</h1>
            <p className="text-xs text-muted-foreground">{t("authority.signedInAs")} {officerEmail ?? "…"}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
          <Button variant="outline" className="gap-2" onClick={signOut}>
            <LogOut className="size-4" /> {t("nav.signOut")}
          </Button>
          <Link href="/dashboard"><Button variant="ghost">{t("authority.travellerApp")}</Button></Link>
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-blue/10 text-brand-blue"><Users className="size-4.5" /></span>
            <div><p className="text-xl font-semibold">{travellers.length}</p><p className="text-xs text-muted-foreground">{t("authority.beingMonitored")}</p></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500"><AlertTriangle className="size-4.5" /></span>
            <div><p className="text-xl font-semibold">{flagged.length + cctv.length}</p><p className="text-xs text-muted-foreground">{t("authority.flaggedForAttention")}</p></div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 py-5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-brand-emerald/10 text-brand-emerald"><Radio className="size-4.5" /></span>
            <div><p className="text-xl font-semibold">Live</p><p className="text-xs text-muted-foreground">Jaipur — NH48 / MUJ corridor</p></div>
          </CardContent>
        </Card>
      </div>

      {alertsError && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">
          Could not load alerts: {alertsError}. Has supabase/migrations/0002_roles_alerts_reports.sql been run?
        </p>
      )}

      {(sos.length > 0 || cctv.length > 0) && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base text-destructive">
              <AlertTriangle className="size-4.5" /> {t("authority.incomingPackets")}
            </CardTitle>
            <CardDescription>{t("authority.packetsDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {sos.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                <div>
                  <p className="text-sm font-medium">SOS · {p.area_label}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.lat.toFixed(4)}, {p.lng.toFixed(4)} · risk {p.risk_score}/100 · {timeAgo(p.created_at)}
                  </p>
                </div>
                <AlertActions status={p.status} onChange={(s) => updateStatus("sos", p.id, s)} unresolvedLabel={t("authority.unresolved")} />
              </div>
            ))}
            {cctv.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3">
                <div className="flex items-center gap-3">
                  <Cctv className="size-4 text-destructive" />
                  <div>
                    <p className="text-sm font-medium">{c.type === "fall" ? "Fall detected" : "Fight detected"} · camera {c.camera_id}</p>
                    <p className="text-xs text-muted-foreground">
                      track {c.track_ids.join(", ") || "—"} · {timeAgo(c.occurred_at)}
                    </p>
                  </div>
                </div>
                <AlertActions status={c.status} onChange={(s) => updateStatus("cctv", c.id, s)} unresolvedLabel={t("authority.unresolved")} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("authority.areaMap")}</CardTitle><CardDescription>{t("authority.anonymizedNote")}</CardDescription></CardHeader>
          <CardContent><AuthorityMapClient travellers={travellers} center={MUJ_AREA_CENTER} /></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">{t("authority.activeFeed")}</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {travellers.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card/60 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{t.label}</p>
                  <p className="text-xs text-muted-foreground">{t.mode} · updated {t.lastPing}</p>
                </div>
                <Badge className={cn("shrink-0", t.status === "normal" ? "bg-brand-emerald/15 text-brand-emerald" : "bg-destructive/15 text-destructive")}>
                  {STATUS_META[t.status].label}
                </Badge>
              </div>
            ))}
            {flagged.length > 0 && (
              <Button variant="destructive" className="mt-2 gap-2">
                <Radio className="size-4" /> {t("authority.dispatchPatrol")}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      <EmergencyNumbersCard />
    </div>
  );
}

function AlertActions({
  status,
  onChange,
  unresolvedLabel,
}: {
  status: "new" | "acknowledged" | "resolved";
  onChange: (s: "acknowledged" | "resolved") => void;
  unresolvedLabel: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Badge className={status === "new" ? "bg-destructive/15 text-destructive" : "bg-amber-500/15 text-amber-500"}>
        {status === "new" ? unresolvedLabel : "Acknowledged"}
      </Badge>
      {status === "new" && (
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onChange("acknowledged")}>
          <Check className="size-3.5" /> Acknowledge
        </Button>
      )}
      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onChange("resolved")}>
        <CheckCheck className="size-3.5" /> Resolve
      </Button>
    </div>
  );
}
