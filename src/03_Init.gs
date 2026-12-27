/**
 * 03_Init : lancer initializeProject() une fois. Relancer ne duplique rien.
 */
function initializeProject() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('Une autre execution est en cours.');
  var t0 = Date.now();
  try {
    var ss = getDb_();
    var defaults = parseConfig(ASR_CONFIG_DEFAULTS);
    ss.setSpreadsheetTimeZone(defaults.TIMEZONE);
    Object.keys(ASR_SCHEMA).forEach(function (name) { ensureSheet_(name, ASR_SCHEMA[name]); });

    var added = fillIfEmpty_('CONFIGURATION', ASR_CONFIG_DEFAULTS);
    var cfg = parseConfig(readRows_('CONFIGURATION'));
    var errors = validateReferentials(cfg);
    if (errors.length) throw new Error(errors.join(' | '));

    added += fillIfEmpty_('ROOMS', buildRooms());
    added += fillIfEmpty_('CHANNELS', buildChannels());
    added += fillIfEmpty_('RATE_PLANS', buildRatePlans());
    added += fillIfEmpty_('MARKET_SEGMENTS', buildMarketSegments());
    added += fillIfEmpty_('BUDGET', buildBudget(cfg));

    // Supprime la feuille vide creee par defaut
    ['Sheet1', 'Feuille 1', 'Hoja 1'].forEach(function (n) {
      var s = ss.getSheetByName(n);
      if (s && s.getLastRow() === 0) ss.deleteSheet(s);
    });

    appendLog_('initializeProject', 'SUCCESS', (Date.now() - t0) / 1000, added, 'OK');
    return added;
  } catch (e) {
    if (getDb_().getSheetByName('EXECUTION_LOG')) {
      appendLog_('initializeProject', 'ERROR', (Date.now() - t0) / 1000, 0, e.message);
    }
    throw e;
  } finally {
    lock.releaseLock();
  }
}
