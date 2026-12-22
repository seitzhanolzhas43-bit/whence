// The fictional shop: its catalogue, its calendar and the events planted in its history.
// scripts/make-database.ts turns this into public/data/larkmoor.sqlite; scripts/check-examples.ts tests the recorded answers against PLANTED.

export const FIRST_DAY = "2024-05-01";
export const LAST_DAY = "2026-04-30";

export type Category = "Tents" | "Sleep" | "Packs" | "Footwear" | "Clothing" | "Camp kitchen";
export type Channel = "Direct" | "Email" | "Organic search" | "Paid search" | "Social ads";

export interface Product {
  id: number;
  name: string;
  category: Category;
  supplier: string;
  price: number;
  cost: number;
  leadDays: number;
  /** Share of its category's demand. */
  weight: number;
}

const list: Omit<Product, "id">[] = [
  { name: "Cairn Two-Person Tent", category: "Tents", supplier: "Northvale Textiles", price: 329, cost: 171, leadDays: 45, weight: 34 },
  { name: "Cairn Three-Person Tent", category: "Tents", supplier: "Northvale Textiles", price: 419, cost: 222, leadDays: 45, weight: 24 },
  { name: "Fellside Solo Tent", category: "Tents", supplier: "Northvale Textiles", price: 259, cost: 132, leadDays: 45, weight: 26 },
  { name: "Harbour Family Tent", category: "Tents", supplier: "Osier & Pole", price: 589, cost: 342, leadDays: 50, weight: 9 },
  { name: "Lowmoor Tarp Shelter", category: "Tents", supplier: "Osier & Pole", price: 119, cost: 58, leadDays: 50, weight: 7 },

  { name: "Drystone Sleeping Bag", category: "Sleep", supplier: "Osier & Pole", price: 189, cost: 96, leadDays: 40, weight: 28 },
  { name: "Heather Down Sleeping Bag", category: "Sleep", supplier: "Osier & Pole", price: 299, cost: 164, leadDays: 40, weight: 14 },
  { name: "Mosswell Sleeping Pad", category: "Sleep", supplier: "Tallis Foam", price: 89, cost: 38, leadDays: 28, weight: 34 },
  { name: "Mosswell Insulated Pad", category: "Sleep", supplier: "Tallis Foam", price: 139, cost: 63, leadDays: 28, weight: 16 },
  { name: "Peat Camp Pillow", category: "Sleep", supplier: "Tallis Foam", price: 29, cost: 9, leadDays: 28, weight: 8 },

  { name: "Scree Day Pack", category: "Packs", supplier: "Marrow Stitchworks", price: 95, cost: 41, leadDays: 35, weight: 36 },
  { name: "Longstride Trekking Pack", category: "Packs", supplier: "Marrow Stitchworks", price: 219, cost: 108, leadDays: 35, weight: 26 },
  { name: "Longstride Expedition Pack", category: "Packs", supplier: "Marrow Stitchworks", price: 289, cost: 149, leadDays: 35, weight: 10 },
  { name: "Rill Hydration Vest", category: "Packs", supplier: "Marrow Stitchworks", price: 109, cost: 47, leadDays: 35, weight: 18 },
  { name: "Tern Dry Bag", category: "Packs", supplier: "Marrow Stitchworks", price: 34, cost: 11, leadDays: 35, weight: 10 },

  { name: "Driftpace Trail Runner", category: "Footwear", supplier: "Corrie Footwear", price: 139, cost: 68, leadDays: 42, weight: 26 },
  { name: "Gritstone Trail Shoe", category: "Footwear", supplier: "Corrie Footwear", price: 129, cost: 65, leadDays: 42, weight: 22 },
  { name: "Tarn Hiking Boot", category: "Footwear", supplier: "Corrie Footwear", price: 199, cost: 101, leadDays: 42, weight: 26 },
  { name: "Tarn Winter Boot", category: "Footwear", supplier: "Corrie Footwear", price: 239, cost: 124, leadDays: 42, weight: 10 },
  { name: "Slipway Camp Sandal", category: "Footwear", supplier: "Corrie Footwear", price: 59, cost: 24, leadDays: 42, weight: 16 },

  { name: "Squall Rain Jacket", category: "Clothing", supplier: "Wether Mills", price: 179, cost: 82, leadDays: 38, weight: 20 },
  { name: "Ember Insulated Jacket", category: "Clothing", supplier: "Wether Mills", price: 229, cost: 112, leadDays: 38, weight: 17 },
  { name: "Fleece Quarter Zip", category: "Clothing", supplier: "Wether Mills", price: 85, cost: 34, leadDays: 38, weight: 18 },
  { name: "Merino Base Layer", category: "Clothing", supplier: "Wether Mills", price: 75, cost: 31, leadDays: 38, weight: 18 },
  { name: "Ridge Trekking Trousers", category: "Clothing", supplier: "Wether Mills", price: 98, cost: 41, leadDays: 38, weight: 12 },
  { name: "Merino Trail Socks", category: "Clothing", supplier: "Wether Mills", price: 22, cost: 7, leadDays: 38, weight: 15 },

  { name: "Kindling Gas Stove", category: "Camp kitchen", supplier: "Bracken Metalworks", price: 69, cost: 29, leadDays: 25, weight: 24 },
  { name: "Tinker Titanium Pot", category: "Camp kitchen", supplier: "Bracken Metalworks", price: 58, cost: 24, leadDays: 25, weight: 18 },
  { name: "Brew Camp Kettle", category: "Camp kitchen", supplier: "Bracken Metalworks", price: 42, cost: 16, leadDays: 25, weight: 12 },
  { name: "Clearwell Water Filter", category: "Camp kitchen", supplier: "Bracken Metalworks", price: 49, cost: 19, leadDays: 25, weight: 20 },
  { name: "Oat & Honey Energy Gels", category: "Camp kitchen", supplier: "Fennel Provisions", price: 32, cost: 14, leadDays: 14, weight: 14 },
  { name: "Trail Supper Meal Box", category: "Camp kitchen", supplier: "Fennel Provisions", price: 54, cost: 27, leadDays: 14, weight: 12 },
];
export const PRODUCTS: Product[] = list.map((p, i) => ({ id: i + 1, ...p }));

