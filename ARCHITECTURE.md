# Architecture — Simulateur Budget France (moteur v2)

Ce document décrit le projet : architecture technique et économique du simulateur en version **moteur v2**. Les consignes de travail (branches, revues, validation, déploiement) sont dans [`CLAUDE.md`](CLAUDE.md) (spécification : `docs/model-note.md` v0.3 ; données de base : `docs/baseline-data.md`).

---

## 1. Vue d'ensemble

Application statique React 19 + Vite 7 + Recharts 3, 100 % côté client (aucun backend, calcul déterministe synchrone dans le navigateur).

```text
src/
├── main.jsx                    # Point d'entrée React
├── index.css                   # Variables de thème et styles globaux
├── App.jsx / App.css           # Coque applicative, bandeau relecture, navigation hash, pied de page versionné
├── config.js                   # Seuils d'avertissement (WARNING_THRESHOLDS) et URL de commentaires
├── version.js / version.test.js# Empreinte de version (package.json, commit court, date build)
├── hooks/
│   └── useHashNavigation.js    # Routage #/intro, #/budget, #/retraites, #/hypotheses
├── components/
│   ├── Navigation.jsx/.css     # Barre d'onglets
│   └── ReviewBanner.jsx/.css   # Bandeau « Version de relecture »
├── engine/                     # Moteur de projection v2 (pur JavaScript, sans dépendance React)
│   ├── params.js               # Catalogue unique des 355 paramètres (PARAMS, PARAM_BY_ID, resolveParams, interpolateSeries)
│   ├── levers.js               # 42 leviers actifs (LEVERS) + 2 leviers structurels désactivés (STRUCTURAL_LEVERS)
│   ├── supply.js               # Effets d'offre E5 (σ calculé fiscal + σ décidé) et θ_non_réel
│   ├── unemployment.js         # Chômage E12 : taux structurel, écart transitoire, effets des mesures
│   ├── ir-tranches.js          # Barème IR par tranche (revenus DGFiP 2024, coin marginal complet, σ IR et thetaIrTranches)
│   ├── internal-derivations.js # Dérivations internes documentées (Eurostat b_autres = 0,03 ; FR-BDF/Mésange dem.m.prestations = 0,45)
│   ├── modules.js              # Contrat de module autonome (validateModuleDefinition, runModule, TEST_MODULE)
│   ├── ndc-module.js           # Module Comptes notionnels (NDC_MODULE, forme réduite, estimé (analyse interne), D8)
│   ├── lvt-module.js           # Module Taxe sur la valeur du sol (LVT_MODULE, estimé (analyse interne), D11, D12)
│   ├── lvt-snapshot.js         # Rendements dérivés de data/lvt-yields.json (LVTShift, commit épinglé de85827) et provenance
│   ├── lvt-yields-schema.js    # Contrôle de structure de yields.json (import et chargement)
│   ├── microsim-snapshot.js    # Instantané policyengine-fr (élasticités, MPC, incidence Stage B)
│   ├── microsim-schema.js      # Contrôle de structure de microsim-snapshot.json (import et chargement)
│   ├── data/
│   │   ├── lvt-yields.json     # Copie verbatim de yields.json de LVTShift (npm run sync:lvt)
│   │   ├── lvt-yields.source.json # Provenance : dépôt, chemin, commit, date d'import, SHA-256
│   │   ├── microsim-snapshot.json # Copie verbatim de microsim-snapshot.json de policyengine-fr (npm run sync:microsim)
│   │   └── microsim-snapshot.source.json # Provenance : dépôt, chemin, commit, date d'import, SHA-256
│   ├── project.js              # Boucle de projection E1–E12 (projectScenario, HORIZONS, issuanceRate)
│   ├── shared-export.js        # Contenu de public/data/economic-assumptions.json (hypothèses lues par france-2040-sim)
│   └── __tests__/
│       ├── engine.test.js      # Invariants et tests unitaires E1–E12, modules, offres
│       ├── benchmarks.test.js  # Comparateurs homogènes RESF 2027, CE 2026 / DSM 2025, Cour des comptes 2026
│       ├── ndc-module.test.js  # Contrat, rampe 15 ans, ancrage COR 2026, décomposition NDC
│       ├── lvt-module.test.js  # Rendements, D11, flux, capitalisation D12, yS, intégration
│       ├── lvt-yields.test.js  # Structure, provenance, gardes toBe sur yields.json, non-régression Day 0 (fixtures/)
│       └── fixtures/lvt-day0-outputs.json # Sorties du module avant l'import (référence à 1e-9)
├── pages/
│   ├── IntroPage.jsx/.css      # Accueil pédagogique, référence 10 ans et sensibilité β à 30 ans
│   ├── SimulateurBudgetPage.jsx/.css
│   ├── SimulateurRetraitesPage.jsx/.css
│   ├── HypothesesPage.jsx/.css
│   ├── budget/                 # Helpers, presets neutres, warnings, partage URL, export CSV, graphiques & tableaux
│   │   ├── helpers.js / .test.js
│   │   ├── presets.js / .test.js
│   │   ├── warnings.js / .test.js
│   │   ├── share.js / .test.js
│   │   ├── exportCsv.js / .test.js
│   │   ├── LeverPanel.jsx, LvtModule.jsx, JobsNote.jsx, Charts.jsx, Results.jsx, InfoPopover.jsx, ShareButton.jsx
│   ├── retraites/
│   │   └── helpers.js / .test.js   # Variantes COR 2026 & santé CE 2024, préréglage NDC (D8), séries & fiches
│   └── hypotheses/
│       └── helpers.js / .test.js   # Comptes APU 2025, COFOG 2025, équations E1–E12, catalogue leviers/PARAMS
└── __tests__/
    ├── eps-offre.test.js       # Vérification D13 (ε_offre vs ε)
    └── randomized.test.js      # Tests de propriété déterministes (balayage aléatoire, URL, CSV)
```

