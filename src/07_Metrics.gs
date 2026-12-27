/**
 * 07_Metrics : KPI, pickup et forecast (logique pure).
 * REALISE = dates de sejour < asOf. OTB = dates >= asOf. Les deux ne sont jamais additionnes.
 */
function r4_(x) { return Math.round(x * 10000) / 10000; }
function div_(a, b) { return b ? a / b : 0; }

/** Ajoute des champs numeriques de travail a chaque reservation. */
function prepare_(ctx, rows) {
  return rows.map(function (r) {
    var lost = r.reservation_status === 'CANCELLED' || r.reservation_status === 'NO_SHOW';
    var n = +r.nights, a = dayNum(r.check_in_date);
    var fee = lost ? 0 : ctx.channels[r.booking_channel].fee;
    return {
      r: r, a: a, o: a + n, n: n, b: dayNum(r.booking_date), lost: lost,
      cx: r.cancellation_date ? dayNum(r.cancellation_date) : null,
      rev: +r.total_room_revenue, perNight: +r.total_room_revenue / n,
      cost: (+r.commission + fee) / n, board: +r.board_revenue / n, anc: +r.ancillary_revenue / n
    };
  });
}
function historyStart_(ctx) { return dayNum(addMonths_(ctx.cfg.SIMULATION_START_DATE, -Number(ctx.cfg.HISTORY_MONTHS))); }
function horizonEnd_(ctx, asOf) { return asOf + ASR_ENGINE.HORIZON_DAYS; }

function blockedByDay_(blocks) {
  var m = {};
  blocks.forEach(function (b) { for (var d = dayNum(b[2]); d <= dayNum(b[3]); d++) m[d] = (m[d] || 0) + 1; });
  return m;
}

/** Une ligne par date, du debut de l'historique a asOf inclus (le jour asOf est provisoire). */
function dailyPerformance(ctx, P, blocks, asOf) {
  var from = historyStart_(ctx), days = {}, ooo = blockedByDay_(blocks), total = ctx.rooms.length;
  for (var d = from; d <= asOf; d++) days[d] = { sold: 0, rev: 0, cost: 0, cx: 0, arr: 0, dep: 0, guests: 0 };
  P.forEach(function (p) {
    if (p.cx !== null && days[p.cx]) days[p.cx].cx++;
    if (p.lost) return;
    if (days[p.a]) days[p.a].arr++;
    if (days[p.o]) days[p.o].dep++;
    for (var d = p.a; d < p.o; d++) if (days[d]) { days[d].sold++; days[d].rev += p.perNight; days[d].cost += p.cost; days[d].guests += +p.r.number_of_guests; }
  });
  var out = [];
  for (var k = from; k <= asOf; k++) {
    var x = days[k];
    out.push([dayStr(k), total, x.sold, ooo[k] || 0, r4_(x.sold / total), round2_(x.rev), round2_(div_(x.rev, x.sold)),
      round2_(x.rev / total), round2_((x.rev - x.cost) / total), x.cx, x.arr, x.dep, x.guests]);
  }
  return out;
}

var ASR_FACT_HEADERS = ['stay_date', 'period', 'room_type', 'market_segment', 'booking_channel', 'room_nights', 'room_revenue', 'distribution_cost', 'board_revenue', 'ancillary_revenue', 'adults', 'children'];
function stayFact(ctx, P, asOf) {
  var from = historyStart_(ctx), to = horizonEnd_(ctx, asOf), m = {};
  P.forEach(function (p) {
    if (p.lost) return;
    for (var d = Math.max(p.a, from); d < p.o && d <= to; d++) {
      var key = d + '|' + p.r.room_type + '|' + p.r.market_segment + '|' + p.r.booking_channel;
      var x = m[key] || (m[key] = [dayStr(d), d < asOf ? 'ACTUAL' : 'OTB', p.r.room_type, p.r.market_segment, p.r.booking_channel, 0, 0, 0, 0, 0, 0, 0]);
      x[5]++; x[6] += p.perNight; x[7] += p.cost; x[8] += p.board; x[9] += p.anc; x[10] += +p.r.adults; x[11] += +p.r.children;
    }
  });
  return Object.keys(m).sort().map(function (k) { var x = m[k]; for (var i = 6; i <= 9; i++) x[i] = round2_(x[i]); return x; });
}

