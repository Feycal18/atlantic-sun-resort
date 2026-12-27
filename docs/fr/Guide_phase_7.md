# Atlantic Sun Resort - Phase 7 : dashboard Data Studio (ex-Looker Studio)
SIMULATION PEDAGOGIQUE : toutes les donnees sont fictives.
Les libelles des menus peuvent varier legerement selon la langue et la version.

## 1. Preparer les tables
1. Remplacer tout Code.gs par Code_complet_v5.gs, enregistrer.
2. Executer updateDailyPerformance, updatePickupHistory, calculateKPIs.
3. Deux nouveaux onglets : REP_ROOM_DAY et REP_BOOKING_CURVE.

## 2. Creer le rapport
1. datastudio.google.com, connecte au compte Google dedie au projet. Rapport vide.
2. Ajouter des donnees > Google Sheets > votre classeur, un onglet = une source :
   REP_ROOM_DAY, REP_STAY_FACT, REP_BOOKINGS, REP_ACTIVITY, REP_PICKUP, REP_BOOKING_CURVE, REP_FORECAST, KPI_SUMMARY.
   Cocher "Utiliser la premiere ligne comme en-tetes".
3. Verifier les types : *_date, stay_month, month = Date ; montants = Nombre (devise EUR) ; taux = Pourcentage.
4. Laisser l'acces en prive. Partager seulement quand vous le decidez.

## 3. Champs calcules (dans chaque source)
| Source | Nom | Formule |
|---|---|---|
| REP_ROOM_DAY | Ocupacion | SUM(sold_rooms)/SUM(available_rooms) |
| REP_ROOM_DAY | ADR | SUM(room_revenue)/SUM(sold_rooms) |
| REP_ROOM_DAY | RevPAR | SUM(room_revenue)/SUM(available_rooms) |
| REP_ROOM_DAY | NRevPAR | (SUM(room_revenue)-SUM(distribution_cost))/SUM(available_rooms) |
| REP_STAY_FACT | ADR canal | SUM(room_revenue)/SUM(room_nights) |
| REP_STAY_FACT | Ingreso neto | SUM(room_revenue)-SUM(distribution_cost) |
| REP_STAY_FACT | Cuota directa | SUM(CASE WHEN booking_channel IN ("Direct Website","Corporate") THEN room_revenue ELSE 0 END)/SUM(room_revenue) |
| REP_STAY_FACT | Dependencia OTA | SUM(CASE WHEN booking_channel IN ("Booking.com","Expedia","Other OTA") THEN room_revenue ELSE 0 END)/SUM(room_revenue) |
| REP_BOOKINGS | Tasa cancelacion | SUM(is_cancelled)/COUNT(reservation_id) |
| REP_BOOKINGS | ALOS | SUM(nights*is_stay)/SUM(is_stay) |
| REP_BOOKINGS | Booking window | SUM(lead_days*is_stay)/SUM(is_stay) |
| REP_BOOKINGS | Huespedes medios | SUM(guests*is_stay)/SUM(is_stay) |
| REP_FORECAST | ADR forecast | SUM(forecast_revenue)/SUM(forecast_rooms) |
| REP_FORECAST | Ocupacion forecast | SUM(forecast_rooms)/(SUM(remaining_inventory)+SUM(rooms_otb)) |
Ne jamais faire la moyenne des colonnes occupancy_rate, ADR ou RevPAR : toujours ces rapports de sommes.

## 4. Style (Theme > Personnaliser)
Fond blanc, bandeaux bleu marine #0B2545, accent turquoise #13A5A5, fond de section sable #F2E8D5.
Taille de page 1200 x 900. Titre et mention "Datos ficticios - simulacion" sur chaque page.
Tablette : activer la mise en page adaptative si proposee, puis verifier l'apercu.

## 5. Les 6 pages
Par defaut, pour les pages de resultats : periode "Cette annee jusqu'a hier" et filtre period = ACTUAL.

### 1. Resumen ejecutivo
- Scorecards (REP_ROOM_DAY) : SUM(room_revenue), Ocupacion, ADR, RevPAR, NRevPAR, avec comparaison "annee precedente".
  La premiere annee n'a pas de comparaison (pas de donnees 2025) : comparer a la periode precedente.
