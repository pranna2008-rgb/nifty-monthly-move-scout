# Nifty 50 + Sensex Monthly Mover Scanner

Free website that estimates which Nifty 50 and Sensex stocks may finish the current month at least 2% up or down. Shared constituents are analyzed once.
**For educational purposes only. Not investment advice. Not SEBI-registered.**

## Structure
- `pipeline/` — Python: `config.py` (editable Nifty 50 and Sensex ticker lists & settings), `fetch.py` (Yahoo Finance),
  `indicators.py`, `monthly.py`, `features.py`, `model.py` (logistic regression + walk-forward),
  `scoring.py` (−100..+100 score), `backtest.py`, `build_data.py` (entry point), `tests/`.
- `public/data/` — JSON written by the pipeline and read by the site, including unique index membership in `universes.json`.
- `src/` — website (dashboard, stock pages, backtest, methodology).
- `.github/workflows/update-data.yml` — daily refresh after the 3:30 PM IST close.

## Run the pipeline locally
```bash
pip install -r pipeline/requirements.txt
python -m pytest pipeline/tests -q
python pipeline/build_data.py   # ~2-3 minutes
```

## Free deployment
1. In Lovable, connect GitHub (Settings → GitHub) and make the repository public.
2. In GitHub: Settings → Actions → General → Workflow permissions → "Read and write". Then Actions →
   "Update market data" → Run workflow once.
3. In `src/config/site.ts`, set `REMOTE_DATA_URL` to
   `https://raw.githubusercontent.com/<user>/<repo>/main/public/data` so the live site picks up each day's
   data without redeploying (the bundled copy is the fallback).
4. Click Publish in Lovable (free lovable.app address).

To change constituents, edit `TICKERS` (Nifty 50) or `SENSEX_TICKERS` (Sensex) in `pipeline/config.py`. The builder merges by symbol, so shared members are downloaded and analyzed once. The dashboard selector is shareable in the page URL.

## Intraday prices, entry retests and browser alerts

- `.github/workflows/live-prices.yml` runs `pipeline/live_check.py` about every 15 minutes (09:35–15:50 IST, Mon–Fri). It fetches 15-minute Yahoo Finance bars and writes `public/data/live.json`. Scores and trade levels stay fixed from the daily close; only the latest price and level checks change. GitHub scheduled runs are best-effort and may be delayed: this is not a real-time market feed.
- The dashboard's **Bullish stocks near entry** section shows current entry retests and stocks no more than 0.25×ATR above entry. A retest means a 15-minute bar closed above entry earlier and a later bar closed inside the entry zone. A stopped-out plan is not a current retest. These mechanical observations are not buy confirmations.
- Open the **Alerts** page, click "Turn on alerts" and choose which events (entry retest, buy zone, stop loss, Target 1, Target 2) to be told about. Alerts work only while the site is open in a browser tab. The watcher checks for new data every five minutes; notification timestamps show the actual Yahoo bar time. Preferences are stored in your browser only.
- Email alerts require a verified sender domain and server-side setup. Pusher or another event service only delivers notifications; it does not turn delayed Yahoo/GitHub data into real-time prices.
