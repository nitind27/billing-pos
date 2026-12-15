"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface BarcodeCanvasProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
  className?: string;
}

export function BarcodeCanvas({
  value,
  height = 42,
  width = 1.6,
  fontSize = 11,
  displayValue = true,
  className = "",
}: BarcodeCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value) return;
    try {
      JsBarcode(svgRef.current, value, {
        format: "CODE128",
        lineColor: "#0f172a",
        width,
        height,
        displayValue,
        fontSize,
        margin: 2,
        background: "transparent",
      });
    } catch {
      // Fallback if value contains unsupported chars
    }
  }, [value, height, width, fontSize, displayValue]);

  return <svg ref={svgRef} className={className} />;
}
