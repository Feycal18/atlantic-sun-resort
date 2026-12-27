/** 05_Quality : controles sur les reservations (logique pure). Retourne [controle, gravite, id, detail]. */
function checkReservations(ctx, rows, blocks) {
  var issues = [], ids = {}, cal = newCalendar(ctx, blocks);
  var add = function (check, severity, id, detail) { issues.push([check, severity, id, detail]); };
  var required = ['reservation_id', 'booking_date', 'check_in_date', 'check_out_date', 'room_id', 'room_type', 'nationality', 'market_segment', 'booking_channel', 'rate_plan', 'board_type', 'reservation_status', 'payment_status'];
  rows.forEach(function (r) {
    var id = r.reservation_id;
    required.forEach(function (k) { if (r[k] === '' || r[k] === undefined) add('missing_data', 'BLOCKING', id, k); });
    if (ids[id]) add('unique_id', 'BLOCKING', id, 'identifiant en double');
    ids[id] = true;
    var b = dayNum(r.booking_date), a = dayNum(r.check_in_date), o = dayNum(r.check_out_date);
    if (!(b <= a && a < o) || o - a !== +r.nights) add('dates', 'BLOCKING', id, 'dates incoherentes');
    if (+r.nights < 1 || +r.nights > 21) add('dates', 'BLOCKING', id, 'duree ' + r.nights);
    var type = ctx.types[r.room_type];
    if (!type || type.rooms.indexOf(r.room_id) < 0) add('inventory', 'BLOCKING', id, 'chambre et type incoherents');
    else if (+r.number_of_guests > type.capacity || +r.number_of_guests !== +r.adults + +r.children) add('guests', 'BLOCKING', id, 'nombre de clients');
    if ((r.reservation_status === 'CANCELLED') !== Boolean(r.cancellation_date)) add('status', 'BLOCKING', id, 'statut et date d\'annulation');
    if (Math.abs(+r.total_room_revenue - (+r.daily_rate * +r.nights - +r.discount)) > 0.01) add('revenue', 'BLOCKING', id, 'revenu incoherent');
    var lost = r.reservation_status === 'CANCELLED' || r.reservation_status === 'NO_SHOW';
    var rate = ctx.channels[r.booking_channel] ? ctx.channels[r.booking_channel].commission : -1;
    if (Math.abs(+r.commission - (lost ? 0 : +r.total_room_revenue * rate)) > 0.01) add('commission', 'BLOCKING', id, 'commission incoherente');
    if (type && (+r.daily_rate < type.base * Number(ctx.cfg.PRICE_FLOOR_RATIO) - 0.01 || +r.daily_rate > type.base * Number(ctx.cfg.PRICE_CEILING_RATIO) + 0.01)) add('outlier', 'WARNING', id, 'tarif ' + r.daily_rate);
    if (r.reservation_status !== 'CANCELLED' && cal[r.room_id]) {
      for (var d = a; d < o; d++) {
        if (cal[r.room_id][d]) { add('overlap', 'BLOCKING', id, r.room_id + ' deja prise le ' + dayStr(d) + ' par ' + cal[r.room_id][d]); break; }
        cal[r.room_id][d] = id;
      }
    }
  });
  return issues;
}
