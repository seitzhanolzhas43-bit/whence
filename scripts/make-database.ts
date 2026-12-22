// Simulates two years of the fictional shop day by day and writes public/data/larkmoor.sqlite.packed (gzip).
// Seeded: the same code always gives the same file. Usage: npm run database
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import initSqlJs from "sql.js";
import { CATEGORY_DEMAND, CHANNELS, DATABASE_FILE, FIRST_DAY, LAST_DAY, PLANTED, PRODUCTS, SEASON, type Category, type Channel, type Product } from "./shop.ts";

const SCHEMA = `
CREATE TABLE customers (
  customer_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  state TEXT NOT NULL,                -- US state, two letters
  acquired_on TEXT NOT NULL,          -- date of the first order, YYYY-MM-DD. Can be earlier than the orders kept here, which start on ${FIRST_DAY}
  acquired_via TEXT NOT NULL          -- channel of the first order
);
CREATE TABLE products (
  product_id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,             -- Tents, Sleep, Packs, Footwear, Clothing, Camp kitchen
  supplier TEXT NOT NULL,
  list_price REAL NOT NULL,           -- USD, before any discount
  unit_cost REAL NOT NULL,            -- USD, what the shop pays the supplier
  lead_time_days INTEGER NOT NULL,    -- normal days from placing a purchase order to receiving it
  discontinued_on TEXT                -- NULL while the product is still sold
);
CREATE TABLE orders (
  order_id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(customer_id),
  ordered_on TEXT NOT NULL,           -- YYYY-MM-DD
  channel TEXT NOT NULL,              -- Direct, Email, Organic search, Paid search, Social ads
  discount_code TEXT                  -- NULL when no code was used
);
CREATE TABLE order_items (
  order_id INTEGER NOT NULL REFERENCES orders(order_id),
  product_id INTEGER NOT NULL REFERENCES products(product_id),
  quantity INTEGER NOT NULL,
  unit_price REAL NOT NULL,           -- USD paid per unit, after the discount. Revenue = quantity * unit_price
  PRIMARY KEY (order_id, product_id)
) WITHOUT ROWID;
CREATE INDEX orders_by_customer ON orders(customer_id, ordered_on);
CREATE TABLE stock_daily (
  day TEXT NOT NULL,                  -- YYYY-MM-DD
  product_id INTEGER NOT NULL REFERENCES products(product_id),
  units_on_hand INTEGER NOT NULL,     -- at the end of the day
  PRIMARY KEY (product_id, day)
) WITHOUT ROWID;
CREATE TABLE purchase_orders (
  po_id INTEGER PRIMARY KEY,
  product_id INTEGER NOT NULL REFERENCES products(product_id),
  units INTEGER NOT NULL,
  placed_on TEXT NOT NULL,
  expected_on TEXT NOT NULL,          -- delivery date promised by the supplier
  received_on TEXT                    -- NULL while the delivery is still open
);
CREATE TABLE traffic_daily (
  day TEXT NOT NULL,
  channel TEXT NOT NULL,              -- same names as orders.channel
  sessions INTEGER NOT NULL,          -- visits to the shop
  ad_spend REAL NOT NULL,             -- USD, 0 for channels that are not advertising
  PRIMARY KEY (day, channel)
) WITHOUT ROWID;
`;

// --- random numbers -------------------------------------------------------
let seed = 20260430;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const chance = (p: number) => random() < p;
const between = (a: number, b: number) => a + (b - a) * random();
const normal = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const poisson = (mean: number) => {
  if (mean > 60) return Math.max(0, Math.round(mean + Math.sqrt(mean) * normal()));
  const limit = Math.exp(-mean);
  let k = 0;
  for (let p = random(); p > limit; p *= random()) k++;
  return k;
};
function pick<T>(items: T[], weight: (item: T) => number): T {
  let r = random() * items.reduce((sum, i) => sum + weight(i), 0);
  for (const item of items) if ((r -= weight(item)) <= 0) return item;
  return items[items.length - 1];
}

