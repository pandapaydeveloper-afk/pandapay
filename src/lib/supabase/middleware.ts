import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnv, hasSupabasePublicConfig } from "@/lib/env";

/**
 * Refresca la sesión de Supabase en cada request y aplica protección preliminar
 * en rutas privadas (/admin, /superadmin, /staff/door, /staff/bar).
 */
export async function updateSupabaseSession(request: NextRequest) {
  let response = NextResponse.next({
    request,
  });

  if (!hasSupabasePublicConfig()) {
    return response;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  let user: { id: string } | null = null;

  if (hasAuthCookie) {
    const { supabaseUrl, supabaseAnonKey } = getPublicEnv();
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: {
            name: string;
            value: string;
            options: CookieOptions;
          }[],
        ) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const {
      data: { user: authenticatedUser },
    } = await supabase.auth.getUser();
    user = authenticatedUser;
  }

  const pathname = request.nextUrl.pathname;

  if (!user) {
    if (pathname.startsWith("/superadmin") && pathname !== "/superadmin/login") {
      return NextResponse.redirect(new URL("/superadmin/login", request.url));
    }
    if (
      pathname.startsWith("/admin") ||
      pathname.startsWith("/explorar") ||
      pathname.startsWith("/boliche") ||
      pathname.startsWith("/mis-qr") ||
      pathname.startsWith("/mis-compras") ||
      pathname.startsWith("/checkout")
    ) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (pathname.startsWith("/staff") && pathname !== "/staff/login") {
      return NextResponse.redirect(new URL("/staff/login", request.url));
    }
  }

  return response;
}
