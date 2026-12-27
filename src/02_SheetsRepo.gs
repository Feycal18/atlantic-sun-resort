/** 02_SheetsRepo : seul fichier qui lit et ecrit dans Sheets (a remplacer pour une base SQL). */
function getDb_() { return SpreadsheetApp.getActiveSpreadsheet(); }

/** Cree l'onglet s'il manque. Refuse d'ecraser des en-tetes differents. */
function ensureSheet_(name, headers) {
  var ss = getDb_(), sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#0B2545').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else {
    var current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
    if (current.join('|') !== headers.join('|')) {
      throw new Error('En-tetes inattendus dans ' + name + '. Rien n\'a ete ecrase.');
    }
  }
  return sheet;
}

/** Remplit un onglet uniquement s'il n'a que ses en-tetes : vos modifications sont conservees. */
function fillIfEmpty_(name, rows) {
  var sheet = getDb_().getSheetByName(name);
  if (sheet.getLastRow() > 1 || rows.length === 0) return 0;
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  return rows.length;
}

/** Lit les lignes sans l'en-tete ; les dates reviennent au format yyyy-MM-dd. */
function readRows_(name) {
  var ss = getDb_(), sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var tz = ss.getSpreadsheetTimeZone(), cache = {};
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues().map(function (row) {
    return row.map(function (v) {
      if (Object.prototype.toString.call(v) !== '[object Date]') return v;
      var k = v.getTime();
      return cache[k] || (cache[k] = Utilities.formatDate(v, tz, 'yyyy-MM-dd'));
    });
  });
}

function appendLog_(fn, status, seconds, rows, message) {
  var sheet = getDb_().getSheetByName('EXECUTION_LOG');
  var now = Utilities.formatDate(new Date(), getDb_().getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  sheet.appendRow([now, fn, '', status, seconds, rows, message]);
}
