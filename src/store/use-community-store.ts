import { create } from "zustand";

export type ReportCategory =
  | "Harassment"
  | "Broken Streetlights"
  | "Road Hazard"
  | "Unsafe Area"
  | "Accident"
  | "Suspicious Activity"
  | "Police Patrol"
  | "Medical Emergency";

// Trust is assigned by the database (see score_community_report() in
// supabase/migrations/0002_roles_alerts_reports.sql), not by the browser:
// - a near-empty description reads as low-effort/likely fake -> "flagged"
// - an independent report of the same problem within ~300 m / 24 h
//   corroborates it -> both become "verified"
// - otherwise a report starts "unverified"
export type ReportTrust = "unverified" | "verified" | "flagged";

export interface CommunityReport {
  id: string;
  category: ReportCategory;
  title: string;
  description: string;
  lat: number;
  lng: number;
  imageDataUrl?: string;
  createdAt: string; // ISO
  trust: ReportTrust;
}

export type NewCommunityReport = Omit<CommunityReport, "id" | "createdAt" | "trust">;

interface CommunityState {
  reports: CommunityReport[];
  loaded: boolean;
  setReports: (r: CommunityReport[]) => void;
  upsertReport: (r: CommunityReport) => void;
  removeReport: (id: string) => void;
}

// Sample reports around the MUJ / Bagru area, shown only when
// NEXT_PUBLIC_DEMO_MODE=1 so the map isn't empty in a demo. Real reports are
// loaded from the community_reports table by <CommunityReportsSync />.
const now = Date.now();
export const DEMO_REPORTS: CommunityReport[] = [
  {
    id: "seed-1",
    category: "Harassment",
    title: "Catcalling near NH48 service lane",
    description: "Group of men catcalling women walking from the bus stand after dark.",
    lat: 26.8438,
    lng: 75.5628,
    createdAt: new Date(now - 1000 * 60 * 60 * 20).toISOString(),
    trust: "verified",
  },
  {
    id: "seed-2",
    category: "Broken Streetlights",
    title: "Streetlights out near campus back gate",
    description: "Three consecutive streetlights not working, stretch is very dark after 8 PM.",
    lat: 26.8452,
    lng: 75.5601,
    createdAt: new Date(now - 1000 * 60 * 60 * 48).toISOString(),
    trust: "verified",
  },
  {
    id: "seed-3",
    category: "Suspicious Activity",
    title: "Bike following pedestrians repeatedly",
    description: "Same bike circled the block twice, slowed near women walking alone.",
    lat: 26.8461,
    lng: 75.5645,
    createdAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
    trust: "verified",
  },
  {
    id: "seed-4",
    category: "Police Patrol",
    title: "Regular patrol near Bagru bus stand",
    description: "PCR van doing rounds every hour in the evening — reassuring presence.",
    lat: 26.8409,
    lng: 75.5589,
    createdAt: new Date(now - 1000 * 60 * 60 * 30).toISOString(),
    trust: "verified",
  },
  {
    id: "seed-5",
    category: "Harassment",
    title: "Verbal harassment outside market",
    description: "Reported by a student near the local market entrance around 9 PM.",
    lat: 26.8445,
    lng: 75.5634,
    createdAt: new Date(now - 1000 * 60 * 60 * 70).toISOString(),
    trust: "verified",
  },
];

const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "1";

export const useCommunityStore = create<CommunityState>((set) => ({
  reports: DEMO_MODE ? DEMO_REPORTS : [],
  loaded: false,
  setReports: (reports) => set({ reports: DEMO_MODE ? [...reports, ...DEMO_REPORTS] : reports, loaded: true }),
  upsertReport: (r) =>
    set((s) => {
      const i = s.reports.findIndex((x) => x.id === r.id);
      if (i === -1) return { reports: [r, ...s.reports] };
      const next = s.reports.slice();
      next[i] = r;
      return { reports: next };
    }),
  removeReport: (id) => set((s) => ({ reports: s.reports.filter((r) => r.id !== id) })),
}));
