/** 06_Generate : generateHistoricalData(), generateNewBookings(), validateData(). */
var ASR_CHUNK = 4000, ASR_TIME_LIMIT_MS = 270000;

function loadContext_() {
  return buildContext(parseConfig(readRows_('CONFIGURATION')), readRows_('ROOMS'), readRows_('CHANNELS'), readRows_('RATE_PLANS'), readRows_('MARKET_SEGMENTS'));
}
function toRow_(r) { return ASR_SCHEMA.RESERVATIONS.map(function (k) { return r[k]; }); }
function toObject_(row) { var o = {}; ASR_SCHEMA.RESERVATIONS.forEach(function (k, i) { o[k] = row[i]; }); return o; }

var ASR_LOCKED = false;
function withLock_(name, fn) {
  var lock = null;
  if (!ASR_LOCKED) {
    lock = LockService.getScriptLock();
    if (!lock.tryLock(30000)) throw new Error('Une autre execution est en cours.');
    ASR_LOCKED = true;
  }
  var t0 = Date.now();
  try {
    var res = fn(t0);
    appendLog_(name, res.status || 'SUCCESS', (Date.now() - t0) / 1000, res.rows, res.message);
    return res;
  } catch (e) {
    appendLog_(name, 'ERROR', (Date.now() - t0) / 1000, 0, e.message);
    throw e;
  } finally {
    if (lock) { ASR_LOCKED = false; lock.releaseLock(); }
  }
}
function writeQuality_(issues) {
  var sheet = getDb_().getSheetByName('DATA_QUALITY_REPORT');
  if (sheet.getLastRow() > 1) sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).clearContent();
  var today = Utilities.formatDate(new Date(), getDb_().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  var rows = issues.slice(0, 2000).map(function (i) { return [today].concat(i); });
  if (rows.length) sheet.getRange(2, 1, rows.length, 5).setValues(rows);
}
function assertNoBlocking_(issues) {
  writeQuality_(issues);
  var n = issues.filter(function (i) { return i[1] === 'BLOCKING'; }).length;
  if (n) throw new Error(n + ' anomalies bloquantes, rien n\'a ete ecrit. Voir DATA_QUALITY_REPORT.');
}

/** Historique : relancer si le message indique PARTIAL. Ne cree jamais de doublon. */
function generateHistoricalData() {
  return withLock_('generateHistoricalData', function (t0) {
    var props = PropertiesService.getScriptProperties();
    if (props.getProperty('LAST_AS_OF')) return { rows: 0, message: 'Historique deja genere' };
    var ctx = loadContext_();
    var blockSheet = getDb_().getSheetByName('ROOM_BLOCKS');
    fillIfEmpty_('ROOM_BLOCKS', buildRoomBlocks(ctx));
    var blocks = readRows_('ROOM_BLOCKS');
    var result = simulateHistory(ctx, blocks);
    assertNoBlocking_(checkReservations(ctx, result.rows, blocks));

    var sheet = getDb_().getSheetByName('RESERVATIONS');
    var done = Math.max(0, sheet.getLastRow() - 1);
    if (done && sheet.getRange(done + 1, 1, 1, 1).getValues()[0][0] !== result.rows[done - 1].reservation_id) {
      throw new Error('RESERVATIONS ne correspond pas a la configuration actuelle. Vider les lignes puis relancer.');
    }
    var width = ASR_SCHEMA.RESERVATIONS.length, written = 0;
    var needed = result.rows.length + 1 - sheet.getMaxRows();
    if (needed > 0) sheet.insertRowsAfter(sheet.getMaxRows(), needed);
    while (done + written < result.rows.length) {
      if (Date.now() - t0 > ASR_TIME_LIMIT_MS) return { status: 'PARTIAL', rows: written, message: 'Relancer generateHistoricalData' };
      var chunk = result.rows.slice(done + written, done + written + ASR_CHUNK).map(toRow_);
      sheet.getRange(done + written + 2, 1, chunk.length, width).setValues(chunk);
      SpreadsheetApp.flush();
      written += chunk.length;
    }
    props.setProperty('LAST_AS_OF', ctx.cfg.SIMULATION_START_DATE);
    return { rows: written, message: result.rows.length + ' reservations ; ' + result.refused + ' refus faute de chambre ; ' + result.upgrades + ' surclassements' };
  });
}

function todayText_() { return Utilities.formatDate(new Date(), getDb_().getSpreadsheetTimeZone(), 'yyyy-MM-dd'); }

/** Date du dernier lot ; juste apres l'historique, c'est la date de depart de la simulation. */
function lastBatch_() {
  return PropertiesService.getScriptProperties().getProperty('LAST_BATCH') || String(parseConfig(readRows_('CONFIGURATION')).SIMULATION_START_DATE);
}

/**
 * Fait avancer la simulation jusqu'a today. withBookings = true : ajoute les reservations depuis le dernier lot.
 * Sinon : seuls les evenements (annulations, arrivees, departs, no-shows) sont appliques.
 */
function advanceTo_(today, withBookings) {
  var props = PropertiesService.getScriptProperties();
  var last = props.getProperty('LAST_AS_OF');
  if (!last) throw new Error('Lancer generateHistoricalData d\'abord.');
  var lastBatch = lastBatch_();
  if (dayNum(today) < dayNum(last)) return { rows: 0, message: 'Date anterieure au dernier passage' };
  if (dayNum(today) === dayNum(last) && (!withBookings || dayNum(today) <= dayNum(lastBatch))) return { rows: 0, message: 'Deja a jour au ' + today };
  var ctx = loadContext_(), blocks = readRows_('ROOM_BLOCKS');
  var existing = readRows_('RESERVATIONS').map(toObject_);
  var result = simulateBatch(ctx, existing, blocks, dayNum(withBookings ? lastBatch : today), dayNum(today));
  assertNoBlocking_(checkReservations(ctx, result.rows, blocks));
  var sheet = getDb_().getSheetByName('RESERVATIONS');
  var needed = result.rows.length + 1 - sheet.getMaxRows();
  if (needed > 0) sheet.insertRowsAfter(sheet.getMaxRows(), needed);
  sheet.getRange(2, 1, result.rows.length, ASR_SCHEMA.RESERVATIONS.length).setValues(result.rows.map(toRow_));
  if (withBookings) {
    props.setProperty('SNAPSHOT_FROM', lastBatch);
    props.setProperty('LAST_BATCH', today);
  }
  props.setProperty('LAST_AS_OF', today);
  return { rows: result.added, message: withBookings ? result.batch + ' ; ' + result.refused + ' refus' : 'Statuts mis a jour au ' + today };
}

/** Nouveau lot jusqu'a la date du jour (ou asOfText 'yyyy-MM-dd' pour un test). */
function generateNewBookings(asOfText) {
  return withLock_('generateNewBookings', function () {
    return advanceTo_(typeof asOfText === 'string' ? asOfText : todayText_(), true);
  });
}

function validateData() {
  return withLock_('validateData', function () {
    var issues = checkReservations(loadContext_(), readRows_('RESERVATIONS').map(toObject_), readRows_('ROOM_BLOCKS'));
    writeQuality_(issues);
    return { rows: issues.length, message: issues.length + ' anomalie(s)' };
  });
}
