import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { UserRole } from "@prisma/client";

export const AUTH_COOKIE_NAME = "vb_token";
export const ACTIVE_STORE_COOKIE_NAME = "vb_active_store";

export function isManagerOrOwner(role: UserRole): boolean {
  return (
    role === "SUPER_ADMIN" || role === "STORE_OWNER" || role === "MANAGER"
  );
}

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

export async function signAuthToken(
  payload: SessionPayload,
  expiresIn = "7d"
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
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

export interface CustomerSessionPayload {
  customerId: string;
  phone: string;
  name: string;
  email: string | null;
}

export function normalizePhone10(raw?: string | null): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

async function readTokenPayload(): Promise<Record<string, unknown> | null> {
  let token: string | undefined;
  const headerList = await headers();
  const auth = headerList.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    token = auth.slice(7).trim() || undefined;
  }
  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  }
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function signCustomerToken(
  payload: CustomerSessionPayload
): Promise<string> {
  return new SignJWT({
    userId: payload.customerId,
    email: payload.email ?? `${payload.phone}@customer.vastrabill.local`,
    name: payload.name,
    role: "CUSTOMER",
    storeId: null,
    phone: payload.phone,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getJwtSecret());
}

export async function getCustomerSession(): Promise<CustomerSessionPayload | null> {
  const payload = await readTokenPayload();
  if (!payload) return null;
  if (
    payload.role !== "CUSTOMER" ||
    typeof payload.userId !== "string" ||
    typeof payload.phone !== "string" ||
    typeof payload.name !== "string"
  ) {
    return null;
  }
  return {
    customerId: payload.userId,
    phone: normalizePhone10(payload.phone),
    name: payload.name,
    email:
      typeof payload.email === "string" &&
      !payload.email.endsWith("@customer.vastrabill.local")
        ? payload.email
        : null,
  };
}

export async function getSession(): Promise<SessionPayload | null> {
  const headerList = await headers();
  const auth = headerList.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    const bearerToken = auth.slice(7).trim();
    if (bearerToken) {
      const session = await verifyAuthToken(bearerToken);
      if (session && (session.role as string) !== "CUSTOMER") return session;
      return null;
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token) return null;
  const session = await verifyAuthToken(token);
  if (!session || (session.role as string) === "CUSTOMER") return null;
  return session;
}

/**
 * Resolves which storeId the current request should operate on.
 * - STORE_OWNER / MANAGER / CASHIER / SCANNER_STAFF: locked to their assigned storeId.
 * - SUPER_ADMIN: uses x-store-id header or `vb_active_store` cookie if set, else null.
 */
export async function getEffectiveStoreId(
  session: SessionPayload | null
): Promise<string | null> {
  if (!session) return null;
  if (session.role !== "SUPER_ADMIN") {
    return session.storeId;
  }
  const headerList = await headers();
  const headerStoreId = headerList.get("x-store-id")?.trim();
  if (headerStoreId) return headerStoreId;
  const cookieStore = await cookies();
  return cookieStore.get(ACTIVE_STORE_COOKIE_NAME)?.value ?? session.storeId ?? null;
}
