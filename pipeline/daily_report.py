"""
Build and send the daily HTML digest email after build_data.py completes.

Called from build_data.py:  from daily_report import send_daily_report
                            send_daily_report(meta, summary_rows)
"""
from __future__ import annotations

import logging

import email_alerts

log = logging.getLogger("daily_report")

# Colour palette (inline CSS — no external CSS allowed in email clients)
C_BULL    = "#16a34a"
C_BEAR    = "#dc2626"
C_NEUTRAL = "#6b7280"
C_BG      = "#f3f4f6"
C_CARD    = "#ffffff"
C_BORDER  = "#e5e7eb"
C_TEXT    = "#111827"
C_MUTED   = "#6b7280"
C_HEAD    = "#374151"


# ---------------------------------------------------------------------------
# Formatting helpers
# ---------------------------------------------------------------------------

def _pct(v) -> str:
    if v is None:
        return "—"
    s = f"{abs(v):.1%}"
    return f"+{s}" if v >= 0 else f"-{s}"


def _price(v) -> str:
    if v is None:
        return "—"
    return f"₹{v:,.2f}"


def _label_color(label: str) -> str:
    if "Bull" in label:
        return C_BULL
    if "Bear" in label:
        return C_BEAR
    return C_NEUTRAL


def _safe(v, fmt=".0f") -> str:
    try:
        return format(float(v), fmt)
    except Exception:
        return "—"


# ---------------------------------------------------------------------------
# HTML building blocks
# ---------------------------------------------------------------------------

def _card(inner: str) -> str:
    return (
        f'<div style="background:{C_CARD};border:1px solid {C_BORDER};'
        f'border-radius:10px;padding:20px 24px;margin-bottom:20px">{inner}</div>'
    )


def _section_head(title: str) -> str:
    return (
        f'<div style="font-size:11px;font-weight:700;text-transform:uppercase;'
        f'letter-spacing:.08em;color:{C_MUTED};margin-bottom:12px">{title}</div>'
    )


def _th(label: str, align: str = "left") -> str:
    return (
        f'<th style="padding:7px 10px;font-size:12px;font-weight:600;'
        f'color:{C_MUTED};text-align:{align};border-bottom:2px solid {C_BORDER}">'
        f'{label}</th>'
    )


def _td(val: str, align: str = "left", color: str = C_TEXT, bold: bool = False) -> str:
    fw = "700" if bold else "400"
    return (
        f'<td style="padding:7px 10px;font-size:13px;text-align:{align};'
        f'color:{color};font-weight:{fw}">{val}</td>'
    )


def _row_bg(i: int) -> str:
    return C_CARD if i % 2 == 0 else "#f9fafb"


# ---------------------------------------------------------------------------
# Main builder
# ---------------------------------------------------------------------------

