# Atlantic Sun Resort: Hotel Revenue Management System

> Portfolio simulation. The hotel, guests and figures are **fictitious**.

A 250-room beach resort in Tenerife: booking generator, data quality checks, KPI engine, pickup and forecast,
automated every day in Google Apps Script, reported in a 6-page Data Studio (formerly Looker Studio) dashboard.

**[Live dashboard](https://datastudio.google.com/reporting/c50718b1-25a4-418a-925f-584184e8d78e)**

![Executive overview](images/atlantic-1.png)

## 2026 results (simulation, as of December 2026)
Occupancy 75.2% · ADR €158 · RevPAR €119 · NRevPAR €102

## Recommendations
- **Distribution:** tour operators bring about 36% of room revenue at 22% commission. Test a gradual shift to direct sales.
- **Budget:** July and August closed about 10-13% below budget. Split price effect and volume effect.
- **Room mix:** Standard Double has the lowest occupancy. Check the price gap and upgrade policy before discounting.

## Architecture
`Google Sheets (raw data) -> Apps Script (engine, checks, KPIs) -> reporting tabs -> Data Studio`

| File | Role |
|---|---|
| `00_Config`, `01_Referentials` | parameters, schema, rooms, channels, rates, budget |
| `02_SheetsRepo`, `03_Init` | sheet access, setup |
| `04_Engine` | reproducible demand, pricing, inventory, cancellations |
| `05_Quality` | blocking and warning checks |
| `06_Generate`, `09_Automation` | history, new batch every 48h, daily run, retries, lock, log |
| `07_Metrics`, `08_Reports` | KPIs, pickup, forecast, reporting tables |

## Install
1. Create a Google Sheet, then open Extensions > Apps Script.
2. Copy the files of `src/` into the project (one script file each, same names).
3. Run `initializeProject`, then `generateHistoricalData` (run again while the log says PARTIAL).
4. Run `updateDailyPerformance`, `updatePickupHistory`, `calculateKPIs`.
5. Run `runSimulation` once, then `installAutomation`.
6. Build the dashboard: [guide (French)](docs/fr/Guide_phase_7.md).

## Tests
`for f in tests/*.js; do node $f; done` (Node.js, Google Sheets simulated in memory). See the [test report](docs/TEST_REPORT.md).

## Documentation
[KPI definitions](docs/KPI_DEFINITIONS.md) · [Test report and limits](docs/TEST_REPORT.md) · [Step-by-step guides (French)](docs/fr/)