function leadBucket_(d) {
  if (d <= 7) return '1. 0-7';
  if (d <= 30) return '2. 8-30';
  if (d <= 90) return '3. 31-90';
  return d <= 180 ? '4. 91-180' : '5. 181+';
}

/** Occupation par categorie de chambre et mouvements du jour (realise et OTB). */
function roomDayTable(ctx, P, blocks, asOf) {
  var from = historyStart_(ctx), to = horizonEnd_(ctx, asOf), typeOf = {}, cap = {}, ooo = {}, m = {};
  ctx.rooms.forEach(function (r) { typeOf[r[0]] = r[1]; cap[r[1]] = (cap[r[1]] || 0) + 1; });
  blocks.forEach(function (b) { for (var d = dayNum(b[2]); d <= dayNum(b[3]); d++) ooo[d + '|' + typeOf[b[1]]] = (ooo[d + '|' + typeOf[b[1]]] || 0) + 1; });
  var types = Object.keys(cap);
  for (var d = from; d <= to; d++) types.forEach(function (t) {
    m[d + '|' + t] = [dayStr(d), d < asOf ? 'ACTUAL' : 'OTB', d === asOf ? 'TODAY' : 'OTHER', t, cap[t], ooo[d + '|' + t] || 0, 0, 0, 0, 0, 0, 0];
  });
  P.forEach(function (p) {
    if (p.lost) return;
    var t = p.r.room_type;
    if (m[p.a + '|' + t]) m[p.a + '|' + t][9]++;
    if (m[p.o + '|' + t]) m[p.o + '|' + t][10]++;
    for (var k = p.a; k < p.o; k++) {
      var x = m[k + '|' + t];
      if (x) { x[6]++; x[7] += p.perNight; x[8] += p.cost; x[11] += +p.r.number_of_guests; }
    }
  });
  return Object.keys(m).map(function (k) { var x = m[k]; x[7] = round2_(x[7]); x[8] = round2_(x[8]); return x; });
}

/** Courbe de reservation : chambres deja reservees N jours avant le sejour, moyenne par mois realise. */
function bookingCurve(ctx, P, asOf) {
  var from = historyStart_(ctx), leads = [0, 1, 3, 7, 14, 21, 30, 45, 60, 90, 120, 150, 180, 270, 365], byDay = {}, m = {};
  P.forEach(function (p) { for (var d = Math.max(p.a, from); d < p.o && d < asOf; d++) (byDay[d] || (byDay[d] = [])).push(p); });
  for (var h = from; h < asOf; h++) {
    var month = dayStr(h).slice(0, 7) + '-01', list = byDay[h] || [];
    leads.forEach(function (L) {
      var otb = 0, at = h - L;
      list.forEach(function (p) { if (p.b <= at && (p.cx === null || p.cx > at)) otb++; });
      var x = m[month + '|' + L] || (m[month + '|' + L] = [month, L, 0, 0]);
      x[2] += otb; x[3]++;
    });
  }
  return Object.keys(m).map(function (k) { var x = m[k]; return [x[0], x[1], round2_(x[2] / x[3])]; });
}

function bookingsTable(P) {
  return P.map(function (p) {
    var r = p.r;
    return [r.reservation_id, r.booking_date, r.check_in_date, p.a - p.b, p.n, r.booking_channel, r.market_segment, r.nationality, r.room_type, r.rate_plan, r.reservation_status, p.lost ? 0 : p.rev,
      leadBucket_(p.a - p.b), +r.number_of_guests, +r.adults, +r.children, p.lost ? 0 : 1, r.reservation_status === 'CANCELLED' ? 1 : 0];
  });
}