def build_html(meta: dict, stocks: list[dict]) -> tuple[str, str]:
    """Return (html_body, plain_text_fallback)."""
    today   = meta.get("data_as_of", "")
    month   = meta.get("target_month", "")
    mkt     = meta.get("market", {})
    counts  = mkt.get("counts", {})
    days    = meta.get("trading_days_left", "?")
    analysed = meta.get("analysed", len(stocks))

    bullish = [s for s in stocks if s.get("label") in ("Strong Bullish", "Bullish")]
    top5    = stocks[:5]

    mkt_close   = mkt.get("close")
    mkt_1d      = mkt.get("change_1d")
    mkt_mtd     = mkt.get("mtd")
    mkt_rsi     = mkt.get("rsi14")
    mkt_trend   = mkt.get("trend", "—")
    breadth     = mkt.get("breadth_above_50dma", "—")
    mkt_clr     = C_BULL if (mkt_1d or 0) >= 0 else C_BEAR
    trend_clr   = _label_color(mkt_trend)

    # ---- Bullish stock table rows ----
    bull_rows = ""
    for i, s in enumerate(bullish):
        tp    = s.get("trade_plan") or {}
        label = s.get("label", "—")
        clr   = _label_color(label)
        chg   = s.get("change_1d")
        chg_clr = C_BULL if (chg or 0) >= 0 else C_BEAR
        bull_rows += (
            f'<tr style="background:{_row_bg(i)}">'
            + _td(s["symbol"], bold=True)
            + f'<td style="padding:7px 10px;font-size:12px;color:{clr};font-weight:600">{label}</td>'
            + _td(f"{s.get('score', 0):+.0f}", "right")
            + _td(f"{s.get('p_up', 0):.0%}", "right", C_BULL)
            + _td(_price(s.get("price")), "right")
            + _td(_pct(chg), "right", chg_clr)
            + _td(
                f'{_price(tp.get("entry_zone_low"))} – {_price(tp.get("entry"))}',
                "right", C_TEXT
            )
            + _td(_price(tp.get("stop")),    "right", C_BEAR)
            + _td(_price(tp.get("target1")), "right", C_BULL)
            + _td(_price(tp.get("target2")), "right", C_BULL)
            + "</tr>"
        )

    # ---- Top-5 rows ----
    top5_rows = ""
    for i, s in enumerate(top5, 1):
        label = s.get("label", "—")
        clr   = _label_color(label)
        top5_rows += (
            f'<tr style="background:{_row_bg(i)}">'
            + _td(str(i), color=C_MUTED)
            + _td(s["symbol"], bold=True)
            + _td(s.get("name", "")[:28])
            + f'<td style="padding:7px 10px;font-size:12px;color:{clr};font-weight:600">{label}</td>'
            + _td(f"{s.get('score', 0):+.0f}", "right")
            + _td(f"{s.get('p_up', 0):.0%}", "right", C_BULL)
            + _td(_safe(s.get("rsi")), "right")
            + _td(s.get("trend", "—"))
            + _td(_pct(s.get("rs_1m")), "right")
            + "</tr>"
        )

    # ---- Signal distribution bar ----
    sb = counts.get("Strong Bullish", 0)
    b  = counts.get("Bullish", 0)
    n  = counts.get("Neutral", 0)
    be = counts.get("Bearish", 0)
    sbe = counts.get("Strong Bearish", 0)
    total_sig = max(sb + b + n + be + sbe, 1)

    def _bar_seg(val, color, label):
        pct_w = val / total_sig * 100
        return (
            f'<div title="{label}: {val}" style="display:inline-block;width:{pct_w:.1f}%;'
            f'background:{color};height:8px;border-radius:2px"></div>'
        ) if val else ""

    sig_bar = (
        _bar_seg(sb, C_BULL, "Strong Bullish")
        + _bar_seg(b, "#4ade80", "Bullish")
        + _bar_seg(n, C_NEUTRAL, "Neutral")
        + _bar_seg(be, "#f87171", "Bearish")
        + _bar_seg(sbe, C_BEAR, "Strong Bearish")
    )

    # ---- HTML cards pre-built as variables (avoids nested f"""...""" which Python 3.11 rejects) ----
    _mkt_body = (
        f'<div style="display:flex;flex-wrap:wrap;gap:20px 36px;align-items:flex-start">'
        + f'<div>'
        + f'<div style="font-size:11px;color:{C_MUTED};margin-bottom:2px">Index close</div>'
        + f'<div style="font-size:28px;font-weight:800;line-height:1">{_price(mkt_close)}</div>'
        + f'<div style="font-size:14px;margin-top:4px">'
        + f'<span style="color:{mkt_clr};font-weight:600">{_pct(mkt_1d)} today</span>'
        + f'<span style="color:{C_MUTED}">&nbsp;&middot;&nbsp;</span>'
        + f'<span style="color:{mkt_clr};font-weight:600">{_pct(mkt_mtd)} MTD</span>'
        + f'</div></div>'
        + f'<div>'
        + f'<div style="font-size:11px;color:{C_MUTED};margin-bottom:2px">Trend</div>'
        + f'<div style="font-size:18px;font-weight:700;color:{trend_clr}">{mkt_trend}</div>'
        + f'</div>'
        + f'<div>'
        + f'<div style="font-size:11px;color:{C_MUTED};margin-bottom:2px">RSI 14</div>'
        + f'<div style="font-size:18px;font-weight:700">{_safe(mkt_rsi)}</div>'
        + f'</div>'
        + f'<div>'
        + f'<div style="font-size:11px;color:{C_MUTED};margin-bottom:2px">Above 50-DMA</div>'
        + f'<div style="font-size:18px;font-weight:700">{breadth}'
        + f'<span style="font-size:13px;color:{C_MUTED}">/50</span></div></div>'
        + f'<div style="flex-grow:1;min-width:220px">'
        + f'<div style="font-size:11px;color:{C_MUTED};margin-bottom:6px">Signal distribution</div>'
        + f'<div style="background:{C_BORDER};border-radius:4px;height:8px;overflow:hidden">{sig_bar}</div>'
        + f'<div style="display:flex;gap:12px;margin-top:6px;font-size:11px;flex-wrap:wrap">'
        + f'<span style="color:{C_BULL}">&#x25B2; {sb} Strong &middot; {b} Bullish</span>'
        + f'<span style="color:{C_NEUTRAL}">&mdash; {n} Neutral</span>'
        + f'<span style="color:{C_BEAR}">&#x25BC; {be} Bearish &middot; {sbe} Strong</span>'
        + f'</div></div></div>'
    )
    card_market = _card(_section_head("Market Overview &mdash; Nifty 50") + _mkt_body)

    if bullish:
        _bull_inner = (
            f'<div style="overflow-x:auto">'
            + f'<table style="width:100%;border-collapse:collapse;min-width:720px">'
            + f'<thead><tr>'
            + _th("Symbol") + _th("Signal") + _th("Score", "right")
            + _th("P(&#x2191;)", "right") + _th("Price", "right") + _th("1D", "right")
            + _th("Entry zone", "right") + _th("Stop", "right")
            + _th("T1", "right") + _th("T2", "right")
            + f'</tr></thead><tbody>{bull_rows}</tbody></table></div>'
        )
    else:
        _bull_inner = f'<p style="color:{C_MUTED};font-size:13px">No Bullish or Strong Bullish stocks today.</p>'
    card_bullish = _card(
        _section_head(f"Bullish Stocks with Trade Plans ({len(bullish)})") + _bull_inner
    )

    card_top5 = _card(
        _section_head("Top 5 by Score")
        + f'<div style="overflow-x:auto">'
        + f'<table style="width:100%;border-collapse:collapse;min-width:620px">'
        + f'<thead><tr>'
        + _th("#") + _th("Symbol") + _th("Name") + _th("Signal")
        + _th("Score", "right") + _th("P(&#x2191;)", "right") + _th("RSI", "right")
        + _th("Trend") + _th("RS 1M", "right")
        + f'</tr></thead><tbody>{top5_rows}</tbody></table></div>'
    )

    # ---- outer HTML shell (single-level f-string, no nesting) ----
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nifty Scout &mdash; {today}</title>
</head>
<body style="margin:0;padding:0;background:{C_BG};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:{C_TEXT}">
<div style="max-width:960px;margin:0 auto;padding:28px 16px">

  <!-- Header -->
  <div style="text-align:center;margin-bottom:24px">
    <div style="display:inline-block;background:#0f172a;color:#fff;border-radius:6px;padding:3px 10px;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;margin-bottom:8px">Daily Report</div>
    <h1 style="margin:0 0 4px;font-size:26px;font-weight:800;color:{C_TEXT}">Nifty 50 + Sensex Monthly Mover Scanner</h1>
    <div style="color:{C_MUTED};font-size:13px">
      {today} &nbsp;&middot;&nbsp; Target month: <strong>{month}</strong>
      &nbsp;&middot;&nbsp; {days} trading days left &nbsp;&middot;&nbsp; {analysed}/{meta.get('universe', analysed)} unique stocks analysed
    </div>
  </div>

  {card_market}
  {card_bullish}
  {card_top5}

  <!-- Footer -->
  <div style="text-align:center;color:{C_MUTED};font-size:11px;line-height:2;margin-top:8px">
    Generated {meta.get("generated_at","")[:19].replace("T"," ")} UTC
    &nbsp;&middot;&nbsp; Model: multinomial logistic regression, walk-forward validated
    &nbsp;&middot;&nbsp; Data: Yahoo Finance (free, delayed)<br>
    <strong>Educational only &mdash; not investment advice.</strong>
    Past performance does not guarantee future results.
  </div>

