"""The daily rebuild must leave the intraday price file (live.json) in place.

Reason: the 15-minute checks write public/data/live.json, and the browser alerts
read it. If the evening rebuild deleted it, alerts would have nothing to read
until the next morning's first check.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_data  # noqa: E402


def _new_build(tmp_path: Path) -> Path:
    """A stand-in for the folder the builder just wrote its fresh files into."""
    tmp = tmp_path / "new"
    (tmp / "stocks").mkdir(parents=True)
    (tmp / "meta.json").write_text('{"fresh":true}')
    (tmp / "summary.json").write_text('{"stocks":[]}')
    (tmp / "stocks" / "RELIANCE.json").write_text('{"ok":true}')
    return tmp


def test_publish_keeps_live_json(tmp_path):
    out = tmp_path / "data"
    (out / "stocks").mkdir(parents=True)
    (out / "live.json").write_text('{"last_bar":"2026-12-08T10:00:00Z"}')
    (out / "meta.json").write_text('{"old":true}')

    build_data.publish_files(_new_build(tmp_path), out)

    assert (out / "live.json").read_text() == '{"last_bar":"2026-12-08T10:00:00Z"}'


def test_publish_replaces_rebuilt_files(tmp_path):
    out = tmp_path / "data"
    (out / "stocks").mkdir(parents=True)
    (out / "meta.json").write_text('{"old":true}')
    (out / "stocks" / "OLD.json").write_text('{"stale":true}')

    build_data.publish_files(_new_build(tmp_path), out)

    assert (out / "meta.json").read_text() == '{"fresh":true}'
    assert (out / "summary.json").read_text() == '{"stocks":[]}'
    assert (out / "stocks" / "RELIANCE.json").read_text() == '{"ok":true}'
    assert not (out / "stocks" / "OLD.json").exists()


def test_publish_creates_missing_folder(tmp_path):
    out = tmp_path / "data"

    build_data.publish_files(_new_build(tmp_path), out)

    assert (out / "meta.json").read_text() == '{"fresh":true}'
    assert (out / "stocks").is_dir()
