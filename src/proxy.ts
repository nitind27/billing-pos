import { NextResponse, type NextRequest } from "next/server";
import {
  ACTIVE_STORE_COOKIE_NAME,
  AUTH_COOKIE_NAME,
  verifyAuthToken,
} from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Public SEO routes, legal pages, sitemaps, icons, and APIs
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname.startsWith("/billing-software") ||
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
  const session = token ? await verifyAuthToken(token) : null;

  if (pathname === "/login") {
    if (session) {
      const target = session.role === "SUPER_ADMIN" ? "/admin" : "/pos";
      return NextResponse.redirect(new URL(target, request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/") {
    // Allow crawlers & unauthenticated visitors to view the fast Pan-India SEO homepage at `/`
    if (!session) {
      return NextResponse.next();
    }
    const target = session.role === "SUPER_ADMIN" ? "/admin" : "/pos";
    return NextResponse.redirect(new URL(target, request.url));
  }

  if (pathname.startsWith("/admin")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (session.role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/pos", request.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/pos")) {
    if (!session) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    if (session.role === "SUPER_ADMIN") {
      const activeStore = request.cookies.get(ACTIVE_STORE_COOKIE_NAME)?.value;
      if (!activeStore) {
        return NextResponse.redirect(new URL("/admin", request.url));
      }
    } else if (!session.storeId) {
      return NextResponse.redirect(new URL("/login", request.url));
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|sw.js|icons/|icon.png|apple-icon.png|apple-touch-icon.png|brand-logo.png|google.*\\.html).*)",
  ],
};
