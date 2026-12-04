import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

interface BusinessSeed {
  slug: string;
  brand_name: string;
  sector: "coffee" | "restaurant" | "clothing" | "logistics" | "banking";
  sub_sector: string;
  tagline: string;
  opening_cash: number;
  credit_limit: number;
  seed: number;
  theme_config: Record<string, string>;
  hourly_profile: Record<string, number | number[]>;
}

const BUSINESSES: BusinessSeed[] = [
  {
    slug: "alder-roast",
    brand_name: "Alder & Roast Coffee Co.",
    sector: "coffee",
    sub_sector: "Flagship Specialty Roastery",
    tagline: "Single-origin pour-overs, seasonal milk espresso & morning viennoiserie.",
    opening_cash: 45000,
    credit_limit: 25000,
    seed: 20260101,
    theme_config: { accent: "#B45F24", surface: "#FAF7F2", ink: "#1C1714" },
    hourly_profile: { open: 7, close: 19, peak_hours: [8, 9, 10, 14] },
  },
  {
    slug: "birch-steam",
    brand_name: "Birch & Steam Coffee",
    sector: "coffee",
    sub_sector: "Grab-and-Go Commuter",
    tagline: "High-throughput transit espresso bar built for fast morning commuters.",
    opening_cash: 32000,
    credit_limit: 20000,
    seed: 20260102,
    theme_config: { accent: "#2E473B", surface: "#F4F6F4", ink: "#161B18" },
    hourly_profile: { open: 6, close: 17, peak_hours: [7, 8, 9] },
  },
  {
    slug: "rowan-house",
    brand_name: "Rowan Espresso House",
    sector: "coffee",
    sub_sector: "Premium Third-Place Lounge",
    tagline: "Unhurried afternoon tasting flights, ceramics & quiet workspace tables.",
    opening_cash: 55000,
    credit_limit: 30000,
    seed: 20260103,
    theme_config: { accent: "#7C5A2B", surface: "#F8F3EB", ink: "#1E1812" },
    hourly_profile: { open: 8, close: 21, peak_hours: [13, 14, 15, 16, 17] },
  },
  {
    slug: "hearth-sage",
    brand_name: "Hearth & Sage Bistro",
    sector: "restaurant",
    sub_sector: "Seasonal Casual Dining",
    tagline: "Wood-fired seasonal plates, braised mains & curated cellar pairings.",
    opening_cash: 75000,
    credit_limit: 45000,
    seed: 20260104,
    theme_config: { accent: "#4E5B3C", surface: "#F7F5EE", ink: "#1C1B16" },
    hourly_profile: { open: 11, close: 22, peak_hours: [12, 13, 19, 20] },
  },
  {
    slug: "bramble-bowl",
    brand_name: "Bramble & Bowl Kitchen",
    sector: "restaurant",
    sub_sector: "Fast-Casual Grain & Hearth Delivery",
    tagline: "Charred harvest bowls & warm protein plates built for Cairn Courier dispatch.",
    opening_cash: 42000,
    credit_limit: 25000,
    seed: 20260105,
    theme_config: { accent: "#A84A2C", surface: "#FAF5F0", ink: "#211612" },
    hourly_profile: { open: 10, close: 21, peak_hours: [12, 13, 18, 19] },
  },
  {
    slug: "linen-loom",
    brand_name: "Linen & Loom Goods",
    sector: "clothing",
    sub_sector: "Minimalist Everyday Basics",
    tagline: "Breathable natural-fiber shirts, chore coats & tailored everyday staples.",
    opening_cash: 65000,
    credit_limit: 40000,
    seed: 20260106,
    theme_config: { accent: "#5C5146", surface: "#F9F8F5", ink: "#191715" },
    hourly_profile: { open: 9, close: 21, peak_hours: [11, 15, 19, 20] },
  },
  {
    slug: "wren-stitch",
    brand_name: "Wren & Stitch Atelier",
    sector: "clothing",
    sub_sector: "Contemporary Capsule Drops",
    tagline: "Limited-batch heavyweight outerwear, selvedge denim & structured knitwear.",
    opening_cash: 60000,
    credit_limit: 45000,
    seed: 20260107,
    theme_config: { accent: "#2D3648", surface: "#F5F6F8", ink: "#14171F" },
    hourly_profile: { open: 10, close: 22, peak_hours: [12, 18, 20, 21] },
  },
  {
    slug: "cairn-courier",
    brand_name: "Cairn Courier Co.",
    sector: "logistics",
    sub_sector: "Last-Mile Courier & Parcel",
    tagline: "Shared urban dispatch network serving Hawthorne subsidiaries and external 3PL accounts.",
    opening_cash: 50000,
    credit_limit: 35000,
    seed: 20260108,
    theme_config: { accent: "#C06C1F", surface: "#F7F4ED", ink: "#1C1813" },
    hourly_profile: { open: 7, close: 22, peak_hours: [8, 12, 13, 18, 19] },
  },
  {
    slug: "sterling-vale",
    brand_name: "Sterling & Vale Bank",
    sector: "banking",
    sub_sector: "Commercial & Merchant Bank",
    tagline: "Group merchant acquiring, treasury, working capital credit lines & external SME lending.",
    opening_cash: 250000,
    credit_limit: 0,
    seed: 20260109,
    theme_config: { accent: "#1F3A52", surface: "#F4F5F7", ink: "#121A22" },
    hourly_profile: { open: 8, close: 18, peak_hours: [10, 11, 14, 15] },
  },
];

interface ProductSeed {
  businessSlug: string;
  sku: string;
  name: string;
  category: string;
  base_price: number;
  unit_cost: number;
  recipe?: Array<{ ingredientCode: string; qty: number }>;
  variants?: Array<{ size: "S" | "M" | "L" | "XL"; color: string; qty: number }>;
}

