/** 01_Referentials : logique pure (aucun appel Google), testable hors de Google. */
var ASR_ROOM_TYPES = [
  // [type, quantite, capacite, tarif de base EUR]
  ['Standard Double', 90, 2, 110],
  ['Superior Double', 60, 3, 135],
  ['Deluxe Sea View', 45, 3, 165],
  ['Family Room', 30, 5, 190],
  ['Junior Suite', 18, 3, 230],
  ['Premium Suite', 7, 4, 340]
];

/** 250 chambres sur 6 etages, numerotees etage*100 + rang (R101 ... R640). */
function buildRooms() {
  var rooms = [], perFloor = 42, i = 0;
  ASR_ROOM_TYPES.forEach(function (t) {
    for (var n = 0; n < t[1]; n++, i++) {
      var floor = Math.floor(i / perFloor) + 1;
      var number = floor * 100 + (i % perFloor) + 1;
      rooms.push(['R' + number, t[0], floor, t[2], t[3], 'ACTIVE', 'OK']);
    }
  });
  return rooms;
}

function buildChannels() {
  // commission, type, frais fixes par reservation, categorie, taux d'annulation de base
  return [
    ['Direct Website', 0.00, 'Direct', 4, 'Priority growth', 0.14],
    ['Booking.com', 0.17, 'OTA', 0, 'Volume - control', 0.30],
    ['Expedia', 0.18, 'OTA', 0, 'Volume - control', 0.26],
    ['Travel Agencies', 0.12, 'Intermediary', 0, 'Maintain', 0.15],
    ['Tour Operators', 0.22, 'Intermediary', 0, 'Base business', 0.10],
    ['Corporate', 0.05, 'Direct B2B', 0, 'Maintain', 0.12],
    ['Other OTA', 0.15, 'OTA', 0, 'Opportunistic', 0.28]
  ];
}

function buildRatePlans() {
  // coefficient, pensions autorisees, delai min/max, facteur d'annulation, remboursable
  return [
    ['BAR', 1.00, 'RO,BB', 0, 365, 1.0, 'YES'],
    ['Non-refundable', 0.90, 'RO,BB,HB', 0, 365, 0.2, 'NO'],
    ['Half Board', 1.00, 'HB', 0, 365, 1.0, 'YES'],
    ['Full Board', 1.00, 'FB', 0, 365, 1.0, 'YES'],
    ['Early Booking', 0.85, 'RO,BB,HB', 90, 365, 1.2, 'YES'],
    ['Last Minute', 0.88, 'RO,BB', 0, 7, 0.4, 'YES'],
    ['Package', 0.95, 'HB', 14, 365, 0.7, 'YES'],
    ['Corporate', 0.90, 'BB', 0, 180, 0.6, 'YES']
  ];
}

function buildMarketSegments() {
  // adultes, enfants, duree de sejour, delai (jours), facteur d'annulation, poids
  return [
    ['Leisure', 1, 2, 0, 0, 2, 10, 0, 240, 1.0, 20],
    ['Families', 2, 2, 1, 3, 4, 14, 30, 300, 0.9, 22],
    ['Couples', 2, 2, 0, 0, 3, 10, 0, 240, 1.0, 28],
    ['Groups', 1, 2, 0, 0, 2, 7, 90, 365, 0.8, 8],
    ['Corporate', 1, 1, 0, 0, 1, 4, 0, 60, 0.9, 4],
    ['Tour Series', 2, 2, 0, 1, 7, 14, 90, 365, 0.6, 18]
  ];
}

function parseConfig(rows) {
  var cfg = {};
  rows.forEach(function (r) { cfg[r[0]] = r[1]; });
  return cfg;
}

function daysInMonth(year, month) { return new Date(Date.UTC(year, month, 0)).getUTCDate(); }

/**
 * Budget mensuel, fixe a partir des hypotheses et independant de la simulation.
 * Couvre les mois complets de l'historique et du futur.
 */
function buildBudget(cfg) {
  var total = Number(cfg.TOTAL_ROOMS);
  var seasons = String(cfg.SEASON_BY_MONTH).split(',');
  var occ = String(cfg.TARGET_OCCUPANCY_BY_MONTH).split(',').map(Number);
  var avgBase = ASR_ROOM_TYPES.reduce(function (s, t) { return s + t[1] * t[3]; }, 0) / total;
  var start = String(cfg.SIMULATION_START_DATE).split('-').map(Number);
  var first = start[0] * 12 + (start[1] - 1) - Number(cfg.HISTORY_MONTHS);
  var last = start[0] * 12 + (start[1] - 1) + Number(cfg.FUTURE_MONTHS);
  var rows = [];
  for (var k = first; k <= last; k++) {
    var y = Math.floor(k / 12), m = k % 12 + 1;
    var available = total * daysInMonth(y, m);
    var nights = Math.round(available * occ[m - 1]);
    var adr = Math.round(avgBase * Number(cfg['PRICE_FACTOR_' + seasons[m - 1]]) * 0.98 * 100) / 100;
    var revenue = Math.round(nights * adr * 100) / 100;
    rows.push([y + '-' + (m < 10 ? '0' : '') + m + '-01', revenue,
      Math.round(nights / available * 10000) / 10000, adr,
      Math.round(revenue / available * 100) / 100, nights]);
  }
  return rows;
}

/** Retourne la liste des anomalies des referentiels (vide = OK). */
function validateReferentials(cfg) {
  var errors = [];
  var rooms = buildRooms();
  var ids = {};
  rooms.forEach(function (r) { ids[r[0]] = true; });
  if (rooms.length !== Number(cfg.TOTAL_ROOMS)) errors.push('ROOMS: ' + rooms.length + ' chambres pour une capacite de ' + cfg.TOTAL_ROOMS);
  if (Object.keys(ids).length !== rooms.length) errors.push('ROOMS: room_id en double');
  if (String(cfg.SEASON_BY_MONTH).split(',').length !== 12) errors.push('SEASON_BY_MONTH: 12 valeurs attendues');
  var occ = String(cfg.TARGET_OCCUPANCY_BY_MONTH).split(',').map(Number);
  if (occ.length !== 12 || !occ.every(function (v) { return v > 0 && v <= 1; })) errors.push('TARGET_OCCUPANCY_BY_MONTH: 12 valeurs entre 0 et 1');
  buildChannels().forEach(function (c) { if (c[1] < 0 || c[1] >= 1) errors.push('CHANNELS: commission invalide ' + c[0]); });
  return errors;
}
