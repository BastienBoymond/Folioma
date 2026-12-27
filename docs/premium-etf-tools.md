# Outils ETF — Premium

Web : **Répartition → Outils ETF**, lien direct `/dashboard?view=etf`. Mobile natif : **Analyse → Répartition → Outils ETF**. Les boutons de navigation gardent leur nom sans suffixe Premium. Les onglets sont cliquables. Pour un compte gratuit, l’ouverture affiche un paywall adapté à la fonction, avec aperçu illustratif flouté et prix inchangé de 4,99 €/mois. « Débloquer avec Premium » ouvre directement le paiement Stripe après vérification du compte et clic explicite ; le retour à la vue d’ensemble reste disponible. Les liens directs sont également protégés. Les composants d’analyse ne sont pas montés et aucune API privée d’analyse n’est appelée tant que le compte n’est pas Premium.

## Périmètre et sélection

Les trois vues utilisent les portefeuilles synchronisés du compte authentifié. Seul le portefeuille actif est coché à l’ouverture. La sélection peut inclure des portefeuilles inactifs ou vides ; aucun portefeuille étranger au compte n’est accessible. Elle est indépendante du filtre Actions/Crypto de la répartition et n’est pas enregistrée. Les actifs manuels sont exclus. L’utilisateur doit sélectionner des comptes distincts : plusieurs copies/imports d’un même compte restent des positions distinctes.

Les identifiants de lignes sont préfixés par celui du portefeuille avant agrégation. Deux lignes représentant des montants réellement détenus sont additionnées ; une entreprise sous-jacente commune est regroupée selon les règles d’identité existantes. Les parents ETF ne sont pas additionnés à leurs composants.

La sélection est résumée sur une ligne et se déplie pour changer les comptes inclus. Elle est conservée en passant des frais à la simulation ou à la consolidation. Sur le web, le sélecteur est aussi utilisable au clavier ; sur mobile, les onglets défilent horizontalement sans réduire leurs libellés. Les montants principaux restent visibles avant les détails et les sources. Les frais par portefeuille se déplient à la demande.

## Frais annuels estimés

- Estimation par ligne et par portefeuille : valeur actuelle en EUR × taux annuel documenté, à encours constant. Le total porte uniquement sur les lignes calculables. Couverture = valeur des ETF avec taux et valorisation / valeur connue des ETF identifiés ; les lignes sans cours restent signalées séparément. Les placements non classés peuvent inclure des ETF non identifiés.
- Taux moyen pondéré : frais annuels documentés / valeur des ETF documentés. Un taux indisponible n’est jamais remplacé par zéro.
- Ces frais sont déjà intégrés dans la valeur liquidative. Le calcul n’est ni un prélèvement supplémentaire, ni une facture historique, ni une mesure du coût total. Courtage, enveloppe, fiscalité, spreads et coûts de transaction/swap absents du taux publié sont exclus.
- iShares : `Total Expense Ratio` de la page officielle, avec ISIN exact. Amundi : frais de gestion et autres frais/coûts administratifs ou d’exploitation dans le DIC PRIIPs officiel, avec ISIN et date. State Street SPDR : TER de la page officielle, lié à l’ISIN exact (les répétitions de ce taux doivent être identiques). Le catalogue comprend 17 parts, dont les quatre ETF signalés le 30/11/2026. Vérification des sources via `npx tsx scripts/check-etf-fees.mts` après construction des bibliothèques. Aucun taux n’est codé en dur.
- Comparaison limitée au même indice ; les parts couvertes en euros et le levier quotidien ×2 ont leurs propres groupes. La réplication, la distribution, l’éligibilité au PEA et les autres coûts peuvent différer : aucun classement de performance, conseil d’achat ou économie de changement n’est déduit du seul taux.

Cache public `etf-fee:v1:<ISIN>` dans `market_data_cache` existant. Actualisation après 24 h, requêtes concurrentes partagées, trois téléchargements simultanés au maximum, 15 s par document et 8 Mo maximum. Une réponse HTTP 5xx autorise une seule nouvelle tentative dans le même délai de 15 s ; les réponses 429 ne sont pas relancées immédiatement. Après échec : délai de reprise de 15 minutes et dernier taux connu affiché comme ancien. Un DIC de plus de 400 jours est aussi signalé ancien. Une erreur de format, un mauvais ISIN, un taux ambigu, une date future ou un taux absent donnent « Indisponible » en l’absence de cache valide. La date de consultation est distincte de celle du document et du cours.

## Tester un nouvel ETF

Choix parmi les 16 ETF disposant d’une source de composition. Le World ×2 FR0014010HV4 est exclu de cette simulation : ses frais sont disponibles, mais une exposition à levier n’est pas assimilable à un investissement classique de même valeur. Simulation d’un montant positif en euros (deux décimales maximum, plafond de 1 milliard), sans exiger le cours de l’ETF candidat : il s’agit d’une exposition hypothétique en valeur, pas d’un nombre de parts ni d’un ordre exécutable. Les cours et taux disponibles servent à valoriser le portefeuille existant.

Avant/après : entreprises supplémentaires identifiées, entreprises déjà présentes, montant affecté à ces recoupements, poids des cinq premières entreprises. Les identités non résolues ne servent pas à affirmer qu’une entreprise est nouvelle ou déjà détenue. « Supplémentaire » signifie absente des données identifiées, pas absence certaine dans les parties non documentées. Couverture et données anciennes restent visibles ; les poids manquants ne sont pas redistribués. Aucune vente, modification de position, opération ou versement n’est enregistré.