const PRODUCTS: ProductSeed[] = [
  // Alder & Roast
  {
    businessSlug: "alder-roast",
    sku: "AR-ESP-01",
    name: "Single-Origin Espresso",
    category: "coffee",
    base_price: 4.5,
    unit_cost: 0.95,
    recipe: [{ ingredientCode: "AR-BEANS", qty: 0.02 }],
  },
  {
    businessSlug: "alder-roast",
    sku: "AR-LAT-02",
    name: "Oat Honey Cortado",
    category: "coffee",
    base_price: 5.75,
    unit_cost: 1.45,
    recipe: [
      { ingredientCode: "AR-BEANS", qty: 0.02 },
      { ingredientCode: "AR-OATMILK", qty: 0.18 },
    ],
  },
  {
    businessSlug: "alder-roast",
    sku: "AR-POU-03",
    name: "Ethiopia Washed Pour-Over",
    category: "coffee",
    base_price: 6.25,
    unit_cost: 1.55,
    recipe: [{ ingredientCode: "AR-BEANS", qty: 0.025 }],
  },
  {
    businessSlug: "alder-roast",
    sku: "AR-PAS-04",
    name: "Brown Butter Croissant",
    category: "pastry",
    base_price: 4.95,
    unit_cost: 1.65,
    recipe: [{ ingredientCode: "AR-PASTRY", qty: 1 }],
  },
  {
    businessSlug: "alder-roast",
    sku: "AR-PAS-05",
    name: "Cardamom Morning Bun",
    category: "pastry",
    base_price: 5.25,
    unit_cost: 1.7,
    recipe: [{ ingredientCode: "AR-PASTRY", qty: 1 }],
  },

  // Birch & Steam
  {
    businessSlug: "birch-steam",
    sku: "BS-AMR-01",
    name: "Commuter Drip Black",
    category: "coffee",
    base_price: 2.95,
    unit_cost: 0.55,
    recipe: [{ ingredientCode: "BS-BEANS", qty: 0.018 }],
  },
  {
    businessSlug: "birch-steam",
    sku: "BS-LAT-02",
    name: "Classic House Latte",
    category: "coffee",
    base_price: 3.95,
    unit_cost: 0.95,
    recipe: [
      { ingredientCode: "BS-BEANS", qty: 0.018 },
      { ingredientCode: "BS-MILK", qty: 0.22 },
    ],
  },
  {
    businessSlug: "birch-steam",
    sku: "BS-CLD-03",
    name: "Cold Brew Express",
    category: "coffee",
    base_price: 3.75,
    unit_cost: 0.85,
    recipe: [{ ingredientCode: "BS-BEANS", qty: 0.025 }],
  },
  {
    businessSlug: "birch-steam",
    sku: "BS-PAS-04",
    name: "Warm Cheddar Biscuit",
    category: "pastry",
    base_price: 3.5,
    unit_cost: 1.15,
    recipe: [{ ingredientCode: "BS-BAKE", qty: 1 }],
  },
  {
    businessSlug: "birch-steam",
    sku: "BS-PAS-05",
    name: "Cinnamon Brioche Knot",
    category: "pastry",
    base_price: 3.8,
    unit_cost: 1.2,
    recipe: [{ ingredientCode: "BS-BAKE", qty: 1 }],
  },

  // Rowan Espresso House
  {
    businessSlug: "rowan-house",
    sku: "RH-FLT-01",
    name: "Roaster Tasting Flight",
    category: "coffee",
    base_price: 8.5,
    unit_cost: 2.1,
    recipe: [{ ingredientCode: "RH-RESERVE", qty: 0.04 }],
  },
  {
    businessSlug: "rowan-house",
    sku: "RH-VEL-02",
    name: "Velvet Flat White",
    category: "coffee",
    base_price: 5.95,
    unit_cost: 1.4,
    recipe: [
      { ingredientCode: "RH-RESERVE", qty: 0.022 },
      { ingredientCode: "RH-CREAM", qty: 0.2 },
    ],
  },
  {
    businessSlug: "rowan-house",
    sku: "RH-MAT-03",
    name: "Uji Matcha Tonic",
    category: "tea",
    base_price: 6.5,
    unit_cost: 1.75,
    recipe: [{ ingredientCode: "RH-CREAM", qty: 0.15 }],
  },
  {
    businessSlug: "rowan-house",
    sku: "RH-TAR-04",
    name: "Dark Chocolate Hazelnut Tart",
    category: "pastry",
    base_price: 7.25,
    unit_cost: 2.25,
    recipe: [{ ingredientCode: "RH-PATISSERIE", qty: 1 }],
  },
  {
    businessSlug: "rowan-house",
    sku: "RH-TAR-05",
    name: "Lemon Olive Oil Cake Slice",
    category: "pastry",
    base_price: 6.75,
    unit_cost: 2.0,
    recipe: [{ ingredientCode: "RH-PATISSERIE", qty: 1 }],
  },

  // Hearth & Sage Bistro
  {
    businessSlug: "hearth-sage",
    sku: "HS-STK-01",
    name: "Herb-Crusted Bavette Plate",
    category: "main",
    base_price: 24.0,
    unit_cost: 8.4,
    recipe: [
      { ingredientCode: "HS-PROTEIN", qty: 0.28 },
      { ingredientCode: "HS-PRODUCE", qty: 0.22 },
    ],
  },
  {
    businessSlug: "hearth-sage",
    sku: "HS-PAS-02",
    name: "Wild Mushroom Tagliatelle",
    category: "main",
    base_price: 19.5,
    unit_cost: 5.8,
    recipe: [
      { ingredientCode: "HS-PANTRY", qty: 0.25 },
      { ingredientCode: "HS-PRODUCE", qty: 0.18 },
    ],
  },
  {
    businessSlug: "hearth-sage",
    sku: "HS-SLM-03",
    name: "Wood-Roasted Trout & Fennel",
    category: "main",
    base_price: 22.0,
    unit_cost: 7.6,
    recipe: [
      { ingredientCode: "HS-PROTEIN", qty: 0.24 },
      { ingredientCode: "HS-PRODUCE", qty: 0.2 },
    ],
  },
  {
    businessSlug: "hearth-sage",
    sku: "HS-STR-04",
    name: "Charred Sourdough & Cultured Butter",
    category: "starter",
    base_price: 9.0,
    unit_cost: 2.2,
    recipe: [{ ingredientCode: "HS-PANTRY", qty: 0.2 }],
  },
  {
    businessSlug: "hearth-sage",
    sku: "HS-DES-05",
    name: "Salted Caramel Pot de Creme",
    category: "dessert",
    base_price: 10.5,
    unit_cost: 2.8,
    recipe: [{ ingredientCode: "HS-PANTRY", qty: 0.15 }],
  },

  // Bramble & Bowl Kitchen
  {
    businessSlug: "bramble-bowl",
    sku: "BB-BWL-01",
    name: "Charred Chicken Farro Bowl",
    category: "bowl",
    base_price: 12.5,
    unit_cost: 4.1,
    recipe: [
      { ingredientCode: "BB-PROTEIN", qty: 0.18 },
      { ingredientCode: "BB-GRAINS", qty: 0.25 },
    ],
  },
  {
    businessSlug: "bramble-bowl",
    sku: "BB-BWL-02",
    name: "Miso Glazed Salmon Bowl",
    category: "bowl",
    base_price: 14.5,
    unit_cost: 5.1,
    recipe: [
      { ingredientCode: "BB-PROTEIN", qty: 0.2 },
      { ingredientCode: "BB-GRAINS", qty: 0.22 },
    ],
  },
  {
    businessSlug: "bramble-bowl",
    sku: "BB-BWL-03",
    name: "Crispy Halloumi Harvest Bowl",
    category: "bowl",
    base_price: 11.75,
    unit_cost: 3.6,
    recipe: [
      { ingredientCode: "BB-GRAINS", qty: 0.24 },
      { ingredientCode: "BB-GREENS", qty: 0.2 },
    ],
  },
  {
    businessSlug: "bramble-bowl",
    sku: "BB-SID-04",
    name: "Roasted Sweet Potato Wedges",
    category: "side",
    base_price: 5.5,
    unit_cost: 1.5,
    recipe: [{ ingredientCode: "BB-GREENS", qty: 0.18 }],
  },
  {
    businessSlug: "bramble-bowl",
    sku: "BB-DRK-05",
    name: "Sparkling Yuzu Ginger Cooler",
    category: "beverage",
    base_price: 4.25,
    unit_cost: 1.1,
    recipe: [{ ingredientCode: "BB-GREENS", qty: 0.08 }],
  },

  // Linen & Loom Goods
  {
    businessSlug: "linen-loom",
    sku: "LL-SHRT-01",
    name: "Washed Flax Linen Shirt",
    category: "tops",
    base_price: 68.0,
    unit_cost: 24.0,
    variants: [
      { size: "S", color: "Oatmeal", qty: 24 },
      { size: "M", color: "Oatmeal", qty: 36 },
      { size: "L", color: "Oatmeal", qty: 30 },
      { size: "XL", color: "Oatmeal", qty: 18 },
    ],
  },
  {
    businessSlug: "linen-loom",
    sku: "LL-TEE-02",
    name: "Heavyweight Organic Cotton Tee",
    category: "tops",
    base_price: 34.0,
    unit_cost: 10.5,
    variants: [
      { size: "S", color: "Chalk", qty: 30 },
      { size: "M", color: "Chalk", qty: 45 },
      { size: "L", color: "Chalk", qty: 40 },
      { size: "XL", color: "Chalk", qty: 22 },
    ],
  },
  {
    businessSlug: "linen-loom",
    sku: "LL-CHNO-03",
    name: "Relaxed Twill Everyday Trouser",
    category: "bottoms",
    base_price: 78.0,
    unit_cost: 27.5,
    variants: [
      { size: "S", color: "Olive Stone", qty: 18 },
      { size: "M", color: "Olive Stone", qty: 28 },
      { size: "L", color: "Olive Stone", qty: 26 },
      { size: "XL", color: "Olive Stone", qty: 14 },
    ],
  },
  {
    businessSlug: "linen-loom",
    sku: "LL-KNIT-04",
    name: "Merino Rib Crewneck",
    category: "knitwear",
    base_price: 92.0,
    unit_cost: 33.0,
    variants: [
      { size: "S", color: "Espresso", qty: 16 },
      { size: "M", color: "Espresso", qty: 24 },
      { size: "L", color: "Espresso", qty: 22 },
      { size: "XL", color: "Espresso", qty: 12 },
    ],
  },
  {
    businessSlug: "linen-loom",
    sku: "LL-CHOR-05",
    name: "Brushed Canvas Chore Jacket",
    category: "outerwear",
    base_price: 118.0,
    unit_cost: 42.0,
    variants: [
      { size: "S", color: "Tobacco", qty: 12 },
      { size: "M", color: "Tobacco", qty: 20 },
      { size: "L", color: "Tobacco", qty: 18 },
      { size: "XL", color: "Tobacco", qty: 10 },
    ],
  },

  // Wren & Stitch Atelier
  {
    businessSlug: "wren-stitch",
    sku: "WS-JKT-01",
    name: "Capsule Waxed Field Parka",
    category: "outerwear",
    base_price: 165.0,
    unit_cost: 54.0,
    variants: [
      { size: "S", color: "Slate Navy", qty: 12 },
      { size: "M", color: "Slate Navy", qty: 18 },
      { size: "L", color: "Slate Navy", qty: 18 },
      { size: "XL", color: "Slate Navy", qty: 10 },
    ],
  },
  {
    businessSlug: "wren-stitch",
    sku: "WS-DNM-02",
    name: "14oz Selvedge Carpenter Jean",
    category: "bottoms",
    base_price: 128.0,
    unit_cost: 41.0,
    variants: [
      { size: "S", color: "Raw Indigo", qty: 14 },
      { size: "M", color: "Raw Indigo", qty: 24 },
      { size: "L", color: "Raw Indigo", qty: 22 },
      { size: "XL", color: "Raw Indigo", qty: 12 },
    ],
  },
  {
    businessSlug: "wren-stitch",
    sku: "WS-HDY-03",
    name: "Loopback Fleece Drop Hoodie",
    category: "tops",
    base_price: 96.0,
    unit_cost: 30.0,
    variants: [
      { size: "S", color: "Ash Charcoal", qty: 20 },
      { size: "M", color: "Ash Charcoal", qty: 30 },
      { size: "L", color: "Ash Charcoal", qty: 28 },
      { size: "XL", color: "Ash Charcoal", qty: 16 },
    ],
  },
  {
    businessSlug: "wren-stitch",
    sku: "WS-OVR-04",
    name: "Wool Plaid Studio Overshirt",
    category: "tops",
    base_price: 112.0,
    unit_cost: 36.5,
    variants: [
      { size: "S", color: "Cedar Check", qty: 14 },
      { size: "M", color: "Cedar Check", qty: 22 },
      { size: "L", color: "Cedar Check", qty: 20 },
      { size: "XL", color: "Cedar Check", qty: 10 },
    ],
  },
  {
    businessSlug: "wren-stitch",
    sku: "WS-KNT-05",
    name: "Fisherman Waffle Cardigan",
    category: "knitwear",
    base_price: 138.0,
    unit_cost: 45.0,
    variants: [
      { size: "S", color: "Bone", qty: 10 },
      { size: "M", color: "Bone", qty: 16 },
      { size: "L", color: "Bone", qty: 16 },
      { size: "XL", color: "Bone", qty: 8 },
    ],
  },
];

