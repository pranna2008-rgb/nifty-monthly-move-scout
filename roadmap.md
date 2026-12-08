# Roadmap
- [x] Nifty 50 scanner: dashboard, stock pages, backtest, methodology, daily GitHub Action
- [x] ATR trade plan for bullish stocks (entry, stop 1.5×ATR, targets 1.5× / 3× ATR) + backtest of the levels
- [x] Intraday price + level check during NSE hours (pipeline/live_check.py → public/data/live.json)
- [x] Browser alerts when a bullish stock reaches its buy zone, stop loss, Target 1 or Target 2
- [x] Detect and display bullish stocks retesting their entry zone; add retest browser alerts
- [x] Move free intraday checks from hourly to about every 15 minutes on market days
- [ ] Email alerts: recipient confirmed; waiting for a verified sender domain
- [ ] True real-time/Pusher-style streaming: waiting for the user's free vs paid data choice
