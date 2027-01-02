"""
Central, easy-to-edit configuration for the Nifty 50 Monthly Mover Scanner pipeline.

When NSE changes the Nifty 50 (semi-annual reviews, effective end-March and end-September),
update the TICKERS list below: add/remove a (symbol, company name, sector) row.
Symbols are NSE symbols; ".NS" is appended automatically for Yahoo Finance.
"""
import os
from pathlib import Path

# --------------------------------------------------------------------------------------
# Universe — Nifty 50 constituents (as of 30 Sep 2026: BSE replaced WIPRO).
# --------------------------------------------------------------------------------------
TICKERS: list[tuple[str, str, str]] = [
    ("ADANIENT", "Adani Enterprises", "Metals & Mining"),
    ("ADANIPORTS", "Adani Ports & SEZ", "Services"),
    ("APOLLOHOSP", "Apollo Hospitals", "Healthcare"),
    ("ASIANPAINT", "Asian Paints", "Consumer Durables"),
    ("AXISBANK", "Axis Bank", "Financial Services"),
    ("BAJAJ-AUTO", "Bajaj Auto", "Automobile"),
    ("BAJFINANCE", "Bajaj Finance", "Financial Services"),
    ("BAJAJFINSV", "Bajaj Finserv", "Financial Services"),
    ("BEL", "Bharat Electronics", "Capital Goods"),
    ("BHARTIARTL", "Bharti Airtel", "Telecommunication"),
    ("BSE", "BSE Ltd", "Financial Services"),
    ("CIPLA", "Cipla", "Healthcare"),
    ("COALINDIA", "Coal India", "Oil, Gas & Fuels"),
    ("DRREDDY", "Dr. Reddy's Laboratories", "Healthcare"),
    ("EICHERMOT", "Eicher Motors", "Automobile"),
    ("ETERNAL", "Eternal", "Consumer Services"),
    ("GRASIM", "Grasim Industries", "Construction Materials"),
    ("HCLTECH", "HCL Technologies", "Information Technology"),
    ("HDFCBANK", "HDFC Bank", "Financial Services"),
    ("HDFCLIFE", "HDFC Life Insurance", "Financial Services"),
    ("HINDALCO", "Hindalco Industries", "Metals & Mining"),
    ("HINDUNILVR", "Hindustan Unilever", "FMCG"),
    ("ICICIBANK", "ICICI Bank", "Financial Services"),
    ("INDIGO", "InterGlobe Aviation", "Services"),
    ("INFY", "Infosys", "Information Technology"),
    ("ITC", "ITC", "FMCG"),
    ("JIOFIN", "Jio Financial Services", "Financial Services"),
    ("JSWSTEEL", "JSW Steel", "Metals & Mining"),
    ("KOTAKBANK", "Kotak Mahindra Bank", "Financial Services"),
    ("LT", "Larsen & Toubro", "Construction"),
    ("M&M", "Mahindra & Mahindra", "Automobile"),
    ("MARUTI", "Maruti Suzuki", "Automobile"),
    ("MAXHEALTH", "Max Healthcare", "Healthcare"),
    ("NESTLEIND", "Nestle India", "FMCG"),
    ("NTPC", "NTPC", "Power"),
    ("ONGC", "ONGC", "Oil, Gas & Fuels"),
    ("POWERGRID", "Power Grid Corp", "Power"),
    ("RELIANCE", "Reliance Industries", "Oil, Gas & Fuels"),
    ("SBILIFE", "SBI Life Insurance", "Financial Services"),
    ("SBIN", "State Bank of India", "Financial Services"),
    ("SHRIRAMFIN", "Shriram Finance", "Financial Services"),
    ("SUNPHARMA", "Sun Pharmaceutical", "Healthcare"),
    ("TATACONSUM", "Tata Consumer Products", "FMCG"),
    ("TATASTEEL", "Tata Steel", "Metals & Mining"),
    ("TCS", "Tata Consultancy Services", "Information Technology"),
    ("TECHM", "Tech Mahindra", "Information Technology"),
    ("TITAN", "Titan Company", "Consumer Durables"),
    ("TMPV", "Tata Motors Passenger Vehicles", "Automobile"),
    ("TRENT", "Trent", "Consumer Services"),
    ("ULTRACEMCO", "UltraTech Cement", "Construction Materials"),
]

# BSE Sensex constituents. The Dec 2026 review added Shriram Finance and removed Trent.
# Symbols are the NSE-listed Yahoo symbols, so both universes use the same free data feed.
SENSEX_TICKERS: list[tuple[str, str, str]] = [
    ("ADANIPORTS", "Adani Ports & SEZ", "Services"),
    ("ASIANPAINT", "Asian Paints", "Consumer Durables"),
    ("AXISBANK", "Axis Bank", "Financial Services"),
    ("BAJFINANCE", "Bajaj Finance", "Financial Services"),
    ("BAJAJFINSV", "Bajaj Finserv", "Financial Services"),
    ("BEL", "Bharat Electronics", "Capital Goods"),
    ("BHARTIARTL", "Bharti Airtel", "Telecommunication"),
    ("ETERNAL", "Eternal", "Consumer Services"),
    ("HCLTECH", "HCL Technologies", "Information Technology"),
    ("HDFCBANK", "HDFC Bank", "Financial Services"),
    ("HINDUNILVR", "Hindustan Unilever", "FMCG"),
    ("ICICIBANK", "ICICI Bank", "Financial Services"),
    ("INDIGO", "InterGlobe Aviation", "Services"),
    ("INFY", "Infosys", "Information Technology"),
    ("ITC", "ITC", "FMCG"),
    ("KOTAKBANK", "Kotak Mahindra Bank", "Financial Services"),
    ("LT", "Larsen & Toubro", "Construction"),
    ("M&M", "Mahindra & Mahindra", "Automobile"),
    ("MARUTI", "Maruti Suzuki", "Automobile"),
    ("NTPC", "NTPC", "Power"),
    ("POWERGRID", "Power Grid Corp", "Power"),
    ("RELIANCE", "Reliance Industries", "Oil, Gas & Fuels"),
    ("SHRIRAMFIN", "Shriram Finance", "Financial Services"),
    ("SBIN", "State Bank of India", "Financial Services"),
    ("SUNPHARMA", "Sun Pharmaceutical", "Healthcare"),
    ("TCS", "Tata Consultancy Services", "Information Technology"),
    ("TATASTEEL", "Tata Steel", "Metals & Mining"),
    ("TECHM", "Tech Mahindra", "Information Technology"),
    ("TITAN", "Titan Company", "Consumer Durables"),
    ("ULTRACEMCO", "UltraTech Cement", "Construction Materials"),
]


