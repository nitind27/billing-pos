import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  deleteSalesInquiry,
  listSalesInquiries,
  updateSalesInquiryStatus,
  type InquiryStatus,
} from "@/lib/inquiry-server";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const inquiries = await listSalesInquiries(200);
  return NextResponse.json({ inquiries });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const body = await request.json();
    const id = String(body?.id ?? "").trim();
    const rawStatus = String(body?.status ?? "").toUpperCase();
    const valid: InquiryStatus[] = ["NEW", "CONTACTED", "QUOTED", "CLOSED"];
    if (!id || !valid.includes(rawStatus as InquiryStatus)) {
      return NextResponse.json(
        { error: "Valid inquiry id and status are required." },
        { status: 400 }
      );
    }
    const updated = await updateSalesInquiryStatus(
      id,
      rawStatus as InquiryStatus
    );
    if (!updated) {
      return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
    }
    return NextResponse.json({ inquiry: updated });
  } catch (err) {
    console.error("Update inquiry error:", err);
    return NextResponse.json(
      { error: "Failed to update inquiry." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const id = String(searchParams.get("id") ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Inquiry id is required." },
        { status: 400 }
      );
    }
    const deleted = await deleteSalesInquiry(id);
    if (!deleted) {
      return NextResponse.json({ error: "Inquiry not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Delete inquiry error:", err);
    return NextResponse.json(
      { error: "Failed to delete inquiry." },
      { status: 500 }
    );
  }
}
