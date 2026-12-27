// Usage : node tests/test_phase34.js  (Google Sheets simule, dates converties comme dans Sheets)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
function boot() {
  const sheets = new Map(), props = {}, triggers = [], mails = []; let ctx;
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
    ScriptApp: {
      newTrigger: fn => { const t = { getHandlerFunction: () => fn }; const b = new Proxy({}, { get: (o, k) => k === 'create' ? () => { triggers.push(t); return t; } : () => b }); return b; },
      getProjectTriggers: () => triggers.slice(), deleteTrigger: t => triggers.splice(triggers.indexOf(t), 1) },
    MailApp: { sendEmail: (to, subject, body) => mails.push(body) }, Session: { getEffectiveUser: () => ({ getEmail: () => 'test@example.com' }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) }
  });
  const file = process.argv[2];
  const files = file ? [file] : fs.readdirSync(path.join(__dirname, '..', 'src')).sort().map(f => path.join(__dirname, '..', 'src', f));
  files.forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f }));
  return { ctx, sheets, props, triggers, mails };
}
let passed = 0; const test = (l, fn) => { fn(); passed++; console.log('OK  ' + l); };
const A = boot(), C = A.ctx; C.initializeProject(); C.generateHistoricalData();
C.updateDailyPerformance(); C.updatePickupHistory(); C.calculateKPIs();
const rows = n => { const d = A.sheets.get(n).data; return d.slice(1).map(r => Object.fromEntries(d[0].map((h, i) => [h, r[i]]))); };
const sum = (a, k) => a.reduce((s, r) => s + Number(r[k]), 0);
const day = v => C.dayStr(C.dayNum(v));
const rd = rows('REP_ROOM_DAY'), daily = rows('DAILY_PERFORMANCE');
test('occupation par categorie = DAILY_PERFORMANCE', () => daily.forEach(d => {
  const x = rd.filter(r => day(r.stay_date) === day(d.business_date));
  assert.strictEqual(sum(x, 'available_rooms'), 250); assert.strictEqual(sum(x, 'sold_rooms'), +d.occupied_rooms);
  assert.strictEqual(sum(x, 'arrivals'), +d.arrivals); assert.strictEqual(sum(x, 'out_of_order_rooms'), +d.out_of_order_rooms);
  assert(Math.abs(sum(x, 'room_revenue') - d.room_revenue) < 1);
  x.forEach(r => assert(+r.sold_rooms <= +r.available_rooms - +r.out_of_order_rooms));
}));
test('REP_BOOKINGS : taux et tranches', () => { const b = rows('REP_BOOKINGS'); b.forEach(r => { assert(r.lead_bucket); assert(+r.is_stay + +r.is_cancelled <= 1); }); });
test('courbe de reservation a J-0 = occupation moyenne realisee', () => {
  const c = rows('REP_BOOKING_CURVE').find(r => day(r.stay_month) === '2026-08-01' && +r.days_before === 0);
  const aug = daily.filter(d => day(d.business_date).startsWith('2026-08'));
  console.log('    J0 ' + c.avg_rooms_otb + ' / occupe moyen ' + (sum(aug, 'occupied_rooms') / aug.length).toFixed(1));
  assert(Math.abs(c.avg_rooms_otb - sum(aug, 'occupied_rooms') / aug.length) < 8);
});
test('horizons du forecast', () => assert.strictEqual(rows('REP_FORECAST').filter(r => r.horizon === '1. 0-30').length, 30));
test('initializeProject relancee apres les rapports : en-tetes compatibles', () => C.initializeProject());
console.log(passed + ' tests reussis');
for (const n of ['REP_ROOM_DAY', 'REP_BOOKING_CURVE']) console.log('    ' + n + ' : ' + rows(n).length + ' lignes');
