# Exposition aux entreprises — Premium

Dans **Répartition → Entreprises**, le web et le mobile présentent une seule liste classée par montant. Elle additionne les actions directes et les entreprises présentes dans les ETF du portefeuille sélectionné. Les 20 premières entreprises apparaissent immédiatement ; « Afficher plus » en ajoute 20. La recherche et le filtre « Présentes dans plusieurs investissements » réduisent la liste sans modifier ses pourcentages ni la couverture.

Chaque entreprise affiche sa part du portefeuille, son montant, les investissements qui contribuent à ce montant et, si nécessaire, « Inclut une estimation ». Son détail explique chaque contribution : **valeur actuelle de l’investissement × poids de l’entreprise = montant**. Les sources, dates, ETF de référence et poids publiés ou estimés y sont indiqués. Les comptes gratuits disposent d’une présentation de Premium, sans demande de composition.

## Comprendre la couverture

Le résumé sépare quatre catégories, exprimées en montant et en pourcentage de la même valeur connue du portefeuille :

- **Actions et données publiées** : actions détenues directement et entreprises détaillées par les compositions publiées utilisées.
- **Estimations** : entreprises estimées à partir d’un ETF de référence suivant le même indice.
- **Données manquantes** : solde des compositions partielles, compositions indisponibles ou non prises en charge, et positions non classées.
- **Autres actifs** : crypto, matières premières et composants hors entreprises explicitement publiés dans les compositions, notamment les liquidités.

Les positions sans cours ou conversion sont signalées séparément et ne reçoivent aucun montant inventé. Les montants connus d’un ETF restent disponibles lorsqu’un autre lot du même ETF n’est pas valorisable. La section **Couverture des ETF**, accessible depuis le résumé, classe les ETF par montant manquant décroissant et explique chaque limite. La méthode complète se trouve dans « Comprendre le calcul » ; les erreurs de chargement, valorisations partielles et compositions anciennes restent visibles.

Exposition = valeur actuelle des actions directes + somme(valeur actuelle de chaque ETF × poids de l’entreprise). Les prix d’achat n’interviennent pas. Les montants sont convertis dans la devise choisie avant agrégation. Les ETF parents ne sont pas comptés une seconde fois. Le périmètre reste le portefeuille et le filtre d’actifs sélectionnés ; les actifs manuels de Patrimoine et les autres portefeuilles ne sont pas inclus.

Les poids publiés ne sont jamais redistribués : une composition partielle à 27 % reste à 27 %. Un petit dépassement de 100 % dû aux arrondis publiés reste présent dans les montants et poids des entreprises, avec une indication explicite ; seule la barre et l’indicateur global de couverture sont limités à 100 %. Les composants hors entreprises sont bornés au solde restant, sans créer de montant négatif.

## Catalogue et estimations

Le catalogue contient seize ETF avec une source de composition et un ETF à levier reconnu mais non décomposé. Sans demande d’estimations, seules les compositions publiées sont utilisées :

| ETF demandé | Composition publiée | Référence facultative pour l’estimation |
| --- | --- | --- |
| FR001400U5Q4 — Amundi PEA Monde | Dix principales lignes de l’indice, fiche Amundi | IE00B4L5Y983 — iShares Core MSCI World |
| LU1681043599 — Amundi MSCI World Swap | Dix principales lignes de l’indice, fiche Amundi | IE00B4L5Y983 — iShares Core MSCI World |
| IE0002XZSHO1 — WPEA | Poids MSCI World publiés dans la fiche Amundi FR001400U5Q4 | IE00B4L5Y983 — iShares Core MSCI World |
| FR0011871128 — Amundi PEA S&P 500 | Dix principales lignes de l’indice, fiche Amundi | IE00B5BMR087 — iShares Core S&P 500 |
| IE00B4L5Y983 — iShares Core MSCI World | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00B5BMR087 — iShares Core S&P 500 | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00B53SZB19 — iShares Nasdaq 100 | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00BKM4GZ66 — iShares Core MSCI Emerging Markets IMI | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00B4K48X80 — iShares Core MSCI Europe (capitalisation) | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00B1YZSC51 — iShares Core MSCI Europe (distribution) | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| IE00B6R52259 — iShares MSCI ACWI | Composition détaillée du fonds iShares | Aucune : sa propre composition est utilisée |
| FR0011871110 — Amundi PEA Nasdaq-100 | Dix principales lignes de l’indice, fiche Amundi | IE00B53SZB19 — iShares Nasdaq 100 |
| FR001400ZGR7 — Amundi PEA Nasdaq-100 S | Dix principales lignes de l’indice, fiche Amundi | IE00B53SZB19 — iShares Nasdaq 100 |
| IE00BFY0GT14 — State Street SPDR MSCI World | Fichier Excel quotidien du fonds, poids précis et ISIN | Aucune : sa propre composition est utilisée |
| FR0011869312 — Amundi PEA Asie Pacifique hors Japon | Dix principales lignes de l’indice MSCI AC Asia Pacific ex Japan | Aucune : pas de remplacement par un indice Asie différent |
| FR0014003N93 — Amundi MSCI World Swap II EUR Hedged Acc | Dix principales lignes MSCI World publiées par Amundi | IE00B4L5Y983 ; entreprises uniquement, la couverture de change n’est pas modélisée |
| FR0014010HV4 — Amundi MSCI World ×2 | Non décomposé : effet de levier quotidien non modélisé | Aucune ; valeur conservée dans les données à détailler, frais disponibles séparément |


