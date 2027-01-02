import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
  ACTIVE_STORE_COOKIE_NAME,
  AUTH_COOKIE_NAME,
  isSecureRequest,
  signAuthToken,
} from "@/lib/auth";
import { serializeStore } from "@/lib/serializers";
import { serializeStation } from "@/lib/scanner-bus";
import {
  ensureOfflineSyncTable,
} from "@/lib/offline-sync-server";
import {
  DEMO_USER_EMAIL,
  DEMO_USER_PASS,
  ensureDemoShowcaseAccount,
} from "@/lib/demo-server";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import {
  getPlatformAccessBlockReason,
  normalizeClientPlatform,
} from "@/lib/categories";

export async function POST(request: Request) {
  try {
    await ensureOfflineSyncTable();
    const body = await request.json();
    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");
    const rememberMe =
      typeof body?.rememberMe === "boolean" ? body.rememberMe : null;
    const clientPlatform = normalizeClientPlatform(
      body?.clientPlatform ?? request.headers.get("x-client-platform")
    );

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    if (email === DEMO_USER_EMAIL && password === DEMO_USER_PASS) {
      await ensureDemoShowcaseAccount("ALL_PANELS");
    }

    const user = await prisma.user.findUnique({
      where: { email },
      include: { store: { include: { plan: true } } },
    });

    if (!user || !user.isActive) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.role !== "SUPER_ADMIN" && user.store && !user.store.isActive) {
      return NextResponse.json(
        { error: "This store account is currently paused. Contact Super Admin." },
        { status: 403 }
      );
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const hydratedFeatures = user.store
      ? await hydrateStoreCategoryFeatures(user.store, user.id)
      : null;

    if (user.role !== "SUPER_ADMIN" && hydratedFeatures) {
      const blockedMsg = getPlatformAccessBlockReason(
        hydratedFeatures,
        clientPlatform
      );
      if (blockedMsg) {
        return NextResponse.json(
          { error: blockedMsg, platformBlocked: true },
          { status: 403 }
        );
      }
    }

    const tokenExpiry =
      rememberMe === true ? "30d" : rememberMe === false ? "1d" : "7d";
    const token = await signAuthToken(
      {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        storeId: user.storeId,
      },
      tokenExpiry
    );

    const linkedStation = user.storeId
      ? (await prisma.scannerStation.findFirst({
          where: { storeId: user.storeId, userId: user.id },
          orderBy: { createdAt: "desc" },
        })) ??
        (await prisma.scannerStation.findFirst({
          where: { storeId: user.storeId },
          orderBy: { createdAt: "asc" },
        }))
      : null;

    const redirectTo =
      user.role === "SUPER_ADMIN"
        ? "/admin"
        : user.role === "SCANNER_STAFF"
        ? "/pos/products"
        : "/pos";

    const response = NextResponse.json({
      token,
      user: {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        storeId: user.storeId,
      },
      store: user.store
        ? {
            ...serializeStore(user.store),
            categoryFeatures: hydratedFeatures ?? (await hydrateStoreCategoryFeatures(user.store)),
          }
        : null,
      scannerStation: linkedStation ? serializeStation(linkedStation) : null,
      redirectTo,
    });

    const secureCookie = isSecureRequest(request);
    const cookieMaxAge =
      rememberMe === true
        ? 60 * 60 * 24 * 30
        : rememberMe === false
        ? undefined
        : 60 * 60 * 24 * 7;

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie,
      path: "/",
      ...(cookieMaxAge !== undefined ? { maxAge: cookieMaxAge } : {}),
    });

    if (user.storeId) {
      response.cookies.set(ACTIVE_STORE_COOKIE_NAME, user.storeId, {
        httpOnly: true,
        sameSite: "lax",
        secure: secureCookie,
        path: "/",
        ...(cookieMaxAge !== undefined ? { maxAge: cookieMaxAge } : {}),
      });
    } else {
      response.cookies.delete(ACTIVE_STORE_COOKIE_NAME);
    }

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
