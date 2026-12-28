"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Brand } from "@/lib/types";

const Context = createContext<Brand>({ siteName: "Sharing Point", logoUrl: null, showName: true, adminNotice: true });

export const useBrand = () => useContext(Context);

export function BrandProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
  return <Context value={brand}>{children}</Context>;
}

/** The logo, or the meter in the site's colors when there isn't one. */
export function Mark({ alt = "", small = false }: { alt?: string; small?: boolean }) {
  const { logoUrl } = useBrand();
  if (logoUrl) return <LogoImage src={logoUrl} alt={alt} size={small ? "h-8 max-w-14 sm:max-w-40" : "h-9 max-w-40"} />;
  return (
    <svg viewBox="4 6 24 19" className="h-5 w-auto shrink-0" role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={!alt}>
      <path
        d="M5.5 20.5l4-.9M8.6 11.8l3.2 2.6M16 8v4.2M23.4 11.8l-3.2 2.6M26.5 20.5l-4-.9"
        stroke="var(--tick)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="16" cy="22" r="2.6" fill="var(--text)" />
    </svg>
  );
}

/** A plain img: the admin's own file, in any size and shape, sometimes an SVG. */
const LogoImage = ({ src, alt, size }: { src: string; alt: string; size: string }) => (
  <img src={src} alt={alt} className={`w-auto shrink-0 object-contain object-left ${size}`} />
);

/** `wrap` lets the name drop below a wide logo where there's little room. */
export function SiteName({ wrap = false }: { wrap?: boolean }) {
  const { siteName, logoUrl, showName } = useBrand();
  const nameShown = showName || !logoUrl;
  return (
    <span className={`flex min-w-0 items-center gap-x-2.5 gap-y-1 text-lg font-bold ${wrap ? "flex-wrap" : ""}`}>
      <Mark alt={nameShown ? "" : siteName} />
      {nameShown && <span className="translate-y-px truncate">{siteName}</span>}
    </span>
  );
}