// --- calendar -------------------------------------------------------------
const DAY = 86_400_000;
/** The simulation starts earlier than the database, so the shop already has returning customers on the first day. */
const start = Date.parse(FIRST_DAY) - 540 * DAY;
const DAYS = (Date.parse(LAST_DAY) - start) / DAY + 1;
const iso = (d: number) => new Date(start + d * DAY).toISOString().slice(0, 10);
const dayOf = (date: string) => (Date.parse(date) - start) / DAY;
/** Interpolated between month middles, so demand does not jump on the first of a month. */
const seasonAt = (category: Category, d: number) => {
  const date = new Date(start + d * DAY);
  const position = date.getUTCMonth() + (date.getUTCDate() - 15) / 30.5;
  const a = Math.floor(position);
  const at = (m: number) => SEASON[category][(m + 12) % 12];
  return at(a) + (at(a + 1) - at(a)) * (position - a);
};
const firstDay = dayOf(FIRST_DAY);
const growthAt = (d: number) => 1 + (0.09 * (d - firstDay)) / 365;
const weekdayAt = (d: number) => [1.18, 1.08, 0.96, 0.92, 0.9, 0.92, 1.04][new Date(start + d * DAY).getUTCDay()];

// --- shop state -----------------------------------------------------------
const CATEGORIES = Object.keys(CATEGORY_DEMAND) as Category[];
const byName = (name: string) => PRODUCTS.find((p) => p.name === name)!;
const NEW_PER_DAY = 21;

interface Purchase { product: Product; units: number; placed: number; expected: number; received: number | null }
interface Customer { id: number; name: string; state: string; acquired: number; via: Channel; persona: "once" | "occasional" | "regular" | "runner"; favourite: Category; next: number; visits: number }
const purchases: Purchase[] = [];
const customers: Customer[] = [];
const orders: { id: number; customer: number; day: number; channel: Channel; code: string | null }[] = [];
const items: { order: number; product: number; quantity: number; price: number }[] = [];
const stockRows: [string, number, number][] = [];
const trafficRows: [string, string, number, number][] = [];

const discontinuedDay = dayOf(PLANTED.discontinued.on);
const discontinued = byName(PLANTED.discontinued.product);
const lateTents = PLANTED.lateShipment.products.map(byName);
const reorderNow = PLANTED.reorderNow.map(byName);
const onItsWay = byName(PLANTED.onItsWay.product);

/** Units a day the shop's buyer expects, used only for purchasing. Learned from a dry run of the same simulation. */
const RATE: Record<number, number> = Object.fromEntries(PRODUCTS.map((p) => [p.id, 0]));
const expectedUnits = (p: Product, from: number, to: number) => {
  let sum = 0;
  for (let d = Math.ceil(from); d < to; d++) sum += RATE[p.id] * seasonAt(p.category, d) * growthAt(d) * (p.category === "Footwear" && d >= discontinuedDay ? 1.3 : 1);
  return sum;
};
const roundUp = (n: number) => Math.max(20, Math.ceil(n / 10) * 10);
const lateUnits = new Map<Product, number>();

const stock = new Map<number, number>();
const onOrder = (p: Product) => purchases.filter((o) => o.product === p && o.received === null).reduce((s, o) => s + o.units, 0);
function place(product: Product, units: number, placed: number, expected = placed + product.leadDays) {
  purchases.push({ product, units: roundUp(units), placed, expected, received: null });
}

const tentsPo = dayOf("2026-01-12");
const tentsBack = dayOf(PLANTED.lateShipment.receivedOn);
const lastDay = DAYS - 1;

/** The planted gaps: from some day on the buyer stops ordering beyond a given date. */
const COVERED_UNTIL = new Map<Product, number>([
  ...lateTents.map((p, i): [Product, number] => [p, dayOf("2026-03-03") + i]),
  ...reorderNow.map((p, i): [Product, number] => [p, lastDay + [17, 14, 21, 17][i]]),
  [onItsWay, lastDay + 9],
  [discontinued, discontinuedDay + 6],
]);

function purchasing(d: number) {
  for (const p of PRODUCTS) {
    const isLateTent = lateTents.includes(p);
    const limit = isLateTent && d >= tentsBack ? Infinity : (COVERED_UNTIL.get(p) ?? Infinity);
    const position = stock.get(p.id)! + onOrder(p) - (isLateTent && d > tentsPo && d < tentsBack ? lateUnits.get(p)! : 0);
    const cover = (days: number) => expectedUnits(p, d, Math.min(d + days, limit)) - position;
    if (d + p.leadDays < limit && cover(p.leadDays + 34) > 12) place(p, cover(p.leadDays + 80), d);
    if (isLateTent && d === tentsPo) place(p, lateUnits.get(p)!, d, dayOf(PLANTED.lateShipment.expectedOn));
    if (p === onItsWay && d === dayOf(PLANTED.onItsWay.expectedOn) - p.leadDays) place(p, expectedUnits(p, lastDay, lastDay + 75), d);
  }
}