def ticker_universe() -> list[tuple[str, str, str, tuple[str, ...]]]:
    """Return unique stocks with the index memberships that select them."""
    combined: dict[str, tuple[str, str, list[str]]] = {}
    for index_name, rows in (("Nifty 50", TICKERS), ("Sensex", SENSEX_TICKERS)):
        for symbol, name, sector in rows:
            if symbol in combined:
                existing_name, existing_sector, memberships = combined[symbol]
                if index_name not in memberships:
                    memberships.append(index_name)
                combined[symbol] = (existing_name, existing_sector, memberships)
            else:
                combined[symbol] = (name, sector, [index_name])
    return [
        (symbol, name, sector, tuple(memberships))
        for symbol, (name, sector, memberships) in combined.items()
    ]


def universe_symbols() -> dict[str, list[str]]:
    """Return selector membership lists; the combined list contains each symbol once."""
    nifty = [symbol for symbol, _, _ in TICKERS]
    sensex = [symbol for symbol, _, _ in SENSEX_TICKERS]
    both = list(dict.fromkeys([*nifty, *sensex]))
    return {"nifty50": nifty, "sensex": sensex, "both": both}

INDEX_TICKER = "^NSEI"          # Nifty 50 index on Yahoo Finance
YAHOO_SUFFIX = ".NS"            # NSE suffix on Yahoo Finance

# --------------------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------------------
HISTORY_YEARS = 10              # >= 3 required; more years = better seasonality & model
MIN_ROWS = 260                  # skip a stock with less than ~1 year of data
DOWNLOAD_RETRIES = 3
CHART_DAYS = 260                # trading days of OHLC shipped to the stock page (~1 year)

# NSE trading holidays (YYYY-MM-DD) used when counting trading days left in a month.
# Optional: leaving this empty treats every weekday as a trading day (small error).
NSE_HOLIDAYS: list[str] = []

# --------------------------------------------------------------------------------------
# Analysis
# --------------------------------------------------------------------------------------
MOVE_THRESHOLD = 0.02           # the +/-2% line, measured from the month's first close
WALK_FORWARD_MONTHS = 36        # out-of-sample months used for validation + backtest
MIN_TRAIN_ROWS = 5000           # don't fit a walk-forward model on less data than this
LOGREG_C = 0.3                  # L2 regularisation strength (smaller = simpler model)

# Weights of the -100..+100 signal score (they sum to 100 points).
SCORE_WEIGHTS = {
    "ml": 40,         # model edge: P(up) - P(down)
    "trend_ma": 12,   # price vs 20/50/200 DMA
    "trend_adx": 8,   # ADX-weighted directional movement
    "rsi": 8,         # RSI momentum
    "macd": 7,        # MACD histogram
    "rs": 15,         # relative strength vs Nifty 50
    "season": 10,     # seasonality of the current calendar month
}

# ATR trade plan for Bullish / Strong Bullish stocks (multiples of ATR(14)).
# Entry = last close; a "buy on dip" zone extends ENTRY_DIP below it.
TRADE_PLAN = {
    "entry_dip_atr": 0.5,   # better entry zone: close - 0.5 x ATR
    "stop_atr": 1.5,        # stop loss: entry - 1.5 x ATR
    "target1_atr": 1.5,     # target 1: entry + 1.5 x ATR  (1:1 reward:risk)
    "target2_atr": 3.0,     # target 2: entry + 3.0 x ATR  (1:2 reward:risk)
}

# --------------------------------------------------------------------------------------
# Email alerts  (set RESEND_API_KEY as a GitHub Secret — see pipeline/email_alerts.py)
# --------------------------------------------------------------------------------------
# RESEND_API_KEY: get a free key at https://resend.com (3,000 emails/month free).
# ALERT_EMAIL: recipient (defaults to pranna2008@gmail.com; override via env if needed).
# RESEND_FROM: optional custom sender once you verify a domain in Resend.
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
ALERT_EMAIL    = os.environ.get("ALERT_EMAIL",    "pranna2008@gmail.com")

# Volume confirmation threshold for immediate retest email alerts.
# A retest alert is sent only when the latest 15-min bar volume
# is >= VOLUME_SURGE_RATIO × the stock's average 15-min bar volume (prior 4 days).
VOLUME_SURGE_RATIO  = 2.0   # retest bar: current volume >= 2× average to confirm buyers
BREAKOUT_VOL_RATIO  = 1.5   # breakout bar: volume >= 1.5× average to confirm real breakout

# --------------------------------------------------------------------------------------
# Output
# --------------------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parent.parent
OUTPUT_DIR = ROOT / "public" / "data"