/** Chambres et revenu OTB par date de sejour, tels que connus a la date snap. */
function snapshotAt(P, snap) {
  var m = {};
  P.forEach(function (p) {
    if (p.b > snap || (p.cx !== null && p.cx <= snap)) return;
    if (p.r.reservation_status === 'NO_SHOW' && p.a < snap) return;
    for (var d = Math.max(p.a, snap); d < p.o && d <= snap + ASR_ENGINE.HORIZON_DAYS; d++) {
      var x = m[d] || (m[d] = [0, 0]);
      x[0]++; x[1] += p.perNight;
    }
  });
  return Object.keys(m).map(Number).sort(function (a, b) { return a - b; }).map(function (d) { return [dayStr(snap), dayStr(d), m[d][0], round2_(m[d][1])]; });
}
function isMonday_(d) { return new Date(d * 864e5).getUTCDay() === 1; }

/** Ajoute le snapshot du jour ; quotidien sur 35 jours, hebdomadaire (lundi) au-dela. */
function updateSnapshots(ctx, P, history, asOf, rebuildFrom) {
  var rows = history.slice(), have = {};
  // Les jours depuis le dernier lot sont recalcules : leurs reservations viennent d'arriver
  if (rows.length && rebuildFrom !== undefined) {
    var last = rows.reduce(function (m, h) { return Math.max(m, dayNum(h[0])); }, 0);
    var start = Math.min(rebuildFrom, last);
    rows = rows.filter(function (h) { var s = dayNum(h[0]); return s <= start || s > asOf; });
    for (var g = start + 1; g < asOf; g++) rows = rows.concat(snapshotAt(P, g).map(function (x) { return x.concat('RECONSTRUCTED'); }));
  }
  rows.forEach(function (h) { have[h[0]] = true; });
  if (!rows.length) {
    for (var s = historyStart_(ctx); s < asOf; s++) {
      if (s >= asOf - 35 || isMonday_(s)) rows = rows.concat(snapshotAt(P, s).map(function (x) { return x.concat('RECONSTRUCTED'); }));
    }
  }
  if (!have[dayStr(asOf)]) rows = rows.concat(snapshotAt(P, asOf).map(function (x) { return x.concat('OBSERVED'); }));
  return rows.filter(function (h) { var s = dayNum(h[0]); return s >= asOf - 35 || isMonday_(s); });
}

var ASR_PICKUP_HEADERS = ['stay_date', 'rooms_otb', 'revenue_otb', 'pickup_rooms_1d', 'pickup_rooms_7d', 'pickup_rooms_14d', 'pickup_rooms_30d', 'pickup_revenue_1d', 'pickup_revenue_7d', 'pickup_revenue_14d', 'pickup_revenue_30d'];
/** Pickup N jours = OTB(asOf) - OTB(asOf - N). Vide si le snapshot n'existe pas. */
function pickupTable(snapshots, asOf) {
  var by = {};
  snapshots.forEach(function (h) { var s = dayNum(h[0]); (by[s] || (by[s] = {}))[h[1]] = [+h[2], +h[3]]; });
  var out = [];
  for (var d = asOf; d <= asOf + ASR_ENGINE.HORIZON_DAYS; d++) {
    var key = dayStr(d), now = (by[asOf] || {})[key] || [0, 0];
    var rooms = [], revenue = [];
    [1, 7, 14, 30].forEach(function (n) {
      var past = by[asOf - n];
      var v = past ? past[key] || [0, 0] : null;
      rooms.push(v ? now[0] - v[0] : '');
      revenue.push(v ? round2_(now[1] - v[1]) : '');
    });
    out.push([key, now[0], now[1]].concat(rooms, revenue));
  }
  return out;
}

var ASR_ACTIVITY_HEADERS = ['activity_date', 'new_bookings', 'cancellations', 'booked_room_nights', 'cancelled_room_nights', 'net_room_nights', 'booked_revenue', 'cancelled_revenue', 'net_revenue'];
/** Activite commerciale par date de reservation / d'annulation (pickup par jour et par semaine). */
function activityTable(ctx, P, asOf) {
  var from = historyStart_(ctx), m = {};
  for (var d = from; d <= asOf; d++) m[d] = [dayStr(d), 0, 0, 0, 0, 0, 0, 0, 0];
  P.forEach(function (p) {
    if (m[p.b]) { m[p.b][1]++; m[p.b][3] += p.n; m[p.b][6] += p.rev; }
    if (p.cx !== null && m[p.cx]) { m[p.cx][2]++; m[p.cx][4] += p.n; m[p.cx][7] += p.rev; }
  });
  var out = [];
  for (var k = from; k <= asOf; k++) { var x = m[k]; x[5] = x[3] - x[4]; x[6] = round2_(x[6]); x[7] = round2_(x[7]); x[8] = round2_(x[6] - x[7]); out.push(x); }
  return out;
}

