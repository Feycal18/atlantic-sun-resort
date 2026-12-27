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
const body = n => A.sheets.get(n).data.slice(1);
const day = i => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10);
const count = () => body('RESERVATIONS').length;
test('installation : un seul declencheur, meme relancee', () => { C.installAutomation(); C.installAutomation(); assert.strictEqual(A.triggers.length, 1); });
const n0 = count();
test('jour 1 : statuts seuls, aucune nouvelle reservation', () => { assert.strictEqual(C.runSimulation(day(1)), 'SUCCESS'); assert.strictEqual(count(), n0); assert.strictEqual(A.props.LAST_AS_OF, day(1)); });
test('jour 2 : nouveau lot', () => { assert.strictEqual(C.runSimulation(day(2)), 'SUCCESS'); assert(count() > n0); assert.strictEqual(A.props.LAST_BATCH, day(2)); });
test('relance le meme jour : rien ne change', () => { const n = count(), p = body('PICKUP_HISTORY').length; assert.strictEqual(C.runSimulation(day(2)), 'ALREADY_DONE'); assert.strictEqual(count(), n); assert.strictEqual(body('PICKUP_HISTORY').length, p); });
test('reprise en plusieurs executions si le temps manque', () => {
  C.ASR_STEP_BUDGET_MS = -1; let r = C.runSimulation(day(3)), k = 0;
  while (r === 'CONTINUE') { r = C.resumeSimulation(); k++; }
  C.ASR_STEP_BUDGET_MS = 150000; assert.strictEqual(r, 'SUCCESS'); assert.strictEqual(k, 4); assert.strictEqual(A.triggers.length, 1);
});
test('erreur : 3 essais puis e-mail', () => {
  const real = C.updateDailyPerformance; C.updateDailyPerformance = () => { throw new Error('panne simulee'); };
  assert.strictEqual(C.runSimulation(day(4)), 'RETRY'); assert.strictEqual(C.resumeSimulation(), 'RETRY'); assert.strictEqual(C.resumeSimulation(), 'FAILED');
  assert.strictEqual(A.mails.length, 1); assert.strictEqual(A.triggers.length, 1); C.updateDailyPerformance = real;
});
test('le lendemain, le systeme repart seul', () => assert.strictEqual(C.runSimulation(day(5)), 'SUCCESS'));
test('30 jours consecutifs sans erreur ni anomalie', () => {
  for (let i = 6; i <= 35; i++) assert.strictEqual(C.runSimulation(day(i)), 'SUCCESS', day(i));
  assert.strictEqual(C.validateData().rows, 0);
  assert.strictEqual(new Set(body('RESERVATIONS').map(r => r[0])).size, count());
});
test('pickup 1 jour = recalcul apres les lots', () => {
  const asOf = C.dayNum(A.props.LAST_AS_OF), d = asOf + 40, raw = body('RESERVATIONS');
  const otb = s => raw.filter(r => C.dayNum(r[1]) <= s && (!r[20] || C.dayNum(r[20]) > s) && C.dayNum(r[2]) <= d && d < C.dayNum(r[3])).length;
  const row = body('REP_PICKUP').find(r => r[0] === C.dayStr(d));
  assert.strictEqual(row[3], otb(asOf) - otb(asOf - 1)); assert.strictEqual(row[4], otb(asOf) - otb(asOf - 7));
});
test('aucun snapshot en double', () => { const k = body('PICKUP_HISTORY').map(r => r[0] + r[1]); assert.strictEqual(new Set(k).size, k.length); });
test('suppression des declencheurs', () => { C.removeAutomation(); assert.strictEqual(A.triggers.length, 0); });
console.log(passed + ' tests reussis ; reservations : ' + count() + ' ; snapshots : ' + body('PICKUP_HISTORY').length);
