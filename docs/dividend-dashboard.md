# Dividendes et actions gratuites

Le tableau de bord web et l’onglet Dividendes mobile présentent les
**distributions annuelles estimées = dividendes en espèces + valeur des titres
reçus** (actions gratuites ou scissions). Les deux composantes apparaissent sous le total. L’« Équivalent
mensuel » correspond à ce total divisé par douze.

Les graphiques, contributions par entreprise, matrice entreprise × mois et widget
compact web utilisent les mêmes lignes converties et les mêmes totaux.
Le choix d’un mois filtre les détails et contributions ; la matrice conserve
l’année complète. Les détails distinguent le type d’opération, le ratio, les
actions entières, les rompus, la valeur, le cours utilisé et le statut.

## Contrat des distributions

- Six années civiles : les quatre précédentes, l’année actuelle et la suivante.
- Toutes les périodes utilisent les **positions et quantités actuelles**, y compris
  les années précédentes. Ce ne sont pas des encaissements historiques.
- Les événements sont regroupés par **date de détachement** lorsqu’elle est
  vérifiée. Sinon, une attribution confirmée détermine le mois et porte le libellé
  **« Attribution »** ; `exDate` reste `null`. Une date de publication d’avis n’est
  jamais utilisée comme date de détachement.
- Montants bruts, hors fiscalité et réinvestissement ; crypto exclue.
- Les titres distribués sont valorisés **au cours actuel du titre reçu**, même
  pour les années passées. Pour une scission, le cours de la société détenue ne
  sert jamais de repli. Ces valeurs évoluent avec le cours sans modifier les
  événements historiques mis en cache.
- Quantité théorique = quantité actuelle détenue × actions nouvelles / actions
  détenues. Les lots du même instrument sont regroupés avant le calcul.
- La partie entière et la fraction sont affichées séparément. Toutes deux sont
  valorisées à titre indicatif ; les rompus ne reproduisent pas nécessairement
  leur règlement par le courtier.
- Les lignes sont converties dans la devise sélectionnée puis arrondies au centime.
  Les mois, entreprises et années sont calculés à partir de ces mêmes lignes.
  Les taux disponibles actuellement sont utilisés, sans reconstitution historique.
- Un ratio, cours ou taux de change manquant laisse l’opération visible sans
  montant ; sa valeur est exclue du total et l’estimation est partielle.
  Un cours ancien reste affiché et valorisé, mais sa date et son caractère ancien
  sont signalés et la comparaison annuelle est désactivée.
- La variation annuelle est indisponible si le dénominateur est nul, si l’une des
  années est partielle ou si les conversions utilisent des taux de secours.
- Les prévisions ne modifient ni les positions enregistrées ni les quantités
  utilisées pour projeter les dividendes suivants.
- Les primes de fidélité au nominatif et les options de paiement d’un dividende
  en actions sont exclues : l’éligibilité et le choix individuel sont inconnus.

Exemple : 20 titres, une attribution de 1 pour 10 et un cours de 150 EUR donnent
2 actions théoriques, valorisées 300 EUR. Avec 74 EUR de dividendes en espèces,
le total vaut 374 EUR. Avec 35 titres, l’attribution représente 3 actions entières
et 0,5 rompu, valorisés ensemble 525 EUR au même cours.

Exemple Sony : 20 ADR SONY donnent **4 ADR SFGYY** au ratio 1 pour 5. Avec un
cours SFGYY de 5 USD, leur valeur est de 20 USD, indépendamment du cours SONY.
L’événement apparaît en octobre 2025 sous **« Distribution de titres — scission »**,
avec le titre reçu et **« Attribution : 6 octobre 2025 »**. Sans cours SFGYY,
les 4 ADR restent visibles et non valorisés.

Le total représente une **valeur de distributions**. La partie actions n’est pas
un encaissement et cet indicateur ne mesure pas la performance du portefeuille.

## Sources publiques et couverture des distributions en titres

Le collecteur utilise l’ISIN et le marché fournis par la cotation. Les marchés
reconnus sont Euronext Paris (XPAR), Amsterdam (XAMS), Bruxelles (XBRU), Lisbonne
(XLIS), Oslo (XOSL), Dublin (XDUB) et Milan (XMIL). Trois instruments bénéficient
en plus d’une identification exacte par ISIN, décrite ci-dessous. Un autre
instrument sur un marché non reconnu reste explicitement non couvert ; son nom
ne suffit jamais à le rattacher à une source. Aucun abonnement payant n’est ajouté.

