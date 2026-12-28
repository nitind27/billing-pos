import { NextResponse } from "next/server";
import { normalizePhone10 } from "@/lib/auth";
import { sendInquiryAlertEmail } from "@/lib/inquiry-mailer";
import { createSalesInquiry } from "@/lib/inquiry-server";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const businessName = String(body?.businessName ?? "").trim() || null;
    const rawPhone = String(body?.phone ?? "").trim();
    const phone10 = normalizePhone10(rawPhone);
    const emailRaw = String(body?.email ?? "").trim();
    const email = emailRaw && emailRaw.includes("@") ? emailRaw : null;
    const city = String(body?.city ?? "").trim() || null;
    const state = String(body?.state ?? "").trim() || null;
    const businessType =
      String(body?.businessType ?? "").trim() || "Retail / Kirana Store";
    const quantityNote = String(body?.quantityNote ?? "").trim() || null;
    const message = String(body?.message ?? "").trim() || null;
    const sourcePage = String(body?.sourcePage ?? "/").trim() || "/";

    const itemsInterested: string[] = Array.isArray(body?.itemsInterested)
      ? body.itemsInterested
          .map((x: unknown) => String(x).trim())
          .filter(Boolean)
      : ["BillBadshah POS Software"];

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }
    if (phone10.length < 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile contact number." },
        { status: 400 }
      );
    }
    if (itemsInterested.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one POS machine, printer, scanner, or software item." },
        { status: 400 }
      );
    }

    const inquiry = await createSalesInquiry({
      name,
      businessName,
      phone: phone10,
      email,
      city,
      state,
      businessType,
      itemsInterested,
      quantityNote,
      message,
      sourcePage,
    });

    const reqUrl = new URL(request.url);
    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      (forwardedHost
        ? `${forwardedProto || reqUrl.protocol.replace(":", "")}://${forwardedHost}`
        : `${reqUrl.protocol}//${reqUrl.host}`);

    const emailAlert = await sendInquiryAlertEmail(inquiry, baseUrl).catch(
      () => ({ ok: false, recipient: null, error: "Email dispatch failed" })
    );

    return NextResponse.json(
      { inquiry, emailNotified: emailAlert.ok },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create sales inquiry error:", err);
    return NextResponse.json(
      { error: "Unable to submit inquiry right now. Please try again or call support." },
      { status: 500 }
    );
  }
}
