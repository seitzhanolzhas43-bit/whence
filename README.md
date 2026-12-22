# Whence: ask your sales data why

Concept demo built by Olzhas Seitzhan. The shop, its customers and its data are fictional.

A dashboard shows that revenue fell 20% in March. It does not say why. Whence does: you ask in plain English, AI investigates
like an analyst, writes SQL, looks at the result, drops the explanations that do not hold and names the cause, the cost and
what to do. The SQL runs in your browser, and every figure in the answer links to the cell it came from.

![Demo](docs/demo.gif)

## What the example questions show

The database holds 43,351 orders of an outdoor gear shop over two years. A script simulated them day by day and planted several
events. The model was not told about them.

| Question | Planted in the data | What the model answered |
|---|---|---|
| Why did sales fall in March? | A supplier delivered three tents 32 days late. Social ads were cut in the same month: a false lead | Found the late delivery, showed that the three tents alone make up 83.6% of the fall and that the ads explain about $9,054 of $125,476 at most |
| Which regular customers are we losing, and why? | A running shoe was dropped and its regular buyers left | Found 186 lost runners, 77.3% of the extra loss of regulars |
| What do we need to reorder this week? | Four products nobody has reordered enough of, and one that looks just as low but has a delivery on its way | Named the four with quantities, left the fifth alone |
| Do our discount codes pay off? | No code changes what people buy | Said mostly no, and proposed a test for the one it could not judge |
| Are customers happy with our delivery? | Nothing: the shop does not record it | Said the data cannot answer, and what to start recording |

`npm run check` runs all recorded queries again and tests the answers against the planted events.

## Design decisions

| Decision | Why |
|---|---|
| The model never types a figure | It writes a reference such as `{{s2.r1.revenue\|usd}}` and code fills in the value. A figure typed by hand is sent back for correction, so a number in the answer always exists in a query result. |
| Every figure is a link | One click opens the step, the row and the cell. An owner can check a claim without reading SQL. |
| A finding needs a verdict | Clue, ruled out or cause. The explanations that failed stay visible, because they are what makes the answer believable. |
| "The data cannot answer this" is a valid answer | A confident guess is worse than a clear gap. |
| The database runs in a worker, read-only | A heavy query never freezes the page and is stopped after 30 seconds. |

## Modes

- **Example mode** (default, no key): five recorded investigations. Each was produced blind by `claude-opus-5-6`: it got only the
  app's prompt, the tools and the question. The March run was recorded a second time, after its first
  recording drew deliveries still on their way as 42 days early and the prompt got a rule against that. The recording holds the model's tool calls, not the results, so the queries really
  run again on every visit. You can edit any of them.
- **Live mode**: paste your own Anthropic API key (kept only in your browser's localStorage, sent only to api.anthropic.com) and
  ask anything about the example shop or about your own CSV file. The file stays in the browser; the model sees column names, a
  few example values and the results of its queries.

## Screenshots

| | |
|---|---|
| ![Dashboard](docs/dashboard.png) | ![The cause, with a cited cell](docs/cause.png) |
| ![Lost customers](docs/customers.png) | ![Editable SQL](docs/sql.png) |

## Stack

Vite, React, TypeScript, Tailwind CSS, SQLite compiled to WebAssembly (sql.js), Zod, Papa Parse, Anthropic TypeScript SDK
(tool use). Charts are plain SVG and HTML.

## Layout

| Path | What |
|---|---|
| `src/investigate/` | The tools the model gets, the prompt, the rules for references, one function that carries out a tool call |
| `src/data/` | The database worker and the CSV import |
| `src/examples/` | The example questions, the recorded runs and their replay |
| `src/live/` | The model loop for Live mode |
| `src/components/` | Dashboard, investigation screen, charts, SQL editor |
| `scripts/shop.ts` | The fictional shop and the planted events |
| `scripts/make-database.ts` | Simulates the shop and writes the database |
| `scripts/record.ts` | Records an example run |
| `scripts/check-examples.ts` | Tests the recorded runs |

## Commands

```bash
npm install
npm run dev         # http://localhost:5173
npm run check       # recorded runs against the planted events
npm run database    # simulate the shop again
npm run build       # type-check and build to dist/
```

Node 22.18 or newer is required (the scripts run TypeScript directly).

## Deploy

GitHub Pages, built by `.github/workflows/pages.yml` on every push to `main`. The build uses relative asset paths
(`base: "./"`), so `dist/` works on any static host.
