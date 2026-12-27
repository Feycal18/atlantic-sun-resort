/** 08_Reports : updateDailyPerformance(), updatePickupHistory(), calculateKPIs(). Tables recalculees : relance sans doublon. */
function writeTable_(name, headers, rows) {
  var ss = getDb_(), sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clearContents();
  var needRows = rows.length + 1 - sheet.getMaxRows(), needCols = headers.length - sheet.getMaxColumns();
  if (needRows > 0) sheet.insertRowsAfter(sheet.getMaxRows(), needRows);
  if (needCols > 0) sheet.insertColumnsAfter(sheet.getMaxColumns(), needCols);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#0B2545').setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);
  for (var i = 0; i < rows.length; i += 10000) {
    var chunk = rows.slice(i, i + 10000);
    sheet.getRange(i + 2, 1, chunk.length, headers.length).setValues(chunk);
  }
  return rows.length;
}
function loadReportData_() {
  var last = PropertiesService.getScriptProperties().getProperty('LAST_AS_OF');
  if (!last) throw new Error('Lancer generateHistoricalData d\'abord.');
  var ctx = loadContext_();
  return { ctx: ctx, asOf: dayNum(last), P: prepare_(ctx, readRows_('RESERVATIONS').map(toObject_)), blocks: readRows_('ROOM_BLOCKS'), budget: readRows_('BUDGET') };
}

function updateDailyPerformance() {
  return withLock_('updateDailyPerformance', function () {
    var x = loadReportData_();
    var n = writeTable_('DAILY_PERFORMANCE', ASR_SCHEMA.DAILY_PERFORMANCE, dailyPerformance(x.ctx, x.P, x.blocks, x.asOf));
    n += writeTable_('REP_STAY_FACT', ASR_FACT_HEADERS, stayFact(x.ctx, x.P, x.asOf));
    n += writeTable_('REP_ROOM_DAY', ASR_SCHEMA.REP_ROOM_DAY, roomDayTable(x.ctx, x.P, x.blocks, x.asOf));
    n += writeTable_('REP_BOOKINGS', ASR_SCHEMA.REP_BOOKINGS, bookingsTable(x.P));
    return { rows: n, message: 'OK' };
  });
}

function updatePickupHistory() {
  return withLock_('updatePickupHistory', function () {
    var x = loadReportData_();
    var from = PropertiesService.getScriptProperties().getProperty('SNAPSHOT_FROM');
    var snaps = updateSnapshots(x.ctx, x.P, readRows_('PICKUP_HISTORY'), x.asOf, from ? dayNum(from) : undefined);
    var n = writeTable_('PICKUP_HISTORY', ASR_SCHEMA.PICKUP_HISTORY, snaps);
    writeTable_('REP_PICKUP', ASR_PICKUP_HEADERS, pickupTable(snaps, x.asOf));
    writeTable_('REP_BOOKING_CURVE', ASR_SCHEMA.REP_BOOKING_CURVE, bookingCurve(x.ctx, x.P, x.asOf));
    writeTable_('REP_ACTIVITY', ASR_ACTIVITY_HEADERS, activityTable(x.ctx, x.P, x.asOf));
    return { rows: n, message: 'OK' };
  });
}

function calculateKPIs() {
  return withLock_('calculateKPIs', function () {
    var x = loadReportData_();
    var kpi = kpiSummary(x.ctx, x.P, x.budget, x.asOf);
    var check = reconcile(readRows_('DAILY_PERFORMANCE'), readRows_('REP_STAY_FACT'), kpi, x.asOf);
    if (!check.ok) throw new Error('Tables incoherentes (lancer updateDailyPerformance avant) : ' + check.detail);
    var n = writeTable_('KPI_SUMMARY', ASR_KPI_HEADERS, kpi);
    n += writeTable_('REP_FORECAST', ASR_SCHEMA.REP_FORECAST, forecastTable(x.ctx, x.P, x.blocks, x.budget, x.asOf));
    return { rows: n, message: 'Reconciliation OK : ' + check.detail };
  });
}
