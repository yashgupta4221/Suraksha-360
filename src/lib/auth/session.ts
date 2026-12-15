import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Role = "user" | "authority";

// Returns the signed-in user and their role, read from the database (never
// from anything the browser sends). Role defaults to "user" if the profile
// row is missing.
export async function getSessionUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, role: null as Role | null };

  const { data } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const role: Role = data?.role === "authority" ? "authority" : "user";
  return { supabase, user, role };
}
