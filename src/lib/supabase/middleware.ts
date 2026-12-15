import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Every page in the (dashboard) route group needs a signed-in user.
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/profile",
  "/settings",
  "/contacts",
  "/community",
  "/guardian",
  "/journeys",
  "/alerts",
  "/cctv",
];
// Pages only users with profiles.role = 'authority' may open. The role is
// read from the database here, on the server — not from client state.
const AUTHORITY_PREFIXES = ["/authority/dashboard", "/cctv"];
const AUTH_PREFIXES = ["/login", "/signup", "/forgot-password"];

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isProtected = matches(pathname, PROTECTED_PREFIXES);
  const isAuthorityOnly = matches(pathname, AUTHORITY_PREFIXES);
  const isAuthRoute = matches(pathname, AUTH_PREFIXES);

  if (!user && isAuthorityOnly) {
    const url = request.nextUrl.clone();
    url.pathname = "/authority/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("redirectTo", pathname);
    return NextResponse.redirect(url);
  }

  if (user && isAuthorityOnly) {
    const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile?.role !== "authority") {
      const url = request.nextUrl.clone();
      url.pathname = "/authority/login";
      url.search = "?error=not-authority";
      return NextResponse.redirect(url);
    }
  }

  if (user && isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
