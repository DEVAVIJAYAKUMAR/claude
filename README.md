# Strike Board — Local-first chart and replay workstation

A responsive, local-first charting and paper-replay workspace. It does not connect to a broker or send orders.

## Run locally

Requires Node.js 20+.

```bash
npm install
npm run dev
```

## Prepare the historical 5-minute CSV packs

The project includes a builder that downloads public 1-minute index CSVs and converts them into 5-minute OHLCV CSVs aligned to the Indian market open (09:15 IST).

```bash
npm run data:build
```

Generated files are written to `public/data/`:

- `nifty_5m_2025.csv`
- `nifty_5m_2026.csv`
- `sensex_5m_2025.csv`
- `sensex_5m_2026.csv`

The app automatically loads available packs into localStorage on first launch. Use the `2025–26`, `2025`, and `2026` selector above the chart to filter the loaded history. 2026 is a year-to-date dataset; any month not yet published by the source repository is skipped and reported by the builder. Re-run `npm run data:build` later to refresh it.

### Data sources and limitations

- NIFTY 50: [technovusin/nifty50-historical-data](https://github.com/technovusin/nifty50-historical-data)
- SENSEX: [technovusin/sensex-historical-data](https://github.com/technovusin/sensex-historical-data)

Both repositories describe their data as 1-minute intraday OHLC, with 2025 yearly files and 2026 monthly files. Their repositories provide MIT-licensed source material. Check their README and license files for current coverage and attribution details. The 2025 source files may not contain index volume; missing volume is represented as `0`, not estimated. The 2026 monthly files include a volume field according to the source documentation.

The builder skips unavailable monthly files and does not synthesize missing candles. Review the console output and generated CSV date ranges before relying on a dataset. Market data is provided as-is and may contain gaps or errors.

## CSV format

The app accepts `datetime,open,high,low,close,volume` and common aliases such as `Timestamp`, `Epoch`, `o`, `h`, `l`, `c`, and `vol`. Naive timestamps are interpreted as IST. Unix timestamps are treated as absolute instants.

## Included features

- NIFTY 50 and SENSEX historical chart views.
- 5m, 15m, 30m, 1h, 4h, and 1D aggregation from the 5-minute base data.
- Year filter for 2025 and 2026.
- CSV import and local localStorage persistence.
- Horizontal line (one click), rectangle/trendline (two clicks), and Long/Short RR (entry, stop, target clicks with price-order validation).
- Drawing undo and clear, chart replay controls, save/resume sessions.
- Separate CE and PE premium chart panels with individual CSV imports and replay-time cutoff.
- Simulated paper positions, journal, estimated brokerage input, and local JSON backup/restore.
- Responsive dark workstation layout and PWA caching for generated CSV packs.

## Build

To build with fresh downloadable data:

```bash
npm run build:with-data
```

To build the app using data packs already present (or without data packs):

```bash
npm run build
npm run preview
```

GitHub Pages deployment for this repository uses the `/CSVTR/` base path when the build runs in GitHub Actions. Local Vite development uses `/`.

## Important limitations

- No live market feed, live option-chain feed, broker connection, or real order execution.
- CE/PE premium charts require separate contract CSVs; option premiums are not generated from index data.
- Replay synchronization filters premium candles to the selected index timestamp; missing bars are not invented.
- Drawings are click-to-create; drag-to-edit handles are not included.
- Brokerage is entered as one estimated round-trip amount per paper position.
- Each browser/device has its own localStorage. Export JSON backups to move data between devices.
