# Atlantic Sun Resort - Phase 6 : automatisation
SIMULATION PEDAGOGIQUE : toutes les donnees sont fictives.

## Installer
1. Dans Code.gs, tout remplacer par Code_complet_v4.gs, enregistrer.
2. Executer runSimulation une fois. Autoriser les nouveaux acces (declencheurs, envoi d'e-mail d'alerte).
3. EXECUTION_LOG : une ligne runSimulation SUCCESS. Si le traitement est long, il continue seul une minute plus tard.
4. Executer installAutomation.
5. Verifier dans le menu Declencheurs (icone reveil) : un seul declencheur runSimulation, quotidien.

## Fonctionnement
- Chaque jour vers 6 h (Canaries) : statuts, KPI, forecast, snapshot pickup, journal.
- Tous les 2 jours (48 h) : nouveau lot de reservations ; les snapshots des jours intermediaires sont alors
  recalcules et marques RECONSTRUCTED.
- En cas d'erreur : relance apres 10 minutes, 3 essais, puis e-mail a votre compte.
- Arreter : executer removeAutomation.

## Data Studio
L'automatisation met a jour les donnees, pas l'affichage. Le rapport a son propre cache
(Fraicheur des donnees, dans les parametres de la source).

## Rapport de tests (Node, Google Sheets simule)
11 tests reussis : un seul declencheur, lot toutes les 48 h, relance sans doublon, reprise en plusieurs executions,
3 essais puis e-mail, redemarrage le lendemain, 30 jours consecutifs sans anomalie, pickup verifie, suppression.
NON TESTE : declencheurs reels, duree d'execution et e-mail dans Apps Script. A verifier 48 h apres l'installation.