function receive(d: number) {
  for (const order of purchases) {
    if (order.received !== null) continue;
    const late = lateTents.includes(order.product) && order.placed === tentsPo && order.units === lateUnits.get(order.product);
    // Most deliveries arrive within a couple of days of the promised date.
    const arrives = late ? dayOf(PLANTED.lateShipment.receivedOn) : order.expected + ((order.placed * 7 + order.product.id * 3) % 5) - 2;
    if (d >= arrives) {
      order.received = d;
      stock.set(order.product.id, stock.get(order.product.id)! + order.units);
    }
  }
}

const FIRST = "Abigail Adrian Alicia Amir Andre Anika Beatriz Ben Bianca Caleb Carmen Cedric Chloe Damian Dana Diego Elena Eli Emma Farah Felix Gina Grant Hana Hugo Imani Iris Isaac Jada Jonah Julia Kai Keira Lamar Leah Liam Lucia Marcus Maya Mei Miles Nadia Nina Noah Omar Owen Paige Pedro Priya Quinn Rafael Rosa Ruth Sam Selena Simon Tara Theo Tomas Vera Victor Wendy Yusuf Zoe".split(" ");
const LAST = "Abbott Alvarez Archer Bailey Barros Bennett Blake Boyd Carver Castillo Chandler Cho Cole Cruz Dalton Dawson Delgado Doyle Ellis Farrell Fisher Flynn Garcia Gibbs Goodwin Hale Hansen Harper Hayes Holt Ibarra Ingram Jensen Joyce Kaur Keller Kim Lambert Larsen Lowe Maddox Marsh Mendez Mercer Moran Nash Nguyen Nolan Ochoa Osborne Park Patel Pierce Quigley Ramos Reid Rhodes Rossi Salazar Shaw Singh Sutton Tate Tran Underwood Vance Vega Walsh Webb Whitaker Yates Zamora".split(" ");
const STATES: [string, number][] = [["CA", 17], ["CO", 13], ["WA", 12], ["OR", 9], ["UT", 8], ["TX", 7], ["NY", 7], ["NC", 5], ["MN", 5], ["AZ", 4], ["MA", 4], ["VT", 3], ["GA", 3], ["MT", 3]];
const usedNames = new Set<string>();
function newName() {
  for (;;) {
    const first = FIRST[Math.floor(random() * FIRST.length)];
    const last = LAST[Math.floor(random() * LAST.length)];
    const initial = chance(0.6) ? ` ${"ABCDEFGHJKLMNPRSTW"[Math.floor(random() * 18)]}.` : "";
    const name = `${first}${initial} ${last}`;
    if (!usedNames.has(name)) {
      usedNames.add(name);
      return name;
    }
  }
}

const categoryWeight = (d: number, favourite?: Category) => (c: Category) => CATEGORY_DEMAND[c] * seasonAt(c, d) * (c === favourite ? 4 : 1);
const available = (p: Product) => stock.get(p.id)! > 0;

/** The wanted product, a substitute, or nothing when it is out of stock and the shopper leaves. */
function choose(category: Category, d: number, stays: number): Product | null {
  const sold = PRODUCTS.filter((p) => p.category === category && !(p === discontinued && d >= discontinuedDay));
  const wanted = pick(sold, (p) => p.weight);
  if (available(wanted)) return wanted;
  if (!chance(stays)) return null;
  const others = sold.filter((p) => available(p));
  return others.length ? pick(others, (p) => p.weight) : null;
}

const ADD_ONS: Partial<Record<Category, [Category, number][]>> = {
  Tents: [["Sleep", 0.62], ["Sleep", 0.3], ["Camp kitchen", 0.34], ["Packs", 0.12]],
  Sleep: [["Sleep", 0.24], ["Camp kitchen", 0.14]],
  Packs: [["Camp kitchen", 0.2], ["Clothing", 0.14]],
  Footwear: [["Clothing", 0.36]],
  Clothing: [["Clothing", 0.34], ["Footwear", 0.07]],
  "Camp kitchen": [["Camp kitchen", 0.36], ["Sleep", 0.08]],
};

