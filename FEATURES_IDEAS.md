# Folioma - Idees de Features

## 1. Alertes de prix / seuils personnalises

Permettre a l'utilisateur de definir des alertes (ex: "previens-moi si AAPL depasse 200EUR" ou "si mon portefeuille perd plus de 5% en une journee"). Le backend crawle deja les cours et calcule les snapshots chaque nuit (`apps/backend/src/jobs/daily-crawler.job.ts`) -- il faudrait un job plus frequent avec une verification de seuils et une notification push mobile.

**Pourquoi c'est interessant :** Feature tres attendue dans les apps de suivi de portefeuille. L'infra (snapshots, quotes, crons backend) est deja la.

---

## 2. Comparaison avec un benchmark (CAC 40, S&P 500, BTC)

Ajouter une courbe de benchmark sur le `HistoryChart` existant. L'utilisateur verrait sa performance vs un indice de reference sur la meme periode. Les donnees historiques et le chart existent deja -- il faut juste fetcher l'indice et superposer.

**Pourquoi c'est interessant :** Ca donne du sens aux chiffres. "+12% c'est bien" n'a pas le meme poids selon que le S&P 500 a fait +20% ou -5%.

---

## 3. Objectifs de portefeuille & allocation cible

L'utilisateur definit une allocation cible (ex: 40% actions EU, 30% US, 20% crypto, 10% obligations). Folioma affiche l'ecart entre l'allocation actuelle et la cible, et suggere des reequilibrages.

**Pourquoi c'est interessant :** Ca transforme Folioma d'un outil passif de visualisation en un outil actif de gestion.

---

## 4. Mode "What If" / Simulation

Permettre de simuler l'ajout/retrait d'une position sans l'executer : "Si j'achete 10 actions Tesla a 180EUR, a quoi ressemble mon portefeuille ?". Le treemap se redessine en temps reel avec la position virtuelle.

**Pourquoi c'est interessant :** Ca exploite la force de Folioma (la visualisation treemap) pour aider a la prise de decision. Techniquement leger -- c'est juste un enrichissement temporaire cote client.

---

## 5. Export PDF / rapport mensuel

Generer un rapport PDF synthetique (performance, allocation, top/flop, evolution) envoye par email ou telechargeable. Le backend a deja toutes les donnees (history, enriched stocks).

**Pourquoi c'est interessant :** Feature premium naturelle. Utile aussi pour les declarations fiscales.

---

## 6. Import automatique depuis les courtiers (CSV / API broker)

Permettre d'importer ses transactions depuis Degiro, Trading 212, Boursorama ou Interactive Brokers via upload CSV ou connexion API. Folioma reconcilie les positions automatiquement au lieu de la saisie manuelle.

**Pourquoi c'est interessant :** Le plus gros frein a l'adoption est la friction de saisie. Un import one-click transforme Folioma en outil quotidien au lieu d'un gadget. Les formats CSV des grands courtiers sont bien documentes.

---

## 7. Score de sante du portefeuille (AI-powered)

Utiliser Claude (deja integre pour les resumes d'articles) pour analyser l'ensemble du portefeuille et donner un "score de sante" avec des recommandations : concentration excessive, correlation entre positions, exposition geographique desequilibree...

**Pourquoi c'est interessant :** Ca pousse l'integration AI au-dela des articles individuels vers une vraie valeur ajoutee de conseil. Feature premium ideale.

---

## 8. DCA / Simulateur d'investissement programme

Simuler l'effet d'un investissement regulier : "si j'investis 200€/mois dans ce portefeuille pendant 10 ans, quel est le resultat projete ?". Affiche une courbe de projection avec et sans effet des interets composes, en tenant compte de la ponderation actuelle du portefeuille.

**Pourquoi c'est interessant :** Le DCA est la strategie d'investissement la plus recommandee pour les particuliers. Peu d'outils le visualisent de facon simple et personnalisee. Techniquement leger -- calcul cote client, pas de donnees externes requises.

---

## 9. Consensus analystes & prix cibles

Afficher pour chaque position le consensus des analystes (achat / neutre / vente), le prix cible median, et l'ecart avec le cours actuel. Donnees disponibles via des APIs comme Financial Modeling Prep ou Alpha Vantage.

**Pourquoi c'est interessant :** Ca complete la vision "que faire de ma position ?" sans que l'utilisateur quitte Folioma. Complementaire au score de sante AI (#8) qui lui est plus global.

---

## Priorites recommandees

| Rang | Feature                      | Raison                                                                 |
| ---- | ---------------------------- | ---------------------------------------------------------------------- |
| 1    | **Mode "What If"**           | Facile a implementer, exploite la force existante (treemap), UX differenciante |
| 2    | **Benchmark comparison**     | Forte valeur ajoutee, donnees de history deja la, peu de code backend  |
| 3    | **Alertes de prix**          | Infra deja en place, forte retention utilisateur                       |
| 4    | **Score de sante AI**        | Integration Claude deja la, feature premium differenciante             |
| 5    | **Allocation cible**         | Outil de gestion active                                                |
| 6    | **Export PDF**               | Feature premium, utile pour le fiscal                                  |


generation IA bloqué dans le back