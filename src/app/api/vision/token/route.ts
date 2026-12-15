import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { signVisionToken } from "@/lib/vision-token";

// Issues a short-lived token the CCTV page uses to talk to the vision
// service. Only users with role = 'authority' get one, so the camera feeds
// are not viewable by ordinary users or by anyone who finds the service URL.
export async function GET() {
  const { user, role } = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  if (role !== "authority") return NextResponse.json({ error: "Authority access required" }, { status: 403 });

  const secret = process.env.VISION_SHARED_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "VISION_SHARED_SECRET is not configured" }, { status: 503 });
  }

  const { token, expiresAt } = signVisionToken(user.id, secret);
  return NextResponse.json({ token, expiresAt }, { headers: { "Cache-Control": "no-store" } });
}
