# Strike Board – Local-first personal trading workstation

## Run
Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open the localhost URL shown by Vite. For an Android phone on the same Wi-Fi, use the network URL printed by Vite. For production/offline PWA testing:

```bash
npm run build
npm run preview
```

PWA installation requires HTTPS or localhost. Each device has its own IndexedDB database; use JSON export/import to move data between devices.

## Deploy and install
Every push to `main` builds the app and deploys it to GitHub Pages. The published app URL is:

`https://DEVAVIJAYAKUMAR.github.io/claude/`

In the repository's **Settings → Pages**, set the build and deployment source to **GitHub Actions**. After the first successful workflow run, open the URL over HTTPS. In Chrome or Edge, use the install icon in the address bar or the browser menu's **Install app** option; on Android, choose **Install app** or **Add to Home screen**.

The app is a local-first PWA. Data is stored separately in each browser/device, so use JSON export/import to transfer backups. It is not a GitHub App that can be installed into a GitHub account or organization.

## CSV format
Required columns (case-insensitive): `datetime,open,high,low,close,volume`. `timestamp`, `time`, `date`, `o`, `h`, `l`, `c`, `vol` are also accepted. Timestamps may be ISO date/time or Unix seconds/milliseconds.

## Implemented
- Responsive dark trading workstation for desktop and mobile.
- NIFTY 50 and SENSEX index datasets.
- Candlestick charts with timeframe aggregation.
- CSV import and local IndexedDB persistence.
- Chart drawings: horizontal line, rectangle, trendline, Long RR and Short RR. Click entry, stop-loss, target for RR; click two points for rectangle/trendline.
- Replay play/pause, step, timeline, speed, save and resume sessions.
- Separate CE and PE premium chart panels with individual CSV imports and index-timestamp cutoff synchronization.
- Paper trades with long/short, entry, stop, target, quantity, brokerage and realized P&L.
- During replay, stop/target fills are simulated from candle high/low; if both are touched in one candle, stop-loss is assumed first (conservative assumption).
- Trading journal.
- Full JSON backup export and restore.
- PWA service worker configuration.

## Important limitations
- Initial chart candles are synthetic demo data. Import actual historical CSV before analysis.
- CE/PE charts require their own premium candle CSV files. The app does not fetch live option-chain data.
- Index/premium synchronization filters premium candles to the selected index replay timestamp. It does not invent missing bars.
- Drawings are created by chart clicks; drag-to-edit handles are not included in this build.
- Brokerage is entered as a single estimated round-trip charge per paper position; configure it to match your assumptions.
- This is a paper-trading and charting tool, not a broker-connected execution platform or financial advice.
- Browser storage is local to the origin/device and can be deleted by clearing site data. Export backups regularly.