## Vue consolidée

Entreprises, secteurs et pays sur les portefeuilles cochés, dans la valeur connue en EUR. Les composants iShares conservent désormais les classifications `Sector` et `Location`, traduites pour la présentation. Une classification absente ou non reconnue est « Non documenté ». Pour les actions directes, le pays reste celui déduit de l’ISIN ; les classifications ETF proviennent de l’émetteur. Ce n’est pas une mesure géographique du chiffre d’affaires.

Le cache iShares passe à `etf-composition:v3`. Les caches v2 puis v1 restent des secours datés en cas d’échec de l’actualisation ; leur absence de classifications n’est pas comblée artificiellement. Les compositions publiées Amundi restent v1. Les estimations facultatives utilisent uniquement les ETF de référence explicitement vérifiés suivant le même indice ; elles sont activées par défaut, comme dans Entreprises, et peuvent être désactivées dans « Sources utilisées » et identifiées dans les sources et montants.

## API, sécurité et cycle de vie

- `GET /api/premium-analysis` : portefeuilles, positions, cours alignés et taux du compte authentifié. Aucun email, secret de paiement ni actif manuel dans la réponse.
- `POST /api/premium-analysis/fees` : `{ isins: string[] }`, 50 ISIN maximum. Client partagé avec découpage des lots et annulation.
- Chaque requête exige une session valide et relit l’abonnement en base. Le tier du JWT n’est pas une autorisation. En-tête `Cache-Control: private, no-store`, y compris sur les refus, et limite de 60 requêtes/minute/compte. Les sources des frais sont prédéfinies ; aucun téléchargement d’URL fournie par l’utilisateur.
- Magasin partagé web/mobile : actualisation à l’ouverture et bouton Actualiser ; chargement distinct des frais et compositions ; annulation et rejet des réponses obsolètes ; effacement de toutes les données d’analyse sur 401/403. Les changements de compte, formule et portefeuille actif recréent la vue.

## Déploiement et validation

Ces trois outils ne nécessitent **aucune nouvelle migration**. Le plan de versement livré précédemment nécessite toujours la migration manuelle `apps/backend/drizzle/0021_contribution_plan.sql` si elle n’a pas déjà été appliquée. Cette amélioration des six vues n’ajoute ni table ni colonne. Construire les bibliothèques avant les applications ; déployer le backend avant les clients.

Tests ciblés : `premium-analysis*.test.mts` (calculs, devises, parsing, cache, accès, vraie base PostgreSQL locale, composant natif) et `mobile-premium-analysis.spec.ts` (Chromium et WebKit, sélection, simulation, recherche, données partielles, refus, réponses tardives, gratuit et mobile). Régressions : expositions ETF, versements et parcours Premium. Les tests natifs utilisent un rendu de composants avec contrôles simulés, pas un appareil réel. La validation locale ne prouve ni le déploiement ni le fonctionnement en production.

`mobile-analysis-design.spec.ts` parcourt les six vues à 320, 390, 768 et 1440 px sous Chromium et WebKit : absence de débordement, onglets lisibles, sélection au clavier, conservation du périmètre et montant des frais visible sans défilement. Les captures utilisent des données de test.

Le parcours du paywall est couvert par `mobile-premium-checkout.spec.ts` et `premium-checkout-native.test.mts` : absence de paiement automatique, erreurs et nouvelle tentative explicite, doubles pressions, comptes déjà abonnés et retour de Stripe. Le paiement est simulé dans les tests.

## Lecture simplifiée des six vues

- Vue d’ensemble : un angle à la fois (catégories, secteurs, pays, devises). Les ETF reconnus par ISIN restent des fonds même si le fournisseur les classe mal ; ils ne sont pas décomposés ici.
- Entreprises : nombre d’entreprises, montant relié aux entreprises, montant restant inconnu et autres actifs hors analyse. Les pourcentages détaillés sont repliés. Les autres actifs ne sont pas présentés comme un défaut de données.
- Versement : saisie du budget puis choix explicite de la répartition actuelle ou de pourcentages personnalisés. Les achats et le solde apparaissent avant le détail avant/après ; aucune cible ni sauvegarde automatique.
- Frais : le caractère partiel et le nombre de lignes calculables précèdent le montant. Chaque ligne explique son taux ou cours manquant. Comparaison, sources et calcul sont disponibles à la demande.
- Test d’ETF : phrase en euros sur les recoupements observés et mention « Comparaison partielle » si les données/identités manquent. Absence des données connues ne signifie pas entreprise réellement nouvelle.
- Consolidation : sélection explicite, indication lorsqu’un seul portefeuille est coché, puis montants, entreprises et répartitions. Aucune addition d’actifs manuels ou double addition des ETF et de leurs composants.

Les mêmes fonctions et états sont utilisés sur web et React Native. Les tests complémentaires sont dans `tests/analysis-clarity.test.mts`. Le fichier `tests/fixtures/spdr-sample.xlsx` est un échantillon synthétique minimal au format de l’émetteur pour tester le téléchargement, le décodage Excel, les contrôles d’identité et le cache.
