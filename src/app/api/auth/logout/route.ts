import { NextResponse } from "next/server";
import { ACTIVE_STORE_COOKIE_NAME, AUTH_COOKIE_NAME } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.delete(AUTH_COOKIE_NAME);
  response.cookies.delete(ACTIVE_STORE_COOKIE_NAME);
  return response;
}
