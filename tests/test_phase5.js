// Usage : node tests/test_phase34.js  (Google Sheets simule, dates converties comme dans Sheets)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
function boot() {
  const sheets = new Map(), props = {}; let ctx;
  function makeSheet(name) {
    const data = []; let max = 1000;
    let chain0; const chain = { setFontWeight: () => chain, setBackground: () => chain, setFontColor: () => chain };
    return { name, data, getLastRow: () => data.length, getLastColumn: () => data.length ? data[0].length : 0,
      getMaxRows: () => max, getMaxColumns: () => 26, insertColumnsAfter() {}, clearContents() { data.length = 0; }, insertRowsAfter: (a, n) => { max += n; }, setFrozenRows() {}, appendRow: r => data.push(r.slice()),
      getRange: (row, col, n = 1, m = 1) => Object.assign({
        setValues(v) { assert.strictEqual(v.length, n); assert(row + n - 1 <= max, 'depassement ' + name);
          v.forEach((r, i) => { assert.strictEqual(r.length, m); assert(r.every(x => x !== undefined), 'undefined ' + name); data[row - 1 + i] = r.slice(); }); return chain; },
        getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => {
          const v = (data[row - 1 + i] || [])[col - 1 + j] ?? '';
          return row > 1 && typeof v === 'string' && /^\d{4}-\d\d-\d\d( \d\d:\d\d:\d\d)?$/.test(v)
            ? vm.runInContext('new Date(' + Date.parse(v.replace(' ', 'T') + (v.length === 10 ? '' : 'Z')) + ')', ctx) : v; })),
        clearContent() { data.splice(row - 1, n); }
      }, chain) };
  }
  const ss = { getSheetByName: n => sheets.get(n) || null, insertSheet: n => { const s = makeSheet(n); sheets.set(n, s); return s; },
    deleteSheet: s => sheets.delete(s.name), setSpreadsheetTimeZone() {}, getSpreadsheetTimeZone: () => 'Atlantic/Canary' };
  ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { formatDate: (d, z, f) => f.length > 10 ? d.toISOString().slice(0, 19).replace('T', ' ') : d.toISOString().slice(0, 10) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) }
  });
  const file = process.argv[2];
  const files = file ? [file] : fs.readdirSync(path.join(__dirname, '..', 'src')).sort().map(f => path.join(__dirname, '..', 'src', f));
  files.forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }));
  return { ctx, sheets, props };
}
let passed = 0; const test = (l, fn) => { fn(); passed++; console.log('OK  ' + l); };
const A = boot(); const C = A.ctx; C.initializeProject(); C.generateHistoricalData();
const body = n => A.sheets.get(n).data.slice(1);
const asOf = C.dayNum('2026-12-23');
const raw = body('RESERVATIONS');
const alive = raw.filter(r => !['CANCELLED', 'NO_SHOW'].includes(r[19]));
const d1 = C.updateDailyPerformance(), d2 = C.updatePickupHistory(), d3 = C.calculateKPIs();
test('trois fonctions executees : ' + d3.message, () => assert(d1.rows && d2.rows && d3.rows));
for (const n of ['DAILY_PERFORMANCE', 'REP_STAY_FACT', 'REP_BOOKINGS', 'PICKUP_HISTORY', 'REP_PICKUP', 'REP_ACTIVITY', 'KPI_SUMMARY', 'REP_FORECAST']) console.log('    ' + n + ' : ' + body(n).length + ' lignes');
test('recalcul independant : une date (2026-08-10)', () => {
  const d = C.dayNum('2026-08-10'), s = alive.filter(r => C.dayNum(r[2]) <= d && d < C.dayNum(r[3]));
  const rev = s.reduce((t, r) => t + r[16] / r[4], 0), row = body('DAILY_PERFORMANCE').find(r => r[0] === '2026-08-10');
  assert.strictEqual(row[2], s.length); assert(Math.abs(row[5] - rev) < 0.01); assert(Math.abs(row[6] - rev / s.length) < 0.01); assert(Math.abs(row[7] - rev / 250) < 0.01);
});
test('RevPAR = ADR x occupation chaque mois', () => body('KPI_SUMMARY').filter(r => r[4] > 0).forEach(r => assert(Math.abs(r[8] - r[7] * r[4] / r[3]) < 0.02)));
test('jamais plus de 250 chambres vendues', () => assert(body('DAILY_PERFORMANCE').every(r => r[2] + r[3] <= 250)));
test('pickup 7 j = OTB aujourd\'hui - OTB il y a 7 jours (recalcul)', () => {
  const day = '2027-02-15', d = C.dayNum(day);
  const otb = s => raw.filter(r => C.dayNum(r[1]) <= s && (!r[20] || C.dayNum(r[20]) > s) && C.dayNum(r[2]) <= d && d < C.dayNum(r[3])).length;
  const row = body('REP_PICKUP').find(r => r[0] === day);
  assert.strictEqual(row[1], otb(asOf)); assert.strictEqual(row[4], otb(asOf) - otb(asOf - 7));
});
test('forecast entre 0 et 250, inventaire restant >= 0', () => assert(body('REP_FORECAST').every(r => r[5] >= 0 && r[5] <= 250 && r[7] >= 0)));
test('relance : memes tables, pas de snapshot en double', () => {
  const before = JSON.stringify([...A.sheets].filter(([n]) => n !== 'EXECUTION_LOG').map(([n, s]) => s.data));
  C.updateDailyPerformance(); C.updatePickupHistory(); C.calculateKPIs();
  assert(before === JSON.stringify([...A.sheets].filter(([n]) => n !== 'EXECUTION_LOG').map(([n, s]) => s.data)));
});
test('apres un nouveau lot, tout se recalcule', () => { C.generateNewBookings('2026-12-25'); C.updateDailyPerformance(); C.updatePickupHistory(); C.calculateKPIs(); assert(body('PICKUP_HISTORY').some(r => r[0] === '2026-12-25' && r[4] === 'OBSERVED')); });
console.log(passed + ' tests reussis');
const k = body('KPI_SUMMARY').filter(r => r[1] === 'ACTUAL' && String(r[0]).startsWith('2026'));
const sum = i => k.reduce((t, r) => t + r[i], 0);
const av = sum(3), sold = sum(4), rev = sum(6);
console.log('2026 realise: occ', (sold / av).toFixed(3), 'ADR', (rev / sold).toFixed(2), 'RevPAR', (rev / av).toFixed(2), 'CA', Math.round(rev), 'budget', Math.round(sum(21)));
console.log('NRevPAR', (k.reduce((t, r) => t + r[9] * r[3], 0) / av).toFixed(2));
for (const r of body('REP_FORECAST').filter((r, i) => [15, 45, 75, 180].includes(i))) console.log('forecast', r[0], 'otb', r[1], 'fc', r[5], 'bud', r[8]);

const all = C.readRows_('RESERVATIONS').map(C.toObject_), ctx = C.loadContext_();
const P = C.prepare_(ctx, all), cut = C.dayNum('2026-09-23');
const known = P.filter(p => p.b <= cut).map(p => Object.assign({}, p, p.cx !== null && p.cx > cut ? { cx: null, lost: false } : {}, p.r.reservation_status === 'NO_SHOW' && p.a >= cut ? { lost: false } : {}));
const fc = C.forecastTable(ctx, known, [], [], cut);
for (const [a, b] of [[0, 30], [30, 60], [60, 90]]) {
  let err = 0, errOtb = 0, act = 0;
  for (let i = a; i < b; i++) {
    const d = cut + i, real = P.filter(p => !p.lost && p.a <= d && d < p.o).length;
    err += Math.abs(fc[i][5] - real); errOtb += Math.abs(fc[i][1] - real); act += real;
  }
  console.log('backtest J+' + a + '-' + b + ' : erreur forecast', (100 * err / act).toFixed(1) + '%', '| erreur si OTB seul', (100 * errOtb / act).toFixed(1) + '%');
}
