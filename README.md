# Simulateur Budget France (moteur v2)

Simulateur interactif des finances publiques françaises couvrant les **administrations publiques consolidées (APU)** en comptabilité nationale (Maastricht) — **administrations centrales (État et ODAC)**, **sécurité sociale (ASSO)** et **collectivités locales (APUL)** — sur trois horizons (**10 ans / 2036**, **2040** et **30 ans / 2056**).

Version en ligne : **https://budget-fr-sim-test.vercel.app**

## Fonctionnalités

- **Comptes 2025 consolidés (3 blocs APU)** : ancrage sur les comptes 2025 de l'Insee, compte semi-définitif avancé du 28 août 2026 (`1 714,1 Md€` de dépenses consolidées, `1 562,5 Md€` de recettes, solde `−151,6 Md€`, dette brute `3 460,1 Md€` soit `115,7 %` du PIB ; transferts inter-blocs de `105,7 Md€` consolidés).
- **Moteur v2 (équations E1–E12)** :
  - Croissance et inflation de référence ancrées sur la médiane des prévisionnistes indépendants (les prévisions du Gouvernement figurent uniquement comme comparateur nommé, jamais comme cible).
  - **42 leviers actifs** (11 recettes, 4 mesures sur l'énergie, 8 mesures sur les successions et la fortune, 4 niches fiscales, 5 dépenses, 10 prestations sociales dont `age_legal`, `indexation_pensions` et `sous_indexation_ciblee`) et **2 leviers structurels** affichés en « à valider » (`σ = 0`).
  - Réponse comportementale `θ` symétrique en paramètres, évaluée au taux après réforme et réduite à sa part non réelle (`θ_non_réel`) lorsqu'un effet d'offre `σ ≠ 0` existe ; pour l'impôt sur le revenu, part fixe d'évitement de 10 %.
  - Effets de demande en niveau qui s'estompent (`λ = 0,7`) et effets d'offre permanents explicites (`yS` bas / central / haut) passant au solde via deux coefficients distincts (`ε = 0,6` pour la demande ; `ε_offre = 0,436` pour l'offre, taux de prélèvements obligatoires 2025).
  - Charge d'intérêts au taux de base `i* = 4,0 %` (fourchette `3,75–4,4 %`), prime de risque `β = 3 pb/pt` (fourchette `1–5`) et inertie du stock de dette (`M = 8,45 ans`).
  - **Crise de la dette** : restructuration forcée quand la dette dépasse `250 %` du PIB ou quand un emprunt nouveau coûte `14,5 %` ; les courbes s'arrêtent cette année-là. Une option montre la même chose si les marchés paniquent. Même règle que CapiModel (dette comparée au seuil en fin d'année, et non en début d'année).
- **Simulateur budgétaire** : tableau du solde, de la dette et du PIB **dans 1, 5, 10 et 30 ans**, 6 scénarios types **neutres** (dont le comparateur macroéconomique RESF 2027), module minimal **Taxe sur la valeur du sol (LVT)** (`estimé (analyse interne)`, inactif par défaut, `yields.json` LVTShift importé à un commit épinglé), décomposition exacte de l'écart de solde par cause, ventilation sur les 3 blocs APU, **URL partageables** et **export CSV** (séparateur `;`, protection anti-injection).
- **Simulateur retraites** : variantes de productivité du **COR (juin 2026)** et de dérive santé/dépendance (**Commission européenne 2024**), leviers retenus pour la version 0.9 (`age_legal` 62–67 ans recalibré sur sources primaires avec effet d'offre emploi seniors, emplois implicites et 20 % de reports sociaux, `indexation_pensions`), préréglage **Comptes notionnels (NDC, dès 2028)** (`NDC_MODULE`, forme réduite `estimé (analyse interne)`, confiance basse, décision D8) et mesure désactivée (`plafonnement_pensions`).
- **Onglet Hypothèses & Paramètres** : source unique de vérité lisant 100 % des 349 paramètres, statuts (`sourcé`, `sourcé (fourchette), centre choisi`, `estimé (littérature)`, `estimé (analyse interne)`, etc. ; `0` paramètre `de mémoire`, `à collecter` ou `à valider`), fourchettes, vue avancée repliable détaillant la méthodologie des dérivations internes (`ref.derive.b_autres`, `dem.m.prestations`, `lvt.capi.part`, barème IR par tranche) et 4 questions ouvertes aux relecteurs.

## Pile technique

- React 19 + Vite 7 + Recharts 3
- CSS pur (mobile d'abord, sans framework)
- Vitest (31 fichiers, 622 tests) + ESLint 9

## Lancer en local

```bash
npm ci
npm run dev      # http://localhost:5173
npm run lint     # vérification ESLint
npm test         # suite de tests Vitest
npm run build         # build de production (dist/)
npm run sync:lvt -- <commit>        # réimporte yields.json de LVTShift à un commit (relire le diff, puis PR)
npm run sync:microsim -- <commit>   # réimporte microsim-snapshot.json de policyengine-fr à un commit (relire le diff, puis PR)
npm run export:assumptions          # régénère public/data/economic-assumptions.json, lu par france-2040-sim
```

## Structure du projet

```text
src/
├── engine/                     # Moteur de projection v2 (pur JS, sans React)
│   ├── params.js               # Catalogue unique des 349 paramètres (PARAMS), dont le barème de l'IR par tranche (offre.ir.*)
│   ├── levers.js               # 42 leviers actifs + 2 leviers structurels désactivés
│   ├── supply.js               # Effets d'offre E5 (σ calculé fiscal + σ décidé) et θ_non_réel
│   ├── unemployment.js         # Chômage E12 : taux structurel, écart transitoire, effets des mesures
│   ├── ir-tranches.js          # Barème de l'IR par tranche : σ de l'IR et θ par tranche (thetaIrTranches)
│   ├── internal-derivations.js # Dérivations internes documentées (ref.derive.b_autres, dem.m.prestations)
│   ├── modules.js              # Contrat de module autonome
│   ├── ndc-module.js           # Module Comptes notionnels (forme réduite, estimé (analyse interne), D8)
│   ├── lvt-module.js           # Module Taxe sur la valeur du sol (minimal, estimé (analyse interne), D11–D12)
│   ├── lvt-snapshot.js         # Rendements dérivés de data/lvt-yields.json (commit épinglé LVTShift)
│   ├── lvt-yields-schema.js    # Validation structurelle de yields.json
│   ├── microsim-snapshot.js    # Instantané policyengine-fr (élasticités, MPC, incidence Stage B)
│   ├── microsim-schema.js      # Validation structurelle et provenance de microsim-snapshot.json
│   ├── data/                   # Fichiers vendus : lvt-yields*.json, microsim-snapshot*.json
│   ├── project.js              # Boucle de projection E1–E12 (projectScenario, HORIZONS)
│   └── __tests__/              # engine, benchmarks, ndc-module, lvt-module, lvt-yields
├── pages/                      # IntroPage, SimulateurBudgetPage, SimulateurRetraitesPage, HypothesesPage
├── components/                 # Navigation, ReviewBanner
├── config.js                   # Seuils WARNING_THRESHOLDS et configuration relecture
└── __tests__/                  # eps-offre.test.js, randomized.test.js
docs/
├── model-note.md               # Spécification complète du modèle (v0.3, E1–E12, D1–D14)
├── baseline-data.md            # Données primaires collectées et comparateurs
├── sigma-fiscal.md             # Dérivation des effets d'offre fiscaux et θ_non_réel
├── review-age-legal.md         # Revue primaire et recalibrage du levier âge légal (Cour 2025, COR 2026)
├── review-day0-parameters.md   # Audit primaire Day 0 (EC DP 098, Eurostat COFOG 2024 & séries 1995–2024)
├── review-comptes-notionnels.md# Revue du simulateur NDC externe
└── review-lvt-module.md        # Revue du module taxe sur la valeur du sol (LVTShift)
```

Pour l'architecture détaillée et les conventions de contribution, voir [ARCHITECTURE.md](ARCHITECTURE.md), [CLAUDE.md](CLAUDE.md) et [docs/model-note.md](docs/model-note.md).

## Limites assumées

- **Modèle déterministe** : pas de distribution probabiliste ; l'incertitude s'explore via les 3 cas d'offre (`bas` / `central` / `haut`) et les fourchettes des paramètres.
- **Inflation exogène** : trajectoire issue des prévisionnistes indépendants, sans boucle prix-salaires.
- **Multiplicateurs d'expansion uniquement** : pas de changement automatique de régime en récession.
- **Crise de la dette simplifiée** : prime de risque linéaire puis restructuration à des seuils choisis, sans effet sur le PIB ni sur les banques, et sans aide de la BCE.
- **Transparence de la collecte** : 104 paramètres sont des estimations ou des valeurs choisies par nous, utilisées dans le calcul et marquées comme telles dans toute l'interface, avec leur origine (96 `estimé (analyse interne)`, 8 `estimé (littérature)`), en attendant la revue des économistes (voir `docs/model-note.md` §10–§12 ; 0 paramètre `de mémoire`, `à collecter` ou `à valider` restant).