interface IngredientSeed {
  businessSlug: string;
  code: string;
  name: string;
  unit: string;
  unit_cost: number;
  shelf_life_days: number;
  reorder_point: number;
  par_level: number;
  initial_qty: number;
}

const INGREDIENTS: IngredientSeed[] = [
  { businessSlug: "alder-roast", code: "AR-BEANS", name: "Single-Origin Arabica Beans", unit: "kg", unit_cost: 19.0, shelf_life_days: 30, reorder_point: 12, par_level: 35, initial_qty: 30 },
  { businessSlug: "alder-roast", code: "AR-OATMILK", name: "Barista Oat Milk", unit: "L", unit_cost: 3.2, shelf_life_days: 7, reorder_point: 35, par_level: 90, initial_qty: 80 },
  { businessSlug: "alder-roast", code: "AR-PASTRY", name: "Morning Artisan Pastry Batch", unit: "pcs", unit_cost: 1.65, shelf_life_days: 1, reorder_point: 40, par_level: 100, initial_qty: 85 },

  { businessSlug: "birch-steam", code: "BS-BEANS", name: "Commuter Espresso Blend", unit: "kg", unit_cost: 13.5, shelf_life_days: 30, reorder_point: 20, par_level: 55, initial_qty: 50 },
  { businessSlug: "birch-steam", code: "BS-MILK", name: "Whole & Skim Milk", unit: "L", unit_cost: 1.9, shelf_life_days: 5, reorder_point: 55, par_level: 140, initial_qty: 120 },
  { businessSlug: "birch-steam", code: "BS-BAKE", name: "Commuter Grab Pastry", unit: "pcs", unit_cost: 1.15, shelf_life_days: 2, reorder_point: 50, par_level: 120, initial_qty: 110 },

  { businessSlug: "rowan-house", code: "RH-RESERVE", name: "Micro-Lot Reserve Beans", unit: "kg", unit_cost: 28.0, shelf_life_days: 25, reorder_point: 8, par_level: 25, initial_qty: 22 },
  { businessSlug: "rowan-house", code: "RH-CREAM", name: "Organic Milk & Ceremonial Matcha Mix", unit: "L", unit_cost: 4.1, shelf_life_days: 6, reorder_point: 25, par_level: 65, initial_qty: 55 },
  { businessSlug: "rowan-house", code: "RH-PATISSERIE", name: "Boutique Patisserie Cuts", unit: "pcs", unit_cost: 2.1, shelf_life_days: 2, reorder_point: 24, par_level: 60, initial_qty: 50 },

  { businessSlug: "hearth-sage", code: "HS-PROTEIN", name: "Prime Cuts & Sustainable Trout", unit: "kg", unit_cost: 24.0, shelf_life_days: 3, reorder_point: 22, par_level: 60, initial_qty: 52 },
  { businessSlug: "hearth-sage", code: "HS-PRODUCE", name: "Seasonal Farm Produce", unit: "kg", unit_cost: 6.5, shelf_life_days: 3, reorder_point: 25, par_level: 70, initial_qty: 60 },
  { businessSlug: "hearth-sage", code: "HS-PANTRY", name: "Artisan Pasta, Flour & Dairy", unit: "kg", unit_cost: 5.2, shelf_life_days: 14, reorder_point: 30, par_level: 85, initial_qty: 75 },

  { businessSlug: "bramble-bowl", code: "BB-PROTEIN", name: "Marinated Poultry & Salmon", unit: "kg", unit_cost: 16.5, shelf_life_days: 3, reorder_point: 28, par_level: 75, initial_qty: 65 },
  { businessSlug: "bramble-bowl", code: "BB-GRAINS", name: "Farro, Quinoa & Heritage Rice", unit: "kg", unit_cost: 3.4, shelf_life_days: 30, reorder_point: 35, par_level: 100, initial_qty: 90 },
  { businessSlug: "bramble-bowl", code: "BB-GREENS", name: "Harvest Greens & Sweet Roots", unit: "kg", unit_cost: 4.8, shelf_life_days: 3, reorder_point: 30, par_level: 80, initial_qty: 70 },
];

function deterministicRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query("BEGIN");

    // 1. Global simulation clock
    await client.query(`
      INSERT INTO sim_global_clock (id, current_sim_day, sim_date, is_running, active_tick_lock)
      VALUES (1, 0, '2026-01-01', false, false)
      ON CONFLICT (id) DO NOTHING;
    `);

    // 2. All 9 subsidiaries
    const slugToId = new Map<string, number>();
    for (const biz of BUSINESSES) {
      const res = await client.query<{ id: number }>(
        `
        INSERT INTO businesses (
          slug, brand_name, sector, sub_sector, tagline,
          theme_config, hourly_profile, status, current_sim_day,
          opening_cash, cash_balance, credit_limit, seed
        )
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, 'active', 0, $8, $8, $9, $10)
        ON CONFLICT (slug) DO UPDATE SET
          brand_name = EXCLUDED.brand_name,
          sector = EXCLUDED.sector,
          sub_sector = EXCLUDED.sub_sector,
          tagline = EXCLUDED.tagline,
          theme_config = EXCLUDED.theme_config,
          hourly_profile = EXCLUDED.hourly_profile
        RETURNING id;
        `,
        [
          biz.slug,
          biz.brand_name,
          biz.sector,
          biz.sub_sector,
          biz.tagline,
          JSON.stringify(biz.theme_config),
          JSON.stringify(biz.hourly_profile),
          biz.opening_cash,
          biz.credit_limit,
          biz.seed,
        ]
      );
      slugToId.set(biz.slug, res.rows[0].id);
    }

    // 3. F&B ingredients + Day 0 FIFO lots
    const ingredientCodeToId = new Map<string, number>();
    for (const ing of INGREDIENTS) {
      const bizId = slugToId.get(ing.businessSlug)!;
      const ingRes = await client.query<{ id: number }>(
        `
        INSERT INTO ingredients (
          business_id, code, name, unit, unit_cost,
          shelf_life_days, reorder_point, par_level
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        ON CONFLICT (code) DO UPDATE SET
          unit_cost = EXCLUDED.unit_cost,
          par_level = EXCLUDED.par_level
        RETURNING id;
        `,
        [
          bizId,
          ing.code,
          ing.name,
          ing.unit,
          ing.unit_cost,
          ing.shelf_life_days,
          ing.reorder_point,
          ing.par_level,
        ]
      );
      const ingId = ingRes.rows[0].id;
      ingredientCodeToId.set(ing.code, ingId);

      await client.query(
        `
        INSERT INTO inventory_lots (
          business_id, ingredient_id, lot_code, received_day,
          expires_day, qty_received, qty_remaining, unit_cost, spoiled_qty
        )
        VALUES ($1, $2, $3, 0, $4, $5, $5, $6, 0)
        ON CONFLICT (lot_code) DO NOTHING;
        `,
        [
          bizId,
          ingId,
          `${ing.code}-LOT-000`,
          ing.shelf_life_days,
          ing.initial_qty,
          ing.unit_cost,
        ]
      );
    }

    // 4. Products, recipes & clothing variants
    for (const prod of PRODUCTS) {
      const bizId = slugToId.get(prod.businessSlug)!;
      const prodRes = await client.query<{ id: number }>(
        `
        INSERT INTO products (business_id, sku, name, category, base_price, unit_cost)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (sku) DO UPDATE SET
          name = EXCLUDED.name,
          category = EXCLUDED.category,
          base_price = EXCLUDED.base_price,
          unit_cost = EXCLUDED.unit_cost
        RETURNING id;
        `,
        [
          bizId,
          prod.sku,
          prod.name,
          prod.category,
          prod.base_price,
          prod.unit_cost,
        ]
      );
      const productId = prodRes.rows[0].id;

      if (prod.recipe) {
        for (const rec of prod.recipe) {
          const ingId = ingredientCodeToId.get(rec.ingredientCode)!;
          await client.query(
            `
            INSERT INTO product_recipes (product_id, ingredient_id, qty_per_unit)
            VALUES ($1, $2, $3)
            ON CONFLICT (product_id, ingredient_id) DO UPDATE SET
              qty_per_unit = EXCLUDED.qty_per_unit;
            `,
            [productId, ingId, rec.qty]
          );
        }
      }

      if (prod.variants) {
        for (const v of prod.variants) {
          const vSku = `${prod.sku}-${v.size}`;
          const varRes = await client.query<{ id: number }>(
            `
            INSERT INTO product_variants (product_id, variant_sku, size_label, color_name)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (variant_sku) DO UPDATE SET
              color_name = EXCLUDED.color_name
            RETURNING id;
            `,
            [productId, vSku, v.size, v.color]
          );
          await client.query(
            `
            INSERT INTO variant_inventory (variant_id, business_id, qty_on_hand, last_restock_day, days_on_hand)
            VALUES ($1, $2, $3, 0, 0)
            ON CONFLICT (variant_id) DO NOTHING;
            `,
            [varRes.rows[0].id, bizId, v.qty]
          );
        }
      }
    }

    // 5. Cairn Courier Co. baseline fleet capacity (Day 0)
    const cairnId = slugToId.get("cairn-courier")!;
    await client.query(
      `
      INSERT INTO fleet_daily_capacity (
        business_id, sim_day, active_drivers, max_deliveries_per_day, total_dispatched, on_time_rate_pct
      )
      VALUES ($1, 0, 12, 180, 0, 100.00)
      ON CONFLICT (business_id, sim_day) DO NOTHING;
      `,
      [cairnId]
    );

    // 6. Sterling & Vale Bank: internal subsidiary accounts + external retail/SME deposits & SME loans
    const bankId = slugToId.get("sterling-vale")!;

    for (const biz of BUSINESSES) {
      if (biz.slug === "sterling-vale") continue;
      const ownerId = slugToId.get(biz.slug)!;
      await client.query(
        `
        INSERT INTO bank_accounts (
          bank_business_id, account_code, account_scope, owner_business_id,
          owner_name, balance, interest_rate_apy, status
        )
        VALUES ($1, $2, 'internal_subsidiary', $3, $4, $5, 0.0000, 'active')
        ON CONFLICT (account_code) DO NOTHING;
        `,
        [
          bankId,
          `SV-INT-${biz.slug.toUpperCase()}`,
          ownerId,
          biz.brand_name,
          biz.opening_cash,
        ]
      );
    }

    const externalDeposits = [
      { code: "SV-EXT-DEP-01", scope: "external_sme", name: "Northbridge Timber Supply LLC", balance: 380000, apy: 0.028 },
      { code: "SV-EXT-DEP-02", scope: "external_sme", name: "Cedarhill Packaging Co.", balance: 260000, apy: 0.028 },
      { code: "SV-EXT-DEP-03", scope: "external_sme", name: "Harborview Dairy Cooperative", balance: 510000, apy: 0.030 },
      { code: "SV-EXT-DEP-04", scope: "external_sme", name: "Loomcraft Textile Mill", balance: 430000, apy: 0.029 },
      { code: "SV-EXT-DEP-05", scope: "external_retail", name: "Household Premier Savings Pool A", balance: 420000, apy: 0.024 },
      { code: "SV-EXT-DEP-06", scope: "external_retail", name: "Household Premier Savings Pool B", balance: 340000, apy: 0.024 },
      { code: "SV-EXT-DEP-07", scope: "external_sme", name: "Pacific Grain Merchants", balance: 310000, apy: 0.027 },
      { code: "SV-EXT-DEP-08", scope: "external_retail", name: "Private Wealth Term Account I", balance: 540000, apy: 0.034 },
      { code: "SV-EXT-DEP-09", scope: "external_sme", name: "Beacon Cold Chain Services", balance: 240000, apy: 0.026 },
      { code: "SV-EXT-DEP-10", scope: "external_retail", name: "Mass Retail Checking Pool", balance: 470000, apy: 0.015 },
      { code: "SV-EXT-DEP-11", scope: "external_sme", name: "Alderbrook Ceramic Studio", balance: 150000, apy: 0.025 },
      { code: "SV-EXT-DEP-12", scope: "external_sme", name: "Cascade Green Roasters Supply", balance: 270000, apy: 0.027 },
    ];

    for (const dep of externalDeposits) {
      await client.query(
        `
        INSERT INTO bank_accounts (
          bank_business_id, account_code, account_scope, owner_business_id,
          owner_name, balance, interest_rate_apy, status
        )
        VALUES ($1, $2, $3, NULL, $4, $5, $6, 'active')
        ON CONFLICT (account_code) DO NOTHING;
        `,
        [bankId, dep.code, dep.scope, dep.name, dep.balance, dep.apy]
      );
    }

    const externalLoans: Array<{
      code: string;
      name: string;
      industry: string;
      tier: "Prime" | "Standard" | "Subprime";
      score: number;
      principal: number;
      ebitda: number;
      dscr: number;
      ltv: number;
      apy: number;
      originatedDay: number;
      dpd: number;
      status: "active" | "delinquent_30";
      allowancePct: number;
    }> = [
      { code: "SV-LN-01", name: "Harborview Dairy Fleet Expansion", industry: "Agri-Food", tier: "Prime", score: 758, principal: 340000, ebitda: 185000, dscr: 2.15, ltv: 58, apy: 0.072, originatedDay: -60, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-02", name: "Northbridge Timber Equipment Line", industry: "Forestry", tier: "Prime", score: 742, principal: 310000, ebitda: 162000, dscr: 1.98, ltv: 60, apy: 0.075, originatedDay: -52, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-03", name: "Loomcraft Dye House Upgrade", industry: "Textiles", tier: "Prime", score: 735, principal: 290000, ebitda: 148000, dscr: 1.88, ltv: 62, apy: 0.074, originatedDay: -45, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-04", name: "Pacific Grain Silo Working Cap", industry: "Logistics", tier: "Prime", score: 749, principal: 260000, ebitda: 140000, dscr: 1.92, ltv: 61, apy: 0.073, originatedDay: -38, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-05", name: "Willamette Precision Millworks", industry: "Manufacturing", tier: "Prime", score: 726, principal: 240000, ebitda: 128000, dscr: 1.76, ltv: 64, apy: 0.076, originatedDay: -30, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-06", name: "Astoria Maritime Cold Storage", industry: "Cold Chain", tier: "Prime", score: 731, principal: 250000, ebitda: 132000, dscr: 1.81, ltv: 63, apy: 0.078, originatedDay: -22, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-07", name: "Columbia Solar Rooftop REIT", industry: "Commercial RE", tier: "Prime", score: 722, principal: 250000, ebitda: 130000, dscr: 1.72, ltv: 65, apy: 0.079, originatedDay: -14, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-08", name: "Bellingham Medical Labs", industry: "Healthcare", tier: "Prime", score: 764, principal: 180000, ebitda: 110000, dscr: 2.25, ltv: 55, apy: 0.074, originatedDay: -7, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-09", name: "Cedarhill Corrugated Press", industry: "Packaging", tier: "Standard", score: 678, principal: 225000, ebitda: 94000, dscr: 1.48, ltv: 70, apy: 0.105, originatedDay: -50, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-10", name: "Beacon Cold Chain Van Lease", industry: "Logistics", tier: "Standard", score: 669, principal: 205000, ebitda: 86000, dscr: 1.42, ltv: 72, apy: 0.108, originatedDay: -42, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-11", name: "Cascade Roaster Drum Retrofit", industry: "Coffee Roastery", tier: "Standard", score: 684, principal: 190000, ebitda: 82000, dscr: 1.52, ltv: 69, apy: 0.104, originatedDay: -34, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-12", name: "Alderbrook Kiln Expansion", industry: "Ceramics", tier: "Standard", score: 662, principal: 180000, ebitda: 76000, dscr: 1.38, ltv: 74, apy: 0.111, originatedDay: -24, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-13", name: "Fremont Craft Linen Dyeing", industry: "Apparel", tier: "Standard", score: 658, principal: 165000, ebitda: 72000, dscr: 1.35, ltv: 73, apy: 0.112, originatedDay: -15, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-14", name: "Burnside Regional Bakeries", industry: "Hospitality", tier: "Standard", score: 654, principal: 155000, ebitda: 68000, dscr: 1.33, ltv: 75, apy: 0.114, originatedDay: -6, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-15", name: "Eastside Bakery Seasonal Line", industry: "Foodservice", tier: "Subprime", score: 612, principal: 125000, ebitda: 48000, dscr: 1.24, ltv: 79, apy: 0.154, originatedDay: -20, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-16", name: "Metro Streetwear Pop-Up Bridge", industry: "Retail", tier: "Subprime", score: 604, principal: 115000, ebitda: 45000, dscr: 1.21, ltv: 80, apy: 0.159, originatedDay: -20, dpd: 0, status: "active", allowancePct: 0.005 },
      { code: "SV-LN-17", name: "Dockside Seafood Cold Storage", industry: "Foodservice", tier: "Subprime", score: 596, principal: 105000, ebitda: 41000, dscr: 1.18, ltv: 81, apy: 0.164, originatedDay: -54, dpd: 42, status: "delinquent_30", allowancePct: 0.08 },
      { code: "SV-LN-18", name: "Oakridge Independent Press", industry: "Publishing", tier: "Subprime", score: 590, principal: 95000, ebitda: 38000, dscr: 1.16, ltv: 82, apy: 0.168, originatedDay: -102, dpd: 86, status: "delinquent_30", allowancePct: 0.08 },
    ];

    for (let i = 0; i < externalLoans.length; i++) {
      const ln = externalLoans[i];
      const allowance = Number((ln.principal * ln.allowancePct).toFixed(4));
      const insLoan = await client.query<{ id: string }>(
        `
        INSERT INTO bank_loans (
          bank_business_id, loan_code, loan_scope, borrower_business_id,
          borrower_name, risk_tier, principal, outstanding_balance,
          interest_rate_apy, originated_day, days_past_due, status,
          allowance_balance, collateral_ltv_pct
        )
        VALUES ($1, $2, 'external_sme', NULL, $3, $4, $5, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (loan_code) DO UPDATE SET
          outstanding_balance = EXCLUDED.outstanding_balance
        RETURNING id::text;
        `,
        [
          bankId,
          ln.code,
          ln.name,
          ln.tier,
          ln.principal,
          ln.apy,
          ln.originatedDay,
          ln.dpd,
          ln.status,
          allowance,
          ln.ltv,
        ]
      );

      const loanId = Number(insLoan.rows[0].id);
      const origFee = Number((ln.principal * 0.0125).toFixed(4));
      await client.query(
        `
        INSERT INTO bank_loan_applications (
          bank_business_id, application_code, sim_day, applicant_scope,
          borrower_business_id, applicant_name, sector_industry, risk_tier,
          credit_score, requested_amount, annual_ebitda, dscr,
          collateral_ltv_pct, proposed_apy, decision, rejection_reason,
          disbursed_loan_id, origination_fee
        )
        VALUES (
          $1, $2, $3, 'external_sme', NULL, $4, $5, $6,
          $7, $8, $9, $10, $11, $12, 'approved', NULL, $13, $14
        )
        ON CONFLICT (application_code) DO NOTHING;
        `,
        [
          bankId,
          `SV-APP-${String(i + 1).padStart(4, "0")}`,
          ln.originatedDay,
          ln.name,
          ln.industry,
          ln.tier,
          ln.score,
          ln.principal,
          ln.ebitda,
          ln.dscr,
          ln.ltv,
          ln.apy,
          loanId,
          origFee,
        ]
      );
    }

    const rejectedBaselineApps = [
      { code: "SV-APP-REJ-01", day: -35, name: "Harborview Express Cafe", industry: "Hospitality", tier: "Subprime" as const, score: 562, amt: 85000, ebitda: 24000, dscr: 0.96, ltv: 84, apy: 0.175, reason: "credit_score_cutoff" },
      { code: "SV-APP-REJ-02", day: -28, name: "Klamath Salvage Freight", industry: "Logistics", tier: "Subprime" as const, score: 602, amt: 140000, ebitda: 36000, dscr: 1.04, ltv: 82, apy: 0.168, reason: "low_dscr" },
      { code: "SV-APP-REJ-03", day: -21, name: "Rainier Boutique Builders", industry: "Construction", tier: "Standard" as const, score: 645, amt: 210000, ebitda: 68000, dscr: 1.28, ltv: 92, apy: 0.118, reason: "high_ltv" },
      { code: "SV-APP-REJ-04", day: -14, name: "Bayside Vinyl Mastering", industry: "Media", tier: "Subprime" as const, score: 574, amt: 65000, ebitda: 19000, dscr: 0.99, ltv: 80, apy: 0.172, reason: "credit_score_cutoff" },
      { code: "SV-APP-REJ-05", day: -8, name: "Glacier Ice Cream Fleet", industry: "Foodservice", tier: "Standard" as const, score: 652, amt: 130000, ebitda: 34000, dscr: 1.08, ltv: 77, apy: 0.114, reason: "low_dscr" },
      { code: "SV-APP-REJ-06", day: -3, name: "Monarch Event Staging", industry: "Events", tier: "Subprime" as const, score: 598, amt: 110000, ebitda: 35000, dscr: 1.19, ltv: 90, apy: 0.165, reason: "high_ltv" },
    ];

    for (const rj of rejectedBaselineApps) {
      await client.query(
        `
        INSERT INTO bank_loan_applications (
          bank_business_id, application_code, sim_day, applicant_scope,
          borrower_business_id, applicant_name, sector_industry, risk_tier,
          credit_score, requested_amount, annual_ebitda, dscr,
          collateral_ltv_pct, proposed_apy, decision, rejection_reason,
          disbursed_loan_id, origination_fee
        )
        VALUES (
          $1, $2, $3, 'external_sme', NULL, $4, $5, $6,
          $7, $8, $9, $10, $11, $12, 'rejected', $13, NULL, 0
        )
        ON CONFLICT (application_code) DO NOTHING;
        `,
        [
          bankId,
          rj.code,
          rj.day,
          rj.name,
          rj.industry,
          rj.tier,
          rj.score,
          rj.amt,
          rj.ebitda,
          rj.dscr,
          rj.ltv,
          rj.apy,
          rj.reason,
        ]
      );
    }

    // Bank Day 0 baseline ratio snapshot
    await client.query(
      `
      INSERT INTO bank_daily_ratios (
        bank_business_id, sim_day, total_deposits, total_loans,
        npl_balance, nim_pct, ldr_pct, npl_ratio_pct, fee_income_share_pct
      )
      SELECT
        $1,
        0,
        COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0),
        COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1), 0),
        0,
        5.650,
        ROUND(
          COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1), 0)
          / NULLIF(COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0), 0) * 100.0,
          2
        ),
        0.000,
        0.00
      ON CONFLICT (bank_business_id, sim_day) DO NOTHING;
      `,
      [bankId]
    );

    // 7. Shared Customer Pool (300 deterministic customers + affinities)
    const rand = deterministicRand(20260501);
    const segments = [
      "commuter",
      "craft_enthusiast",
      "premium_lounge",
      "family_diner",
      "style_minimalist",
      "drop_collector",
      "sme_owner",
    ] as const;
    const sizes = ["S", "M", "L", "XL"] as const;
    const creditTiers = ["Prime", "Standard", "Subprime"] as const;
    const firstNames = [
      "Clara", "Julian", "Maren", "Theo", "Nadia", "Oliver", "Sienna", "Arthur",
      "Elena", "Marcus", "Hannah", "Lucas", "Audrey", "felix", "Camille", "Owen",
    ];
    const lastNames = [
      "Bennett", "Mercer", "Hale", "Vance", "Lowe", "Kerr", "Sutton", "Brooks",
      "Hayes", "Fletcher", "Cross", "Grant", "Porter", "Shaw", "Reed", "Ward",
    ];

    const commercialSlugs = [
      "alder-roast",
      "birch-steam",
      "rowan-house",
      "hearth-sage",
      "bramble-bowl",
      "linen-loom",
      "wren-stitch",
    ];

    for (let i = 1; i <= 300; i++) {
      const code = `HC-CUST-${String(i).padStart(4, "0")}`;
      const fName = firstNames[i % firstNames.length];
      const lName = lastNames[Math.floor(rand() * lastNames.length)];
      const fullName = `${fName.charAt(0).toUpperCase()}${fName.slice(1)} ${lName}`;
      const seg = segments[i % segments.length];
      const priceSens = Number((0.2 + rand() * 0.7).toFixed(4));
      const waitTol = Math.floor(4 + rand() * 14);
      const delivPref = Number((0.15 + rand() * 0.75).toFixed(4));
      const sizePref = sizes[Math.floor(rand() * sizes.length)];
      const tierRoll = rand();
      const creditTier =
        tierRoll < 0.45 ? creditTiers[0] : tierRoll < 0.8 ? creditTiers[1] : creditTiers[2];

      const custRes = await client.query<{ id: string }>(
        `
        INSERT INTO market_customers (
          customer_code, full_name, customer_segment,
          price_sensitivity, wait_tolerance_min, delivery_preference,
          apparel_size_pref, credit_score_tier, acquired_day
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0)
        ON CONFLICT (customer_code) DO UPDATE SET
          full_name = EXCLUDED.full_name
        RETURNING id;
        `,
        [
          code,
          fullName,
          seg,
          priceSens,
          waitTol,
          delivPref,
          sizePref,
          creditTier,
        ]
      );
      const customerId = Number(custRes.rows[0].id);

      for (const slug of commercialSlugs) {
        const bizId = slugToId.get(slug)!;
        const baseAffinity = Number((0.3 + rand() * 0.55).toFixed(4));
        await client.query(
          `
          INSERT INTO customer_brand_affinity (
            customer_id, business_id, affinity_score, satisfaction_ema, total_orders, last_visit_day, churn_risk
          )
          VALUES ($1, $2, $3, 4.2500, 0, NULL, 0.1400)
          ON CONFLICT (customer_id, business_id) DO NOTHING;
          `,
          [customerId, bizId, baseAffinity]
        );
      }
    }

    await client.query("COMMIT");
    console.log("Seed completed: 9 subsidiaries, products/variants/ingredients, Sterling Bank portfolio, Cairn fleet, and 300 shared market customers ready.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
