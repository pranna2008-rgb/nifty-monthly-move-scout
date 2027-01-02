import { createFileRoute } from "@tanstack/react-router";

import { SITE } from "@/config/site";

export const Route = createFileRoute("/methodology")({
  head: () => ({
    meta: [
      { title: "Methodology & limitations — Nifty 50 + Sensex Monthly Mover Scanner" },
      { name: "description", content: "Data sources, indicators, the logistic-regression model, walk-forward validation, the signal score and its limitations." },
      { property: "og:title", content: "Methodology — Nifty 50 + Sensex Monthly Mover Scanner" },
      { property: "og:description", content: "How the scanner works and what it cannot do." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Methodology,
});

const SECTIONS: { title: string; body: string[] }[] = [
  { title: "Data", body: [
    "About 10 years of daily open, high, low, close and volume for the unique stocks in the Nifty 50 and Sensex, plus the Nifty 50 index, from free Yahoo Finance data (.NS tickers).",
    "The dashboard can show Nifty 50, Sensex, or both. A stock shared by both indices is analyzed once in the combined view; the editable lists are in pipeline/config.py.",
    "A GitHub Action refreshes everything once per trading day after the 3:30 PM IST close and saves JSON files the website reads. If the download fails, the previous day's data stays online.",
  ]},
  { title: "Indicators", body: [
    "RSI(14), MACD(12,26,9), 20/50/200-day moving averages, Bollinger Bands(20,2), ATR(14), ADX(14) with +DI/−DI, 20-day vs 50-day volume, and distance from the 52-week high and low.",
    "Relative strength = stock return minus Nifty 50 return over 1, 3 and 6 months.",
  ]},
  { title: "Monthly behaviour & seasonality", body: [
    "A month's move is measured from its first trading-day close to its last close. We count how often it finished ≥ +2% or ≤ −2%, the average high-to-low range, and how the stock did in the same calendar month in earlier years.",
  ]},
  { title: "Model", body: [
    "A multinomial logistic regression (scikit-learn), trained on all unique stocks together, estimates P(≥ +2%), P(≤ −2%) and P(within ±2%) for month-end. Inputs are the indicators above, month-to-date change, trading days left, distance to the ±2% lines in volatility units, past monthly behaviour and Nifty 50 context.",
    "Walk-forward validation: for each of the last 36 months the model is trained only on earlier months and tested on that month. Accuracy is compared with a naive baseline that always predicts the most common outcome.",
  ]},
  { title: "Signal score (−100 to +100)", body: [
    "Sum of points: model tilt P(up) − P(down) (40), moving-average trend (12), ADX direction (8), RSI (8), MACD (7), relative strength (15), seasonality (10).",
    "Labels: ≥ 40 Strong Bullish, ≥ 15 Bullish, between −15 and 15 Neutral, ≤ −15 Bearish, ≤ −40 Strong Bearish. Confidence blends how much the factors agree, how decisive the probabilities are, and how much history exists.",
  ]},
  { title: "ATR trade plan (bullish stocks)", body: [
    "For stocks rated Bullish or Strong Bullish: entry = last close (a better 'buy on dip' zone reaches 0.5× ATR below it), stop loss = entry − 1.5× ATR(14), Target 1 = entry + 1.5× ATR (1:1), Target 2 = entry + 3× ATR (1:2).",
    "ATR is the average daily high-to-low range over 14 days, so levels are wider for volatile stocks. We also compare Target 1 with the typical move left in the month (ATR × √trading days left). The backtest page replays these levels on past signals.",
  ]},
  { title: "Limitations", body: [
    "At the start of a month the model has shown little or no edge over the naive baseline. Late in the month it looks accurate mainly because most of the month's move has already happened.",
    "Free data can be delayed, adjusted or wrong. Holidays are approximated. News, results, corporate actions and costs are not modelled. Past patterns can stop working at any time.",
  ]},
];

function Methodology() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <div>
        <div className="eyebrow">How it works</div>
        <h1 className="mt-2 font-display text-3xl font-semibold sm:text-4xl">Methodology & limitations</h1>
      </div>
      {SECTIONS.map((s) => (
        <section key={s.title} className="panel p-5">
          <h2 className="font-display text-xl font-semibold">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p.slice(0, 24)} className="mt-3 text-sm leading-relaxed text-muted-foreground">{p}</p>
          ))}
        </section>
      ))}
      <p className="rounded-md bg-warning-soft p-4 text-sm font-medium text-warning-foreground">{SITE.disclaimer}</p>
    </div>
  );
}
