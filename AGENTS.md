<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- All analysis (indicators, model, score, ATR trade plan, backtest) lives in `pipeline/` and is written to `public/data/*.json`; the website only displays that JSON. Why: one source of truth that the daily GitHub Action can refresh without redeploying.
- Nifty 50 and Sensex constituents plus tunable settings live in `pipeline/config.py`; index membership is emitted as unique JSON for the website selector. Why: one editable source keeps shared stocks deduplicated.
- Intraday data is a separate 15-minute scheduled step (`pipeline/live_check.py` → `public/data/live.json`) that never changes scores or trade levels; browser alerts are computed client-side from it. Why: keeps the daily model stable and alerts free with no backend.
- The site reads data from the GitHub repo raw URL (`REMOTE_DATA_URL` in `src/config/site.ts`), falling back to bundled `/data`. Why: daily/intraday Action updates appear without republishing.