Les références explicites sont définies dans `ETF_ESTIMATE_REFERENCES`. Une ressemblance de nom ne suffit pas. Les objectifs sont vérifiés dans les documents des émetteurs : [Amundi PEA Monde](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR001400U5Q4/FRA/FRA/RETAIL/ETF), [Amundi World Swap](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/LU1681043599/FRA/FRA/RETAIL/ETF), [WPEA](https://www.ishares.com/ch/professionals/en/products/335178/ishares-msci-world-swap-pea-ucits-etf), [Amundi PEA S&P 500](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR0011871128/FRA/FRA/RETAIL/ETF), [iShares World](https://www.ishares.com/ch/professionals/en/products/251882/ishares-msci-world-ucits-etf-acc-fund) et [iShares S&P 500](https://www.ishares.com/ch/professionals/en/products/253743/ishares-sp-500-b-ucits-etf-acc-fund).

Les nouvelles références et parts sont vérifiées auprès des émetteurs : [iShares Nasdaq 100](https://www.ishares.com/uk/individual/en/products/253741/ishares-nasdaq-100-ucits-etf-cndx), [Amundi PEA Nasdaq-100](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR0011871110/FRA/FRA/RETAIL/ETF), [Amundi PEA Nasdaq-100 S](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR001400ZGR7/FRA/FRA/RETAIL/ETF), [iShares Emerging Markets IMI](https://www.ishares.com/uk/individual/en/products/264659/ishares-msci-em-imi-ucits-etf), [Europe capitalisation](https://www.ishares.com/ch/professionals/en/products/251861/ishares-msci-europe-ucits-etf-acc-fund), [Europe distribution](https://www.ishares.com/uk/professionals/en/products/251860/ishares-core-msci-europe-ucits-etf) et [ACWI](https://www.ishares.com/ch/professionals/en/products/251850/ishares-msci-acwi-ucits-etf). Les variantes ESG ou Screened ne sont pas assimilées aux indices classiques.

Pour les sept ETF concernés, la composition de référence remplace entièrement la composition partielle dans l’analyse estimée : aucun mélange de dates ou ajout du top dix. Elle décrit une approximation de l’exposition économique, pas la composition exacte du fonds demandé. Le panier physique d’un ETF synthétique n’est jamais utilisé pour représenter son indice. Les liquidités, contrats à terme et changes des exports ne deviennent pas des entreprises.

L’identité de chaque investissement reste l’ETF réellement détenu. Deux ETF utilisant la même référence restent deux contributions ; les lots d’un même ETF sont additionnés. Le filtre de recoupement exige au moins deux ETF distincts, ou un ETF et une détention directe.

Les ISIN publiés permettent de rapprocher un même titre entre plusieurs ETF et une détention directe. Leur format et leur chiffre de contrôle sont vérifiés. Les classes d’actions différentes ne sont regroupées que par correspondance explicite, comme les classes A et C d’Alphabet. Un ISIN publié prévaut sur les alias de nom ou ticker. En l’absence d’ISIN ou de correspondance vérifiée, les titres gardent une clé qualifiée par fournisseur, pays, place, ticker et libellé et restent signalés comme non rapprochés. Tous les recoupements ne sont donc pas nécessairement détectés. Aucun rapprochement approximatif par nom ou modèle IA n’est effectué.

Pour iShares, le CSV fournit la date de composition. L’export JSON de l’émetteur est demandé pour cette même date (`asOfDate`) et apporte les ISIN et les poids plus précis. Chaque ligne doit correspondre au CSV par sa cotation, sa catégorie, son pays, sa place, sa devise, sa valeur de marché et sa quantité ; le poids détaillé doit rester dans l’intervalle d’arrondi du poids CSV. Les noms abrégés par l’émetteur peuvent différer. Toute ligne manquante, supplémentaire, ambiguë ou incompatible fait rejeter l’ensemble du JSON et conserver le CSV valide. Les petites positions dont le CSV arrondit le poids à zéro retrouvent ainsi leur poids positif, sans redistribution des poids manquants.

## API et compatibilité

`POST /api/etf-compositions` reçoit `{ isins: string[], includeEstimates?: boolean }`, avec au maximum 50 ISIN normalisés en majuscules. `includeEstimates` vaut **false par défaut** : les anciens clients conservent leurs réponses publiées sans estimations. Les trois nouveaux écrans demandent explicitement `true`.

Le client partagé expose `getEtfCompositions(isins, signal?, options?)`, avec `{ includeEstimates: true }` dans le troisième argument. Il déduplique et découpe les grands lots, tout en conservant l’annulation. Le store accepte ces options à sa création. La réponse conserve `{ compositions: FundComposition[] }` et expose les champs facultatifs suivants :

- `estimate: { referenceIsin, referenceName, benchmark }` pour une estimation. `source`, `asOf` et `fetchedAt` décrivent sa référence ; `isin` reste l’ETF demandé.
- `estimateUnavailable: true` lorsque la référence ne peut pas être utilisée et que le service revient à la composition publiée, éventuellement partielle ou indisponible.
- `source.detailsUrl` pour l’export daté utilisé pour les identifiants et les poids détaillés. Le web et le mobile l’affichent dans les sources de l’ETF et de ses contributions.

Les statuts restent `available`, `stale`, `unavailable` et `unsupported`. Le contrôle Premium lit le compte en base indépendamment du JWT. Les réponses privées portent `Cache-Control: private, no-store`. La route reste documentée dans Swagger et n’est pas ajoutée aux transports REST `/v1` ou MCP.

## Cache et pannes

Les documents publiés sont conservés dans la table de cache existante : `etf-composition:v3:<ISIN du document>` pour iShares, `etf-composition:v1:<ISIN du document>` pour Amundi. Un ancien cache iShares v2 ou v1 déclenche une actualisation immédiate ; si elle échoue, il reste utilisable et signalé ancien. Aucune migration de base n’est nécessaire. Les estimations sont projetées uniquement dans la réponse : elles ne remplacent jamais le cache d’un ETF demandé. Les différentes demandes utilisant la même référence partagent le téléchargement et le cache.

Actualisation après 24 heures, trois compositions en téléchargement simultanément, 15 secondes pour l’ensemble des documents d’une composition et 8 Mo maximum par document. Après un échec de la composition, nouvelle tentative après 15 minutes. Une référence valide déjà en cache est conservée avec `stale`. Sans référence valide, retour à la composition publiée avec `estimateUnavailable`. Si seul l’export détaillé échoue, le CSV valide est conservé pour 24 heures, sans boucle de tentatives. Une panne individuelle n’efface pas les résultats des autres ETF. Les compositions sont signalées anciennes après 7 jours pour iShares et 45 jours pour Amundi, selon leur date de publication.

Les écrans restent isolés par session, abonnement, portefeuille et filtre. Une requête abandonnée ne peut pas réintroduire des résultats après un changement de périmètre ou une déconnexion.

## Vérification et publication

Les tests de calcul, service, API, cache, native et PostgreSQL couvrent les deux modes, les pannes, les dates, la conversion, les lots, les arrondis et les limites de valorisation. Les tests navigateur couvrent la vue web à 1440 et 390 pixels, les estimations, la pagination, les sources, le clavier, la recherche et le changement de périmètre.

Commandes : `npm test`, `npm run typecheck`, builds backend/web, `npm run test:web`, `npm run check:etf-sources`. Le contrôle des sources effectue uniquement des lectures publiques, sans compte utilisateur ni écriture en base. Il affiche les couvertures publiées et estimées pour les six correspondances, ainsi que le nombre de titres identifiés avant et après l’ajout des données détaillées.

Aucune migration ni nouvelle clé fournisseur. Déployer le backend avant les clients, vérifier un compte Premium et le refus HTTP 403 pour un compte gratuit ou rétrogradé. Surveiller `[ETF] composition_unavailable`, `[ETF] details_unavailable`, les dates, la couverture et les retours aux données partielles. Vérifier aussi qu’une requête omettant `includeEstimates` conserve une réponse sans estimation.

La couverture des documents ou d’un portefeuille de test ne prouve pas celle d’un compte réel. Mesurer le même portefeuille, le même filtre et la même devise avant/après avant de conclure que les 66 % manquants de l’utilisateur ont été résolus. Les tests natifs avec contrôles simulés ne remplacent pas une validation sur appareil.

### Validation locale du 19 septembre 2026

- 188 tests réussis avec PostgreSQL isolé, aucun ignoré ; 42 scénarios navigateur réussis, puis les 7 scénarios d’exposition rejoués après l’ajustement final du résumé sur écran étroit.
- TypeScript, builds backend/web/extension et bundles JavaScript React Native Android/iOS réussis. Aucun APK/IPA ni appareil réel validé.
- Contrôle public des six sources réussi : World Amundi/CW8/WPEA passe de 26,60 % publiés à 99,80 % estimés ; PEA S&P 500 passe de 36,17 % publiés à 99,81 % estimés. Les références iShares sont datées du 17/09/2026.
- Vérification via la vraie route API et un compte Premium dans PostgreSQL local : portefeuille fictif de 1 000 € d’Amundi PEA Monde, 500 € de PEA S&P 500 et 100 € d’Apple. Avec les documents publics réels, la couverture passe de **34,18 % à 99,82 %**, soit de 546,85 € à 1 597,05 € détaillés par entreprise. Le solde de 2,95 € correspond aux autres actifs publiés. Les poids manquants n’ont pas été redistribués.

Le compte et le portefeuille réels de l’utilisateur n’ont pas été consultés.

### Validation locale du 27 novembre 2026

- 221 tests réussis avec PostgreSQL isolé, aucun ignoré, dont la conservation des ISIN et de la provenance détaillée dans le cache et la vraie route API. Huit scénarios navigateur ciblés réussis : six sur l’exposition à 1440/390 pixels et deux de navigation mobile sous Chromium/WebKit. Le composant React Native est également testé ; aucun appareil réel n’a été validé.
- Contrôles TypeScript des bibliothèques et applications, build backend et export statique web réussis. Next.js affiche toujours son avertissement préexistant de réparation du lockfile SWC (`ENOWORKSPACES`) ; l’export termine avec un code de sortie zéro, sans modifier le lockfile.
- Treize sources publiques vérifiées. Pour les compositions iShares datées du 26/11/2026, les titres identifiés passent de 11 à 1 252 sur World ; 45 petites positions auparavant arrondies à zéro sont conservées. Les autres compositions détaillent 504 titres identifiés sur S&P 500, 101 sur Nasdaq, 386 sur chacune des deux parts Europe, 1 663 sur ACWI et 2 905 sur les 2 908 lignes actions d’Emerging Markets IMI. Les trois lignes sans ISIN de ce dernier restent présentes et non rapprochées.
- La référence World détaille 99,43401 % en entreprises et 0,56593 % en autres actifs ; le résidu correspond à la précision publiée. Une pondération plus précise peut réduire le total précédemment surestimé par les arrondis du CSV. Les deux ETF Amundi Nasdaq passent de 46,54 % publiés dans leurs fiches à 99,87015 % estimés avec la référence iShares.
- Le catalogue reste limité aux treize ISIN documentés. Ces résultats sur les sources publiques ne prouvent pas la couverture du portefeuille réel de l’utilisateur. Aucun déploiement n’a été effectué pour cette validation.

Les classifications publiées par iShares sont aussi utilisées dans les [outils ETF Premium](premium-etf-tools.md) pour analyser les secteurs et pays de plusieurs portefeuilles sélectionnés.

## Vérification des quatre ETF signalés le 30/11/2026

Les parts sont identifiées par ISIN, sans correspondance approximative sur le nom : [SPDR MSCI World](https://www.ssga.com/fr/en_gb/intermediary/etfs/state-street-spdr-msci-world-ucits-etf-acc-sppw-gy), [Amundi Asie Pacifique](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR0011869312/FRA/FRA/RETAIL/ETF), [Amundi World couvert EUR](https://www.amundietf.fr/pdfDocuments/monthly-factsheet/FR0014003N93/FRA/FRA/RETAIL/ETF), [Amundi World ×2 et fonctionnement du levier](https://www.amundietf.fr/pdfDocuments/kid-priips/FR0014010HV4/FRA/FRA).

Le contrôle public du 30/11/2026 a lu les 16 sources de composition. Le fichier SPDR daté du 27/11/2026 contient 1 237 lignes d’entreprises ; les champs de poids non renseignés des contrats à terme ne sont pas convertis depuis leurs notionnels. L’Asie-Pacifique publie dix lignes totalisant 39,04 % au 31/10/2026 ; son reste demeure inconnu. Ces observations ne garantissent pas la disponibilité permanente des émetteurs.

Le résumé présente maintenant les montants en premier et replie les pourcentages détaillés. Un montant hors entreprises (crypto, liquidités, etc.) ne devient pas artificiellement une composition manquante. Les erreurs temporaires 5xx sont relancées une seule fois avant le repli vers un cache daté ; le délai maximal et le refroidissement de quinze minutes sont conservés.
