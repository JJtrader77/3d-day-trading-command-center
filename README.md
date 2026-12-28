# Trading Command Center

Private day-trading headquarters: 3D dashboard, journal, coach, 2027 goals, psychology, strategy
library, risk center, market terminal, TradingView alert log and PDF/CSV reports.
It has **no brokerage connection and cannot place orders**.

## Run it (no accounts needed)

```bash
npm install
npm run dev          # http://localhost:3000
```

You start in **local mode**: your journal is stored in this browser only (export backups in Settings).
**Open demo** switches to invented sample trades kept in a separate database.

## Data labels

| Instrument | Source | Label |
|---|---|---|
| BTC, ETH | Coinbase Exchange public API | real-time, or delayed if the last bar is stale |
| NQ, MNQ, ES, MES | Databento historical API (`DATABENTO_API_KEY`, paid) | always **delayed** |
| NQ, MNQ, ES, MES without a key | built-in generator | **SIMULATED** — not market prices |

Real-time CME futures need a licensed live feed, which is not included. Free TradingView embeds do not
carry CME futures either, so that tab shows labelled index CFD proxies.

Fed headlines come from the official federalreserve.gov RSS feeds. The 2027 FOMC dates are a static copy
(`src/lib/market/fomc.ts`); check the official calendar for changes. Node 22 only honours `HTTPS_PROXY`
if you set `NODE_USE_ENV_PROXY=1`.

## Configuration

Copy `.env.example` to `.env.local`. Every value is optional. Restart after changing it
(`NEXT_PUBLIC_*` values are fixed at build time).

### Supabase (accounts, sync, webhooks)
1. Create a project at supabase.com.
2. Run `supabase/migrations/0001_init.sql` once in the SQL editor.
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (never the service-role key).
4. Create your account on the sign-in screen, then turn **off** new sign-ups in Supabase → Authentication.
5. Set `ALLOWED_EMAILS` to your address so only you can use the paid API routes.

To move a local journal to the cloud: Settings → Export JSON, sign in, Import JSON. Screenshots are not
included in backups.

### AI written review
`ANTHROPIC_API_KEY` enables the Claude review on the Coach page. It sends statistics and up to 150 recent
trade notes to Anthropic, costs money per use, and is limited to 10 per hour per server instance.
The rule-based coach works without it.

### TradingView
Deploy with Supabase, open the TradingView page, generate a token and paste the message template into an
alert with your webhook URL. Sample strategy: `public/pine/command_center_alerts.pine`.

## Deploy (Vercel)
1. Import this repository at vercel.com. Never commit `.env.local` or journal backups.
2. Add the environment variables above, then deploy.
3. Add the deployed URL in Supabase → Authentication → URL Configuration.

Without Supabase a deployment still works, but each browser holds its own data and paid routes stay off.
Any Node 22 host also works: `npm run build && npm start`.

## Tests
```bash
npm run typecheck
npm test                                  # unit, mocked providers, SQL + row level security (PGlite)
npm run build && npm start                # then, in another terminal:
npm i --no-save playwright && npx playwright install chromium && npm run e2e
```

## How the numbers are defined
- Net P&L = price move × direction × size × point value − fees, unless you enter broker P&L.
- A trade counts on the day it closed. Weeks start Monday. Days use your browser's time zone;
  sessions use New York time.
- Drawdown is peak-to-trough on **closed** trades; open and intratrade losses are not seen.
- Consistency = share of trading days that were profitable.
- Loss limits are warnings in this app. It cannot stop an order placed at your broker.

## Layout
```
src/lib/analytics   pure calculations (stats, risk, coach, goals, discipline, reports)
src/lib/data        storage: IndexedDB (local, demo) and Supabase
src/lib/market      providers, indicators, RSS
src/app             pages and API routes
src/components      3D portal, charts, forms, shell
supabase/migrations schema, row level security, webhook function
```
