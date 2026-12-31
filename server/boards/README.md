# boards

`https://boards.stayodds.com/OSL`: every flight leaving and landing at an airport, for the app's board page. `/` lists the airports.
It keeps the last answer of the Supabase function `airport-board` (website repo, `supabase/functions/_shared/board.ts`) for a few
minutes, so an airport is asked once for everybody. Nothing about who asks is kept.

**To take an airport off** (Oliver, 31 Dec 2026: "if they have an issue and contact me, then we can remove it later"): delete its
code in `src/rules.ts` and deploy. The app drops it by itself. Rules not found or not readable when built: Finland, Sweden, Geneva,
Lyon, Amsterdam. Norway asks for "Flight data from Avinor" with a link, close to the flights: never remove that line in the app.

Deploy, in this folder: `CLOUDFLARE_ACCOUNT_ID=bee38982112d6cd4a19508474950684e ../trip-mail/node_modules/.bin/wrangler deploy --profile stayodds`
(never the Mac's default login: it belongs to another project).
