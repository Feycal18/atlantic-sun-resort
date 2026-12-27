/**
 * 09_Automation : un passage par jour. Nouvelles reservations toutes les GENERATION_FREQUENCY_HOURS.
 * L'actualisation des donnees ne force pas l'affichage de Data Studio (cache regle dans le rapport).
 */
var ASR_STEP_BUDGET_MS = 150000;   // au-dela, la suite part dans une nouvelle execution (limite Google : 6 min)
var ASR_MAX_ATTEMPTS = 3;
var ASR_STEPS = ['CHECK', 'SIMULATE', 'DAILY', 'PICKUP', 'KPI'];

function runSimulation(arg) {
  var props = PropertiesService.getScriptProperties();
  var today = typeof arg === 'string' ? arg : todayText_();
  if (props.getProperty('RUN_DATE') !== today) {
    props.setProperty('RUN_DATE', today);
    props.setProperty('RUN_STEP', '0');
    props.setProperty('RUN_ATTEMPTS', '0');
  }
  return runSteps_(today);
}

/** Suite ou relance d'un passage (declencheur ponctuel). */
function resumeSimulation() {
  deleteTriggers_(['resumeSimulation']);
  var day = PropertiesService.getScriptProperties().getProperty('RUN_DATE');
  if (day) return runSteps_(day);
}

function runSteps_(today) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return 'BUSY';
  ASR_LOCKED = true;
  var t0 = Date.now(), props = PropertiesService.getScriptProperties();
  try {
    var step = Number(props.getProperty('RUN_STEP') || 0);
    if (step >= ASR_STEPS.length) return 'ALREADY_DONE';
    while (step < ASR_STEPS.length) {
      runStep_(ASR_STEPS[step], today);
      props.setProperty('RUN_STEP', String(++step));
      if (step < ASR_STEPS.length && Date.now() - t0 > ASR_STEP_BUDGET_MS) { scheduleResume_(1); return 'CONTINUE'; }
    }
    generateExecutionLog('SUCCESS', 'Passage complet du ' + today, (Date.now() - t0) / 1000);
    return 'SUCCESS';
  } catch (e) {
    var attempts = Number(props.getProperty('RUN_ATTEMPTS') || 0) + 1;
    props.setProperty('RUN_ATTEMPTS', String(attempts));
    var failed = 'Etape ' + ASR_STEPS[Number(props.getProperty('RUN_STEP') || 0)] + ', essai ' + attempts + ' : ' + e.message;
    generateExecutionLog('ERROR', failed, (Date.now() - t0) / 1000);
    if (attempts < ASR_MAX_ATTEMPTS) { scheduleResume_(10); return 'RETRY'; }
    MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Atlantic Sun Resort (simulation) : echec', failed);
    return 'FAILED';
  } finally {
    ASR_LOCKED = false;
    lock.releaseLock();
  }
}

function runStep_(step, today) {
  if (step === 'CHECK') {
    if (!readRows_('CONFIGURATION').length || !readRows_('RESERVATIONS').length) throw new Error('Classeur vide ou inaccessible');
  } else if (step === 'SIMULATE') {
    var lastBatch = lastBatch_();
    var every = Number(parseConfig(readRows_('CONFIGURATION')).GENERATION_FREQUENCY_HOURS) / 24;
    var due = dayNum(today) - dayNum(lastBatch) >= every;
    withLock_(due ? 'generateNewBookings' : 'refreshStatuses', function () { return advanceTo_(today, due); });
  } else if (step === 'DAILY') updateDailyPerformance();
  else if (step === 'PICKUP') updatePickupHistory();
  else calculateKPIs();
}

/** Ecrit la ligne de synthese d'un passage ; sans argument, journalise l'etat actuel. */
function generateExecutionLog(status, message, seconds) {
  var props = PropertiesService.getScriptProperties();
  var rows = Math.max(0, getDb_().getSheetByName('RESERVATIONS').getLastRow() - 1);
  appendLog_('runSimulation', typeof status === 'string' ? status : 'INFO', seconds || 0, rows,
    typeof message === 'string' ? message : 'Donnees au ' + props.getProperty('LAST_AS_OF') + ', dernier lot ' + lastBatch_());
}

function scheduleResume_(minutes) {
  deleteTriggers_(['resumeSimulation']);
  ScriptApp.newTrigger('resumeSimulation').timeBased().after(minutes * 60000).create();
}
function deleteTriggers_(names) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (names.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
}

/** A lancer une fois. Relancer ne cree pas de second declencheur. */
function installAutomation() {
  removeAutomation();
  ScriptApp.newTrigger('runSimulation').timeBased().everyDays(1).atHour(6).inTimezone('Atlantic/Canary').create();
  appendLog_('installAutomation', 'SUCCESS', 0, 0, 'Passage quotidien vers 6 h (Canaries)');
}
function removeAutomation() { deleteTriggers_(['runSimulation', 'resumeSimulation']); }