/**
 * Forecast additif = OTB x (1 - taux de perte) + pickup moyen restant au meme delai.
 * Dates comparables : meme periode un an avant (+/- 14 jours), sinon meme saison.
 */
function forecastTable(ctx, P, blocks, budget, asOf) {
  var from = historyStart_(ctx), total = ctx.rooms.length, ooo = blockedByDay_(blocks);
  var byDay = {};
  P.forEach(function (p) { for (var d = p.a; d < p.o; d++) (byDay[d] || (byDay[d] = [])).push(p); });
  var cache = {};
  function curve(h, L) {
    var key = h + '|' + L;
    if (cache[key]) return cache[key];
    var otb = 0, lostAfter = 0, pick = 0, pickRev = 0;
    (byDay[h] || []).forEach(function (p) {
      var at = h - L;
      if (p.b <= at) { if (p.cx === null || p.cx > at) { otb++; if (p.lost) lostAfter++; } }
      else if (!p.lost) { pick++; pickRev += p.perNight; }
    });
    return (cache[key] = [otb, lostAfter, pick, pickRev]);
  }
  var seasonDays = {};
  for (var h = from; h < asOf; h++) (seasonDays[seasonOf(ctx, h)] || (seasonDays[seasonOf(ctx, h)] = [])).push(h);
  var bud = {};
  budget.forEach(function (b) { bud[String(b[0]).slice(0, 7)] = b; });
  var snap = {};
  snapshotAt(P, asOf).forEach(function (x) { snap[x[1]] = [x[2], x[3]]; });

  var out = [];
  for (var d = asOf; d <= asOf + ASR_ENGINE.HORIZON_DAYS; d++) {
    var L = d - asOf, comps = [];
    for (var c = d - 364 - 14; c <= d - 364 + 14; c++) if (c >= from && c < asOf) comps.push(c);
    if (comps.length < 7) comps = seasonDays[seasonOf(ctx, d)] || [];
    var s = [0, 0, 0, 0];
    comps.forEach(function (c2) { var v = curve(c2, L); for (var i = 0; i < 4; i++) s[i] += v[i]; });
    var lossRate = div_(s[1], s[0]), pickup = div_(s[2], comps.length), pickAdr = div_(s[3], s[2]);
    var now = snap[dayStr(d)] || [0, 0], capacity = total - (ooo[d] || 0);
    var cancels = now[0] * lossRate, keptOtb = now[0] - cancels;
    var usedPickup = Math.max(0, Math.min(pickup, capacity - keptOtb));
    var rooms = keptOtb + usedPickup;
    var revenue = now[1] * (1 - lossRate) + usedPickup * pickAdr;
    var b = bud[dayStr(d).slice(0, 7)], dim = daysInMonth(+dayStr(d).slice(0, 4), +dayStr(d).slice(5, 7));
    out.push([dayStr(d), now[0], round2_(now[1]), round2_(usedPickup), round2_(cancels), round2_(rooms), round2_(revenue),
      capacity - now[0], b ? round2_(b[5] / dim) : '', b ? round2_(b[1] / dim) : '',
      L < 30 ? '1. 0-30' : L < 60 ? '2. 31-60' : L < 90 ? '3. 61-90' : '4. 90+']);
  }
  return out;
}

var ASR_KPI_HEADERS = ['month', 'period', 'days', 'available_room_nights', 'sold_room_nights', 'occupancy_rate', 'room_revenue', 'ADR', 'RevPAR', 'NRevPAR', 'TRevPAR',
  'stays', 'ALOS', 'booking_window', 'avg_guests', 'cancellation_rate', 'no_show_rate', 'direct_share', 'ota_dependency', 'budget_occupancy', 'budget_ADR', 'budget_room_revenue', 'revenue_vs_budget'];
