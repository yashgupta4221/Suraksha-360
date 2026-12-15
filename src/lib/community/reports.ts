import { createClient } from "@/lib/supabase/client";
import type { CommunityReportRow } from "@/types/database";
import type { CommunityReport, NewCommunityReport, ReportCategory } from "@/store/use-community-store";

export function fromRow(r: CommunityReportRow): CommunityReport {
  return {
    id: r.id,
    category: r.category as ReportCategory,
    title: r.title,
    description: r.description,
    lat: r.lat,
    lng: r.lng,
    imageDataUrl: r.image_data_url ?? undefined,
    createdAt: r.created_at,
    trust: r.trust,
  };
}

// Inserts a report. The database assigns trust and enforces the per-user
// rate limit, then returns the stored row.
export async function submitCommunityReport(r: NewCommunityReport) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Please sign in to submit a report" };

  const { data, error } = await supabase
    .from("community_reports")
    .insert({
      user_id: user.id,
      category: r.category,
      title: r.title.trim(),
      description: r.description.trim(),
      lat: r.lat,
      lng: r.lng,
      image_data_url: r.imageDataUrl ?? null,
    })
    .select()
    .single();

  if (error) {
    const message = error.message.includes("Too many reports")
      ? "You've submitted several reports recently — please wait a while before sending another"
      : "Could not submit the report. Please try again.";
    return { ok: false as const, error: message };
  }
  return { ok: true as const, report: fromRow(data) };
}
