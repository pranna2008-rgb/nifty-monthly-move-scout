"""Index membership lists remain distinct while shared stocks appear once."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import config  # noqa: E402


def test_index_lists_have_expected_constituent_counts():
    assert len(config.TICKERS) == 50
    assert len(config.SENSEX_TICKERS) == 30


def test_combined_membership_deduplicates_shared_stocks():
    rows = config.ticker_universe()
    symbols = [symbol for symbol, _, _, _ in rows]
    memberships = {symbol: indices for symbol, _, _, indices in rows}

    assert len(symbols) == len(set(symbols))
    assert memberships["SHRIRAMFIN"] == ("Nifty 50", "Sensex")
    assert "TRENT" not in config.universe_symbols()["sensex"]


def test_selector_combined_list_is_a_unique_union():
    universes = config.universe_symbols()
    combined = universes["both"]

    assert len(combined) == len(set(combined))
    assert set(combined) == set(universes["nifty50"]) | set(universes["sensex"])