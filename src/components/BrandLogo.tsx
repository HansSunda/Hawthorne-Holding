import React from "react";

interface BrandLogoProps {
  slug: string;
  size?: number;
  className?: string;
}

export function BrandLogo({ slug, size = 24, className = "" }: BrandLogoProps) {
  const s = size;

  switch (slug) {
    // Hawthorne & Co. Holdings — International Architectural Crest & Gold Monogram
    case "holding":
      return (
        <svg
          width={s}
          height={s}
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="1.5"
            y="1.5"
            width="29"
            height="29"
            rx="7"
            fill="#1C1714"
            stroke="#C59A4B"
            strokeWidth="1.4"
          />
          <rect
            x="3.75"
            y="3.75"
            width="24.5"
            height="24.5"
            rx="5"
            stroke="#C59A4B"
            strokeOpacity="0.45"
            strokeWidth="0.75"
          />
          {/* Subtle International Meridian Arcs */}
          <circle
            cx="16"
            cy="16"
            r="9.5"
            stroke="#C59A4B"
            strokeOpacity="0.28"
            strokeWidth="0.7"
          />
          <ellipse
            cx="16"
            cy="16"
            rx="5"
            ry="9.5"
            stroke="#C59A4B"
            strokeOpacity="0.25"
            strokeWidth="0.65"
          />
          {/* Crown North Star */}
          <path d="M16 5.5L17.2 7.4L16 9.3L14.8 7.4L16 5.5Z" fill="#E5C57B" />
          {/* Architectural Serif 'H' Monogram */}
          <path
            d="M10.5 11.2V22.2M21.5 11.2V22.2M10.5 16.7H21.5"
            stroke="#F5E6C4"
            strokeWidth="2.1"
            strokeLinecap="square"
          />
          <path
            d="M8.8 11.2H12.2M19.8 11.2H23.2M8.8 22.2H12.2M19.8 22.2H23.2"
            stroke="#C59A4B"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    // 1. Alder & Roast Coffee Co. — Specialty Roasted Coffee Bean + Alder Leaf Medallion
    case "alder-roast":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#B45F24" />
          <circle cx="16" cy="16" r="10.8" stroke="#FAF2E8" strokeOpacity="0.35" strokeWidth="0.9" />
          {/* Coffee bean */}
          <ellipse cx="16" cy="16.4" rx="5.5" ry="7.4" transform="rotate(-18 16 16.4)" fill="#FAF2E8" />
          <path
            d="M13.6 10.6C16.2 13.8 15.8 18.8 18.4 22"
            stroke="#B45F24"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Alder botanical sprout */}
          <path d="M21 8.5C23.5 8.5 24.5 10.2 23 12C21.3 12 20.4 10.6 21 8.5Z" fill="#FDE0B6" />
        </svg>
      );

    // 2. Birch & Steam Coffee — Transit Espresso Cup & Rising Steam
    case "birch-steam":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#2B5B44" />
          <path
            d="M12.5 8.5C12.5 10 14 10.5 14 12M17.5 7.8C17.5 9.3 19 9.8 19 11.4"
            stroke="#AEE3C8"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M8.5 14.5H20.5V18.8C20.5 21.8 18 24 14.5 24C11 24 8.5 21.8 8.5 18.8V14.5Z"
            fill="#F4F8F5"
          />
          <path
            d="M20.5 15.5H22.2C23.4 15.5 24.2 16.3 24.2 17.5C24.2 18.7 23.4 19.5 22.2 19.5H20.5"
            stroke="#F4F8F5"
            strokeWidth="1.7"
          />
          <path d="M9.5 25.5H20.5" stroke="#AEE3C8" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    // 3. Rowan Espresso House — Architectural Lounge Arch & Pour-Over Carafe
    case "rowan-house":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#8C5E24" />
          <path
            d="M8 24.5V14.5C8 10.1 11.6 6.5 16 6.5C20.4 6.5 24 10.1 24 14.5V24.5"
            stroke="#F6E5C8"
            strokeWidth="1.4"
            strokeOpacity="0.45"
          />
          {/* Pour-over dripper + carafe */}
          <path d="M11 11H21L17.6 15.8H14.4L11 11Z" fill="#FAF2E4" />
          <path d="M14.2 16.8H17.8L20 23.2H12L14.2 16.8Z" fill="#E8C78A" />
          <circle cx="16" cy="8.5" r="1.1" fill="#FAF2E4" />
        </svg>
      );

    // 4. Hearth & Sage Bistro — Wood-Fired Hearth Flame + Twin Sage Leaves
    case "hearth-sage":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#4B5E38" />
          {/* Stone hearth arch */}
          <path
            d="M7.5 23.5V15.5C7.5 10.8 11.3 7 16 7C20.7 7 24.5 10.8 24.5 15.5V23.5H7.5Z"
            stroke="#EAEFDF"
            strokeWidth="1.5"
            fill="#3B4B2B"
          />
          {/* Flame / Sage Leaf Center */}
          <path
            d="M16 11.2C18.4 13.7 19.6 16.2 19.6 18.4C19.6 20.5 18 22 16 22C14 22 12.4 20.5 12.4 18.4C12.4 16.2 13.6 13.7 16 11.2Z"
            fill="#F4D396"
          />
          <path d="M16 14.8V21.5" stroke="#4B5E38" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    // 5. Bramble & Bowl Kitchen — Ceramic Harvest Bowl + Grain Spears
    case "bramble-bowl":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#B54928" />
          {/* Harvest Grain Tops */}
          <path
            d="M12.5 14.2L10.5 9.2M16 14.2V8.2M19.5 14.2L21.5 9.2"
            stroke="#FDE2C8"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* Modern Ceramic Bowl */}
          <path
            d="M7.5 15.5H24.5C24.5 20.4 20.8 23.6 16 23.6C11.2 23.6 7.5 20.4 7.5 15.5Z"
            fill="#FFF7F0"
          />
          <path d="M12.2 25H19.8" stroke="#FDE2C8" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    // 6. Linen & Loom Goods — Interlocking Woven Textile Warp & Weft
    case "linen-loom":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#5C4F42" />
          <rect x="7.5" y="7.5" width="17" height="17" rx="2.5" stroke="#F3EDE4" strokeWidth="1.3" strokeOpacity="0.45" />
          <path
            d="M11.5 9.5V22.5M16 9.5V22.5M20.5 9.5V22.5"
            stroke="#DFCBB2"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
          <path
            d="M9.5 12.2H22.5M9.5 16.5H22.5M9.5 20.5H22.5"
            stroke="#FAF6F0"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
      );

    // 7. Wren & Stitch Atelier — Tailored Geometric Wren Wing + Atelier Needle Stitch
    case "wren-stitch":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#2B4168" />
          {/* Precision Atelier Diamond Frame */}
          <path
            d="M16 6.2L25.8 16L16 25.8L6.2 16L16 6.2Z"
            stroke="#A8C0E8"
            strokeWidth="1.2"
            strokeDasharray="2.2 1.8"
          />
          {/* Minimalist Origami Wing / Chevron */}
          <path d="M10.5 18.2L16 11.2L21.5 18.2L16 15.8L10.5 18.2Z" fill="#F2F6FC" />
          <circle cx="16" cy="20.4" r="1.4" fill="#A8C0E8" />
        </svg>
      );

    // 8. Cairn Courier Co. — Stacked Cairn Parcel Stones + Express Speed Vector
    case "cairn-courier":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#C26718" />
          {/* Isometric Parcel Chevron Stack */}
          <path d="M16 7.5L23.5 11.8L16 16.1L8.5 11.8L16 7.5Z" fill="#FFF7EE" />
          <path d="M8.5 15.5L16 19.8L23.5 15.5" stroke="#FDE2C2" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.5 19.8L16 24.1L23.5 19.8" stroke="#F8C88F" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    // 9. Sterling & Vale Bank — Heritage Classical Columns & Gold Vault Pediment
    case "sterling-vale":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#1B3B5A" stroke="#D4AF6A" strokeWidth="1.1" />
          {/* Classical Pediment */}
          <path d="M7.5 13L16 7.5L24.5 13H7.5Z" fill="#D4AF6A" />
          {/* Pillars */}
          <path
            d="M10.2 14.6V22M16 14.6V22M21.8 14.6V22"
            stroke="#F2F5F8"
            strokeWidth="2.2"
            strokeLinecap="square"
          />
          {/* Plinth Base */}
          <path d="M7.5 23.8H24.5" stroke="#D4AF6A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    // 10. Hawthorne Properties Group — Deep Forest Green, Warm Stone & Muted Bronze Architectural Monolith
    case "hawthorne-properties":
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="7" fill="#263B35" stroke="#B08D57" strokeWidth="1.2" />
          {/* Center Tower (Warm Stone) */}
          <path d="M12 7.5H20V24.5H12V7.5Z" fill="#D5CBB9" />
          {/* Side Architectural Wings (Muted Sage & Muted Bronze) */}
          <path d="M7.5 13.5H12V24.5H7.5V13.5Z" fill="#A6A99B" />
          <path d="M20 11.5H24.5V24.5H20V11.5Z" fill="#B08D57" />
          {/* Windows & Architectural Plinth */}
          <path d="M14.2 10.5H17.8M14.2 14H17.8M14.2 17.5H17.8" stroke="#263B35" strokeWidth="1.4" strokeLinecap="square" />
          <path d="M6.5 24.5H25.5" stroke="#B08D57" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    default:
      return (
        <svg width={s} height={s} viewBox="0 0 32 32" fill="none" aria-hidden="true" className={className}>
          <rect x="2" y="2" width="28" height="28" rx="6" fill="#1C1714" />
          <circle cx="16" cy="16" r="6" fill="#C59A4B" />
        </svg>
      );
  }
}