</div>
</body>
</html>"""

    # ---- plain text fallback ----
    lines = [
        f"Nifty 50 + Sensex Daily Scanner — {today}",
        "=" * 56,
        f"Nifty 50:  {_price(mkt_close)}  {_pct(mkt_1d)} today  {_pct(mkt_mtd)} MTD",
        f"Trend: {mkt_trend}  RSI: {_safe(mkt_rsi)}  Breadth above 50-DMA: {breadth}/50",
        f"Signals:  SB {sb}  B {b}  N {n}  Be {be}  SBe {sbe}",
        f"Month: {month}  Days left: {days}",
        "",
        f"BULLISH STOCKS WITH TRADE PLANS ({len(bullish)})",
        f"{'Symbol':<12} {'Signal':<16} {'Score':>6}  {'P(↑)':>5}  {'Price':>10}  "
        f"{'Entry':>10}  {'Stop':>10}  {'T1':>10}  {'T2':>10}",
        "-" * 100,
    ]
    for s in bullish:
        tp = s.get("trade_plan") or {}
        lines.append(
            f"{s['symbol']:<12} {s.get('label','—'):<16} {s.get('score',0):>+6.0f}  "
            f"{s.get('p_up',0):>5.0%}  {_price(s.get('price')):>10}  "
            f"{_price(tp.get('entry')):>10}  {_price(tp.get('stop')):>10}  "
            f"{_price(tp.get('target1')):>10}  {_price(tp.get('target2')):>10}"
        )
    lines += [
        "",
        f"TOP 5 BY SCORE",
        "-" * 56,
    ]
    for i, s in enumerate(top5, 1):
        lines.append(
            f"{i}. {s['symbol']:<10} {s.get('label','—'):<16}  "
            f"Score {s.get('score',0):+.0f}  P(↑) {s.get('p_up',0):.0%}  "
            f"RSI {_safe(s.get('rsi'))}  Trend {s.get('trend','—')}"
        )
    lines += [
        "",
        "Educational only — not investment advice.",
        "Nifty 50 + Sensex Monthly Mover Scanner",
    ]
    return html, "\n".join(lines)


def send_daily_report(meta: dict, stocks: list[dict]) -> bool:
    today = meta.get("data_as_of", "today")
    month = meta.get("target_month", "")
    bull_count = sum(1 for s in stocks if s.get("label") in ("Strong Bullish", "Bullish"))
    subject = f"📊 Nifty Scout {today} — {bull_count} bullish stocks | {month}"
    html, text = build_html(meta, stocks)
    ok = email_alerts.send(subject, html, text)
    if ok:
        log.info("Daily report sent for %s", today)
    return ok
