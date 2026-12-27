# Audience, inscriptions et abonnements

Le tableau de bord `/admin/analytics` est accessible depuis **Mon compte → Audience et conversions** aux adresses configurées dans `ADMIN_EMAILS`. L’API vérifie l’utilisateur en base à chaque lecture ; le statut affiché dans le navigateur ne donne aucun droit.

La mise en service utilise uniquement les statistiques internes de Folioma. Aucun accès Meta, jeton publicitaire ni code Test Events n’est nécessaire. Le pixel et les envois de conversions à Meta sont désactivés par défaut, indépendamment des identifiants éventuellement présents dans l’environnement.

## Accéder au tableau de bord après déploiement

Il n’y a pas de mot de passe administrateur séparé. Utiliser son compte Folioma habituel, avec son mot de passe ou Google.

1. Ajouter l’adresse email de ce compte dans `ADMIN_EMAILS` **sur le serveur**, puis redémarrer le backend. Plusieurs adresses peuvent être séparées par des virgules, par exemple `ADMIN_EMAILS=owner@example.com,colleague@example.com`. La comparaison ne tient pas compte des majuscules.
2. Se connecter à [app.folioma.com](https://app.folioma.com), puis ouvrir **Mon compte → Audience et conversions**, ou directement [app.folioma.com/admin/analytics](https://app.folioma.com/admin/analytics). Recharger la page si la session était déjà ouverte lors de l’ajout de l’adresse.
3. Pour vérifier le compteur anonyme, visiter la vitrine dans une fenêtre privée sans faire de choix, puis après un refus. Chaque chargement augmente les pages vues sans créer de visiteur suivi. Accepter ensuite l’analyse détaillée et naviguer vers l’application avec un compte de test non administrateur. Les navigations détaillées des administrateurs sont exclues. Recharger le tableau de bord pour voir les résultats.

La migration et les variables d’activation décrites dans « Mise en service » doivent être appliquées au préalable. Un compte non autorisé reçoit un refus d’accès ; une collecte désactivée affiche « Le suivi n’est pas encore activé ». L’historique des inscriptions est disponible dès l’activation, tandis que l’historique des navigations commence à la mise en service.

## Utilisateurs et patrimoine

L’onglet **Utilisateurs** ouvre `/admin/users`, également accessible depuis **Mon compte → Utilisateurs et patrimoine**. Il liste tous les comptes enregistrés, y compris les administrateurs et les comptes sans consentement analytics, avec recherche par email ou identifiant, filtres Gratuit/Premium et Avec/Sans actifs, et pagination de 25 comptes. Un portefeuille vide ne compte pas comme un actif ; un actif manuel de valeur nulle reste un actif enregistré.

La fiche `/admin/users?userId=…` montre tous les portefeuilles du compte, actifs ou non, et ses actifs manuels une seule fois. Les quantités et prix d’achat sont affichés immédiatement, puis les cours et taux sont chargés via les services de marché existants. Les totaux sont calculés séparément pour chaque portefeuille en euros ; un cours ou taux absent reste indisponible et rend la valorisation partielle. Les actifs manuels conservent leur montant et devise déclarés. Les données qui ne sont pas synchronisées sur le serveur ne sont pas visibles.

Cette consultation fonctionne même si `ANALYTICS_ENABLED=false`. Elle utilise le même contrôle serveur `ADMIN_EMAILS` que les statistiques, à chaque requête, avec des réponses `Cache-Control: private, no-store`. Elle ne permet aucune modification, ne stocke pas les fiches dans le navigateur et n’envoie aucune donnée de patrimoine à la collecte analytics. La recherche et les filtres sont conservés lors du retour à la liste. Les données sont rechargées à l’ouverture ou avec **Actualiser**, sans interrogation périodique ; les cours respectent les caches et dates des services de marché.

Aucune migration ni variable supplémentaire n’est nécessaire pour cet ajout sur une installation à jour. Déployer le backend avant le frontend web, puis vérifier l’accès avec un compte administrateur et le refus avec un compte ordinaire.

## Indicateurs

- Périodes civiles de 1, 7, 30 ou 90 jours en `Europe/Paris`, jour actuel compris. Les timestamps historiques de `users.created_at`, sans fuseau, sont interprétés dans le fuseau de la session PostgreSQL qui les a produits : vérifier `SHOW TimeZone` avant déploiement et conserver ce réglage.
- Les inscriptions utilisent les véritables comptes, y compris les anciens et les comptes mobiles. Une connexion Google à un compte existant ne crée pas d’inscription. Les administrateurs sont exclus des totaux métier et des navigations authentifiées.
- Les **pages vues sans cookies** sont comptées avant tout choix et après un refus, sur la vitrine et l’application web. Le compteur est indépendant des visiteurs et comptes actifs suivis : un rechargement est une nouvelle page vue, pas nécessairement une nouvelle personne. La date de début propre au compteur est affichée ; aucune visite passée n’est reconstituée.
- Les visiteurs sont des navigateurs ayant accepté la mesure d’audience ; les comptes actifs sont les comptes connectés ayant émis une navigation. Les blocages, plusieurs appareils ou la suppression des cookies peuvent limiter la couverture. Ces valeurs ne sont pas le dénominateur des inscriptions globales.
- Le compteur anonyme couvre les pages françaises et anglaises de la vitrine, les pages de connexion, inscription, tarifs, compte, partage et connexion d’un assistant, ainsi que le dashboard. Chaque changement d’écran du dashboard ajoute une page vue : aperçu, portefeuille, patrimoine, treemap, répartition, rendement crypto, historique, dividendes, simulation et import. Ces écrans sont regroupés sous `/dashboard` ; seul le suivi détaillé avec consentement conserve leur nom. Les simples filtres et rafraîchissements de données ne sont pas de nouvelles pages.
- Le premier actif correspond à une écriture réussie : position ajoutée, import synchronisé ou actif manuel. Le portefeuille vide automatique ne compte pas. Les actifs déjà présents lors de la migration sont reconnus comme existants, sans inventer de date d’activation historique.
- Le tunnel d’activation suit les visiteurs de la période, leur inscription puis leur premier actif dans les sept jours suivant leur première visite de la période. Le tunnel Premium suit les inscriptions avec mesure d’audience, puis le premier abonnement payé sous sept jours. Les cohortes récentes peuvent encore évoluer.
- La rétention J1/J7 regarde une navigation authentifiée le jour civil correspondant après l’inscription. Une journée encore en cours n’entre pas dans le dénominateur.
- Les nouveaux abonnements sont ceux dont le checkout a été créé après la mise en place du suivi, avec au moins une facture positive payée. Les webhooks `invoice.paid` précèdent parfois `checkout.session.completed` : la réconciliation fonctionne dans les deux ordres. Les factures à zéro et les renouvellements ne créent pas un nouveau Premium. `invoice.parent.subscription_details.subscription` et l’ancien champ `invoice.subscription` sont pris en charge.
- Les recettes brutes additionnent les factures positives, renouvellements compris, par devise. Elles ne soustraient pas les remboursements et ne représentent pas le revenu net ni le MRR. Les abonnements actifs reflètent les statuts Stripe synchronisés en base. Aucun historique Stripe antérieur n’est importé.
- Les lignes de campagnes comptent les visites, inscriptions et premiers paiements survenus pendant la période. Elles ne constituent pas des taux de conversion par cohorte.
- Le bloc **Acquisition par assistant IA** regroupe ChatGPT, Claude, Perplexity, Gemini et Copilot par page publique d’arrivée. Ses compteurs portent sur les visiteurs suivis, inscriptions, premiers actifs et premiers paiements de la période. Les deux taux utilisent uniquement les inscriptions de cette période ayant au moins sept jours complets, et une conversion survenue entre l’inscription et sept jours après. Les comptes récents sont affichés « en observation ». Un premier actif ou paiement de la période peut concerner un compte créé auparavant ; il ne fait alors pas partie du taux. Un réabonnement ne compte pas comme un nouveau premier paiement.
- Les **clics par bouton** comptent les événements `app_clicked` de la période selon le bouton de la vitrine qui a mené à l’application. Une arrivée est une page d’inscription vue dans la même visite sous 30 minutes ; une inscription est attribuée au dernier bouton cliqué dans les 7 jours précédant la création d’un compte suivi. Les clics sans libellé apparaissent sous « Sans libellé ».

Le suivi des écrans mobiles est explicitement différé. Les anciens clients continuent à s’authentifier sans contexte analytics.

## Contrats et données

Les types publics sont dans `@folioma/shared-types`, les appels dans `@folioma/api-client` et les règles pures d’attribution dans `@folioma/core`. Les adaptateurs de navigateur et le panneau de préférences communs vivent dans `apps/shared` ; aucune API DOM n’est introduite dans les bibliothèques.

| API | Accès | Fonction |
| --- | --- | --- |
| `POST /api/analytics/consent` | Origine autorisée | Enregistrer/renouveler les choix, avec un jeton limité à cette préférence. |
| `POST /api/analytics/page-views` | Origine autorisée, sans cookie ni authentification | Incrémenter un total quotidien avec uniquement `surface` et `page` issue de la liste fermée. |
| `POST /api/analytics/events` | Origine autorisée, consentement valide, authentification facultative | Recevoir uniquement `page_view`, `view_changed`, `app_clicked`, `signup_started`. Seul `app_clicked` accepte un `label` facultatif issu de la liste fermée `nav`, `hero`, `demo`, `pricing_free`, `pricing_premium`, `final`, `sticky`, `drawer`, `footer`, `page_cta`, `login`. |
| `GET /api/admin/analytics?days=30` | Compte administrateur | Agrégats sans fiches individuelles ni emails. |
| `GET /api/admin/users?q=&tier=all&assets=all&page=1` | Compte administrateur | Comptes recherchables par email ou identifiant, filtres `tier=all/free/paid` et `assets=all/with/without`, 25 résultats par page, inscriptions les plus récentes en premier. |
| `GET /api/admin/users/:id` | Compte administrateur | Compte, tous ses portefeuilles et placements, et ses actifs manuels. Consultation uniquement. |
| Auth register/login/Google et création du checkout | Accès habituel | Champ `analytics` facultatif pour transmettre consentement et attribution. |

Les jetons de préférence utilisent une clé dérivée distincte des jetons de connexion et ne permettent pas de s’authentifier. La collecte applique une liste fermée de champs, pages, onglets et libellés de boutons, un contrôle d’origine et une limite de 180 requêtes/minute/IP. L’origine est une protection de navigateur, pas une preuve de visite humaine : les événements publics restent des données déclaratives. Les événements métier proviennent exclusivement du serveur.

Le navigateur conserve les préférences six mois dans un cookie commun à `.folioma.com`, une session renouvelable de 30 minutes après accord d’audience et la dernière source non directe pendant sept jours. L’attribution est figée à l’inscription. Les URL complètes, paramètres de partage/connexion, champs de formulaire et données de portefeuille sont exclus de la collecte. Aucun enregistrement vidéo.

`CampaignAttribution.landingPage?` conserve uniquement un chemin public autorisé : les routes FR/EN de `MARKETING_ROUTES`, `/login`, `/register` ou `/pricing`. Ce champ reste attaché à la dernière source non directe lors d’une navigation interne ou du passage vers l’application. Un nouveau référent externe remplace cette attribution ; une visite directe n’en renouvelle pas la durée. Aucune question posée dans un assistant, chaîne de paramètres ou fragment n’est enregistré. Les anciennes attributions sans ce champ apparaissent sous « Page inconnue » ; elles ne sont pas reconstituées.

`AnalyticsOverview.aiAcquisition` expose `source`, `landingPage`, `visitors`, `signups`, `activations`, `firstPayments`, `matureSignups`, `activatedWithin7Days` et `paidWithin7Days`. Les deux derniers compteurs ont pour dénominateur `matureSignups`. Les domaines et alias UTM exacts sont centralisés dans `AI_SOURCE_ALIASES` (`libs/core`) : casse, espaces périphériques et préfixe `www.` sont normalisés. Les sources génériques Google et Bing ne sont pas assimilées à des assistants. Les administrateurs et inscriptions non suivies sont exclus ; les visiteurs anonymes ne peuvent pas être reconnus comme administrateurs. Un même navigateur peut figurer dans plusieurs lignes si sa source ou sa page d’arrivée change.

Cet ajout utilise les colonnes JSON existantes, sans nouvelle migration SQL. Le backend doit être livré avant les frontends, car l’ancien schéma strict refuse le nouveau champ. Les étapes de publication et le suivi par périodes de 30 jours sont décrits dans [Acquisition via les assistants](ai-acquisition.md).

Un refus ne bloque pas Folioma. Un retrait coupe immédiatement le suivi détaillé et efface les identifiants correspondants. Une préférence non synchronisée reste enregistrée comme demande en attente et est réessayée au chargement suivant ; aucun suivi détaillé ne reprend entre-temps. Le nettoyage horaire supprime les navigations de plus de 90 jours. Les comptes, factures et attributions d’acquisition restent des données de service ; la suppression d’un compte supprime ses enregistrements associés.

Le compteur de pages vues reste actif indépendamment du choix de cookies. Sa requête n’envoie ni cookie, ni jeton de connexion, ni référent, ni paramètres d’URL. La base conserve seulement un total par jour civil de Paris, site et page générique, pendant 90 jours ; aucun événement individuel, identifiant, IP ou agent utilisateur n’y est enregistré. La navigation anonyme n’est rapprochée ni d’un compte ni de Meta. Les pages d’administration et les routes hors liste sont exclues. Les visites internes sur les autres pages restent incluses, puisque ce compteur n’identifie pas les administrateurs. Les doubles effets React et les changements de consentement ne doublent pas une même page ; un rechargement ou un retour sur la page la compte à nouveau. Une requête échouée n’est pas rejouée automatiquement. Ce compteur déclaratif peut être limité par les bloqueurs et inclure des robots.

## Provenance et campagnes

Renseigner ce modèle dans les paramètres d’URL des annonces, sans remplacer leur destination :

```text
utm_source={{site_source_name}}&utm_medium=paid_social&utm_campaign={{campaign.name}}&campaign_id={{campaign.id}}&utm_term={{adset.name}}&adset_id={{adset.id}}&utm_content={{ad.name}}&ad_id={{ad.id}}
```

Les identifiants permettent de distinguer des campagnes portant le même nom. Sans ces paramètres, un `fbclid` peut signaler Meta mais ne révèle pas le nom, l’ensemble ou la publicité. Un lien interne de la vitrine vers l’application conserve le contexte grâce aux cookies du même domaine. Un passage entre appareils n’est pas reconstitué avant authentification.

Ces informations proviennent des liens suivis par Folioma. Elles ne nécessitent aucune connexion à Meta et ne synchronisent ni les dépenses ni les résultats d’Ads Manager.

## Mise en service

1. Sauvegarder la base et appliquer `apps/backend/drizzle/0018_analytics.sql`, `apps/backend/drizzle/0019_anonymous_page_views.sql`, puis `apps/backend/drizzle/0020_analytics_cta_label.sql` avec le compte de migration, **avant** de déployer le backend, puis les frontends. Pour une installation ayant déjà `0018` et `0019`, seule `0020` est nécessaire. Les migrations sont transactionnelles et réexécutables ; elles accordent les droits sur les tables uniquement, jamais sur les séquences. Le compteur anonyme utilise une clé `(day, surface, page)` et une incrémentation atomique ; `0020` ajoute seulement la colonne `label` aux navigations.
2. Configurer les variables de `apps/backend/analytics.env.example` dans l’environnement serveur : renseigner les administrateurs dans `ADMIN_EMAILS` et conserver le même fuseau PostgreSQL que pour les comptes existants. Garder `FOLIOMA_META_ENABLED=false`.
3. Préparer le build web avec `NEXT_PUBLIC_ANALYTICS_ENABLED=true`, `NEXT_PUBLIC_META_ENABLED=false` et l’URL API habituelle. Préparer la vitrine avec `VITE_ANALYTICS_ENABLED=true`, `VITE_META_ENABLED=false` et `VITE_API_URL=https://api.folioma.com/api`. Les variables Vite/Next sont intégrées **au build**.
4. Activer `ANALYTICS_ENABLED=true`, redémarrer le backend et déployer les deux frontends. Aucun paramètre Meta supplémentaire n’est requis.
5. Vérifier une visite UTM, une inscription email/Google, un premier actif et les agrégats avec un compte non administrateur. Vérifier aussi les refus/retraits de consentement et les accès non administrateurs.
6. Configurer le webhook Stripe existant pour recevoir `invoice.paid` en plus des événements déjà traités. Valider les factures positives et leur déduplication avec Stripe en mode test dans un environnement séparé utilisant ses clés et son webhook de test.

Le code d’intégration Meta est conservé mais inactif : aucun nouveau message n’entre dans sa file, aucun appel n’est envoyé, et le nettoyage annule les anciens messages encore en attente. Le navigateur ne charge aucun pixel ni identifiant publicitaire et le tableau de bord masque les états Meta. Un ancien jeton ne suffit pas à activer cette intégration. Une éventuelle activation future serait une étape distincte, avec une configuration du pixel, des tests et des informations de confidentialité adaptés.

Les flags de collecte sont désactivés par défaut. Pour suspendre le suivi, désactiver le backend et reconstruire les deux frontends avec leurs flags à `false` ; les comptes et paiements restent fonctionnels.

## Validation locale

```sh
npm run build:libs
FOLIOMA_TEST_DATABASE_URL=postgresql://...@127.0.0.1:PORT/folioma_test npm run test:db:prepare -- --reset
FOLIOMA_TEST_DATABASE_URL=postgresql://...@127.0.0.1:PORT/folioma_test npm test
npm run typecheck
npm run test:web
npm run test:analytics:web
npm run test:vitrine
npm run build:backend
npm run build:web
npm run build:vitrine
npm run test:vitrine:static
```

Utiliser exclusivement une base locale jetable dédiée : la préparation recrée son schéma. Les tests backend exécutent les mutations avec le rôle applicatif privé de droits sur les séquences, vérifient les webhooks signés et le fonctionnement des statistiques avec Meta désactivé malgré un ancien jeton. Les tests de l’intégration Meta facultative utilisent uniquement des réponses simulées. `npm run test:vitrine` vérifie la vitrine seule (chromium et webkit) : absence de débordement horizontal de 320 à 1440 px, liens d’inscription avec libellé, menu mobile, barre d’appel fixe, démo et FAQ. Les tests navigateur d’audience utilisent deux origines pour vérifier le partage des choix et l’attribution, les onglets, le refus/retrait, le dashboard responsive et l’absence de requêtes publicitaires ; leurs appels externes sont interceptés. Ces validations ne prouvent pas un déploiement.
