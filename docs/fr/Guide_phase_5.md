# Atlantic Sun Resort - Phase 5 : KPI, pickup, forecast
SIMULATION PEDAGOGIQUE : toutes les donnees sont fictives.

## Installer
1. Dans Code.gs, tout remplacer par Code_complet_v3.gs, enregistrer. Vos donnees ne changent pas.
2. Executer dans cet ordre : updateDailyPerformance, updatePickupHistory, calculateKPIs.
3. EXECUTION_LOG : SUCCESS a chaque fois ; le dernier message commence par "Reconciliation OK".

## Onglets produits
- DAILY_PERFORMANCE : une ligne par date, historique jusqu'a la date de reference (jour en cours provisoire).
- REP_STAY_FACT : date x type x segment x canal, avec period = ACTUAL ou OTB.
- REP_BOOKINGS : une ligne par reservation (nationalite, tarif, delai).
- PICKUP_HISTORY : snapshots ; RECONSTRUCTED (deduits des dates) ou OBSERVED.
- REP_PICKUP : pickup 1, 7, 14, 30 jours par date future. REP_ACTIVITY : reservations et annulations par jour.
- KPI_SUMMARY : KPI par mois. REP_FORECAST : forecast sur 365 jours.

## Formules
- ADR = revenu chambre / nuits vendues ; RevPAR = revenu chambre / nuits disponibles (250 x jours).
- NRevPAR = (revenu chambre - commissions - frais fixes) / nuits disponibles.
- TRevPAR = (chambre + repas + annexes) / nuits disponibles.
- ALOS = nuits / sejours ; booking window = moyenne (arrivee - reservation).
- Cancellation rate = annulees / reservations creees, par mois d'arrivee ; no-show = no-shows / arrivees attendues.
- Direct share inclut Corporate (direct B2B) ; OTA dependency = Booking.com + Expedia + autres OTA.
- Forecast = OTB x (1 - taux de perte historique) + pickup historique restant, plafonne a la capacite.
- Sur un mois partiel, le budget est ramene au nombre de jours couverts.

## Rapport de tests (Node, Google Sheets simule)
- 8 tests reussis : recalcul independant d'une date, RevPAR = ADR x occupation, capacite, pickup 7 jours,
  bornes du forecast, relance sans doublon, recalcul apres un nouveau lot.
- Reconciliation : 68 743 nuits et 10 920 658 EUR identiques dans les trois tables.
- 2026 realise (au 22/12) : occupation 75,2 %, ADR 158,49, RevPAR 119,24, NRevPAR 101,94 ; CA 10,67 M contre 11,09 M au budget.
- Backtest du forecast au 23/09/2026 (erreur / nuits reelles) : J+0-30 3,0 % ; J+30-60 3,5 % ; J+60-90 5,6 %
  (OTB seul : 6,0 %, 12,3 %, 20,1 %). Flatteur : les donnees viennent d'un meme simulateur.
- NON TESTE : execution reelle dans Apps Script (duree surtout).
