import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { hasCountryStaffAccess } from "./auth/access";

const countryCode = process.env.NEXT_PUBLIC_ZEEMARKT_COUNTRY === "EG" ? "EG" : "LB";

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const pathname = request.nextUrl.pathname;
  const isPublicAdminPage =
    pathname === "/admin" ||
    pathname === "/admin/" ||
    pathname === "/admin/setup" ||
    pathname.startsWith("/admin/setup/");

  if (!supabaseUrl || !publishableKey) {
    if (isPublicAdminPage) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin?auth=configuration", request.url));
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
        if (headers) {
          Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims ?? null;

  if (isPublicAdminPage) {
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  if (!hasCountryStaffAccess(claims, countryCode)) {
    const destination = request.nextUrl.clone();
    destination.pathname = "/admin";
    destination.searchParams.set("auth", "required");
    const redirect = NextResponse.redirect(destination);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