/** Returns false when the visitor leaves without buying. */
function shop(customer: Customer, d: number, channel: Channel): boolean {
  const basket = new Map<Product, number>();
  const add = (p: Product | null, quantity = 1) => {
    if (!p) return;
    const units = Math.min(quantity, stock.get(p.id)! - (basket.get(p) ?? 0));
    if (units > 0) basket.set(p, (basket.get(p) ?? 0) + units);
  };
  if (customer.persona === "runner") {
    if (customer.visits % 3 === 0) {
      if (!available(discontinued)) return false;
      add(discontinued);
    }
    add(byName("Oat & Honey Energy Gels"), 1 + Math.floor(random() * 3));
    if (chance(0.55)) add(byName("Merino Trail Socks"), 1 + Math.floor(random() * 2));
  } else {
    const main = choose(pick(CATEGORIES, categoryWeight(d, customer.visits ? customer.favourite : undefined)), d, 0.22);
    if (!main) return false;
    add(main, main.price < 60 && chance(0.3) ? 2 : 1);
    for (const [category, p] of ADD_ONS[main.category] ?? []) if (chance(p)) add(choose(category, d, 0.6));
  }
  if (!basket.size) return false;

  const units = [...basket.values()].reduce((s, q) => s + q, 0);
  const month = iso(d).slice(5, 7);
  let code: string | null = null;
  if (customer.visits === 0 && customer.persona !== "runner" && chance(WELCOME_USE[customer.persona])) code = "WELCOME15";
  else if (units >= 3 && chance(0.55)) code = "BUNDLE10";
  else if (month === "01" && [...basket.keys()].some((p) => p.category === "Clothing") && chance(0.45)) code = "CLEAR30";

  const id = 5_001 + orders.length;
  orders.push({ id, customer: customer.id, day: d, channel, code });
  for (const [product, quantity] of basket) {
    const off = code === "WELCOME15" ? 0.15 : code === "BUNDLE10" ? 0.1 : code === "CLEAR30" && product.category === "Clothing" ? 0.3 : 0;
    items.push({ order: id, product: product.id, quantity, price: Math.round(product.price * (1 - off) * 100) / 100 });
    stock.set(product.id, stock.get(product.id)! - quantity);
  }
  customer.visits++;
  return true;
}
/** People who come for the welcome code are mostly one-time buyers. */
const WELCOME_USE = { once: 0.42, occasional: 0.16, regular: 0.09 };

function schedule(c: Customer, d: number) {
  if (c.persona === "once") c.next = Infinity;
  if (c.persona === "occasional") c.next = chance(0.3) ? Infinity : d + Math.round(between(70, 260));
  if (c.persona === "regular") c.next = chance(0.035) ? Infinity : d + Math.round(Math.max(18, 44 + 8 * normal()));
  if (c.persona === "runner") c.next = d + Math.round(Math.max(24, 38 + 5 * normal()));
}

function simulate(record: boolean) {
  for (const p of PRODUCTS) stock.set(p.id, record ? roundUp(expectedUnits(p, 0, p.leadDays + 55)) : 1e9);
  for (let d = 0; d < DAYS; d++) {
    if (d === discontinuedDay) stock.set(discontinued.id, 0); // the last pairs go back to the supplier
    if (record) {
      receive(d);
      purchasing(d);
    }
    const season = CATEGORIES.reduce((s, c) => s + CATEGORY_DEMAND[c] * seasonAt(c, d), 0) / 100;
    const cut = iso(d).startsWith(PLANTED.socialCut.month) ? PLANTED.socialCut.factor : 1;
    const visits: Record<Channel, number> = { Direct: 0, Email: 0, "Organic search": 0, "Paid search": 0, "Social ads": 0 };

    for (const channel of Object.keys(CHANNELS) as Channel[]) {
      const mean = (NEW_PER_DAY * season * growthAt(d) * weekdayAt(d) * CHANNELS[channel].share) / 100;
      const count = poisson(mean * (channel === "Social ads" ? cut : 1));
      visits[channel] += count;
      for (let i = 0; i < count; i++) {
        const persona = pick(["once", "occasional", "regular"] as const, (x) => ({ once: 62, occasional: 31, regular: 7 })[x]);
        const c: Customer = { id: customers.length + 1, name: newName(), state: pick(STATES, (s) => s[1])[0], acquired: d, via: channel, persona, favourite: pick(CATEGORIES, categoryWeight(d)), next: Infinity, visits: 0 };
        if (!shop(c, d, channel)) continue;
        customers.push(c);
        schedule(c, d);
      }
    }
    // Trail runners: regulars who come back for one shoe.
    if (d < dayOf("2025-08-01") && chance(0.19)) {
      const c: Customer = { id: customers.length + 1, name: newName(), state: pick(STATES, (s) => s[1])[0], acquired: d, via: "Organic search", persona: "runner", favourite: "Footwear", next: Infinity, visits: 0 };
      if (shop(c, d, "Organic search")) {
        visits["Organic search"]++;
        customers.push(c);
        schedule(c, d);
      }
    }
    for (const c of customers) {
      if (c.next !== d) continue;
      if (record && c.persona === "runner" && d >= discontinuedDay - 12 && chance(0.72)) {
        c.next = Infinity;
        continue;
      }
      const channel = pick(["Email", "Direct", "Organic search", "Paid search"] as Channel[], (x) => ({ Email: 48, Direct: 33, "Organic search": 14, "Paid search": 5 })[x as "Email"]);
      visits[channel]++;
      shop(c, d, channel);
      if (c.persona === "runner" && !available(discontinued) && c.visits % 3 === 0) c.visits++;
      schedule(c, d);
    }
    if (d < firstDay) continue;
    for (const p of PRODUCTS) stockRows.push([iso(d), p.id, stock.get(p.id)!]);
    for (const [channel, spec] of Object.entries(CHANNELS)) {
      const sessions = Math.round((visits[channel as Channel] * 0.35 + 0.65 * meanVisits(channel as Channel, d, season, cut)) * spec.sessionsPerOrder * between(0.94, 1.06));
      trafficRows.push([iso(d), channel, sessions, Math.round(sessions * spec.costPerSession * between(0.96, 1.04) * 100) / 100]);
    }
  }
}
/** Traffic follows interest, not completed orders: people still visit when a tent is sold out. */
const returning: Record<Channel, number> = { Direct: 0.34, Email: 0.5, "Organic search": 0.14, "Paid search": 0.05, "Social ads": 0 };
const meanVisits = (channel: Channel, d: number, season: number, cut: number) =>
  NEW_PER_DAY * season * growthAt(d) * weekdayAt(d) * (CHANNELS[channel].share / 100 + returning[channel] * 1) * (channel === "Social ads" ? cut : 1);

