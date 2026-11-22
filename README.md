# Nifty 50 Monthly Mover Scanner

Free website that estimates which Nifty 50 stocks may finish the current month at least 2% up or down.
**For educational purposes only. Not investment advice. Not SEBI-registered.**

## Structure
- `pipeline/` — Python: `config.py` (editable ticker list & settings), `fetch.py` (Yahoo Finance),
  `indicators.py`, `monthly.py`, `features.py`, `model.py` (logistic regression + walk-forward),
  `scoring.py` (−100..+100 score), `backtest.py`, `build_data.py` (entry point), `tests/`.
- `public/data/` — JSON written by the pipeline and read by the site.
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

To change constituents, edit `TICKERS` in `pipeline/config.py`.
