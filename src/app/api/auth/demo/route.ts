import { NextResponse } from "next/server";
import {
  ACTIVE_STORE_COOKIE_NAME,
  AUTH_COOKIE_NAME,
  getSession,
  isSecureRequest,
  signAuthToken,
} from "@/lib/auth";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { ensureDemoShowcaseAccount } from "@/lib/demo-server";
import { serializeStore } from "@/lib/serializers";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json(
      { error: "Demo shortcut restricted to Super Admin." },
      { status: 403 }
    );
  }
  try {
    const body = await request.json().catch(() => ({}));
    const verticalCode =
      typeof body?.verticalCode === "string" ? body.verticalCode : "ALL_PANELS";

    const { store, user, preset } = await ensureDemoShowcaseAccount(verticalCode);
    const categoryFeatures = await hydrateStoreCategoryFeatures(store, user.id);

    const token = await signAuthToken(
      {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        storeId: store.id,
      },
      "1d"
    );

    const response = NextResponse.json({
      ok: true,
      token,
      verticalCode: preset.code,
      user: {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        storeId: store.id,
      },
      store: {
        ...serializeStore(store),
        categoryFeatures,
      },
      redirectTo: "/pos",
    });

    const secure = isSecureRequest(request);
    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    response.cookies.set(ACTIVE_STORE_COOKIE_NAME, store.id, {
      httpOnly: true,
      sameSite: "lax",
      secure,
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not initialize client demo account.",
      },
      { status: 500 }
    );
  }
}
