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
const A = boot(); A.ctx.initializeProject();
const body = (e, n) => e.sheets.get(n).data.slice(1);
const h = A.ctx.generateHistoricalData();
test('historique ecrit : ' + h.rows + ' reservations', () => assert(h.rows > 15000 && h.rows === body(A, 'RESERVATIONS').length));
test('message : ' + h.message, () => assert(h.message));
test('aucune anomalie', () => assert.strictEqual(body(A, 'DATA_QUALITY_REPORT').length, 0));
test('reproductible (meme graine, memes donnees)', () => { const B = boot(); B.ctx.initializeProject(); B.ctx.generateHistoricalData(); assert(JSON.stringify(body(B,"RESERVATIONS")) === JSON.stringify(body(A,"RESERVATIONS")), "donnees differentes"); });
test('relance de l\'historique : aucun doublon', () => { assert.strictEqual(A.ctx.generateHistoricalData().rows, 0); assert.strictEqual(body(A, 'RESERVATIONS').length, h.rows); });
test('reprise apres interruption', () => {
  const B = boot(); B.ctx.initializeProject(); B.ctx.generateHistoricalData();
  B.sheets.get('RESERVATIONS').data.length = 8001; delete B.props.LAST_AS_OF;
  B.ctx.generateHistoricalData(); assert(JSON.stringify(body(B,"RESERVATIONS")) === JSON.stringify(body(A,"RESERVATIONS")), "donnees differentes");
});
test('validateData relit la feuille sans anomalie', () => assert.strictEqual(A.ctx.validateData().rows, 0));
const n0 = body(A, 'RESERVATIONS').length;
const r1 = A.ctx.generateNewBookings('2026-12-25');
test('lot de 48 h : ' + r1.rows + ' nouvelles reservations (' + r1.message + ')', () => assert(r1.rows > 0 && body(A, 'RESERVATIONS').length === n0 + r1.rows));
test('relance du meme lot : rien', () => assert.strictEqual(A.ctx.generateNewBookings('2026-12-25').rows, 0));
test('identifiants uniques apres lot', () => assert.strictEqual(new Set(body(A, 'RESERVATIONS').map(r => r[0])).size, n0 + r1.rows));
test('30 lots successifs sans anomalie bloquante', () => {
  for (let d = 27; d <= 85; d += 2) A.ctx.generateNewBookings(new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10));
  assert.strictEqual(A.ctx.validateData().rows, 0);
});
test('journal : aucune erreur', () => assert(body(A, 'EXECUTION_LOG').every(r => r[3] === 'SUCCESS')));
console.log(passed + ' tests reussis ; lignes apres 30 lots : ' + body(A, 'RESERVATIONS').length);