### 1.1 Rôle des fichiers du moteur

| Fichier | Rôle |
|---|---|
| `src/engine/params.js` | Catalogue `PARAMS` / `PARAM_BY_ID`, statuts `STATUSES` (dont `ESTIMATED_STATUSES` et `isEstimated`), `resolveParams(overrides)`, `interpolateSeries(series, year)`. |
| `src/engine/levers.js` | 42 leviers actifs (`LEVERS`), 2 leviers structurels désactivés (`STRUCTURAL_LEVERS`, `σ = 0`, statut `à valider`), `staticYield`, `thetaAtRate`, `leversToInstruments`. |
| `src/engine/ir-tranches.js` | Barème de l'IR par tranche (`IR_TRANCHES`, `irTranches`, `coinMarginal`, `thetaIrTranches`, `sigmaIr`, `baseSalaireBrut`, `deltaLnNetTranche`, `elasticiteReelle`, `thetaReelIr`) : revenus par tranche estimés (DGFiP, revenus 2024), coin marginal complet, données communes à σ de l'IR et à la dérivation de θ (`docs/review-day0-parameters.md` §9). |
| `src/engine/internal-derivations.js` | Dérivations internes documentées (`deriveBAutres` sur Eurostat 1995–2024 → `0,03` pt/an ; `deriveMPrestations` par équivalence cumulée 4 ans FR-BDF dans E4 et recoupements *Mésange* → `0,45`), lues par la vue avancée de `HypothesesPage.jsx`. |
| `src/engine/supply.js` | Effets d'offre E5 (`SUPPLY_EFFECTS`, `coreSupplyLines`, `supplyPhase`), `σ` calculé pour les impôts sur le travail et la consommation (cotisations, CSG, TVA, IR), décidé pour l'IS (`offre.sigma.is`) et `θ_non_réel` (`partReelle`, `thetaNonReel`) pour éviter tout double compte avec E5 + E7. |
| `src/engine/unemployment.js` | Chômage E12 : `structuralRate` (u*), `transitoryGap` (c), `unemploymentLines` (Δu* par mesure, cas bas / central / haut ; haut = moins de chômage), `wedgeEmploymentLines` (emplois des impôts sur le travail : PIB et allocations), `thetaNetOfEmployment`, `UNEMPLOYMENT_EFFECTS`. |
| `src/engine/modules.js` | Contrat de module autonome (`validateModuleDefinition`, `moduleLeverValues`, `runModule`, `TEST_MODULE`). Un module n'écrit **jamais** dans la dette ni dans les intérêts et reçoit un `contexte` profondément gelé (`deepFreeze`). |
| `src/engine/ndc-module.js` | `NDC_MODULE` (`comptes_notionnels_ndc`, `statut: 'estimé (analyse interne)'`, décision D8) : forme réduite stabilisant sur 15 cohortes (dès janvier 2028, `NDC_START_T = 2`, `NDC_RAMP_YEARS = 15`) la dérive post-2025 de `ref.derive.a_retraites` (COR juin 2026), avec `yS = 0` et respect de `comp.offset.prestations`. |
| `src/engine/lvt-module.js` | `LVT_MODULE` (`taxe_valeur_sol`, `statut: 'estimé (analyse interne)'`, décisions D11 et D12) : taxe sur la valeur du sol à rendement égal (S1, S2, S3, IFI en option), dès 2027 ; transfert sécurité sociale → État (D11), retour dans les prix de tous les impôts supprimés (D12, plein effet dès 2027, S1 compris) : prix du sol, sauf la part de la taxe foncière et de la THRS qui reste dans le prix du bâti ; perte de produit répartie par niveau, `a(locales)` et `a(centrales)`, `flux[]` par bloc, `yS` central 0 (borne OCDE en haut, option désactivée par défaut). Inactif par défaut sur la page Budget. |
| `src/engine/lvt-snapshot.js` | Dérive de `src/engine/data/lvt-yields.json` (`yields.json` de LVTShift, commit épinglé de85827) : `LVT_SCENARIOS`, `LVT_PRELEVEMENTS_SOCIAUX`, `LVT_IMPOTS_FONCIERS_BATIS`, `LVT_LIGNES` (source et statut par ligne), `LVT_BASE_FONCIERE`, `LVT_PROVENANCE`. |
| `src/engine/lvt-yields-schema.js` | `validateLvtYields` / `assertLvtYields` : contrôle de structure de `yields.json` (script d'import et chargement du moteur). |
| `src/engine/data/lvt-yields.json`, `lvt-yields.source.json` | Copie verbatim de `yields.json` (LVTShift) et sa provenance (commit, date d'import, SHA-256). Ne pas éditer à la main : `npm run sync:lvt -- <commit>` (`scripts/sync-lvt-yields.mjs`). |
| `src/engine/microsim-snapshot.js`, `microsim-schema.js` | Instantané déterministe `policyengine-fr` (`src/engine/data/microsim-snapshot.json` + `.source.json`, SHA-256 vérifié) alimentant les élasticités comportementales par tranche, la MPC effective et l'incidence Stage B D1–D10 / Pareto (`npm run sync:microsim`). |
| `src/engine/shared-export.js`, `public/data/economic-assumptions.json` | **Hypothèses partagées avec les autres dépôts** (`france-2040-sim` lit ce fichier à un commit épinglé) : catalogue, effets de chaque mesure sur le PIB, pertes par évitement, trajectoire de référence, résultats de 10 réformes types ; `definitions` explique chaque rubrique. Fichier **généré** : après toute modification d'une hypothèse ou du moteur, lancer `npm run export:assumptions` et relire le diff (`shared-export.test.js` échoue sinon). Ne pas l'éditer à la main. |
| `src/engine/project.js` | Boucle de projection E1–E12 (`projectScenario`, `HORIZONS` : 10 ans / 2040 / 30 ans, `issuanceRate`, `riskPremium`, `crisisYears`, `DEFAULT_MICRO_CALIBRATION = 'micro_emigration'`, `deepFreeze`, `DECOMPOSITION_LABELS`). |

---

## 2. Périmètre comptable et trois blocs APU

Le modèle couvre l'ensemble des **administrations publiques (APU)** en comptabilité nationale (solde et dette au sens de Maastricht), ancré sur les comptes provisoires **2025** de l'Insee (`docs/baseline-data.md`) :

| Bloc (Md€ 2025) | Recettes | Dépenses | Intérêts | Solde |
|---|---:|---:|---:|---:|
| Administrations centrales (État et ODAC) | 550,8 | 681,1 | 53,3 | −130,3 |
| Collectivités locales (APUL) | 319,9 | 335,5 | 6,0 | −15,6 |
| Sécurité sociale (ASSO) | 797,4 | 803,2 | 5,6 | −5,8 |
| **Total APU consolidé** | **1 562,5** | **1 714,1** | **64,7** | **−151,6** |

- **Consolidation** : les transferts entre blocs (`105,7 Md€`) sont éliminés dans le total consolidé.
- **PIB 2025** : `2 991 Md€` (RESF 2027) ; **dette brute 2025** : `3 460,1 Md€` (`115,7 %` du PIB).
- **Horizons (`HORIZONS`)** : `dixAns` (2026–2036), `jusqua2040` (2026–2040), `trenteAns` (2026–2056). `t = 0` représente 2026 (année en cours, estimation) ; les leviers agissent dès `t = 1` (2027), sauf l'âge légal et `NDC_MODULE` qui démarrent en janvier 2028 (`t = 2`, alignés sur la fin du gel LFSS 2026).

---

## 3. Flux de calcul du moteur (`projectScenario`)

### 3.1 Résolution des paramètres et instruments
1. `resolveParams(overrides)` résout les 355 paramètres de `PARAMS` en validant les identifiants et la finitude des valeurs.
2. `leversToInstruments(levers, P, N, ramp, { sigma, ysCase })` convertit les 42 leviers actifs (`LEVERS`) en séries annuelles par bloc `aBlocks[bloc][t]` (fraction du PIB de référence) et `theta[t]`.
3. Chaque module passé dans `options.modules` est exécuté par `runModule(mod, values, context)` avec un `context` profondément gelé (`deepFreeze`). Le contrat impose qu'un module ne renvoie que `{ annees, flux, explications }`, ne touche jamais à la dette ni aux intérêts, et fournisse `a` par bloc, `theta ∈ [0, 1]`, `categorie` ou `m`, et un `yS` optionnel `{ bas, central, haut }`.
4. `coreSupplyLines` calcule les séries d'effets d'offre E5 des leviers natifs pour les trois cas (`bas`, `central`, `haut`), auxquelles s'ajoutent celles des modules et d'un éventuel chemin `options.yS` externe.

### 3.2 Équations E1–E12 (boucle `t = 0..N`)
- **E1 — PIB nominal de référence** : `Yb(t) = Yb(t-1) * (1 + g(t) + pi(t))`. La référence utilise la médiane des prévisionnistes indépendants (`macro.g.2026/2027/potentielle`, `macro.pi.2026/2027/long`).
- **E2 — Mesures ex ante** : `a(j,t) = signe * rendement(j) * x(j) * rampe(j,t) / base.pib.2025`, appliqué au PIB de référence `Yb(t)`.
- **E3 — Réponse comportementale `θ`** :
  - Recettes : `θ = e·τ/(1−τ)` (ou `η·τ` pour l'IS), symétrique en paramètres, évalué au taux après réforme `τ1`. Quand le levier porte un effet d'offre `σ ≠ 0`, `θ` est réduit à sa part non réelle au rythme de la montée en charge E5 (`θ_non_réel(t) = max(0, θ − θ_réel × phase(t))`) afin d'éviter tout double compte avec E5 + E7. Exception, l'IR : `θ` est l'évitement seul (`0,10`, constant) et la part réelle s'y ajoute tant que l'effet d'offre monte en charge (`1 − (1 − θ)(1 − θ_réel × (1 − phase(t)))`).
  - Dépenses : `θ = 0`, sauf effets de report sociaux `comp.offset.age_legal` (`0,20`, DREES/DARES) pour `age_legal` et décalage prestations `comp.offset.prestations` (`0,20`, Note IPP n° 129) pour `indexation_pensions` et `NDC_MODULE`.
- **E4 — Effet de demande** : `S_j(t) = λ S_j(t-1) + m_j Δa_j(t)` ; `yD(t) = −Σ S_j(t)` (`λ = 0,7`). Effet en niveau qui s'estompe vers 0.
- **E5 — Effets d'offre** : `yS_j(t) = σ_j × taille_j(t) × clamp((τ − t0_j) / (L_j − t0_j), 0, 1)`.
  - `σ` **calculé** dans `supply.js` pour les impôts sur le travail (`cotis_patronales`, `csg`, `tva_normal`, `tva_tous_taux` via `offre.e_L = 0,25` (fourchette 0,15–0,40, décision du 3 déc. 2026) et le coin fiscal `comp.coin.part_nette = 0,57` ; `ir` calculé tranche par tranche dans `ir-tranches.js` sur les revenus DGFiP 2024, le salaire net marginal et une élasticité réelle plafonnée par tranche, pondéré par `offre.ir.part_actifs`, `σ = −0,038 %` PIB par % du produit). L'effet d'offre de l'`ir` porte le statut `estimé (analyse interne)`.
  - `σ` **calculé** pour `travail_assurance_chomage` (`−0,032 %` PIB par % de générosité, `L = 3`) : même variation d'emploi que `emploi.u.assurance_chomage` (E12).
  - `σ` **décidé** (revue de preuves) pour `is` (`−0,10 %` PIB/pt, `−0,20 / −0,04`, `L = 16`, `t0 = 1`, 24 déc. 2026, `docs/sigma-fiscal.md` §10), `age_legal` (`+0,50 %` PIB/an, `+0,30 / +0,70`, `L = 6`, décision du 23 nov. 2026), `dep_enseignement` (`0 / 0 / +0,040 %` PIB par % de ligne, `L = 35`, `t0 = 8`), ainsi que `offre.sigma.lvt` (`+0,20 %`, `L = 12`, `t0 = 1`, non lu par `LVT_MODULE` minimal qui applique `yS = 0` au centre et la borne OCDE en cas haut si l'option est activée).
- **E6 — PIB réalisé** : `Y(t) = Yb(t) * (1 + yD(t) + yS(t))`.
- **E7 — Stabilisateurs et retour fiscal (D13)** : `stab = (ε * yD + ε_offre * yS) * Yb`, avec `ε = 0,6` (cyclique) et `ε_offre = 0,436` (taux de prélèvements obligatoires 2025, sans dépense cyclique).
- **E8 — Solde primaire par bloc** : `sp(b, t) = ref(b, t) + exAnte(b, t) + behav(b, t) + stab(b, t)`. `ref` suit `ref.spb` jusqu'en 2028 (déficits de la Commission européenne, D14), puis le solde de 2028 moins la dérive depuis 2028. Pour la TVA, `behav(securiteSociale)` contient aussi les pensions et prestations qui suivent les prix : `−comp.offset.tva_indexation × a(TVA, t − 1)` (`0,20`, IPP 2025 ; désactivé avec l'inflation endogène). La dérive de référence combine le vieillissement `dA` (écart COR retraites à 2025 + dérive santé Commission européenne, affecté à `securiteSociale`) et `dB` (`ref.derive.b_autres = 0,03` pt/an, estimation interne Eurostat 1995–2024 hors santé et vieillesse, réparti au prorata des dépenses) et `dC` (taxes sur les carburants et le gaz, `ref.accises_fossiles` = 34 Md€, qui suivent `assiette.fossile` ; État 63 %, collectivités 37 %), moins `dD` (recettes en plus parce que le barème de l'IR et la plupart des seuils suivent les prix et non les salaires, `ref.derive.recettes` = 0,04 pt/an, D17), retranchés en variation depuis 2028 : les trois premières années de `ref.spb` contiennent déjà la dérive.
- **E9 — Taux à l'émission** : `i*` est le taux de base avant la prime, `dette.taux_base` = `4,0 %` (fourchette `3,75–4,4`, décision D14 ; la courbe d'octobre 2026, `4,39 %`, est un repère affiché). Prime de risque (`riskPremium`) `β * max(0, ratio(t-1) − 119 %) * 100` (`β = 3 pb/pt`, fourchette `1–5`), taux total borné à `[0, 15 %]`. Pente de `1 pb` pour une réforme crédible (jugée dans `isCredibleReform` : deux projections sans prime, avec et sans la réforme, faites seulement si besoin). Option `panic` : `25 pb/pt` au-delà de `150 %`. `result.restructuring` donne la première année où la dette dépasse `250 %` du PIB ou le taux atteint `14,5 %` ; `crisisYears()` la cherche jusqu'en 2056 avec et sans panique. Règle commune à CapiModel.
- **E10 — Taux moyen du stock** : `i_moy(t) = (1 − φ) i_moy(t-1) + φ i_new(t)` avec `φ = min(1, 1/M + max(0, D(t-1) − D(t-2)) / D(t-1))`, `M = 8,45 ans`.
- **E11 — Intérêts et dette** : `INT(t) = i_moy(t) * D(t-1)` (ventilé par bloc via `bloc.part_interets.*`) et `D(t) = D(t-1) + INT(t) − primary(t)`.
- **E12 — Chômage** (`src/engine/unemployment.js`) : `u(t) = u*(t) + c(t) + Σ Δu*_j(t) − κ × 100 × yD(t)`. `u*` : taux structurel (7,8 % en 2025 → 7,0 % en 2040) ; `c` : écart transitoire (prévision Banque de France jusqu'en 2029, refermé en 2032) ; `Δu*_j` : effet des mesures (coin fiscal, assurance chômage, âge légal) ; Okun sur la demande seule (`κ = 0,35`). Les emplois dus aux impôts sur le travail ont leur ligne d'offre (`<levier>:emploi`, `wedgeEmploymentLines`) : PIB et allocations chômage économisées. Le reste de `u` n'agit sur les montants que par le régime de demande `endogene`.

### 3.3 Catalogue des leviers et modules
- **42 leviers actifs (`LEVERS`)** :
  - *Recettes (11)* : `tva_normal`, `tva_tous_taux`, `csg`, `ir`, `is`, `cotis_patronales`, `pfu`, `dmto` (ignoré quand le module LVT est actif, qui remplace cet impôt : `remplacePar`), `plafond_qf`, `abattement_pensions`, `rgdu` (coût non linéaire, cinq points).
  - *Énergie (4)* : `carbone`, `accise_electricite`, `gazole_pro`, `energie_permis` (aucun montant : `sansMontant`) ; *successions et fortune (8)* : `droits_succession`, `abattement_succession`, `dutreil`, `assurance_vie`, `ifi`, `isf_2017`, `plancher_100m`, `plancher_2m` (les impôts sur la fortune se remplacent l'un l'autre : `remplacePar`) ; *niches (4)* : `cir`, `services_domicile`, `heures_sup`, `dons`. `assiette(P, t)` : assiette qui ne suit pas le PIB ; `interrupteur` : réforme sans dosage. Voir `docs/nouveaux-impots.md`.
  - *Dépenses par fonction COFOG (4)* : `dep_enseignement`, `dep_defense`, `dep_ordre_securite`, `dep_affaires_eco` ; et `dep_admin` (économies supposées sur l'État, en six ans).
  - *Prestations sociales / ASSO (10)* : `capitalisation` et `capi_prelevements` (flux annuels de CapiModel : `noteAnnuelle`), `af_deplafonnement`, `af_premier_enfant`, `equinoxe` (en dix ans), `ondam`, `travail_assurance_chomage`, `indexation_pensions`, `sous_indexation_ciblee`, `age_legal`.
- **2 leviers structurels désactivés (`STRUCTURAL_LEVERS`)** : `logement_offre`, `travail_licenciement` (`actif: false`, `statut: 'à valider'`, `σ = 0`).
- **Module actif sur la page Retraites (`NDC_MODULE`, `src/engine/ndc-module.js`)** :
  - `id: 'comptes_notionnels_ndc'`, `statut: 'estimé (analyse interne)'` (confiance basse, D8).
  - Démarre en janvier 2028 (`t = 2`), montée en charge linéaire sur 15 cohortes (`2028–2042`), stabilise sur le bloc `securiteSociale` la dérive `max(0, COR(y) − COR(2025))` de la série `ref.derive.a_retraites` active, avec `yS = 0` (effet d'offre emploi seniors porté uniquement par `age_legal`).
- **Module sur la page Budget, inactif par défaut (`LVT_MODULE`, `src/engine/lvt-module.js`)** :
  - `id: 'taxe_valeur_sol'`, `statut: 'estimé (analyse interne)'` ; leviers `scenario` (0 = inactif, 1 = S1, 2 = S2, 3 = S2 avec IFI, 4 = S3, 5 = S3 avec IFI) et `offre_ocde` (0 par défaut).
  - Données : `yields.json` de LVTShift importé à un commit épinglé (`src/engine/data/lvt-yields.json`, provenance `lvt-yields.source.json`, mise à jour `npm run sync:lvt -- <commit>` puis PR ; contrôle quotidien `.github/workflows/lvt-yields-watch.yml`), dérivé par `src/engine/lvt-snapshot.js` et converti en part du PIB 2025 ; paramètres `lvt.*` hors `yields.json` dans `params.js`.
  - Flux bruts affichés par bloc (D9) ; D11 : `a(securiteSociale) < 0`, `a(centrales) > 0` du même montant ; D12 : capitalisation nette (nouvelle taxe nationale moins capitalisation inverse des impôts nationaux supprimés, part du sol seulement, plancher à 0) pour S2 et S3, plein effet dès 2027, répartie au prorata du produit (local + départemental en `a(locales)`, national en `a(centrales)`) ; `θ = 0`, `m = 0` ; `yS` bas = central = 0, haut = borne OCDE si `offre_ocde = 1`.

---

## 4. Couche présentation, transparence et garde-fous

### 4.0 Les quatre pages

4 pages reliées par navigation hash (`src/hooks/useHashNavigation.js`) :
1. **`IntroPage.jsx`** : présentation pédagogique du moteur v2, chiffres 2025 lus depuis `PARAMS`, trajectoire de référence à 10 ans et sensibilité à `β` à 30 ans, limites assumées.
2. **`SimulateurBudgetPage.jsx`** (`src/pages/budget/`) : 42 leviers actifs en 6 groupes (recettes, énergie, successions et fortune, niches, dépenses, prestations), 2 leviers structurels désactivés, **6 scénarios types neutres** (`presets.js`, dont le comparateur macroéconomique RESF 2027), 3 horizons, 3 cas d'offre, décomposition exacte par cause (`decomposeAtYear`, somme = écart au centième de milliard), 3 blocs APU, restructuration forcée de la dette (E9 : les courbes s'arrêtent cette année-là) et signalement au-delà de `180 %` du PIB, **URL partageables** (`share.js`), **export CSV** (`exportCsv.js`).
3. **`SimulateurRetraitesPage.jsx`** (`src/pages/retraites/`) : variantes de productivité COR juin 2026 (`1,0 %` / `0,7 %` / `0,4 %`), variantes santé/dépendance Commission européenne 2024, leviers validés (`age_legal` 62–67 ans dès janv. 2028 avec effet d'offre emploi seniors, `indexation_pensions`), **préréglage Comptes notionnels (D8)** (`age_legal = 65 ans` + `NDC_MODULE`, `estimé (analyse interne)`, confiance basse), mesure désactivée (`plafonnement_pensions`), 4 graphiques, décomposition exacte et 3 blocs.
4. **`HypothesesPage.jsx`** (`src/pages/hypotheses/`) : lit 100 % de ses tableaux dans `PARAMS`, `LEVERS`, `STRUCTURAL_LEVERS`, `SUPPLY_EFFECTS`, `internal-derivations.js` et `WARNING_THRESHOLDS` (comptes APU 2025, COFOG 2025, équations E1–E12, catalogue leviers/σ, table filtrable de tous les paramètres, vue avancée repliable de méthodologie des dérivations internes, 4 questions ouvertes aux relecteurs).

### 4.1 Décomposition exacte par cause (`decomposeAtYear`)
Pour toute année `t`, `decomposeAtYear(result, reference, t, eps, epsOffre)` décompose l'écart de solde `result.total[t].balance − reference.total[t].balance` (en Md€) en lignes exhaustives dont la somme exacte égale l'écart (`< 1e-6`) :
- `macro` (si un comparateur macroéconomique comme RESF 2027 est actif) ;
- `statique` et `comportement` par instrument (levier natif ou module, libellé depuis `LEVER_BY_ID` puis `result.modules`) ;
- `demande` (stabilisateurs automatiques liés à `yD`) ;
- `offre` (une ligne distincte par effet d'offre actif dans le cas retenu, portant `ε_offre * yS_j * Yb`) ;
- `interets` (écart de charge d'intérêts : taux et stock cumulé).

### 4.2 Crise de la dette et avertissements (`src/engine/project.js`, `src/pages/budget/warnings.js`)
- **Restructuration forcée (`result.restructuring`)** : bandeau d'alerte, ligne rouge sur les graphiques. Les années suivantes restent dans `result.total`, mais les pages passent par `rowAt` / `blockAt` (`budget/helpers.js`), qui rendent des valeurs vides après cette année : courbes, fiches, note de synthèse et CSV s'arrêtent là. Une nouvelle vue doit utiliser ces fonctions, pas `result.total` directement.
- **Année de crise d'ici 2056 (`CrisisOutlook`)** : affichée à tous les horizons, pour le scénario et l'absence de mesures, avec et sans panique.
- **Dette hors du domaine étudié (`betaOutOfSampleDebtPct = 180 %`, `src/config.js`)** : message de prudence.

### 4.3 Partage, export et scénarios neutres
- **Scénarios types neutres (`src/pages/budget/presets.js`)** : 6 points de départ non partisans (`reference`, `previsions_gouv` comparateur RESF 2027, `equilibre`, `depenses`, `recettes`, `tva_sociale`).
- **URL partageables (`src/pages/budget/share.js`)** : sérialisation dans le hash `#/budget?h=…&cas=…&m=…&levier=…`, décodage strict borné aux plages valides.
- **Export CSV (`src/pages/budget/exportCsv.js`)** : séparateur `;`, virgule décimale, horodatage de version, protection contre l'injection de formules tableur.
- **Statuts de validation** : `StatusBadge` et `InfoPopover` mettent en évidence tout paramètre dont le statut appartient à `FLAGGED_STATUSES` (`de mémoire`, `à collecter`, `estimé (littérature)`, `estimé (analyse interne)`, `à valider`).

---

## 5. Tests, qualité et construction

Commandes de vérification (toutes requises sans erreur ni avertissement) :
- `npm run lint` : ESLint 9 (`eslint.config.js`).
- `npm test` : Vitest (`vitest run`), suites ci-dessous.
- `npm run build` : build de production Vite (`dist/`) avec injection de `__APP_VERSION__`, `__GIT_COMMIT__` et `__BUILD_DATE__`.

### Suites de tests

- `src/engine/__tests__/engine.test.js` : tests unitaires et d'invariants du moteur v2 (paramètres, leviers, θ, offre, E1–E12, modules, balayage aléatoire).
- `src/engine/__tests__/unemployment.test.js` : chômage E12 (référence, exemples chiffrés par mesure, décomposition, emplois des impôts sur le travail dans le PIB et le solde, bornes).
- `src/engine/__tests__/benchmarks.test.js` : comparaisons à périmètre homogène contre RESF 2027, Commission européenne (printemps 2026 et DSM 2025) et Cour des comptes (juin 2026).
- `src/engine/__tests__/ndc-module.test.js` : contrat de module, rampe 15 ans dès 2028, ancrage COR 2026 sur 3 variantes, `yS = 0`, préréglage complet et décomposition exacte.
- `src/engine/__tests__/lvt-module.test.js` : rendements et paramètres (gardes `toBe`), contrat, D11 par bloc, flux, capitalisation D12, `yS`, intégration au moteur sur tous les horizons.
- `src/engine/__tests__/lvt-yields.test.js` : structure de `yields.json`, provenance (SHA-256), gardes `toBe` sur les rendements importés, non-régression contre `fixtures/lvt-day0-outputs.json` (1e-9).
- `src/engine/microsim-schema.test.js`, `src/engine/microsim-coupling.test.js`, `src/pages/budget/incidence-stage-b.test.js` : schéma et SHA-256 du snapshot `policyengine-fr`, couplage comportemental C1–C4 (`micro` / `micro_emigration` / `off`), et incidence Stage B par déciles / Pareto.
- `src/engine/shared-export.test.js` : fichier partagé à jour, complet, et cohérent avec le PIB à long terme calculé par le moteur.
- `src/__tests__/eps-offre.test.js` : vérification de D13 (`ε_offre` vs `ε`) et de la séparation demande/offre.
- `src/__tests__/randomized.test.js` : tests de propriété déterministes (graines fixes) sur scénarios aléatoires, URL partageables, CSV et bornes numériques.
- `src/pages/budget/*.test.js` (`helpers`, `presets`, `warnings`, `share`, `exportCsv`, `incidence`, `incidence-stage-b`), `src/pages/retraites/helpers.test.js`, `src/pages/hypotheses/helpers.test.js`, `src/version.test.js`.

---

## 6. Limites assumées et pistes ouvertes (`docs/model-note.md` §10–§12)

1. **Modèle déterministe** : l'incertitude est explorée via les 3 cas d'offre (`bas`/`central`/`haut`) et les fourchettes de `PARAMS`, sans bande probabiliste.
2. **Inflation exogène par défaut** : pas de boucle prix-salaires ; une boucle réduite est disponible en option (`endogenousInflation`).
3. **Multiplicateurs d'expansion** : pas de basculement automatique en régime de récession ; les régimes récession, taux plancher et endogène sont des options.
4. **Crise de la dette réduite à des seuils** : `β` est prolongé au-delà des niveaux étudiés, jusqu'à une restructuration à des seuils choisis ; pas d'effet sur le PIB ni sur les banques, pas d'aide de la BCE. Le calibrage de `β` en zone euro reste une question ouverte aux relecteurs.
5. **Modules en attente** : le module LVT (taxe sur la valeur du sol, `docs/review-lvt-module.md`, décisions D11–D12) est disponible en forme minimale `estimé (analyse interne)`, inactif par défaut (capitalisation centrale 0,80 retenue ; module retenu pour le Day 0) ; le plafonnement des pensions reste hors activation jusqu'à validation ; le module `NDC_MODULE` reste en forme réduite `estimé (analyse interne)` (confiance basse).
6. **Paramètres estimés** : liste par statut dans l'onglet Hypothèses et `docs/assumptions-guide.md` ; aucun paramètre `de mémoire`, `à collecter` ou `à valider`. Un bandeau « estimé (analyse interne) » signale les effets d'offre de l'IR et de l'assurance chômage et les modules NDC et LVT.
7. **Questions aux relecteurs** (`docs/model-note.md` §12) : Q1, Q4, Q5 et Q6 sont résolues et actives par défaut (`policyengine-fr`) ; Q2 (`fisc.eps_offre`) et Q3 (`β`, seuils d'E9) reprennent les recommandations de la littérature.
