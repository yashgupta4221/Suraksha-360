"use server";

import { createClient } from "@/lib/supabase/server";
import type { AuthResult } from "@/lib/actions/auth";

// Officers sign in with a normal Supabase account whose profile has
// role = 'authority' (set by an administrator in the SQL editor — see
// supabase/migrations/0002_roles_alerts_reports.sql). The role is checked
// here on the server and again in middleware for every authority page.
export async function authoritySignInAction(email: string, password: string): Promise<AuthResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { success: false, message: "Invalid email or password." };
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profile?.role !== "authority") {
    await supabase.auth.signOut();
    return { success: false, message: "This account does not have control-room access." };
  }
  return { success: true };
}