1. Parcourir les avis publics Euronext de l’instrument, en paginant, et retenir
   uniquement la catégorie `CE - Shares - Free allocation`.
2. Vérifier l’ISIN et le MIC dans le détail public de chaque avis. L’avis confirme
   la nature de l’opération et la date effective sert de date de détachement.
3. Rechercher la cotation Yahoo par ISIN, avec une unique correspondance sur ce
   marché. Rapprocher l’événement Yahoo par sa propre date (`event.date`).
4. Normaliser le ratio Yahoo : `11:10` signifie **1 nouvelle pour 10 détenues** ;
   `21:20` signifie 1 pour 20 ; `2:1` signifie 1 pour 1 si Euronext confirme
   effectivement une attribution gratuite.

Une simple division de titre chez Yahoo ne crée jamais de distribution. Un avis
Euronext sans ratio exploitable reste visible et non valorisé. Les avis répétés
pour un même ISIN, marché et détachement sont dédoublonnés. Les dividendes en
espèces à la même date restent des opérations distinctes. La date d’attribution
est nullable ; elle n’est pas inventée à partir de la date de détachement.

Le rapprochement public a été vérifié le 18 septembre 2026 pour
[Air Liquide](https://live.euronext.com/en/product/equities/FR0000120073-XPAR)
(2022, 2024 et 2026, 1 pour 10) et
[Interparfums](https://live.euronext.com/en/product/equities/FR0004024222-XPAR)
(2026, 1 pour 20). Un avis historique Interparfums ne se rapproche pas d’un ratio
Yahoo : l’événement reste sans valorisation et la couverture est partielle.
Ces observations publiques ne prouvent pas le chargement des données en production.

### GOLD/ISHARES PHY — IE00B4ND3602

La [fiche iShares Physical Gold ETC](https://www.ishares.com/uk/professionals/en/products/258441/ishares-physical-gold-etc-fund)
identifie un produit adossé à du métal physique et sans distribution de revenus.
La politique propre à cet ISIN, vérifiée le 18 septembre 2026, marque les
distributions en titres **« Non applicable »**. Il est exclu des avertissements
de titres manquants et de leur pénalité de complétude. Cela ne masque pas une
éventuelle indisponibilité des données espèces d’un portefeuille.

### NVIDIA — US67066G1040

Pour une cotation non couverte par le collecteur Euronext habituel, cet ISIN
utilise les [avis Euronext Global Equity Market](https://live.euronext.com/en/product/equities/US67066G1040-BGEM).
Les avis ambigus du 7 juin 2024 sont vérifiés par ISIN et marché, puis rapprochés
de l’[annonce NVIDIA](https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-first-quarter-fiscal-2025)
confirmant une division par dix. Les avis GEM et ETLX ne créent donc aucune
distribution. Une autre opération ambiguë reste non classée et rend la couverture
partielle ; un intitulé générique ne suffit jamais à l’exclure comme split.

Le premier avis observé est daté du **7 juin 2024** : la couverture automatique
ne prétend rien pour la période précédente. L’année 2024 et les années antérieures
restent partielles, même si aucune distribution n’a été trouvée. Le message
historique expose l’intervalle contrôlé, séparément de la disponibilité des prévisions.

### Sony ADR — US8356993076

L’[historique complet Citi](https://depositaryreceipts.citi.com/adr/guides/pgm_dispaDivd.aspx?cusip=835699307&pageId=16&subpageID=113)
est utilisé avant le **1er avril 2025**. Le changement de dépositaire vers JPMorgan
est vérifié dans la [fiche Citi](https://depositaryreceipts.citi.com/adr/guides/pgm_d.aspx?cusip=835699307&pageId=16&subpageID=104&typeDisplay=A).
La ligne « Stock » de 2024 est exclue uniquement après vérification du PDF Citi :
ISIN, nature « Stock Split », date d’enregistrement ADR et taux de 400 % concordants.

Depuis cette transition, le collecteur pagine le flux public JPMorgan
`https://adr.api.wsod.com/jpmadr-public/v1/dr/otherCorporateActions/835699307`.
Les révisions d’un même `workId` sont réunies, puis la plus récente est retenue.
L’[avis final de scission, révision 13](https://api.markitdigital.com/jpmadr-public/v1/cms/document?cmsId=d8711c109b184596bc0a2ddde7afec56&sequenceNo=13)
confirme **1 ADR SFGYY pour 5 ADR SONY**, attribué le **6 octobre 2025**. La date
de publication du 3 octobre n’est pas un détachement. Le ratio et la date
proviennent des colonnes ADR, pas des actions ordinaires japonaises.

Le CUSIP du titre reçu et le ticker **SFGYY** sont vérifiés dans l’avis. L’ISIN
ADR reçu reste `null` : celui des actions ordinaires ne lui est pas substitué.
Le cours public Yahoo `v8/finance/chart/SFGYY?interval=1d&range=5d` doit confirmer
ce symbole, la devise USD, un cours positif et sa date d’observation. Une panne
laisse la scission visible et non valorisée. Les splits Sony/NVIDIA n’ajoutent
aucune quantité ni valeur aux distributions.

La couverture distingue :

- **Complète sans attribution vérifiée** : réponse source valide et aucun
  événement sur l’intervalle effectivement contrôlé ; cela peut produire un zéro
  connu pour cette composante, sans étendre l’intervalle à des années non vérifiées.
- **Non applicable** : classification propre à l’instrument, affichée de façon
  neutre, sans avertissement ni pénalité pour les distributions en titres.
- **Partielle** : pagination, rapprochement, historique ou prévisions insuffisants ;
  seules les valeurs connues participent au total.
- **Indisponible** : source inaccessible ou marché non pris en charge, avec les
  raisons `source_unavailable` et `unsupported_market` distinguées dans l’API et
  l’interface. L’absence de couverture ne devient pas un zéro confirmé.
- Une opération non classée utilise `unclassified_event`. Les limites historiques,
  annonces indisponibles et prévisions non disponibles ont des libellés distincts.

## Prévisions

Les historiques publiés, annonces et prévisions sont trois statuts distincts.
Les annonces ne servent pas à entraîner les prévisions et remplacent les
prévisions proches du même instrument et du même type. Aucune prévision n’est
créée pour une date déjà passée.

Pour les **actions gratuites**, les trois dernières occurrences passées vérifiées
doivent avoir le même ratio et être espacées d’un an ou de deux ans, à trente
jours près pour chaque intervalle. Le dernier ratio est repris sans croissance.
Un changement de ratio, un historique insuffisant, une couverture incomplète ou
un cycle attendu dépassé de plus de trente jours suspend les prévisions. Une
annonce située à trente jours ou moins d’une prévision la remplace, même sans ratio.

Le rythme Air Liquide 2022/2024/2026 ne génère **aucune attribution prévue en
2027**. La prochaine occurrence théorique est en 2028, qui entre dans la fenêtre
affichée à partir de 2027. Il s’agit d’une prévision conditionnelle, pas d’une
annonce. La [politique Air Liquide](https://www.airliquide.com/fr/attribution-actions-gratuites)
constitue une référence publique ; aucun calendrier propre à l’entreprise n’est
codé en dur.

Les **scissions ponctuelles ne génèrent aucune prévision récurrente**. Elles sont
exclues de l’apprentissage des cycles et n’invalident pas à elles seules un
historique vérifié. La couverture historique et le support des prévisions restent
des informations distinctes.

Pour les **dividendes en espèces**, les règles existantes sont conservées :
dernier cycle annuel complet avec fréquence annuelle, semestrielle, trimestrielle
ou mensuelle régulière, sans croissance, dernière valeur connue pour le même
mois. Les distributions annuelles demandent deux années de recul. Un cycle
irrégulier, insuffisant ou interrompu ne produit pas de prévision.

Les calendriers Boursorama ne sont acceptés que pour un détachement avec devise
explicite dans la cellule ou l’en-tête « Montant (€) ». Les unités mineures de
cotation Yahoo (GBp/GBX, etc.) ne suffisent pas à établir l’unité des dividendes :
ces historiques espèces restent indisponibles jusqu’à identification.

## Cache et rafraîchissement

Les faits vérifiés des distributions en titres sont stockés en JSON dans
`market_data_cache`, via le stockage existant, sous la clé
`security-distributions:v2:<code>`. Le schéma est validé et versionné ; les anciens
caches `share-distributions:v1` ne sont pas repris comme preuve et sont reconstruits
à la prochaine lecture ou au prochain cron. Une version inconnue n’est pas utilisée
comme repli. Aucune nouvelle table n’est nécessaire.

Le cache conserve l’identité de l’instrument, les événements, ratios, liens de
provenance et couverture, jamais les quantités du portefeuille, les valorisations
ou les prévisions. La collecte remonte six années avant l’année actuelle pour
permettre l’identification d’un cycle biennal. Les quantités et valeurs sont
recalculées à chaque lecture à partir des positions et cotations actuelles.

Le cache expire après vingt-quatre heures. Après une réponse partielle ou un
échec, une nouvelle tentative est possible après quinze minutes. Les requêtes
concurrentes d’un même instrument partagent le chargement. Une panne conserve
les événements et ratios déjà vérifiés, avec couverture partielle et date de
vérification antérieure ; elle ne les remplace pas par un historique vide.
Les identifiants d’événements source sont stables entre révisions ; une ancienne
révision ne remplace pas une plus récente. Les annulations sont persistées avec
leur révision et empêchent une réponse ancienne de réintroduire l’opération.
Un changement d’identité résolue invalide le cache de l’ancien instrument.
Les cotations conservent leur propre date et statut. Un cours signalé ancien par
le fournisseur ou daté de plus de sept jours rend l’estimation partielle.
Les cours des titres reçus disposent d’un cache mémoire séparé de cinq minutes
(une minute après échec), sans conserver de valorisation dans le cache de faits.

Le cron quotidien de 03:00 Europe/Paris rafraîchit indépendamment espèces et
actions gratuites, avec protection contre les chevauchements. Ses journaux
comptent les résultats complets, partiels, indisponibles et en erreur pour les
deux familles. Une requête recharge aussi un cache expiré si le processus était
arrêté au moment prévu du cron.

## API et compatibilité

`GET /api/dividends/dashboard/:portfolioId` exige authentification et propriété du
portefeuille. `getDividendDashboard(portfolioId)` reste exposé dans le client
partagé. Les types résident dans `libs/shared-types` et tous les calculs communs
dans `libs/core`.

`DividendDashboard` conserve les champs espèces `asOf`, `currentYear`, `years`,
`entries` et `coverage`. Les entrées espèces conservent `currency`,
`amountPerShare`, `shares`, `totalAmount`, `exDate`, `payDate` et `status`.
Les champs d’actions gratuites restent présents pour les anciens clients. Deux
nouveaux champs optionnels couvrent aussi les distributions d’un autre titre :

| Champ | Contenu |
| --- | --- |
| `shareDistributions` | Identité, ISIN, marché, instrument, détachement, attribution éventuelle, ratio nouvelles/détenues, sources, statut, quantité actuelle, quantité théorique, actions entières, rompus, cours/devise/date/statut du cours et valeur brute. |
| `shareDistributionCoverage` | Instrument, statut, intervalle historique vérifié, date de mise à jour, disponibilité des annonces et prévisions, raison éventuelle d’indisponibilité. |
| `securityDistributions` | Identifiant et révision source, `heldSecurity`, `receivedSecurity`, type `bonus` ou `spin_off`, ratio, sources, `exDate` nullable, `allocationDate`, date de placement `date`, `dateBasis` (`ex_date` ou `allocation_date`), quantités, cours du titre reçu et valeur. |
| `securityDistributionCoverage` | Couverture historique, annonces, prévisions, sources, raison précise et `applicability` (`applicable` ou `not_applicable`). |

Les clients mis à jour **préfèrent les tableaux `security*` lorsqu’ils sont présents**,
même vides ; ils ne les additionnent jamais aux tableaux `share*`. Sans les nouveaux
champs, ils utilisent les anciens tableaux. Sans aucun tableau de titres, ils
signalent les distributions en titres indisponibles et les totaux partiels.
Les tableaux historiques `share*` restent limités aux actions gratuites du même
instrument ; Sony et l’or y restent partiels, car ce contrat ancien ne représente
pas correctement scissions et non-applicabilité. La réponse ne dépend pas de la devise
d’affichage : les changements de devise ou d’année ne relancent pas la requête.

Les anciens endpoints calendrier et information restent **limités aux espèces**,
sans nouvelle collecte d’actions gratuites, et leurs montants restent normalisés
en EUR. Le paramètre optionnel `priceCurrency` de l’endpoint information conserve
son rôle dans le calcul du rendement ; ce rendement n’intègre pas les actions
gratuites. Sans devise du cours, il reste `null`.

## Livraison : backend avant clients

1. Déployer le backend et les bibliothèques. La table `market_data_cache` existe
   déjà ; aucune migration n’est ajoutée ici. La migration espèces
   `apps/backend/drizzle/0014_dividend_dashboard.sql` reste un prérequis de
   l’ancienne fonctionnalité si elle n’a pas encore été appliquée.
2. Vérifier la santé du backend puis l’endpoint authentifié d’un portefeuille
   autorisé : présence des deux nouveaux champs `security*`, champs `share*` et espèces conservés,
   refus d’accès aux portefeuilles d’un autre utilisateur et anciens endpoints
   toujours compatibles.
3. Vérifier Air Liquide, Sony/SFGYY, l’or non applicable, les limites historiques
   NVIDIA, un instrument inconnu et un portefeuille vide ; observer le cache v2
   et le prochain passage du cron.
4. Publier ensuite web et mobile ; la publication mobile est distincte.

Aucune position ni opération de courtage n’est modifiée. La migration et les
déploiements de production n’ont pas été exécutés depuis cet environnement.

## Validation locale

- `npm run test:dividends` : calculs, sources, cache, cron, autorisation et contrats API.
- `npm run build:libs`, puis `npm run build:backend` et `npm run build:web`.
- `npx tsc --noEmit -p apps/mobile/tsconfig.json` et
  `npx tsc --noEmit -p apps/web/tsconfig.json`.
- `npx playwright test tests/browser/dividends.spec.ts --reporter=line` : web,
  avec API simulée.

Les cas couvrent notamment les 20 titres à 150 EUR, les fractions, doublons,
espèces et actions le même jour, Air Liquide, Interparfums, l’attribution confirmée
1 pour 1 et l’exclusion d’une simple division. Ils vérifient les cycles annuel et
biennal, changements de ratio, historique insuffisant, cycle interrompu,
remplacement par une annonce sans ratio, ainsi que l’absence d’attribution
Air Liquide en 2027. Les données manquantes, cours anciens, conversions,
versions du cache et conservation après panne sont également testés.
Les tests ajoutés couvrent l’ISIN exact, le changement de dépositaire, la pagination,
les révisions et annulations, les réponses tronquées, l’exclusion des splits,
20 SONY → 4 SFGYY, le cours manquant du destinataire, le placement en octobre
avec détachement inconnu et la préférence des nouveaux tableaux sans double compte.

Les contrôles navigateur vérifient les totaux, détails, matrice, changements
année/mois/devise sans nouvelle requête, widget compact, petits écrans, état vide,
erreur et nouvel essai. Les tests n’appellent pas les fournisseurs ni une base de
production. Les vérifications ponctuelles des sources publiques sont séparées.

Les contrôles ponctuels des sources publiques du 19 septembre 2026 (UTC) ont
retrouvé l’avis Sony final et son ratio 1 pour 5, un cours USD pour SFGYY et les
avis NVIDIA depuis le 7 juin 2024. Ils n’ont effectué aucune écriture en production.

Validation locale : **69 tests dividendes et 6 scénarios navigateur réussis**,
builds bibliothèques/backend/web/extension et vérifications TypeScript
web/mobile/extension réussis. Les captures du détail Sony ont été contrôlées sur
le web et dans la véritable popup d’extension. Les scénarios couvrent aussi
le web à 390 px, le cours SFGYY manquant, l’attribution sans détachement connu,
les anciennes réponses et l’or non applicable. Le dernier passage utilise un
port local isolé (3419) pour éviter un conflit avec le port habituel.

Les vues natives mobile n’ont pas été exécutées : leur validation visuelle reste
à faire, en complément de TypeScript et des calculs communs testés.
La commande TypeScript autonome de l’extension demande
`--rootDir .` à cause des fichiers de build inclus par son `tsconfig.json` ; avec
ce paramètre, elle réussit. Le build web réussit avec un avertissement existant
sur la détection des dépendances SWC du lockfile Next.js.

## Annonce proche encore affichée en prévision (17 septembre 2026)

Le calendrier public Boursorama publie « mer 30 septembre » et indique la devise
une seule fois dans l’en-tête « Montant (€) ». Le parseur précédent ne reconnaissait
que « sept », ce qui écartait les annonces malgré un rafraîchissement réussi.
La nouvelle version accepte les mois français complets et abrégés, ainsi que la
devise de l’en-tête. Testée sur le HTML public du mois de septembre, elle retrouve
huit annonces, dont TotalEnergies au 30 septembre à 0,90 EUR par action.

La [publication de TotalEnergies du 29 avril 2026](https://totalenergies.com/system/files/documents/totalenergies_pr-dividend-1Q26_2026_en.pdf)
confirme cette date et ce montant (22,50 EUR bruts pour 25 actions).
L’exécution effective du cron de production reste à vérifier dans les logs PM2 ;
la configuration du dépôt et une capture écran ne prouvent pas son exécution.
Une date proche reste une prévision tant qu’aucune annonce exploitable n’a été
récupérée. Elle n’est jamais promue automatiquement en annonce en fonction du délai.
