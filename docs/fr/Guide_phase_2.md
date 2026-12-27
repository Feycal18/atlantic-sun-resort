# Atlantic Sun Resort - Phase 2 : installation
SIMULATION PEDAGOGIQUE : toutes les donnees sont fictives.

## Installer (sur ordinateur)
1. Avec le compte Google dedie au portfolio, creer un Google Sheets vide nomme "Atlantic Sun Resort DB".
2. Ouvrir Extensions > Apps Script.
3. Creer 4 fichiers de script : 00_Config, 01_Referentials, 02_SheetsRepo, 03_Init. Y coller le contenu fourni (supprimer le code d'exemple).
4. Dans les parametres du projet, choisir le fuseau (GMT+00:00) Atlantic/Canary.
5. Enregistrer, choisir la fonction initializeProject, cliquer sur Executer.
6. Autoriser l'acces demande (le script lit et ecrit dans votre classeur).

## Verifier
- 15 onglets ; ROOMS = 250 lignes ; CHANNELS = 7 ; RATE_PLANS = 8 ; MARKET_SEGMENTS = 6 ; BUDGET = 25 mois.
- EXECUTION_LOG contient une ligne SUCCESS.

## Hypotheses a connaitre (modifiables)
- Saisons Tenerife : haute = janvier a mars, juillet, aout, decembre, Noel et Paques ; moyenne = avril, octobre, novembre ; basse = mai, juin, septembre.
- Budget 2027 : CA chambre 11,35 M EUR, occupation 76,3 %, ADR 163,15 EUR, RevPAR 124,43 EUR.
- Commissions, taux d'annulation, tarifs et repartition des marches sont des valeurs inventees pour la simulation, pas des references du marche.
- Modifier BUDGET ou un referentiel : changer directement les cellules. Une relance ne les ecrase pas.

## Rapport de tests
12 tests reussis avec Node et un Google Sheets simule : onglets, fuseau, 250 chambres, referentiels, coherence du budget,
relance sans doublon, modifications conservees, erreurs journalisees, en-tetes proteges.
NON TESTE : execution reelle dans Google Apps Script (autorisations, formats de dates).
La phase 2 sera terminee apres votre execution.
