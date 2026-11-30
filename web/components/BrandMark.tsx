/**
 * ShelfSense Neo-Tech Brand Mark, Category Icons & Product Visual Placeholder
 *
 * Uses solid colours exclusively from the Neo-Tech light palette (#536DFE, #243B64,
 * #EAF0F8, #B9D8F2, #FFFFFF, #DCE4EF) — zero SVG or CSS gradients.
 */
import type { Product } from "@/lib/api";

/**
 * Geometric Neo-Tech ShelfSense emblem:
 * Deep Navy (#243B64) precision housing with crisp signal shelves and an
 * Electric Indigo (#536DFE) anticipatory focal prism.
 */
export function ShelfSenseSymbol({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="28" height="28" rx="8" fill="#243B64" />
      <path d="M8 10.5H19" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M13 21.5H24" stroke="#B9D8F2" strokeWidth="2" strokeLinecap="round" />
      <rect x="11.5" y="11.5" width="9" height="9" rx="2" transform="rotate(45 16 11.5)" fill="#536DFE" />
      <circle cx="16" cy="16" r="2" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * Category card icon for Fashion, Electronics, or any custom loaded catalogue.
 */
export function CategoryIcon({ shop }: { shop: string }) {
  const key = shop.toLowerCase();

  if (key.includes("fashion")) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <path d="M12 3a2.2 2.2 0 0 1 2.2 2.2c0 1-.6 1.6-2.2 2.5L4 12.5v2.2h16v-2.2l-8-4.8" strokeLinejoin="round" />
        <path d="M6 14.7V20h12v-5.3" />
      </svg>
    );
  }

  if (key.includes("electronic")) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        <rect x="6" y="6" width="12" height="12" rx="2.5" />
        <rect x="9.5" y="9.5" width="5" height="5" fill="currentColor" stroke="none" />
        <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  );
}

/**
 * Maps real catalogue colour attribute values to solid Neo-Tech-compatible swatches.
 */
const COLOUR_SWATCHES: Record<string, string> = {
  black: "#18243A",
  white: "#FFFFFF",
  navy: "#243B64",
  blue: "#536DFE",
  "space grey": "#5D6B82",
  grey: "#7D8B9E",
  gray: "#7D8B9E",
  silver: "#CBD4E1",
  green: "#27845B",
  olive: "#5E734B",
  red: "#D34F59",
  maroon: "#853543",
  beige: "#DDD1BE",
  tan: "#BD9668",
  brown: "#6F503B",
  yellow: "#D4A642",
  gold: "#C48A32",
  golden: "#C48A32",
  pink: "#CE7E91",
  purple: "#6A59B5",
};

function resolveSwatch(attributes: Record<string, string>): string {
  const raw = (attributes.colour ?? attributes.color ?? "").toLowerCase().trim();
  return COLOUR_SWATCHES[raw] ?? "#536DFE";
}

/**
 * Solid-colour Neo-Tech product visual placeholder used when the CSV catalogue
 * does not include image URLs. Renders real SKU ID, real colour swatch, and a
 * category-matched geometric silhouette on an Ice Blue (#EAF0F8) stage.
 */
