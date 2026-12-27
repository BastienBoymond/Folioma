# Gestion du portefeuille sur le web

La page **Portefeuille**, accessible après **Aperçu**, rassemble l’ajout, l’import, la modification et le retrait des actifs. Elle remplace le panneau latéral de positions. L’application mobile est explicitement différée à la demande du propriétaire ; les API restent compatibles avec son interface actuelle.

## Parcours

- **Ajouter un actif** ouvre un formulaire avec Actions et ETF / Crypto. Rechercher un nom, un ISIN ou un symbole, puis choisir une cotation. Le symbole et la place de cotation permettent de distinguer les résultats. **Saisir un code manuellement** reste disponible même en cas de panne du fournisseur.
- Saisir la quantité, le prix moyen d’achat par unité et sa devise. Les virgules décimales, quantités fractionnaires et prix précis sont acceptés. EUR est la valeur par défaut, sans préremplissage par le cours du marché. Modifier un actif conserve son identité et sa devise d’origine.
- **Retirer** confirme le nom de l’actif et celui du portefeuille. Une erreur laisse la fenêtre ouverte et l’actif visible. Les requêtes ne partent qu’à la validation ; les clics répétés pendant une requête sont ignorés.
- Les actifs sans cours restent affichés, modifiables et supprimables. La recherche locale et les filtres utilisent la liste des positions enregistrées, indépendamment du filtre des graphiques. Faute de classification disponible, un titre non crypto est présenté comme « Action / ETF » et reste dans le filtre Actions.
- **Gérer le portefeuille** contient le renommage et la suppression du portefeuille entier. Le dernier portefeuille ne peut pas être supprimé. **Importer** conserve le parcours PDF/CSV existant et affiche sa destination et un retour au portefeuille.
- Changer de portefeuille conserve la page de gestion et ferme les formulaires. Les opérations déjà envoyées conservent leur identifiant de destination. Une actualisation des cours ne réinitialise pas les champs en cours de saisie. Un échec d’actualisation après une écriture réussie affiche un message d’actualisation, sans relancer l’écriture.

Le tableau devient une liste de cartes sur les écrans étroits. Les fenêtres possèdent un nom accessible, confinent le focus au clavier, prennent en charge Échap et rendent le focus au contrôle d’ouverture (ou au titre après suppression de ce contrôle).

## Tri des actifs

Les colonnes **Actif**, **Quantité**, **Prix moyen d’achat** et **Valeur actuelle** sont triables. Chaque clic sur un même en-tête passe de l’ordre croissant à l’ordre décroissant, puis rétablit l’ordre initial. Choisir une autre colonne commence par l’ordre croissant. Les flèches et l’état accessible de l’en-tête indiquent le tri actif ; les boutons fonctionnent aussi au clavier.

À partir de 1050 px et en dessous, **Trier par** propose les mêmes colonnes et **Ordre initial**, avec un bouton pour changer de sens. Le tri s’applique après la recherche et les filtres, conserve l’ordre initial des égalités et ne modifie jamais les positions enregistrées.

Les noms suivent l’ordre alphabétique français sans distinction de casse, avec le code comme repli en l’absence de nom. Les quantités utilisent leur précision complète. Les prix d’achat et valeurs actuelles sont comparés après conversion dans la devise d’affichage ; les prix d’achat restent affichés dans leur devise d’origine et le pied du tableau explique leur comparaison quand ce tri est actif. Les cours indisponibles, montants non finis ou conversions impossibles restent en fin de liste dans les deux sens. Un dernier cours connu reste utilisable.

Le choix du tri reste actif pendant une recherche, un filtrage, une modification de position ou une actualisation des cours et taux de change, qui recalcule l’ordre. Il reste local à la page : changer de portefeuille ou quitter puis rouvrir la page rétablit l’ordre initial. Aucun choix de tri n’est enregistré sur le compte.

## Recherche d’instruments

`GET /api/instruments/search?query=TotalEnergies&assetType=stock` exige un jeton Bearer. `query` contient de 2 à 100 caractères après trim ; `assetType` vaut `stock` ou `crypto`. La limite est de 60 requêtes par minute et par utilisateur.

```json
{"results":[{"code":"1rPTTE","name":"TOTALENERGIES","assetType":"stock","symbol":"TTE","exchange":"Euronext Paris"}]}
```

`InstrumentSearchResult` définit `code`, `name`, `assetType` et les champs facultatifs `symbol`, `isin`, `exchange`. Le client partagé expose `searchInstruments(query, assetType, signal?)`. Transmettre **code**, sans le remplacer par le symbole ou un ISIN déduit : chaque place de cotation conserve son identifiant. Les positions existantes conservent leurs codes.

La recherche Actions/ETF lit les résultats Boursorama, exclut les indices et produits dérivés et déduplique les identifiants répétés dans les onglets. La recherche crypto associe les noms de la métadonnée Binance aux marchés USDT actifs de `exchangeInfo`. Une panne des noms ne bloque pas une recherche par symbole connu ; si aucun résultat ne peut être fourni, elle produit une erreur explicite.

Le service partagé conserve au plus 200 recherches pendant cinq minutes, les marchés crypto pendant trente minutes et les noms pendant une heure. Les requêtes simultanées identiques sont regroupées. Les transports distincts pour recherche actions, marchés crypto et noms utilisent les délais, files d’attente et temporisations fournisseur existants. Les erreurs ne sont pas mises en cache comme résultats vides. L’interface attend 300 ms après la saisie et ignore les réponses obsolètes ou annulées.

Réponses : `200` avec `results: []` pour une recherche sans résultat, `400` pour des paramètres invalides, `401` sans authentification, `429` au-delà de la limite et `503` en cas d’indisponibilité du fournisseur. L’ajout, la modification et le retrait utilisent les endpoints existants, avec les règles actuelles de propriété, de versements et d’historique. Aucune migration n’est nécessaire.

## Vérification et publication

1. `npm test` couvre les bibliothèques partagées, les fournisseurs simulés et le contrat HTTP de recherche. Les tests PostgreSQL existants restent conditionnés par `FOLIOMA_TEST_DATABASE_URL` (base locale jetable uniquement).
2. `npx playwright install chromium` puis `npm run test:web` vérifient les parcours avec API simulée, sans toucher de compte réel. Les captures et traces sont enregistrées dans `.context/`.
3. `npm run build:backend`, `npm run build:web`, puis `npx tsc --noEmit -p apps/web/tsconfig.json`. Toujours construire les bibliothèques en premier ; `npm test` le fait aussi.
4. Sur le serveur d’hébergement, construire et redémarrer le backend avant de publier les fichiers web. Vérifier `/api/health`, le `401` de la recherche sans jeton, puis une recherche authentifiée actions et crypto.
5. Après publication, vérifier l’ajout par recherche, l’ajout manuel, l’édition, l’annulation du retrait et le retrait confirmé dans un portefeuille de test identifié. Ne pas utiliser les investissements réels du propriétaire pour les tests.