// Dry run with endless stock: how many units a day each product sells before season and growth.
simulate(false);
for (const p of PRODUCTS) {
  const sold = items.filter((i) => i.product === p.id).reduce((s, i) => s + i.quantity, 0);
  let exposure = 0;
  for (let d = 0; d < (p === discontinued ? discontinuedDay : DAYS); d++) exposure += seasonAt(p.category, d) * growthAt(d);
  RATE[p.id] = sold / exposure;
}
for (const p of lateTents) lateUnits.set(p, roundUp(expectedUnits(p, dayOf(PLANTED.lateShipment.expectedOn), dayOf("2026-06-20"))));
for (const rows of [customers, orders, items, stockRows, trafficRows, purchases]) rows.length = 0;
usedNames.clear();
seed = 20260430;
simulate(true);

// --- write ----------------------------------------------------------------
const SQL = await initSqlJs();
const db = new SQL.Database();
db.run(SCHEMA);
const insert = (table: string, rows: (string | number | null)[][]) => {
  const statement = db.prepare(`INSERT INTO ${table} VALUES (${rows[0].map(() => "?").join(",")})`);
  db.run("BEGIN");
  for (const row of rows) statement.run(row);
  db.run("COMMIT");
  statement.free();
};
const keptOrders = orders.filter((o) => o.day >= firstDay);
const keptIds = new Set(keptOrders.map((o) => o.id));
const keptItems = items.filter((i) => keptIds.has(i.order));
const buyers = new Set(keptOrders.map((o) => o.customer));
const keptPurchases = purchases.filter((o) => o.received === null || o.received >= firstDay);
insert("customers", customers.filter((c) => buyers.has(c.id)).map((c) => [c.id, c.name, c.state, iso(c.acquired), c.via]));
insert("products", PRODUCTS.map((p) => [p.id, p.name, p.category, p.supplier, p.price, p.cost, p.leadDays, p === discontinued ? PLANTED.discontinued.on : null]));
insert("orders", keptOrders.map((o) => [o.id, o.customer, iso(o.day), o.channel, o.code]));
insert("order_items", keptItems.map((i) => [i.order, i.product, i.quantity, i.price]));
insert("stock_daily", stockRows);
insert("purchase_orders", keptPurchases.map((o, i) => [4001 + i, o.product.id, o.units, iso(o.placed), iso(o.expected), o.received === null ? null : iso(o.received)]));
insert("traffic_daily", trafficRows);
db.run("VACUUM");
mkdirSync("public/data", { recursive: true });
const bytes = db.export();
const packed = gzipSync(bytes, { level: 9 });
writeFileSync(DATABASE_FILE, packed);
console.log(`${buyers.size} customers, ${keptOrders.length} orders, ${keptItems.length} order lines, ${(bytes.length / 1e6).toFixed(1)} MB, ${(packed.length / 1e6).toFixed(1)} MB packed`);
