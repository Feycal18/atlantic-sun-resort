/**
 * 04_Engine : moteur de simulation (logique pure, sans appel Google).
 * Principe : la demande de chaque date d'arrivee et le destin de chaque reservation
 * (annulation, no-show, modification) decoulent de la graine. Meme graine = memes donnees.
 */
var ASR_ENGINE = { DEMAND_SCALE: 1.32, PRICE_SCALE: 1.08, LOOKBACK_DAYS: 21, HORIZON_DAYS: 365 };

function hashStr_(s) {
  var h = 2166136261;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Generateur mulberry32 (Math.random n'accepte pas de graine). */
function rng_(key) {
  var a = hashStr_(key);
  var f = function () {
    a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.int = function (min, max) { return min + Math.floor(f() * (max - min + 1)); };
  f.pick = function (pairs) {
    var total = 0, i;
    for (i = 0; i < pairs.length; i++) total += pairs[i][1];
    var x = f() * total;
    for (i = 0; i < pairs.length; i++) { x -= pairs[i][1]; if (x < 0) return pairs[i][0]; }
    return pairs[pairs.length - 1][0];
  };
  return f;
}
function dayNum(s) { var p = String(s).split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
function dayStr(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
function addMonths_(s, k) { var p = s.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1 + k, p[2])).toISOString().slice(0, 10); }
function round2_(x) { return Math.round(x * 100) / 100; }

/** Assemble le contexte a partir de la configuration et des referentiels (lignes des onglets). */
function buildContext(cfg, rooms, channels, ratePlans, segments) {
  var c = { cfg: cfg, seed: String(cfg.RANDOM_SEED), rooms: rooms, channels: {}, plans: {}, segments: {}, types: {} };
  channels.forEach(function (r) { c.channels[r[0]] = { commission: +r[1], type: r[2], fee: +r[3], cancel: +r[5] }; });
  ratePlans.forEach(function (r) { c.plans[r[0]] = { factor: +r[1], boards: String(r[2]).split(','), minLead: +r[3], maxLead: +r[4], cancel: +r[5], refundable: r[6] === 'YES' }; });
  segments.forEach(function (r) { c.segments[r[0]] = { aMin: +r[1], aMax: +r[2], cMin: +r[3], cMax: +r[4], losMin: +r[5], losMax: +r[6], leadMin: +r[7], leadMax: +r[8], cancel: +r[9], weight: +r[10] }; });
  rooms.forEach(function (r) {
    var t = c.types[r[1]] || (c.types[r[1]] = { capacity: +r[3], base: +r[4], rooms: [] });
    t.rooms.push(r[0]);
  });
  c.seasons = String(cfg.SEASON_BY_MONTH).split(',');
  c.targets = String(cfg.TARGET_OCCUPANCY_BY_MONTH).split(',').map(Number);
  c.overrides = String(cfg.HIGH_SEASON_OVERRIDES).split(',').map(function (p) { return p.split(':').map(dayNum); });
  c.nationalities = String(cfg.NATIONALITY_WEIGHTS).split(';').map(function (p) { var x = p.split(':'); return [x[0], +x[1]]; });
  c.boards = {};
  String(cfg.BOARD_SUPPLEMENTS).split(';').forEach(function (p) { var x = p.split(':'); c.boards[x[0]] = +x[1]; });
  // Duree moyenne et taille moyenne, pour convertir une cible d'occupation en nombre de demandes
  var names = Object.keys(c.segments), w = 0, nights = 0;
  names.forEach(function (n) {
    var s = c.segments[n]; w += s.weight; nights += s.weight * (s.losMin + s.losMax) / 2;
  });
  c.alos = nights / w;
  c.totalWeight = w;
  return c;
}

function seasonOf(ctx, d) {
  for (var i = 0; i < ctx.overrides.length; i++) if (d >= ctx.overrides[i][0] && d <= ctx.overrides[i][1]) return 'HIGH';
  return ctx.seasons[new Date(d * 864e5).getUTCMonth()];
}
/** Jours feries espagnols et canariens a date fixe + fenetres de vacances europeennes. */
function holidayFactor_(d) {
  var md = dayStr(d).slice(5);
  var fixed = ['01-01', '01-06', '05-01', '05-30', '08-15', '10-12', '11-01', '12-06', '12-08', '12-25'];
  var f = fixed.indexOf(md) >= 0 ? 1.10 : 1;
  if ((md >= '02-10' && md <= '02-28') || (md >= '07-10' && md <= '08-25') || (md >= '10-20' && md <= '11-04')) f *= 1.04;
  return f;
}
var ASR_CHANNEL_MIX = {
  'Leisure': [['Direct Website', 22], ['Booking.com', 32], ['Expedia', 14], ['Travel Agencies', 12], ['Tour Operators', 10], ['Other OTA', 10]],
  'Families': [['Direct Website', 24], ['Booking.com', 26], ['Expedia', 10], ['Travel Agencies', 18], ['Tour Operators', 16], ['Other OTA', 6]],
  'Couples': [['Direct Website', 28], ['Booking.com', 32], ['Expedia', 16], ['Travel Agencies', 10], ['Tour Operators', 6], ['Other OTA', 8]],
  'Groups': [['Travel Agencies', 45], ['Tour Operators', 35], ['Corporate', 20]],
  'Corporate': [['Corporate', 80], ['Direct Website', 20]],
  'Tour Series': [['Tour Operators', 100]]
};
var ASR_TYPE_MIX = {
  'Families': [['Family Room', 55], ['Superior Double', 25], ['Deluxe Sea View', 15], ['Premium Suite', 5]],
  'default': [['Standard Double', 46], ['Superior Double', 24], ['Deluxe Sea View', 20], ['Junior Suite', 8], ['Premium Suite', 2]]
};
var ASR_CHANNEL_PRICE = { 'Direct Website': 0.98, 'Booking.com': 1.03, 'Expedia': 1.02, 'Travel Agencies': 0.93, 'Tour Operators': 0.82, 'Corporate': 0.92, 'Other OTA': 1.00 };
var ASR_UPGRADE = ['Standard Double', 'Superior Double', 'Deluxe Sea View', 'Junior Suite', 'Premium Suite'];

function ratePlanFor_(ctx, R, segment, channel, lead) {
  var list;
  if (channel === 'Corporate') list = [['Corporate', 1]];
  else if (segment === 'Tour Series') list = [['Package', 80], ['Half Board', 20]];
  else if (segment === 'Groups') list = [['Half Board', 60], ['Full Board', 15], ['BAR', 25]];
  else list = [['BAR', 38], ['Non-refundable', 24], ['Half Board', 18], ['Full Board', 6], ['Package', 8], ['Early Booking', 40], ['Last Minute', 80]];
  var ok = list.filter(function (p) { var rp = ctx.plans[p[0]]; return lead >= rp.minLead && lead <= rp.maxLead; });
  return ok.length ? R.pick(ok) : 'BAR';
}

/** Demandes de reservation pour une date d'arrivee (deterministes). */
function candidatesFor(ctx, arrival) {
  var R = rng_(ctx.seed + '|arrival|' + dayStr(arrival));
  var date = new Date(arrival * 864e5);
  var weekday = [0.95, 0.95, 0.90, 0.95, 1.05, 1.10, 1.20][(date.getUTCDay() + 0) % 7];
  var target = ctx.targets[date.getUTCMonth()];
  if (seasonOf(ctx, arrival) === 'HIGH') target = Math.max(target, 0.84);
  var expected = 250 * target / ctx.alos * weekday * holidayFactor_(arrival) * (0.8 + 0.4 * R()) * ASR_ENGINE.DEMAND_SCALE;
  var wanted = Math.floor(expected + R());
  var segWeights = Object.keys(ctx.segments).map(function (n) {
    // un dossier groupe porte environ 8 chambres
    return [n, n === 'Groups' ? ctx.segments[n].weight / 8 : ctx.segments[n].weight];
  });
  var out = [], seq = 0;
  while (out.length < wanted) {
    var segment = R.pick(segWeights), s = ctx.segments[segment];
    var lead = s.leadMin + Math.floor(Math.pow(R(), segment === 'Groups' || segment === 'Tour Series' ? 1 : 1.8) * (s.leadMax - s.leadMin + 1));
    var nights = R.int(s.losMin, s.losMax);
    if (segment === 'Tour Series') nights = R() < 0.65 ? 7 : (R() < 0.6 ? 14 : 10);
    var channel = R.pick(ASR_CHANNEL_MIX[segment]);
    var nationality = R.pick(ctx.nationalities);
    var plan = ratePlanFor_(ctx, R, segment, channel, lead);
    var isGroup = segment === 'Groups';
    var size = isGroup ? R.int(5, 12) : 1;
    var groupId = isGroup ? 'GRP-' + dayStr(arrival).replace(/-/g, '') + '-' + (seq + 1) : '';
    for (var g = 0; g < size; g++) {
      var adults = R.int(s.aMin, s.aMax);
      var children = segment === 'Families' ? R.pick([[1, 45], [2, 42], [3, 13]]) : R.int(s.cMin, s.cMax);
      var type = R.pick(ASR_TYPE_MIX[segment] || ASR_TYPE_MIX['default']);
      if (adults + children > ctx.types[type].capacity) type = adults + children > 4 ? 'Family Room' : (adults + children > 3 ? 'Family Room' : 'Superior Double');
      seq++;
      out.push({
        reservation_id: 'ASR-' + dayStr(arrival).replace(/-/g, '') + '-' + ('000' + seq).slice(-4),
        arrival: arrival, booking: arrival - lead, lead: lead, nights: nights, type: type,
        adults: adults, children: children, nationality: nationality, segment: segment,
        channel: channel, plan: plan, group_id: groupId
      });
    }
  }
  return out;
}

/** Destin d'une reservation : annulation, no-show, modification. */
function fateOf(ctx, id, booking, arrival, channel, plan, segment) {
  var R = rng_(ctx.seed + '|fate|' + id), lead = arrival - booking;
  var p = ctx.channels[channel].cancel * ctx.plans[plan].cancel * ctx.segments[segment].cancel * Math.min(1.4, 0.5 + lead / 120);
  var cancelDay = null, noShow = false, modDay = null;
  if (lead > 0 && R() < p) cancelDay = booking + 1 + Math.floor(R() * lead * 0.999);
  if (cancelDay !== null && cancelDay > arrival - 1) cancelDay = arrival - 1;
  if (cancelDay !== null && cancelDay < booking) cancelDay = booking;
  if (cancelDay === null) noShow = R() < (ctx.plans[plan].refundable ? (channel === 'Direct Website' ? 0.012 : 0.024) : 0.008);
  if (lead > 7 && R() < 0.06) modDay = booking + 1 + Math.floor(R() * (lead - 1));
  return { cancelDay: cancelDay, noShow: noShow, modDay: modDay, upgrade: R(), ancillary: 8 + R() * 20 };
}

function newCalendar(ctx, blocks) {
  var cal = {};
  ctx.rooms.forEach(function (r) { cal[r[0]] = {}; });
  (blocks || []).forEach(function (b) { for (var d = dayNum(b[2]); d <= dayNum(b[3]); d++) cal[b[1]][d] = 'BLOCK'; });
  return cal;
}
function isFree_(cal, room, from, nights) { for (var d = from; d < from + nights; d++) if (cal[room][d]) return false; return true; }
function occupy_(cal, room, from, nights, id) { for (var d = from; d < from + nights; d++) cal[room][d] = id; }
function release_(cal, room, from, nights, id) { for (var d = from; d < from + nights; d++) if (cal[room][d] === id) delete cal[room][d]; }

/** Chambre libre sur tout le sejour ; prefere coller a un sejour existant pour limiter les trous. */
function findRoom_(ctx, cal, type, arrival, nights, party) {
  var order = [type];
  var i = ASR_UPGRADE.indexOf(type);
  if (i >= 0) order = order.concat(ASR_UPGRADE.slice(i + 1));
  if (type === 'Family Room') order.push('Premium Suite');
  if (party <= 3 && type === 'Family Room') order.push('Superior Double');
  for (var k = 0; k < order.length; k++) {
    var t = ctx.types[order[k]];
    if (!t || t.capacity < party) continue;
    var first = null;
    for (var j = 0; j < t.rooms.length; j++) {
      var room = t.rooms[j];
      if (!isFree_(cal, room, arrival, nights)) continue;
      if (cal[room][arrival - 1]) return { room: room, type: order[k] };
      if (first === null) first = room;
    }
    if (first !== null) return { room: first, type: order[k] };
  }
  return null;
}

function priceFor_(ctx, cal, c, occupancy) {
  var t = ctx.types[c.type], season = seasonOf(ctx, c.arrival);
  var lead = c.lead <= 7 ? 1.04 : (c.lead >= 90 ? 0.97 : 1);
  var price = t.base * Number(ctx.cfg['PRICE_FACTOR_' + season]) * (0.92 + 0.2 * occupancy) * lead *
    ctx.plans[c.plan].factor * ASR_CHANNEL_PRICE[c.channel] * ASR_ENGINE.PRICE_SCALE;
  return round2_(Math.min(t.base * Number(ctx.cfg.PRICE_CEILING_RATIO), Math.max(t.base * Number(ctx.cfg.PRICE_FLOOR_RATIO), price)));
}

/** Cree la reservation si une chambre est libre ; sinon retourne null (refus). */
function book_(ctx, cal, sold, c) {
  var found = findRoom_(ctx, cal, c.type, c.arrival, c.nights, c.adults + c.children);
  if (!found) return null;
  var R = rng_(ctx.seed + '|price|' + c.reservation_id);
  // categorie pleine : le client prend la categorie superieure, a son prix
  var sale = Object.assign({}, c, { type: found.type });
  var rate = priceFor_(ctx, cal, sale, Math.min(1, (sold[c.arrival] || 0) / ctx.rooms.length));
  var gross = rate * c.nights;
  var direct = c.channel === 'Direct Website';
  var discount = direct && R() < 0.2 ? round2_(gross * 0.05) : 0;
  var allowed = ctx.plans[c.plan].boards;
  var board = allowed[R.int(0, allowed.length - 1)];
  occupy_(cal, found.room, c.arrival, c.nights, c.reservation_id);
  for (var d = c.arrival; d < c.arrival + c.nights; d++) sold[d] = (sold[d] || 0) + 1;
  var total = round2_(gross - discount);
  return {
    reservation_id: c.reservation_id, booking_date: dayStr(c.booking), check_in_date: dayStr(c.arrival),
    check_out_date: dayStr(c.arrival + c.nights), nights: c.nights, room_id: found.room, room_type: found.type,
    number_of_guests: c.adults + c.children, adults: c.adults, children: c.children, nationality: c.nationality,
    market_segment: c.segment, booking_channel: c.channel, rate_plan: c.plan, board_type: board,
    daily_rate: rate, total_room_revenue: total, discount: discount,
    commission: round2_(total * ctx.channels[c.channel].commission), reservation_status: 'CONFIRMED',
    cancellation_date: '', payment_status: ctx.plans[c.plan].refundable ? 'PENDING' : 'PAID',
    source_campaign: direct ? R.pick([['Organic', 40], ['Google Ads', 25], ['Newsletter', 20], ['Social Media', 15]]) : 'None',
    created_at: dayStr(c.booking) + ' 12:00:00', last_updated_at: dayStr(c.booking) + ' 12:00:00',
    group_id: c.group_id, batch_id: '', modification_count: 0,
    board_revenue: boardRevenue_(ctx, board, c.adults, c.children, c.nights), ancillary_revenue: 0, cancellation_fee: 0
  };
}
function boardRevenue_(ctx, board, adults, children, nights) {
  return round2_(ctx.boards[board] * (adults + children * Number(ctx.cfg.CHILD_BOARD_RATIO)) * nights);
}

/** Fait evoluer une reservation jusqu'a la date asOf (idempotent). */
function advance(ctx, r, asOf, cal, sold) {
  if (r.reservation_status === 'CANCELLED' || r.reservation_status === 'NO_SHOW' || r.reservation_status === 'CHECKED_OUT') return r;
  var booking = dayNum(r.booking_date), arrival = dayNum(r.check_in_date), departure = dayNum(r.check_out_date);
  var f = fateOf(ctx, r.reservation_id, booking, arrival, r.booking_channel, r.rate_plan, r.market_segment);
  var stamp = function (d) { r.last_updated_at = dayStr(d) + ' 12:00:00'; };

  if (f.modDay !== null && f.modDay <= asOf && +r.modification_count === 0 && (f.cancelDay === null || f.modDay < f.cancelDay)) {
    var allowed = ctx.plans[r.rate_plan].boards, i = allowed.indexOf(r.board_type);
    if (i >= 0 && i < allowed.length - 1) {
      r.board_type = allowed[i + 1];
      r.board_revenue = boardRevenue_(ctx, r.board_type, +r.adults, +r.children, +r.nights);
    }
    r.modification_count = 1; stamp(f.modDay);
  }
  if (f.cancelDay !== null && f.cancelDay <= asOf) {
    r.reservation_status = 'CANCELLED';
    r.cancellation_date = dayStr(f.cancelDay);
    r.commission = 0; r.board_revenue = 0;
    if (!ctx.plans[r.rate_plan].refundable) { r.cancellation_fee = +r.total_room_revenue; r.payment_status = 'PAID'; }
    else if (arrival - f.cancelDay <= 3) { r.cancellation_fee = +r.daily_rate; r.payment_status = 'FEE_CHARGED'; }
    else r.payment_status = 'NOT_CHARGED';
    if (cal) release_(cal, r.room_id, arrival, +r.nights, r.reservation_id);
    if (sold) for (var d = arrival; d < departure; d++) sold[d]--;
    stamp(f.cancelDay);
  } else if (f.noShow && arrival < asOf) {
    r.reservation_status = 'NO_SHOW';
    r.commission = 0; r.board_revenue = 0;
    r.cancellation_fee = ctx.plans[r.rate_plan].refundable ? +r.daily_rate : +r.total_room_revenue;
    r.payment_status = ctx.plans[r.rate_plan].refundable ? 'FEE_CHARGED' : 'PAID';
    stamp(arrival);
  } else if (departure <= asOf) {
    r.reservation_status = 'CHECKED_OUT';
    r.payment_status = (r.booking_channel === 'Tour Operators' || r.booking_channel === 'Corporate') ? 'INVOICED' : 'PAID';
    r.ancillary_revenue = round2_(f.ancillary * +r.number_of_guests * +r.nights);
    stamp(departure);
  } else if (arrival <= asOf && !f.noShow) {
    r.reservation_status = 'CHECKED_IN'; stamp(arrival);
  }
  return r;
}

/** Historique complet connu a la date asOf : reservations creees dans l'ordre des dates de reservation. */
function simulateHistory(ctx, blocks) {
  var asOf = dayNum(ctx.cfg.SIMULATION_START_DATE);
  var from = dayNum(addMonths_(ctx.cfg.SIMULATION_START_DATE, -Number(ctx.cfg.HISTORY_MONTHS))) - ASR_ENGINE.LOOKBACK_DAYS;
  var to = dayNum(addMonths_(ctx.cfg.SIMULATION_START_DATE, Number(ctx.cfg.FUTURE_MONTHS)));
  var all = [];
  for (var a = from; a <= to; a++) candidatesFor(ctx, a).forEach(function (c) { if (c.booking <= asOf) all.push(c); });
  all.sort(byBooking_);
  var cal = newCalendar(ctx, blocks), sold = {}, cancels = {}, rows = [], refused = 0, upgrades = 0, i = 0;
  for (var day = all[0].booking; day <= asOf; day++) {
    (cancels[day] || []).forEach(function (r) { advance(ctx, r, day, cal, sold); });
    for (; i < all.length && all[i].booking === day; i++) {
      var r = book_(ctx, cal, sold, all[i]);
      if (!r) { refused++; continue; }
      if (r.room_type !== all[i].type) upgrades++;
      r.batch_id = 'HIST';
      rows.push(r);
      var f = fateOf(ctx, r.reservation_id, all[i].booking, all[i].arrival, r.booking_channel, r.rate_plan, r.market_segment);
      if (f.cancelDay !== null && f.cancelDay <= asOf) {
        if (f.cancelDay <= day) advance(ctx, r, day, cal, sold);
        else (cancels[f.cancelDay] || (cancels[f.cancelDay] = [])).push(r);
      }
    }
  }
  rows.forEach(function (r) { advance(ctx, r, asOf, cal, sold); });
  return { rows: rows, refused: refused, upgrades: upgrades };
}
function byBooking_(a, b) { return a.booking - b.booking || (a.reservation_id < b.reservation_id ? -1 : 1); }

/** Nouveau lot : evenements sur l'existant puis nouvelles reservations de la periode ]lastAsOf, asOf]. */
function simulateBatch(ctx, existing, blocks, lastAsOf, asOf) {
  var cal = newCalendar(ctx, blocks), sold = {}, ids = {};
  existing.forEach(function (r) {
    ids[r.reservation_id] = true;
    if (r.reservation_status === 'CANCELLED') return;
    var a = dayNum(r.check_in_date);
    occupy_(cal, r.room_id, a, +r.nights, r.reservation_id);
    for (var d = a; d < a + +r.nights; d++) sold[d] = (sold[d] || 0) + 1;
  });
  existing.forEach(function (r) { advance(ctx, r, asOf, cal, sold); });
  var fresh = [];
  for (var a = lastAsOf + 1; a <= asOf + ASR_ENGINE.HORIZON_DAYS; a++) {
    candidatesFor(ctx, a).forEach(function (c) { if (c.booking > lastAsOf && c.booking <= asOf && !ids[c.reservation_id]) fresh.push(c); });
  }
  fresh.sort(byBooking_);
  var added = [], refused = 0, batch = 'B' + dayStr(asOf).replace(/-/g, '');
  fresh.forEach(function (c) {
    var r = book_(ctx, cal, sold, c);
    if (!r) { refused++; return; }
    r.batch_id = batch;
    added.push(advance(ctx, r, asOf, cal, sold));
  });
  return { rows: existing.concat(added), added: added.length, refused: refused, batch: batch };
}

/** Periodes de maintenance (chambres hors service), surtout en basse saison. */
function buildRoomBlocks(ctx) {
  var from = dayNum(addMonths_(ctx.cfg.SIMULATION_START_DATE, -Number(ctx.cfg.HISTORY_MONTHS))) - ASR_ENGINE.LOOKBACK_DAYS;
  var to = dayNum(addMonths_(ctx.cfg.SIMULATION_START_DATE, Number(ctx.cfg.FUTURE_MONTHS)));
  var R = rng_(ctx.seed + '|blocks'), rows = [], cal = newCalendar(ctx, []), n = 0;
  for (var d = from; d <= to; d++) {
    if (R() >= (seasonOf(ctx, d) === 'LOW' ? 0.35 : 0.08)) continue;
    var room = ctx.rooms[R.int(0, ctx.rooms.length - 1)][0], len = R.int(1, 7);
    if (!isFree_(cal, room, d, len)) continue;
    occupy_(cal, room, d, len, 'BLOCK');
    rows.push(['BLK-' + (++n), room, dayStr(d), dayStr(d + len - 1), R.pick([['Plumbing', 3], ['Air conditioning', 3], ['Refurbishment', 2], ['Painting', 2]])]);
  }
  return rows;
}
