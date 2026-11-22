"""
Transparent ML model: multinomial logistic regression (scikit-learn) pooled across all
stocks, validated with an expanding-window walk-forward (train only on months strictly
before the month being predicted).
"""
from __future__ import annotations

import logging

import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import log_loss
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

import config
from features import FEATURE_LABELS, FEATURES

log = logging.getLogger(__name__)
CLASSES = [0, 1, 2]  # down, flat, up


def make_model() -> Pipeline:
    return Pipeline([
        ("impute", SimpleImputer(strategy="median")),   # graceful with missing values
        ("scale", StandardScaler()),
        ("logreg", LogisticRegression(C=config.LOGREG_C, max_iter=1000)),
    ])


def _proba(model: Pipeline, X: pd.DataFrame) -> np.ndarray:
    """Probabilities in fixed [down, flat, up] order even if a class was absent in training."""
    p = model.predict_proba(X)
    out = np.zeros((len(X), 3))
    for j, c in enumerate(model.classes_):
        out[:, int(c)] = p[:, j]
    return out


def walk_forward(samples: pd.DataFrame, n_months: int) -> pd.DataFrame:
    """Out-of-sample predictions for the last `n_months` complete months."""
    train_all = samples[samples["y"].notna()]
    months = sorted(train_all["period"].unique())
    test_months = months[-n_months:]
    parts = []
    for m in test_months:
        tr = train_all[train_all["period"] < m]
        te = train_all[train_all["period"] == m]
        if len(tr) < config.MIN_TRAIN_ROWS or te.empty:
            continue
        model = make_model().fit(tr[FEATURES], tr["y"].astype(int))
        p = _proba(model, te[FEATURES])
        prior = tr["y"].astype(int).value_counts(normalize=True).reindex(CLASSES, fill_value=0).values
        part = te.copy()
        part[["p_down", "p_flat", "p_up"]] = p
        part[["prior_down", "prior_flat", "prior_up"]] = np.tile(prior, (len(te), 1))
        parts.append(part)
        log.info("walk-forward %s: train=%d test=%d", m, len(tr), len(te))
    return pd.concat(parts) if parts else pd.DataFrame()


def _norm(P: np.ndarray) -> np.ndarray:
    P = np.clip(P, 1e-6, 1)
    return P / P.sum(axis=1, keepdims=True)


def _acc(df: pd.DataFrame) -> dict:
    if df.empty:
        return {"n": 0, "accuracy": None, "baseline_accuracy": None,
                "log_loss": None, "baseline_log_loss": None}
    y = df["y"].astype(int).values
    P = df[["p_down", "p_flat", "p_up"]].values
    B = df[["prior_down", "prior_flat", "prior_up"]].values
    return {
        "n": int(len(df)),
        "accuracy": float((P.argmax(1) == y).mean()),
        "baseline_accuracy": float((B.argmax(1) == y).mean()),
        "log_loss": float(log_loss(y, _norm(P), labels=CLASSES)),
        "baseline_log_loss": float(log_loss(y, _norm(B), labels=CLASSES)),
    }


def first_day_rows(df: pd.DataFrame) -> pd.DataFrame:
    """Rows on each stock's first trading day of each month (a full-month-ahead forecast)."""
    return df.sort_index().groupby(["symbol", "period"], group_keys=False).head(1)


def calibration(df: pd.DataFrame, col: str, cls: int) -> list[dict]:
    bins = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 1.01]
    out = []
    y = (df["y"].astype(int) == cls)
    cut = pd.cut(df[col], bins, right=False)
    for b, g in df.groupby(cut, observed=True):
        out.append({"bin": f"{int(b.left*100)}-{min(int(b.right*100),100)}%",
                    "predicted": float(g[col].mean()), "observed": float(y[g.index].mean()),
                    "n": int(len(g))})
    return out


def metrics(oos: pd.DataFrame) -> dict:
    """Honest out-of-sample scorecard."""
    if oos.empty:
        return {"available": False}
    som_df = first_day_rows(oos).reset_index(drop=True)
    oos = oos.reset_index(drop=True)
    pred = oos[["p_down", "p_flat", "p_up"]].values.argmax(1)
    y = oos["y"].astype(int).values

    def precision(cls):
        mask = pred == cls
        return {"n": int(mask.sum()), "hit_rate": float((y[mask] == cls).mean()) if mask.any() else None,
                "base_rate": float((y == cls).mean())}

    p_move = oos["p_up"] + oos["p_down"]
    moved = y != 1
    hi = p_move >= 0.6
    phases = []
    for name, lo, hi_ in (("Early month (15+ trading days left)", 15, 99),
                          ("Mid month (7-14 days left)", 7, 14),
                          ("Late month (0-6 days left)", 0, 6)):
        sub = oos[(oos["days_left"] >= lo) & (oos["days_left"] <= hi_)]
        phases.append({"phase": name, **_acc(sub)})

    return {
        "available": True,
        "test_months": [str(p) for p in sorted(oos["period"].unique())],
        "all_days": _acc(oos),
        "start_of_month": _acc(som_df),
        "by_phase": phases,
        "up_calls": precision(2),
        "down_calls": precision(0),
        "mover_calls": {"n": int(hi.sum()),
                         "hit_rate": float(moved[hi.values].mean()) if hi.any() else None,
                         "base_rate": float(moved.mean())},
        "calibration_up": calibration(som_df, "p_up", 2),
        "calibration_down": calibration(som_df, "p_down", 0),
        "class_balance": {"down": float((y == 0).mean()), "flat": float((y == 1).mean()),
                          "up": float((y == 2).mean())},
    }


def fit_final(samples: pd.DataFrame) -> Pipeline:
    tr = samples[samples["y"].notna()]
    return make_model().fit(tr[FEATURES], tr["y"].astype(int))


def predict(model: Pipeline, rows: pd.DataFrame) -> np.ndarray:
    return _proba(model, rows[FEATURES])


def coefficients(model: Pipeline) -> list[dict]:
    """Standardised coefficients: effect of a +1 std move in a feature on each class's log-odds."""
    lr = model.named_steps["logreg"]
    coef = np.zeros((3, len(FEATURES)))
    for j, c in enumerate(lr.classes_):
        coef[int(c)] = lr.coef_[j]
    return [{"feature": f, "label": FEATURE_LABELS[f], "down": float(coef[0, i]),
             "flat": float(coef[1, i]), "up": float(coef[2, i])} for i, f in enumerate(FEATURES)]


def drivers(model: Pipeline, row: pd.DataFrame, top: int = 5) -> list[dict]:
    """Per-stock explanation: which features pushed the model towards UP vs DOWN today."""
    lr = model.named_steps["logreg"]
    z = model.named_steps["scale"].transform(model.named_steps["impute"].transform(row[FEATURES]))[0]
    coef = np.zeros((3, len(FEATURES)))
    for j, c in enumerate(lr.classes_):
        coef[int(c)] = lr.coef_[j]
    contrib = (coef[2] - coef[0]) * z  # log-odds of up vs down
    order = np.argsort(-np.abs(contrib))[:top]
    out = []
    for i in order:
        raw = row[FEATURES[i]].iloc[0]
        out.append({"feature": FEATURES[i], "label": FEATURE_LABELS[FEATURES[i]],
                    "value": None if pd.isna(raw) else float(raw), "contribution": float(contrib[i])})
    return out
