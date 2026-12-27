# Simulation de capital

La simulation est disponible sur le web et dans l’application mobile. Elle présente le capital estimé à l’horizon choisi, puis sa décomposition : capital actuel + versements à venir + gains (ou pertes) estimés. Les montants Bourse et Crypto sont détaillés séparément.

## Hypothèses et calcul

- Tous les montants sont en **EUR**, y compris les objectifs et les versements enregistrés. Le sélecteur de devise du tableau de bord ne modifie pas la simulation. Les positions sont converties depuis leur devise de cotation avec les taux disponibles.
- Une nouvelle simulation utilise zéro versement mensuel, un horizon de dix ans, et des hypothèses explicites de 7 % pour la Bourse et 12 % pour la Crypto. Ce sont les valeurs par défaut du simulateur, pas des recommandations de rendement.
- Les taux enregistrés sont conservés, y compris zéro et les taux négatifs. Les anciens objectifs sans taux manuel utilisent les valeurs par défaut visibles et sont marqués non enregistrés jusqu’à une sauvegarde explicite. La simulation ne récupère plus l’historique et n’utilise plus sa croissance comme rendement futur.
- La formule existante est conservée : taux mensuel = taux annuel / 12 ; capitalisation mensuelle et versements en fin de mois. Frais, fiscalité et inflation ne sont pas modélisés.
- Les mois sont calculés comme des mois civils, indépendamment du fuseau horaire et du jour du mois. Le point final correspond exactement au mois choisi. De septembre 2026 à novembre 2029, le calcul couvre **38 mois**, même en Amérique/Los_Angeles.
- L’horizon doit être futur, jusqu’à trente ans. Les montants doivent être finis, positifs ou nuls ; les taux finis et au moins égaux à −100 %. La virgule décimale est acceptée. Une saisie invalide suspend la projection et empêche la sauvegarde. Un résultat trop grand pour être représenté est signalé.
- Les objectifs de capital sont facultatifs. Ils indiquent un surplus ou un manque par rapport au capital projeté ; ils ne modifient ni les versements ni le rendement.

Le calcul, les valeurs par défaut, la validation et l’agrégation du capital sont partagés dans `@folioma/core`, avec les types dans `@folioma/shared-types`. Les points mensuels alimentent les graphiques ; les projections annuelles existantes restent exposées. `computeCompoundInterest` accepte une date de référence facultative pour les tests.

## Disponibilité et enregistrement

Un portefeuille vide peut simuler des versements depuis zéro. Un portefeuille avec une position non valorisée, un taux de conversion manquant ou des données encore en chargement affiche une projection indisponible. Il n’est pas réduit silencieusement à ses positions connues. Les derniers cours et taux connus restent utilisables et sont signalés lorsqu’ils sont anciens.

Les modifications recalculent immédiatement la projection, sans écriture réseau. **Enregistrer la simulation** sauvegarde un instantané des hypothèses via l’API existante. Les modifications faites pendant une sauvegarde restent non enregistrées. Une erreur conserve les champs et propose de réessayer. Un échec de lecture ne devient jamais un nouvel objectif vide. Les réponses arrivant après un changement de portefeuille sont ignorées.

Les objectifs facultatifs sont chargés et renvoyés sur les trois plateformes. Un champ facultatif effacé conserve le contrat actuel d’omission à l’envoi et de suppression côté serveur. Aucun endpoint, changement de schéma ou migration n’est nécessaire.

L’onglet Versements utilise le montant mensuel **enregistré**, pas les hypothèses en cours d’édition. Les statuts comparent les versements à ce montant. La saisie manuelle, la suppression d’un versement et l’exclusion d’un mois vide utilisent les endpoints existants ; supprimer un versement rend le mois non saisi, tandis qu’ignorer un mois vide le masque.

## Présentation et accessibilité

Sur le web, la mise en page dépend de la largeur du contenu : résultats et panneau d’hypothèses de 340 px à partir de 1100 px ; sections empilées en dessous. Le graphique compare le capital estimé au capital actuel augmenté des versements, avec un détail Bourse/Crypto facultatif. Les points sont espacés selon les mois écoulés ; les infobulles affichent les montants exacts. Les onglets sont utilisables au clavier et la saisie des versements utilise un dialogue avec gestion du focus.

Le mobile utilise les mêmes calculs et états avec des contrôles natifs, un sélecteur mois/année et un graphique SVG consultable au toucher. Les principaux montants restent lisibles en dehors du graphique.

## Validation

- `npm run build:libs`, puis `node --import tsx --test tests/*.test.mts` : 47 tests passent, dont 10 régressions de simulation. Le test PostgreSQL isolé est ignoré sans `FOLIOMA_TEST_DATABASE_URL`.
- `npm run build:web` réussit.
- TypeScript : `npx tsc --noEmit -p apps/web/tsconfig.json` et `npx tsc --noEmit -p apps/mobile/tsconfig.json`.
- Vérifications Chrome avec réponses API simulées : largeurs 390, 768, 1440 et 2560 px, panneau Positions, changement de devise, sauvegarde/échec/nouvel essai, objectifs facultatifs, changements d’onglet et de portefeuille, saisie des versements et valorisation indisponible.
- Le composant React Native est testé avec des contrôles natifs simulés : rendu, taux explicites, sauvegarde/échec/nouvel essai, objectifs, horizon, validation, versements et changement de portefeuille. Les outils de simulateur iOS/Android sont absents ; le rendu sur appareil et l’accessibilité native restent à vérifier.

Les artefacts visuels de validation locale sont dans `.context/validation/screenshots`. Les tests n’utilisent ni compte ni données de production. Aucun déploiement n’a été effectué.
