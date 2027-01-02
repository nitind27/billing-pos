import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import {
  DEMO_STORE_ID,
  DEMO_USER_EMAIL,
  switchDemoVertical,
} from "@/lib/demo-server";
import { serializeStore } from "@/lib/serializers";

export async function POST(request: Request) {
  const session = await getSession();
  const isDemo =
    session &&
    (session.email.toLowerCase() === DEMO_USER_EMAIL ||
      session.storeId === DEMO_STORE_ID ||
      session.role === "SUPER_ADMIN");

  if (!isDemo) {
    return NextResponse.json(
      { error: "Demo vertical switching is only enabled in Demo Mode." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const verticalCode = String(body?.verticalCode ?? "ALL_PANELS");
    const { store, preset } = await switchDemoVertical(verticalCode);
    const categoryFeatures = await hydrateStoreCategoryFeatures(
      store,
      session.userId
    );

    return NextResponse.json({
      ok: true,
      verticalCode: preset.code,
      label: preset.label,
      store: {
        ...serializeStore(store),
        categoryFeatures,
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to switch demo mode.",
      },
      { status: 500 }
    );
  }
}
