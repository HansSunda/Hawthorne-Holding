import type { SectorType } from "@/lib/types";

export interface BrandDirectoryItem {
  slug: string;
  brand_name: string;
  short_name: string;
  sector: SectorType;
  est_label: string;
  accent: string;
}

export interface BrandTheme {
  slug: string;
  bg: string;
  headerBg: string;
  surface: string;
  surfaceMuted: string;
  ink: string;
  muted: string;
  border: string;
  accent: string;
  accentSoft: string;
  floorA: string;
  floorB: string;
  wallDark: string;
  counterMain: string;
  storefrontTabLabel: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
}

export const SECTOR_GROUPS: Array<{ sector: SectorType; label: string }> = [
  { sector: "coffee", label: "COFFEE" },
  { sector: "restaurant", label: "RESTAURANT" },
  { sector: "clothing", label: "CLOTHING" },
  { sector: "logistics", label: "LOGISTICS" },
  { sector: "banking", label: "BANKING" },
  { sector: "real_estate", label: "REAL ESTATE" },
];

export const BRAND_DIRECTORY: BrandDirectoryItem[] = [
  {
    slug: "alder-roast",
    brand_name: "Alder & Roast Coffee Co.",
    short_name: "Alder & Roast",
    sector: "coffee",
    est_label: "EST. 2026",
    accent: "#B45F24",
  },
  {
    slug: "birch-steam",
    brand_name: "Birch & Steam Coffee",
    short_name: "Birch & Steam",
    sector: "coffee",
    est_label: "EST. 2026",
    accent: "#2B5B44",
  },
  {
    slug: "rowan-house",
    brand_name: "Rowan Espresso House",
    short_name: "Rowan House",
    sector: "coffee",
    est_label: "EST. 2026",
    accent: "#8C5E24",
  },
  {
    slug: "hearth-sage",
    brand_name: "Hearth & Sage Bistro",
    short_name: "Hearth & Sage",
    sector: "restaurant",
    est_label: "EST. 2026",
    accent: "#4B5E38",
  },
  {
    slug: "bramble-bowl",
    brand_name: "Bramble & Bowl Kitchen",
    short_name: "Bramble & Bowl",
    sector: "restaurant",
    est_label: "EST. 2026",
    accent: "#B54928",
  },
  {
    slug: "linen-loom",
    brand_name: "Linen & Loom Goods",
    short_name: "Linen & Loom",
    sector: "clothing",
    est_label: "EST. 2026",
    accent: "#5C4F42",
  },
  {
    slug: "wren-stitch",
    brand_name: "Wren & Stitch Atelier",
    short_name: "Wren & Stitch",
    sector: "clothing",
    est_label: "EST. 2026",
    accent: "#2B4168",
  },
  {
    slug: "cairn-courier",
    brand_name: "Cairn Courier Co.",
    short_name: "Cairn Courier",
    sector: "logistics",
    est_label: "EST. 2026",
    accent: "#C26718",
  },
  {
    slug: "sterling-vale",
    brand_name: "Sterling & Vale Bank",
    short_name: "Sterling & Vale",
    sector: "banking",
    est_label: "EST. 2026",
    accent: "#1B3B5A",
  },
  {
    slug: "hawthorne-properties",
    brand_name: "Hawthorne Properties Group",
    short_name: "Hawthorne Properties",
    sector: "real_estate",
    est_label: "EST. 2026",
    accent: "#9A7B4F",
  },
];

const DEFAULT_HOLDING_THEME: BrandTheme = {
  slug: "holding",
  bg: "#0B0D11",
  headerBg: "#101319",
  surface: "#141820",
  surfaceMuted: "#191F29",
  ink: "#F2ECE1",
  muted: "#9AA4B2",
  border: "#262D3B",
  accent: "#C8A252",
  accentSoft: "rgba(200,162,82,0.14)",
  floorA: "#161B24",
  floorB: "#11161F",
  wallDark: "#090B0F",
  counterMain: "#2B3242",
  storefrontTabLabel: "Storefront",
  eyebrow: "CONSOLIDATED MULTI-SECTOR HOLDING",
  headline: "Ten autonomous subsidiaries, reconciled on one group ledger.",
  subtitle: "Shared customer pools, inter-company logistics, real estate, and merchant banking.",
};

