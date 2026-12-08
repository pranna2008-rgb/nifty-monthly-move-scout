"""
Email delivery using the Resend API (https://resend.com).

Setup — takes about 2 minutes:
  1. Sign up for a free account at https://resend.com (3,000 emails/month free).
  2. Go to API Keys → Create API Key → copy it.
  3. In your GitHub repo → Settings → Secrets and variables → Actions → New repository secret:
       Name:  RESEND_API_KEY
       Value: re_xxxxxxxxxxxx  (paste your key)
  That's it. No SMTP, no Gmail password, no domain verification needed.

The FROM address on the free tier is  Nifty Scout <onboarding@resend.dev>.
To use a custom FROM later, add your domain in the Resend dashboard and set
the RESEND_FROM env var in the workflow.
"""
from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request

log = logging.getLogger("email_alerts")

_API_URL = "https://api.resend.com/emails"


def _creds() -> tuple[str, str, str]:
    """Return (api_key, from_addr, to_addr). Raises EnvironmentError if api_key missing."""
    api_key  = os.environ.get("RESEND_API_KEY", "").strip()
    from_    = os.environ.get("RESEND_FROM", "Nifty Scout <onboarding@resend.dev>").strip()
    to_addr  = os.environ.get("ALERT_EMAIL", "pranna2008@gmail.com").strip()
    if not api_key:
        raise EnvironmentError("RESEND_API_KEY is not set")
    return api_key, from_, to_addr


def _send(subject: str, html: str, text: str) -> None:
    """POST one email to the Resend API. Raises on HTTP errors."""
    api_key, from_, to_addr = _creds()
    payload = json.dumps({
        "from":    from_,
        "to":      [to_addr],
        "subject": subject,
        "html":    html,
        "text":    text,
    }).encode("utf-8")
    req = urllib.request.Request(
        _API_URL,
        data=payload,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type":  "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        body = resp.read().decode()
    log.info("Resend accepted email → %s  (id=%s)", to_addr, json.loads(body).get("id", "?"))


def send(subject: str, html: str, text: str) -> bool:
    """Try to send one email. Returns True on success; logs and returns False on any error."""
    try:
        _send(subject, html, text)
        return True
    except EnvironmentError as e:
        log.debug("Email skipped (%s) — add RESEND_API_KEY secret to enable.", e)
        return False
    except urllib.error.HTTPError as e:
        body = e.read().decode() if e.fp else ""
        log.warning("Resend HTTP %s: %s", e.code, body)
        return False
    except Exception as e:
        log.warning("Email failed: %s", e)
        return False
