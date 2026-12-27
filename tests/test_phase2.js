// Usage : node tests/test_phase2.js  (Google Sheets simule en memoire)
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
function makeSheet(name) {
  const data = [];
  const chain = { setFontWeight: () => chain, setBackground: () => chain, setFontColor: () => chain };
  return {
    name, data,
    getLastRow: () => data.length,
    getLastColumn: () => data.length ? data[0].length : 0,
    setFrozenRows() {},
    appendRow: r => data.push(r.slice()),
    getRange: (row, col, n = 1, m = 1) => Object.assign({
      setValues(v) {
        assert.strictEqual(v.length, n); v.forEach(r => assert.strictEqual(r.length, m, name + ': largeur'));
        v.forEach((r, i) => { data[row - 1 + i] = r.slice(); }); return chain;
      },
      getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: m }, (_, j) => (data[row - 1 + i] || [])[col - 1 + j] ?? ''))
    }, chain)
  };
}
const sheets = new Map([['Sheet1', makeSheet('Sheet1')]]);
let tz = 'Etc/GMT';
const ss = {
  getSheetByName: n => sheets.get(n) || null,
  insertSheet: n => { const s = makeSheet(n); sheets.set(n, s); return s; },
  deleteSheet: s => sheets.delete(s.name),
  setSpreadsheetTimeZone: z => { tz = z; }, getSpreadsheetTimeZone: () => tz
};
const ctx = vm.createContext({
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
  Utilities: { formatDate: d => d.toISOString().slice(0, 10) }
});
const src = path.join(__dirname, '..', 'src');
fs.readdirSync(src).sort().forEach(f => vm.runInContext(fs.readFileSync(path.join(src, f), 'utf8'), ctx, { filename: f }));

let passed = 0;
const test = (label, fn) => { fn(); passed++; console.log('OK  ' + label); };
const rows = n => sheets.get(n).data.slice(1);
ctx.initializeProject();

test('15 onglets crees, feuille vide supprimee', () => { assert.strictEqual(sheets.size, 17); assert(!sheets.has('Sheet1')); });
test('fuseau Atlantic/Canary', () => assert.strictEqual(tz, 'Atlantic/Canary'));
test('250 chambres, identifiants uniques', () => { assert.strictEqual(rows('ROOMS').length, 250); assert.strictEqual(new Set(rows('ROOMS').map(r => r[0])).size, 250); });
test('repartition par type', () => {
  const c = {}; rows('ROOMS').forEach(r => c[r[1]] = (c[r[1]] || 0) + 1);
  assert.deepStrictEqual(Object.values(c), [90, 60, 45, 30, 18, 7]);
});
test('7 canaux, 8 tarifs, 6 segments', () => { assert.strictEqual(rows('CHANNELS').length, 7); assert.strictEqual(rows('RATE_PLANS').length, 8); assert.strictEqual(rows('MARKET_SEGMENTS').length, 6); });
test('poids des segments = 100', () => assert.strictEqual(rows('MARKET_SEGMENTS').reduce((s, r) => s + r[10], 0), 100));
test('budget : 25 mois, de 2025-12 a 2027-12', () => { const b = rows('BUDGET'); assert.strictEqual(b.length, 25); assert.strictEqual(b[0][0], '2025-12-01'); assert.strictEqual(b[24][0], '2027-12-01'); });
test('budget coherent (CA = nuits x ADR, RevPAR = CA / disponibles)', () => rows('BUDGET').forEach(([m, rev, occ, adr, revpar, n]) => {
  const [y, mo] = m.split('-').map(Number), avail = 250 * ctx.daysInMonth(y, mo);
  assert(Math.abs(rev - n * adr) < 0.01); assert(Math.abs(revpar - rev / avail) < 0.01); assert(Math.abs(occ - n / avail) < 0.0001);
}));
test('relance sans doublon', () => {
  const before = [...sheets.values()].filter(s => s.name !== 'EXECUTION_LOG').map(s => s.data.length);
  assert.strictEqual(ctx.initializeProject(), 0);
  assert.deepStrictEqual([...sheets.values()].filter(s => s.name !== 'EXECUTION_LOG').map(s => s.data.length), before);
});
test('une modification manuelle est conservee', () => { sheets.get('CHANNELS').data[2][1] = 0.19; ctx.initializeProject(); assert.strictEqual(sheets.get('CHANNELS').data[2][1], 0.19); });
test('configuration invalide : erreur journalisee', () => {
  const row = sheets.get('CONFIGURATION').data.find(r => r[0] === 'TOTAL_ROOMS'); row[1] = 200;
  assert.throws(() => ctx.initializeProject(), /capacite/);
  assert.strictEqual(sheets.get('EXECUTION_LOG').data.at(-1)[3], 'ERROR'); row[1] = 250;
});
test('en-tetes modifies : refus d\'ecraser', () => { sheets.get('ROOMS').data[0][0] = 'x'; assert.throws(() => ctx.initializeProject(), /En-tetes/); });
console.log(passed + ' tests reussis');
const b = ctx.buildBudget(ctx.parseConfig(vm.runInContext('ASR_CONFIG_DEFAULTS', ctx)));
const y = b.filter(r => r[0].startsWith('2027'));
const rev = y.reduce((s, r) => s + r[1], 0), n = y.reduce((s, r) => s + r[5], 0);
console.log('Budget 2027: CA', Math.round(rev), 'occ', (n / 91250).toFixed(3), 'ADR', (rev / n).toFixed(2), 'RevPAR', (rev / 91250).toFixed(2));