const BRAND_THEMES: Record<string, BrandTheme> = {
  "alder-roast": {
    slug: "alder-roast",
    bg: "#F7F4EE",
    headerBg: "#EFECE4",
    surface: "#FFFFFF",
    surfaceMuted: "#FFFDF9",
    ink: "#1C1714",
    muted: "#5C4B3E",
    border: "#E2DACD",
    accent: "#B45F24",
    accentSoft: "rgba(180,95,36,0.12)",
    floorA: "#EFE4D2",
    floorB: "#E7DAC6",
    wallDark: "#2D221B",
    counterMain: "#6E4A35",
    storefrontTabLabel: "Coffeehouse",
    eyebrow: "SPECIALTY COFFEEHOUSE & BAKERY",
    headline: "Roasted daily, poured to order — powered by a live autonomous storefront.",
    subtitle:
      "Every espresso pulled, pastry bagged, and FIFO milk lot tracked below reflects live Neon PostgreSQL records.",
  },
  "birch-steam": {
    slug: "birch-steam",
    bg: "#F2F6F4",
    headerBg: "#E6EFEA",
    surface: "#FFFFFF",
    surfaceMuted: "#F8FBFA",
    ink: "#131D18",
    muted: "#445D51",
    border: "#CFE0D7",
    accent: "#2B5B44",
    accentSoft: "rgba(43,91,68,0.12)",
    floorA: "#E7EFEA",
    floorB: "#DCE7E0",
    wallDark: "#1B3328",
    counterMain: "#3D5E4C",
    storefrontTabLabel: "Espresso Bar",
    eyebrow: "HIGH-THROUGHPUT COMMUTER BAR",
    headline: "Rapid morning pours built for transit speed and price elasticity.",
    subtitle:
      "Track commuter queue tolerance, promo-driven traffic swings, and sister-brand cannibalization in real time.",
  },
  "rowan-house": {
    slug: "rowan-house",
    bg: "#F8F3EA",
    headerBg: "#F0E7D8",
    surface: "#FFFFFF",
    surfaceMuted: "#FDFBF6",
    ink: "#1E1811",
    muted: "#63513E",
    border: "#E3D6C1",
    accent: "#8C5E24",
    accentSoft: "rgba(140,94,36,0.12)",
    floorA: "#F1E6D4",
    floorB: "#E8DBC5",
    wallDark: "#2E2316",
    counterMain: "#7A5830",
    storefrontTabLabel: "Lounge",
    eyebrow: "PREMIUM THIRD-PLACE ESPRESSO HOUSE",
    headline: "Unhurried tasting flights, ceramics, and afternoon dwell comfort.",
    subtitle:
      "Monitor high-margin artisan offerings, seat utilization, and afternoon loyalty stability.",
  },
  "hearth-sage": {
    slug: "hearth-sage",
    bg: "#F5F6EF",
    headerBg: "#EAECE0",
    surface: "#FFFFFF",
    surfaceMuted: "#FAFBF7",
    ink: "#1B1E16",
    muted: "#535C44",
    border: "#D8DEC9",
    accent: "#4B5E38",
    accentSoft: "rgba(75,94,56,0.12)",
    floorA: "#EAECDF",
    floorB: "#E0E4D2",
    wallDark: "#252E1E",
    counterMain: "#556343",
    storefrontTabLabel: "Bistro",
    eyebrow: "WOOD-FIRED SEASONAL BISTRO",
    headline: "Seasonal plated dining — balancing food cost, kitchen flow, and table service.",
    subtitle:
      "Inspect high-ticket lunch and dinner turns, prime protein FIFO spoilage, and operating leverage.",
  },
  "bramble-bowl": {
    slug: "bramble-bowl",
    bg: "#FAF3EE",
    headerBg: "#F2E5DC",
    surface: "#FFFFFF",
    surfaceMuted: "#FFF9F5",
    ink: "#221612",
    muted: "#6B4C40",
    border: "#E8D4C8",
    accent: "#B54928",
    accentSoft: "rgba(181,73,40,0.12)",
    floorA: "#F4E5DB",
    floorB: "#ECD9CC",
    wallDark: "#381F18",
    counterMain: "#8F432C",
    storefrontTabLabel: "Kitchen",
    eyebrow: "FAST-CASUAL GRAIN & DELIVERY KITCHEN",
    headline: "Built for urban delivery — connecting warm grain bowls to Cairn Courier.",
    subtitle:
      "Measure contribution margin after inter-company courier fees and how delivery SLA shapes repeat orders.",
  },
  "linen-loom": {
    slug: "linen-loom",
    bg: "#F6F5F2",
    headerBg: "#ECEAE4",
    surface: "#FFFFFF",
    surfaceMuted: "#FBFAF8",
    ink: "#1A1816",
    muted: "#5D564E",
    border: "#DFDBD2",
    accent: "#5C4F42",
    accentSoft: "rgba(92,79,66,0.12)",
    floorA: "#EFECE6",
    floorB: "#E6E2DA",
    wallDark: "#292521",
    counterMain: "#6E6153",
    storefrontTabLabel: "Boutique",
    eyebrow: "MINIMALIST EVERYDAY APPAREL",
    headline: "Natural-fiber wardrobe staples tracked across sizes S, M, L, and XL.",
    subtitle:
      "Follow size stockouts, markdown leverage, store payroll ratio, and size-mismatch returns.",
  },
  "wren-stitch": {
    slug: "wren-stitch",
    bg: "#F2F4F8",
    headerBg: "#E5E9F1",
    surface: "#FFFFFF",
    surfaceMuted: "#F8FAFC",
    ink: "#141822",
    muted: "#475166",
    border: "#D1D8E5",
    accent: "#2B4168",
    accentSoft: "rgba(43,65,104,0.12)",
    floorA: "#E7ECF4",
    floorB: "#DCE3EE",
    wallDark: "#192236",
    counterMain: "#364A70",
    storefrontTabLabel: "Atelier",
    eyebrow: "CONTEMPORARY CAPSULE APPAREL",
    headline: "Weekend capsule drops balancing 65%+ initial margin with return dynamics.",
    subtitle:
      "Track high-velocity drop spikes, fitting returns, and cannibalization against Linen & Loom Goods.",
  },
  "cairn-courier": {
    slug: "cairn-courier",
    bg: "#F7F4EC",
    headerBg: "#EFE8D8",
    surface: "#FFFFFF",
    surfaceMuted: "#FCF9F2",
    ink: "#1C1812",
    muted: "#63543E",
    border: "#E3D9C3",
    accent: "#C26718",
    accentSoft: "rgba(194,103,24,0.12)",
    floorA: "#EFE6D4",
    floorB: "#E6DAC2",
    wallDark: "#2D2417",
    counterMain: "#8F521B",
    storefrontTabLabel: "Dispatch Hub",
    eyebrow: "LAST-MILE COURIER & GROUP 3PL",
    headline: "Moving every group parcel & external 3PL dispatch on an audited SLA clock.",
    subtitle:
      "Watch fleet capacity absorb F&B lunch peaks and weekend drops—and see late parcels hit group CSAT.",
  },
  "sterling-vale": {
    slug: "sterling-vale",
    bg: "#F2F5F9",
    headerBg: "#E3EBF3",
    surface: "#FFFFFF",
    surfaceMuted: "#F8FAFD",
    ink: "#121B26",
    muted: "#43566B",
    border: "#CBD7E6",
    accent: "#1B3B5A",
    accentSoft: "rgba(27,59,90,0.12)",
    floorA: "#E6EEF6",
    floorB: "#DAE5F0",
    wallDark: "#13263B",
    counterMain: "#244769",
    storefrontTabLabel: "Banking Hall",
    eyebrow: "COMMERCIAL & MERCHANT BANKING",
    headline: "Powering group merchant acquiring while underwriting external SME credit.",
    subtitle:
      "Analyze NIM, LDR, 0% vs. 54.5% NPL divergence across Prime, Standard, and Subprime loan cohorts.",
  },
  "hawthorne-properties": {
    slug: "hawthorne-properties",
    bg: "#F5F2EC",
    headerBg: "#ECE7DD",
    surface: "#FFFFFF",
    surfaceMuted: "#FAF8F4",
    ink: "#1C1B19",
    muted: "#5A544B",
    border: "#DDD6C8",
    accent: "#9A7B4F",
    accentSoft: "rgba(154,123,79,0.12)",
    floorA: "#EDE8DE",
    floorB: "#E3DCCE",
    wallDark: "#24211D",
    counterMain: "#6E5A3E",
    storefrontTabLabel: "Portfolio",
    eyebrow: "COMMERCIAL, DEVELOPMENT & RESIDENTIAL REAL ESTATE",
    headline: "Institutional asset stewardship, active leasing, and disciplined urban development.",
    subtitle:
      "Monitor portfolio occupancy, Net Operating Income, CIP development budgets, and Sterling & Vale CRE facilities.",
  },
};

export function getBrandTheme(slug?: string | null): BrandTheme {
  if (!slug) return DEFAULT_HOLDING_THEME;
  return BRAND_THEMES[slug] ?? DEFAULT_HOLDING_THEME;
}

export function getBrandMeta(slug: string): BrandDirectoryItem | undefined {
  return BRAND_DIRECTORY.find((b) => b.slug === slug);
}
