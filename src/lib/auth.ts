import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { UserRole } from "@prisma/client";

export const AUTH_COOKIE_NAME = "vb_token";
export const ACTIVE_STORE_COOKIE_NAME = "vb_active_store";

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim() === "https";
  }
  return request.url.startsWith("https://");
}

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  storeId: string | null;
}

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET || "billin-pos-fallback-dev-secret-change-me";
  return new TextEncoder().encode(secret);
}

export async function signAuthToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifyAuthToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      email: payload.email,
      name: payload.name,
      role: payload.role as UserRole,
      storeId:
        typeof payload.storeId === "string" ? payload.storeId : null,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyAuthToken(token);
}

/**
 * Resolves which storeId the current request should operate on.
 * - STORE_OWNER / CASHIER: always locked to their assigned storeId.
 * - SUPER_ADMIN: uses the `vb_active_store` cookie if set, else null.
 */
export async function getEffectiveStoreId(
  session: SessionPayload | null
): Promise<string | null> {
  if (!session) return null;
  if (session.role !== "SUPER_ADMIN") {
    return session.storeId;
  }
  const cookieStore = await cookies();
  return cookieStore.get(ACTIVE_STORE_COOKIE_NAME)?.value ?? session.storeId ?? null;
}
