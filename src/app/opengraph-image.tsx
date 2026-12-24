import { ImageResponse } from "next/og";

export const alt =
  "BillBadshah POS — Pan-India GST Billing, Barcode & Service POS Software";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "linear-gradient(135deg, #061121 0%, #0f172a 55%, #064e3b 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 68,
              height: 68,
              borderRadius: 18,
              background: "#059669",
              fontSize: 36,
              fontWeight: 900,
            }}
          >
            B
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 34, fontWeight: 900, letterSpacing: -0.5 }}>
              BillBadshah POS
            </span>
            <span style={{ fontSize: 18, color: "#6ee7b7", fontWeight: 700 }}>
              billbadshah.in · All-India Billing &amp; Service Software
            </span>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              fontSize: 52,
              fontWeight: 900,
              lineHeight: 1.12,
              maxWidth: 980,
            }}
          >
            Fast GST Billing, Barcode &amp; Mobile POS Across Every Indian City
          </div>
          <div style={{ fontSize: 24, color: "#cbd5e1", maxWidth: 920 }}>
            Kirana · Clothing · Restaurant KOT · Medical · Salon · Clinic ·
            Garage · Hardware · Jewellery · Offline &amp; UPI QR
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.16)",
            paddingTop: 22,
            fontSize: 20,
            color: "#94a3b8",
          }}
        >
          <span>28 States &amp; 8 UTs · 16+ Retail &amp; Service Categories</span>
          <span style={{ color: "#6ee7b7", fontWeight: 700 }}>
            help@billbadshah.in · +91 87359 95467
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