- Scorecard Reservas (REP_BOOKINGS, dimension de date check_in_date) : SUM(is_stay).
- Courbes par stay_date : revenu ; Ocupacion.
- Barres mensuelles (KPI_SUMMARY, month) : room_revenue et budget_room_revenue, filtre period = ACTUAL.
- Controles : periode, room_type, market_segment. Mois et annee se choisissent dans la periode.

### 2. Reservas y pickup
- Scorecards (REP_ACTIVITY) : new_bookings, cancellations, net_room_nights. (REP_BOOKINGS) : Booking window, ALOS.
- Barres : net_room_nights par activity_date (jour) ; meme graphique en semaine ISO.
- Tableau (REP_PICKUP) : stay_date, rooms_otb, pickup 1d, 7d, 14d, 30d.
- Courbe de reservation (REP_BOOKING_CURVE) : dimension days_before, ventilation stay_month (filtrer 3 ou 4 mois), AVG(avg_rooms_otb).
- Reservations par date de sejour : barres par check_in_date. Annulations : SUM(is_cancelled) par booking_channel.
- Delai de reservation : barres par lead_bucket, SUM(is_stay), tri sur lead_bucket.

### 3. Ingresos y distribucion (REP_STAY_FACT)
- Revenu, commissions (distribution_cost), revenu net, ADR canal par booking_channel (tableau).
- Scorecards : Cuota directa, Dependencia OTA.
- Revenu par room_type et market_segment. Reservations par canal et revenu par rate_plan : REP_BOOKINGS.

### 4. Mercado y clientes (REP_BOOKINGS, date = check_in_date)
- Carte ou barres par nationality (SUM(room_revenue)) ; anneau par market_segment.
- Huespedes medios, ALOS, SUM(adults*is_stay), SUM(children*is_stay).

### 5. Operaciones (REP_ROOM_DAY)
- Scorecards avec filtre day_flag = TODAY et periode automatique desactivee (plage incluant aujourd'hui) :
  sold_rooms (occupees), available_rooms-sold_rooms-out_of_order_rooms (libres), out_of_order_rooms,
  arrivals, departures, guests_in_house.
  "Aujourd'hui" = dernier passage de l'automatisation.
- Courbe quotidienne Ocupacion ; barres arrivals et departures ; Ocupacion par room_type.

### 6. Forecast y presupuesto
- (REP_FORECAST, periode : aujourd'hui + 365 jours) Scorecards par horizon (1. 0-30, 2. 31-60, 3. 61-90) :
  Ocupacion forecast, ADR forecast, SUM(forecast_revenue).
- Courbes : rooms_otb et forecast_rooms ; forecast_revenue et budget_revenue_day ; remaining_inventory.
- Budget vs realise (KPI_SUMMARY, period = ACTUAL) : room_revenue, budget_room_revenue, revenue_vs_budget.
  Le mois en cours a un budget ramene aux jours couverts.
- Tendance pickup (REP_PICKUP) : pickup_rooms_7d par stay_date.

## 6. Filtres entre sources
Un menu deroulant agit sur les champs de meme identifiant (Field ID). S'il n'agit pas sur un graphique :
Ressources > Gerer les noms et ID des champs, donner le meme ID a room_type (ou market_segment) des deux sources.
REP_ROOM_DAY n'a pas de market_segment (la capacite ne se decoupe pas par segment) : le filtre segment ne
change donc pas Ocupacion, RevPAR, NRevPAR. L'indiquer sous le filtre.

## 7. Controle avant de montrer
- Juillet 2026, filtre ACTUAL : revenu identique entre REP_ROOM_DAY, REP_STAY_FACT et KPI_SUMMARY.
- Ocupacion, ADR, RevPAR de ce mois identiques a KPI_SUMMARY.
- Cache : parametres de chaque source > Actualisation des donnees. Bouton "Actualiser les donnees" en cas de doute.

## Rapport de tests
Teste (Node, Sheets simule) : nouvelles tables coherentes avec DAILY_PERFORMANCE (jour par jour), courbe de
reservation, horizons, anciens tests des phases 2 a 6.
NON TESTE : le rapport Data Studio lui-meme, que vous construisez.
