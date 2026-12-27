# Atlantic Sun Resort - Phases 3 et 4 : historique et moteur
SIMULATION PEDAGOGIQUE : toutes les donnees sont fictives.

## Installer
1. Dans Apps Script, ouvrir Code.gs, tout supprimer, coller Code_complet_v2.gs, enregistrer.
2. Choisir generateHistoricalData puis Executer (autoriser si demande).
3. Si EXECUTION_LOG affiche PARTIAL, relancer la meme fonction jusqu'a SUCCESS.
4. Lancer validateData : DATA_QUALITY_REPORT doit rester vide.

## Ce que fait le moteur
- generateHistoricalData : sejours des 12 derniers mois et reservations deja prises pour les 12 prochains (OTB).
- generateNewBookings : nouvelles reservations depuis le dernier lot, annulations, arrivees, departs, no-shows.
  L'automatisation toutes les 48 h arrive en phase 6.
- validateData : controle toute la base.
- Une relance ne cree pas de doublon. Une anomalie bloquante empeche l'ecriture.

## Resultats attendus (graine 20261223)
- 17 163 reservations, 0 anomalie, 1 385 demandes refusees faute de chambre, 803 surclassements.
- Occupation mensuelle 2026 : environ 66 a 81 %. Taux d'annulation : 13,3 %. No-show : 1,9 %. Duree moyenne : 7 nuits.
- Part du revenu : Tour Operators 36 %, Booking.com 19 %, Direct 19 %, Travel Agencies 11 %, Expedia 8 %.
- OTB : l'occupation baisse quand on s'eloigne (mars 2027 : 58 %, aout 2027 : 23 %). C'est normal.

## Rapport de tests (Node, Google Sheets simule)
Reussis : ecriture de l'historique, reproductibilite, relance sans doublon, reprise apres interruption,
controle sans anomalie, lot de 48 h, relance du lot, identifiants uniques, 30 lots successifs.
NON TESTE : execution reelle dans Apps Script (duree, formats de dates).

## Limites
- Vacances europeennes approximees par des fenetres fixes ; Paques et Noel passent par HIGH_SEASON_OVERRIDES.
- Ne pas modifier les commissions apres la generation : le controle des commissions bloquerait les lots suivants.