export function ProductVisual({ product, shop }: { product: Product; shop: string }) {
  const category = (product.attributes.category ?? product.attributes.type ?? shop ?? "").toLowerCase();
  const swatch = resolveSwatch(product.attributes);
  const swatchLabel = product.attributes.colour ?? product.attributes.color ?? "";

  let glyph = (
    <svg width="52" height="52" viewBox="0 0 48 48" fill="none" stroke="#243B64" strokeWidth="1.65" aria-hidden="true">
      <rect x="9" y="9" width="30" height="30" rx="6" fill="#FFFFFF" />
      <path d="M16 20h16M16 26h10" strokeLinecap="round" />
      <circle cx="32" cy="30" r="3.5" fill="#536DFE" stroke="none" />
    </svg>
  );

  if (category.includes("shoe") || category.includes("sneaker") || category.includes("boot")) {
    glyph = (
      <svg width="60" height="52" viewBox="0 0 52 46" fill="none" stroke="#243B64" strokeWidth="1.6" aria-hidden="true">
        <path
          d="M8 29c0-4 2-7 5-10l5-6 6 5c3 2.5 7 3.5 13 4 4.5.4 7 2.8 7 7v4H8v-4Z"
          fill="#FFFFFF"
          strokeLinejoin="round"
        />
        <path d="M8 33h36v4H8z" fill="#B9D8F2" stroke="#536DFE" strokeWidth="1.35" />
        <path d="M23 18l3-2.5M26 20.5l3-2.5" stroke="#536DFE" strokeLinecap="round" />
      </svg>
    );
  } else if (
    category.includes("shirt") ||
    category.includes("tee") ||
    category.includes("jacket") ||
    category.includes("hoodie") ||
    category.includes("top")
  ) {
    glyph = (
      <svg width="54" height="52" viewBox="0 0 48 46" fill="none" stroke="#243B64" strokeWidth="1.6" aria-hidden="true">
        <path
          d="M15 9l4-2a5 5 0 0 0 10 0l4 2 8 6-4 7-4-2v18H15V20l-4 2-4-7 8-6Z"
          fill="#FFFFFF"
          strokeLinejoin="round"
        />
        <path d="M24 12v26" stroke="#536DFE" strokeDasharray="2.5 3" />
      </svg>
    );
  } else if (category.includes("laptop")) {
    glyph = (
      <svg width="60" height="52" viewBox="0 0 52 46" fill="none" stroke="#243B64" strokeWidth="1.6" aria-hidden="true">
        <rect x="10" y="10" width="32" height="20" rx="3" fill="#FFFFFF" />
        <path d="M6 34h40l-3-4H9l-3 4Z" fill="#B9D8F2" strokeLinejoin="round" />
        <rect x="14" y="14" width="24" height="12" fill="#EAF0F8" stroke="#536DFE" strokeWidth="1" />
      </svg>
    );
  } else if (category.includes("phone") || category.includes("mobile") || category.includes("tablet")) {
    glyph = (
      <svg width="50" height="52" viewBox="0 0 46 46" fill="none" stroke="#243B64" strokeWidth="1.6" aria-hidden="true">
        <rect x="14" y="6" width="18" height="34" rx="4" fill="#FFFFFF" />
        <rect x="17" y="10" width="12" height="23" fill="#EAF0F8" stroke="#536DFE" strokeWidth="1" />
        <circle cx="23" cy="36.5" r="1.4" fill="#536DFE" stroke="none" />
      </svg>
    );
  } else if (
    category.includes("headphone") ||
    category.includes("earbud") ||
    category.includes("audio") ||
    category.includes("speaker")
  ) {
    glyph = (
      <svg width="54" height="52" viewBox="0 0 48 46" fill="none" stroke="#243B64" strokeWidth="1.6" aria-hidden="true">
        <path d="M12 26v-3a12 12 0 0 1 24 0v3" />
        <rect x="9" y="24" width="6" height="12" rx="2.5" fill="#B9D8F2" />
        <rect x="33" y="24" width="6" height="12" rx="2.5" fill="#B9D8F2" />
      </svg>
    );
  }

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        aspectRatio: "16 / 9",
        backgroundColor: "#EAF0F8",
        border: "1px solid #DCE4EF",
        borderRadius: "12px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 10,
          left: 12,
          fontFamily: "var(--font-mono)",
          fontSize: 11,
          letterSpacing: "0.06em",
          color: "#243B64",
          backgroundColor: "#FFFFFF",
          border: "1px solid #DCE4EF",
          borderRadius: "6px",
          padding: "2px 8px",
          fontWeight: 600,
        }}
      >
        {product.id}
      </span>

      {swatchLabel && (
        <span
          style={{
            position: "absolute",
            top: 10,
            right: 12,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            fontFamily: "var(--font-mono)",
            fontSize: 11,
            color: "#18243A",
            backgroundColor: "#FFFFFF",
            border: "1px solid #DCE4EF",
            borderRadius: "6px",
            padding: "2px 8px",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 9,
              height: 9,
              borderRadius: "3px",
              backgroundColor: swatch,
              border: "1px solid #DCE4EF",
            }}
          />
          {swatchLabel}
        </span>
      )}

      {glyph}

      <span
        style={{
          marginTop: 8,
          fontFamily: "var(--font-mono)",
          fontSize: 11,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "#68778D",
        }}
      >
        {category || "catalogue item"}
      </span>
    </div>
  );
}
