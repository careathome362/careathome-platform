"use client";
import { useEffect } from "react";
import { setBrand, type Brand } from "@/lib/brand";

/**
 * Hands the saved brand to everything rendered in the browser. It sets the value while rendering,
 * before its children render, so every line below it already uses the current name and features.
 */
export function BrandSync({
  brand,
  children,
}: {
  brand: Brand;
  children: React.ReactNode;
}) {
  setBrand(brand);
  useEffect(() => {
    document.documentElement.dataset.brand = brand.theme;
  }, [brand.theme]);
  return children;
}
