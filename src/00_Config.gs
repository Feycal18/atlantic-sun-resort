/**
 * Atlantic Sun Resort - SIMULATION PEDAGOGIQUE, toutes les donnees sont fictives.
 * 00_Config : parametres par defaut et structure des onglets.
 * Apres initialisation, l'onglet CONFIGURATION fait foi.
 */
var ASR_CONFIG_DEFAULTS = [
  // [cle, valeur, description]
  ['PROPERTY_NAME', 'Atlantic Sun Resort', 'Etablissement fictif, Tenerife'],
  ['DATA_NOTICE', 'SIMULATION - DONNEES 100% FICTIVES', 'Mention obligatoire'],
  ['TOTAL_ROOMS', 250, 'Capacite totale'],
  ['TIMEZONE', 'Atlantic/Canary', 'Fuseau horaire'],
  ['CURRENCY', 'EUR', 'Montants hors taxes'],
  ['SIMULATION_START_DATE', '2026-12-23', 'Date de reference de l\'historique'],
  ['HISTORY_MONTHS', 12, 'Mois de sejours passes'],
  ['FUTURE_MONTHS', 12, 'Mois de sejours futurs (OTB)'],
  ['GENERATION_FREQUENCY_HOURS', 48, 'Frequence des nouveaux lots'],
  ['SNAPSHOT_FREQUENCY_HOURS', 24, 'Frequence des snapshots pickup'],
  ['RANDOM_SEED', 20261223, 'Graine de reproductibilite'],
  // Saisons Canaries (hypotheses de simulation) : mois 1 a 12
  ['SEASON_BY_MONTH', 'HIGH,HIGH,HIGH,MID,LOW,LOW,HIGH,HIGH,LOW,MID,MID,HIGH', 'Saison par mois'],
  ['HIGH_SEASON_OVERRIDES', '2025-12-20:2026-01-06,2026-03-28:2026-04-12,2026-12-19:2027-01-06,2027-03-20:2027-04-04,2027-12-18:2028-01-06', 'Noel et Paques'],
  ['PRICE_FACTOR_LOW', 0.85, 'Coefficient tarifaire'],
  ['PRICE_FACTOR_MID', 1.00, 'Coefficient tarifaire'],
  ['PRICE_FACTOR_HIGH', 1.25, 'Coefficient tarifaire'],
  ['PRICE_FLOOR_RATIO', 0.60, 'Plancher = base_rate x ratio'],
  ['PRICE_CEILING_RATIO', 2.20, 'Plafond = base_rate x ratio'],
  ['TARGET_OCCUPANCY_BY_MONTH', '0.80,0.83,0.81,0.73,0.62,0.66,0.85,0.89,0.64,0.74,0.76,0.82', 'Cible de demande et de budget'],
  ['NATIONALITY_WEIGHTS', 'United Kingdom:26;Spain:22;Germany:18;France:10;Netherlands:8;Belgium:6;Other Europe:10', 'Repartition des marches'],
  ['BOARD_SUPPLEMENTS', 'RO:0;BB:14;HB:32;FB:48', 'EUR par adulte et par nuit'],
  ['CHILD_BOARD_RATIO', 0.5, 'Part du supplement payee par enfant']
];

/** Onglet -> en-tetes. Les referentiels sont remplis, les autres attendent les phases suivantes. */
var ASR_SCHEMA = {
  CONFIGURATION: ['key', 'value', 'description'],
  ROOMS: ['room_id', 'room_type', 'floor', 'room_capacity', 'base_rate', 'room_status', 'maintenance_status'],
  ROOM_BLOCKS: ['block_id', 'room_id', 'start_date', 'end_date', 'reason'],
  CHANNELS: ['channel', 'commission_rate', 'channel_type', 'distribution_cost', 'strategic_category', 'cancellation_rate'],
  RATE_PLANS: ['rate_plan', 'price_factor', 'allowed_boards', 'min_lead_days', 'max_lead_days', 'cancellation_factor', 'refundable'],
  MARKET_SEGMENTS: ['market_segment', 'adults_min', 'adults_max', 'children_min', 'children_max', 'los_min', 'los_max', 'lead_min', 'lead_max', 'cancellation_factor', 'demand_weight'],
  BUDGET: ['month', 'budget_room_revenue', 'budget_occupancy', 'budget_ADR', 'budget_RevPAR', 'budget_room_nights'],
  RESERVATIONS: ['reservation_id', 'booking_date', 'check_in_date', 'check_out_date', 'nights', 'room_id', 'room_type', 'number_of_guests', 'adults', 'children', 'nationality', 'market_segment', 'booking_channel', 'rate_plan', 'board_type', 'daily_rate', 'total_room_revenue', 'discount', 'commission', 'reservation_status', 'cancellation_date', 'payment_status', 'source_campaign', 'created_at', 'last_updated_at', 'group_id', 'batch_id', 'modification_count', 'board_revenue', 'ancillary_revenue', 'cancellation_fee'],
  PICKUP_HISTORY: ['snapshot_date', 'stay_date', 'rooms_otb', 'revenue_otb', 'origin'],
  DAILY_PERFORMANCE: ['business_date', 'available_rooms', 'occupied_rooms', 'out_of_order_rooms', 'occupancy_rate', 'room_revenue', 'ADR', 'RevPAR', 'NRevPAR', 'cancellations', 'arrivals', 'departures', 'guests_in_house'],
  REP_STAY_FACT: ['stay_date', 'period', 'room_type', 'market_segment', 'booking_channel', 'room_nights', 'room_revenue', 'distribution_cost', 'board_revenue', 'ancillary_revenue', 'adults', 'children'],
  REP_ROOM_DAY: ['stay_date', 'period', 'day_flag', 'room_type', 'available_rooms', 'out_of_order_rooms', 'sold_rooms', 'room_revenue', 'distribution_cost', 'arrivals', 'departures', 'guests_in_house'],
  REP_BOOKING_CURVE: ['stay_month', 'days_before', 'avg_rooms_otb'],
  REP_BOOKINGS: ['reservation_id', 'booking_date', 'check_in_date', 'lead_days', 'nights', 'booking_channel', 'market_segment', 'nationality', 'room_type', 'rate_plan', 'reservation_status', 'room_revenue', 'lead_bucket', 'guests', 'adults', 'children', 'is_stay', 'is_cancelled'],
  REP_FORECAST: ['stay_date', 'rooms_otb', 'revenue_otb', 'expected_pickup', 'expected_cancellations', 'forecast_rooms', 'forecast_revenue', 'remaining_inventory', 'budget_room_nights_day', 'budget_revenue_day', 'horizon'],
  DATA_QUALITY_REPORT: ['detected_at', 'check_name', 'severity', 'record_id', 'details'],
  EXECUTION_LOG: ['executed_at', 'function_name', 'batch_id', 'status', 'duration_seconds', 'rows_added', 'message']
};
