# Stackbill

Model what your cloud and SaaS stack actually costs per month — then price it.

Stackbill turns a usage profile (seats, portal users, transactions, GMV, storage,
emails, AI tokens…) into a line-by-line monthly bill against a curated catalog of
real, dated vendor prices. It separates pass-through costs from marginable ones,
applies markup or margin, compares two scenarios side by side, and costs a legacy
migration project.

No account, no backend. State lives in the URL, so any estimate is a link.

## What it does

**Monthly run cost.** Around 90 priced resources across hosting, databases, cache,
object storage, CDN, email, SMS, payments, KYC/AML, OCR, maps, shipping,
observability, analytics, and LLM tokens. Every price carries a source URL, a
verification date, and a confidence level — and every one is overridable.

**Pricing.** Markup or margin on the marginable subtotal, with pass-through lines
(card fees, shipping) added at cost. Per-seat price is benchmarked against
Odoo/NetSuite/Sage list rates for a sanity check.

**Scenario comparison.** A/B two full configurations — different presets, usage,
selected vendors, or overridden prices — and diff the result.

**Sensitivity and confidence.** Low/high bands from evidenced price ranges, the
dominant cost line, and per-driver sensitivity so you know which input actually
moves the number.

**Migration planner.** A separate one-time model: size a legacy estate in
person-weeks and contrast a market agency quote against AI-accelerated in-house
delivery, with payback against the vendor spend the migration retires.

## Presets

Five archetypes as starting points, all fully editable:

| Preset | Shape |
| --- | --- |
| SaaS MVP | Small team, first product, no payments |
| B2B SaaS — Growth | Staff app + customer portal, card billing, light AI *(default)* |
| E-commerce / Marketplace | Storefront + mobile, card volume dominant, fulfilment |
| Regulated / KYC-heavy | Multi-site, identity verification, AML, e-signature, OCR |
| Self-hosted baseline | VPS, self-managed Postgres and Redis — the comparison anchor |

## Running it

Use Node.js 24 and pnpm 11.9.0. Run the build once before type checking a fresh checkout so TanStack Router can generate the route tree.

```bash
pnpm install
pnpm dev
```

Then open http://localhost:3030.

| | |
| --- | --- |
| `pnpm dev` | Dev server on port 3030 |
| `pnpm build` | Production build + static prerender |
| `pnpm test` | Vitest suite. Optionally set `PRIVATE_TERMS` locally to a comma-separated list of terms to exclude from source files. |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | Biome |

## How the catalog works

`src/cost/catalog.ts` is the curated, shipped catalog — the source of truth, in
English. `src/cost/catalog.research.json` is the underlying sourced dataset kept
for audit. Prices were last reconciled against vendor pricing pages in July 2026
(`CATALOG_VERIFIED`).

The engine (`src/cost/engine.ts`) is a pure function of
`(catalog, profile, selection, pricing)` with no app coupling — a different
product is a different catalog plus different presets, nothing more.

## Language

English by default, with a full French translation behind the in-app toggle.
English strings live at their call sites as `defaultMessage`; only
`src/i18n/messages.fr.ts` needs authoring.

## Stack

Vite · TanStack Router/Start · React 19 · Tailwind 4 · react-intl · Zod ·
Vitest · Biome.
