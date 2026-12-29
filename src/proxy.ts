import { NextResponse, type NextRequest } from "next/server";
import {
  ACTIVE_STORE_COOKIE_NAME,
  AUTH_COOKIE_NAME,
  verifyAuthToken,
} from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public SEO routes, legal pages, sitemaps, icons, downloads, and APIs
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/downloads") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/billing-software") ||
    pathname.startsWith("/menu") ||
    pathname.startsWith("/user-panel") ||
    pathname.startsWith("/inquiry") ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname.startsWith("/opengraph-image") ||
    pathname.startsWith("/twitter-image") ||
    (pathname.startsWith("/google") && pathname.endsWith(".html")) ||
    pathname === "/privacy-policy" ||
    pathname === "/privacy" ||
    pathname === "/terms-and-conditions" ||
    pathname === "/terms" ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/favicon.ico" ||
    pathname === "/icon.png" ||
    pathname === "/apple-icon.png" ||
    pathname === "/apple-touch-icon.png" ||
    pathname === "/brand-logo.png"
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const rawSession = token ? await verifyAuthToken(token) : null;
  const staffSession =
    rawSession && (rawSession.role as string) !== "CUSTOMER"
      ? rawSession
      : null;

  if (pathname === "/login") {
    if (staffSession) {
      const target = staffSession.role === "SUPER_ADMIN" ? "/admin" : "/pos";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/") {
    // Always show the landing page by default at `/` for all visitors
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin")) {
    if (!staffSession) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (staffSession.role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/pos", request.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/pos")) {
    if (!staffSession) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (staffSession.role === "SUPER_ADMIN") {
      const activeStore = request.cookies.get(ACTIVE_STORE_COOKIE_NAME)?.value;
      if (!activeStore) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
    } else if (!staffSession.storeId) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|downloads/|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|sw.js|icons/|icon.png|apple-icon.png|apple-touch-icon.png|brand-logo.png|google.*\\.html).*)",
  ],
};
