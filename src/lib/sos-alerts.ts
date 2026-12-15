import { createClient } from "@/lib/supabase/client";

// Sends an anonymised SOS packet to the control room (sos_alerts table).
// Only a coarse ~1 km grid sector is stored — never the exact GPS fix — plus
// a risk score. RLS ties the row to the signed-in user so it can't be forged
// for someone else, and only authority accounts can read other users' rows.
export async function reportSosAlert(lat: number, lng: number, riskScore: number) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Not signed in" };

  const sectorLat = Math.round(lat * 100) / 100;
  const sectorLng = Math.round(lng * 100) / 100;
  const { error } = await supabase.from("sos_alerts").insert({
    user_id: user.id,
    area_label: `Sector ${sectorLat.toFixed(2)}N / ${sectorLng.toFixed(2)}E`,
    lat: sectorLat,
    lng: sectorLng,
    risk_score: Math.max(0, Math.min(100, Math.round(riskScore))),
  });
  return error ? { ok: false as const, error: error.message } : { ok: true as const };
}
