# Test report

Run on 2026-12-27 with Node.js and an in-memory Google Sheets mock.

```
## tests/test_phase2.js
OK  15 onglets crees, feuille vide supprimee
OK  fuseau Atlantic/Canary
OK  250 chambres, identifiants uniques
OK  repartition par type
OK  7 canaux, 8 tarifs, 6 segments
OK  poids des segments = 100
OK  budget : 25 mois, de 2025-12 a 2027-12
OK  budget coherent (CA = nuits x ADR, RevPAR = CA / disponibles)
OK  relance sans doublon
OK  une modification manuelle est conservee
OK  configuration invalide : erreur journalisee
OK  en-tetes modifies : refus d'ecraser
12 tests reussis
Budget 2027: CA 11354318 occ 0.763 ADR 163.15 RevPAR 124.43
exit=0
## tests/test_phase34.js
OK  historique ecrit : 17163 reservations
OK  message : 17163 reservations ; 1385 refus faute de chambre ; 803 surclassements
OK  aucune anomalie
OK  reproductible (meme graine, memes donnees)
OK  relance de l'historique : aucun doublon
OK  reprise apres interruption
OK  validateData relit la feuille sans anomalie
OK  lot de 48 h : 80 nouvelles reservations (B20261225 ; 11 refus)
OK  relance du meme lot : rien
OK  identifiants uniques apres lot
OK  30 lots successifs sans anomalie bloquante
OK  journal : aucune erreur
12 tests reussis ; lignes apres 30 lots : 19252
exit=0
## tests/test_phase5.js
OK  trois fonctions executees : Reconciliation OK : nuits 68743/68743/68743 ; revenu 10920658/10920658/10920658
    DAILY_PERFORMANCE : 366 lignes
    REP_STAY_FACT : 31775 lignes
    REP_BOOKINGS : 17163 lignes
    PICKUP_HISTORY : 30201 lignes
    REP_PICKUP : 366 lignes
    REP_ACTIVITY : 366 lignes
    KPI_SUMMARY : 26 lignes
    REP_FORECAST : 366 lignes
OK  recalcul independant : une date (2026-08-10)
OK  RevPAR = ADR x occupation chaque mois
OK  jamais plus de 250 chambres vendues
OK  pickup 7 j = OTB aujourd'hui - OTB il y a 7 jours (recalcul)
OK  forecast entre 0 et 250, inventaire restant >= 0
OK  relance : memes tables, pas de snapshot en double
OK  apres un nouveau lot, tout se recalcule
8 tests reussis
2026 realise: occ 0.752 ADR 158.49 RevPAR 119.24 CA 10671605 budget 11089618
NRevPAR 101.94
forecast 2027-01-09 otb 197 fc 203.43 bud 200
forecast 2027-02-08 otb 174 fc 203.14 bud 207.5
forecast 2027-03-10 otb 144 fc 189.42 bud 202.52
forecast 2027-06-23 otb 68 fc 169.54 bud 165
backtest J+0-30 : erreur forecast 3.0% | erreur si OTB seul 6.0%
backtest J+30-60 : erreur forecast 3.5% | erreur si OTB seul 12.3%
backtest J+60-90 : erreur forecast 5.6% | erreur si OTB seul 20.1%
exit=0
## tests/test_phase6.js
OK  installation : un seul declencheur, meme relancee
OK  jour 1 : statuts seuls, aucune nouvelle reservation
OK  jour 2 : nouveau lot
OK  relance le meme jour : rien ne change
OK  reprise en plusieurs executions si le temps manque
OK  erreur : 3 essais puis e-mail
OK  le lendemain, le systeme repart seul
OK  30 jours consecutifs sans erreur ni anomalie
OK  pickup 1 jour = recalcul apres les lots
OK  aucun snapshot en double
OK  suppression des declencheurs
11 tests reussis ; reservations : 18278 ; snapshots : 32074
exit=0
## tests/test_phase7.js
OK  occupation par categorie = DAILY_PERFORMANCE
OK  REP_BOOKINGS : taux et tranches
    J0 209.03 / occupe moyen 203.7
OK  courbe de reservation a J-0 = occupation moyenne realisee
OK  horizons du forecast
OK  initializeProject relancee apres les rapports : en-tetes compatibles
5 tests reussis
    REP_ROOM_DAY : 4386 lignes
    REP_BOOKING_CURVE : 195 lignes
exit=0
```

## Observed in the real Google environment
Phases 2 to 6 ran without reported errors. The Data Studio dashboard was built manually; some formatting and filter fixes are still pending.

## Limits
- Simulated data: forecast backtest errors (about 3-6% up to 90 days) are optimistic compared with a real hotel. Beyond 90 days the forecast is not validated.
- History starts 12 months before the simulation start, so no year-over-year comparison yet.
- European school holidays are approximated by fixed windows.
- Do not change commission rates after history generation: the commission check would block new batches.
- Not tested: long-term behaviour of the real triggers, execution quotas and the alert e-mail.
