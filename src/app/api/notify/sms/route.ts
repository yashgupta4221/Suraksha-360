import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendSms } from "@/lib/sms/twilio";
import { createRateLimiter, rateLimitHeaders } from "@/lib/rate-limit";

// Sends a real SMS to one of the caller's own emergency contacts. Requires
// an authenticated session and validates the phone number belongs to a
// contact the user actually owns, so this can't be used as an open SMS
// relay. Rate limited per user so a stuck client can't run up a Twilio bill.
// See src/lib/sms/twilio.ts for the mock fallback when Twilio credentials
// aren't configured.
const limiter = createRateLimiter(Number(process.env.SMS_RATE_LIMIT_PER_10MIN ?? 15), 10 * 60_000);

const bodySchema = z.object({
  to: z.string().trim().min(5).max(20),
  message: z.string().trim().min(1).max(480),
});

export async function POST(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing or invalid 'to' / 'message'" }, { status: 400 });
  }
  const { to, message } = parsed.data;

  const rl = limiter.check(user.id);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many messages — try again shortly" }, { status: 429, headers: rateLimitHeaders(rl) });
  }

  const { data: contact } = await supabase
    .from("emergency_contacts")
    .select("id, phone")
    .eq("user_id", user.id)
    .eq("phone", to)
    .maybeSingle();

  if (!contact) {
    return NextResponse.json({ error: "Recipient is not one of your trusted contacts" }, { status: 403 });
  }

  const result = await sendSms(to, message);
  return NextResponse.json(result);
}