/** Une ligne par mois et par periode. Le budget est ramene au nombre de jours couverts. */
function kpiSummary(ctx, P, budget, asOf) {
  var from = historyStart_(ctx), to = horizonEnd_(ctx, asOf), total = ctx.rooms.length, m = {};
  function slot(d) {
    var month = dayStr(d).slice(0, 7), period = d < asOf ? 'ACTUAL' : 'OTB';
    return m[month + period] || (m[month + period] = { month: month, period: period, days: 0, sold: 0, rev: 0, cost: 0, board: 0, anc: 0, direct: 0, ota: 0,
      stays: 0, nights: 0, lead: 0, guests: 0, made: 0, cx: 0, ns: 0, arr: 0 });
  }
  for (var d = from; d <= to; d++) slot(d).days++;
  P.forEach(function (p) {
    if (p.a >= from && p.a <= to) {
      var s = slot(p.a); s.made++;
      if (p.r.reservation_status === 'CANCELLED') s.cx++;
      else {
        s.arr++;
        if (p.r.reservation_status === 'NO_SHOW') s.ns++;
        else { s.stays++; s.nights += p.n; s.lead += p.a - p.b; s.guests += +p.r.number_of_guests; }
      }
    }
    if (p.lost) return;
    var type = ctx.channels[p.r.booking_channel].type;
    for (var k = Math.max(p.a, from); k < p.o && k <= to; k++) {
      var x = slot(k);
      x.sold++; x.rev += p.perNight; x.cost += p.cost; x.board += p.board; x.anc += p.anc;
      if (type.indexOf('Direct') === 0) x.direct += p.perNight;
      if (type === 'OTA') x.ota += p.perNight;
    }
  });
  var bud = {};
  budget.forEach(function (b) { bud[String(b[0]).slice(0, 7)] = b; });
  return Object.keys(m).sort().map(function (key) {
    var x = m[key], avail = total * x.days, b = bud[x.month];
    var dim = daysInMonth(+x.month.slice(0, 4), +x.month.slice(5, 7));
    var budRev = b ? b[1] * x.days / dim : 0;
    return [x.month + '-01', x.period, x.days, avail, x.sold, r4_(x.sold / avail), round2_(x.rev), round2_(div_(x.rev, x.sold)), round2_(x.rev / avail),
      round2_((x.rev - x.cost) / avail), round2_((x.rev + x.board + x.anc) / avail), x.stays, round2_(div_(x.nights, x.stays)), round2_(div_(x.lead, x.stays)),
      round2_(div_(x.guests, x.stays)), r4_(div_(x.cx, x.made)),
      x.period === 'ACTUAL' ? r4_(div_(x.ns, x.arr)) : '', r4_(div_(x.direct, x.rev)), r4_(div_(x.ota, x.rev)),
      b ? +b[2] : '', b ? +b[3] : '', b ? round2_(budRev) : '', b ? r4_(x.rev / budRev - 1) : ''];
  });
}

/** Les trois tables doivent donner le meme revenu et les memes nuits realisees. */
function reconcile(daily, fact, kpi, asOf) {
  var a = [0, 0], b = [0, 0], c = [0, 0];
  daily.forEach(function (r) { if (dayNum(r[0]) < asOf) { a[0] += +r[2]; a[1] += +r[5]; } });
  fact.forEach(function (r) { if (r[1] === 'ACTUAL') { b[0] += +r[5]; b[1] += +r[6]; } });
  kpi.forEach(function (r) { if (r[1] === 'ACTUAL') { c[0] += +r[4]; c[1] += +r[6]; } });
  var ok = a[0] === b[0] && b[0] === c[0] && Math.abs(a[1] - b[1]) < 50 && Math.abs(b[1] - c[1]) < 50;
  return { ok: ok, detail: 'nuits ' + a[0] + '/' + b[0] + '/' + c[0] + ' ; revenu ' + Math.round(a[1]) + '/' + Math.round(b[1]) + '/' + Math.round(c[1]) };
}