/** How each category sells through the year, January to December. */
export const SEASON: Record<Category, number[]> = {
  Tents: [0.6, 0.95, 1.3, 1.4, 1.5, 1.5, 1.35, 1.1, 0.75, 0.55, 0.5, 0.55],
  Sleep: [0.75, 0.95, 1.1, 1.15, 1.2, 1.25, 1.2, 1.1, 0.9, 0.75, 0.75, 0.9],
  Packs: [0.8, 0.95, 1.0, 1.05, 1.15, 1.2, 1.15, 1.1, 0.95, 0.85, 0.85, 1.05],
  Footwear: [0.95, 0.98, 1.0, 1.05, 1.05, 1.0, 0.95, 1.0, 1.05, 1.0, 0.95, 1.05],
  Clothing: [1.25, 1.05, 0.85, 0.75, 0.65, 0.6, 0.6, 0.8, 1.15, 1.4, 1.6, 1.65],
  "Camp kitchen": [0.8, 0.92, 1.0, 1.05, 1.15, 1.2, 1.15, 1.1, 0.95, 0.8, 0.8, 1.05],
};
export const CATEGORY_DEMAND: Record<Category, number> = { Tents: 19, Sleep: 12, Packs: 14, Footwear: 18, Clothing: 22, "Camp kitchen": 15 };

/** Share of new customers, sessions per order and ad cost per session. */
export const CHANNELS: Record<Channel, { share: number; sessionsPerOrder: number; costPerSession: number }> = {
  Direct: { share: 22, sessionsPerOrder: 31, costPerSession: 0 },
  Email: { share: 6, sessionsPerOrder: 24, costPerSession: 0 },
  "Organic search": { share: 33, sessionsPerOrder: 43, costPerSession: 0 },
  "Paid search": { share: 27, sessionsPerOrder: 41, costPerSession: 0.62 },
  "Social ads": { share: 12, sessionsPerOrder: 88, costPerSession: 0.38 },
};

/** What the examples have to find. */
export const PLANTED = {
  lateShipment: { products: ["Cairn Two-Person Tent", "Cairn Three-Person Tent", "Fellside Solo Tent"], expectedOn: "2026-02-26", receivedOn: "2026-03-30" },
  /** The false lead: social spend is cut in the same month, but the channel is too small to explain the fall. */
  socialCut: { month: "2026-03", factor: 0.55 },
  discontinued: { product: "Driftpace Trail Runner", on: "2025-12-01" },
  /** Nobody has placed an order for these. */
  reorderNow: ["Mosswell Sleeping Pad", "Kindling Gas Stove", "Longstride Trekking Pack", "Clearwell Water Filter"],
  /** Just as low on the shelf, but a delivery is already on its way. */
  onItsWay: { product: "Gritstone Trail Shoe", expectedOn: "2026-05-05" },
  /** No code changes what people put in the basket, so none of them brings extra sales. People who come for WELCOME15 rarely return. */
  uselessCodes: ["WELCOME15", "BUNDLE10", "CLEAR30"],
};

/** Compressed because static hosts send unknown file types as they are. The ending keeps servers from adding their own encoding. */
export const DATABASE_FILE = "public/data/larkmoor.sqlite.packed";
