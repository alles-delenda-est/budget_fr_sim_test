# CLAUDE.md

Instructions de travail pour les agents et contributeurs sur **Simulateur Budget France (moteur v2)**.

## 1. Sources de vérité

- **Spécification du modèle** : `docs/model-note.md` (note de modèle v0.3, équations E1–E12, décisions D1–D14, limites §10–§12).
- **Données et collecte** : `docs/baseline-data.md`, `docs/sigma-fiscal.md`, `docs/review-supply-effects-gemini.md`, `docs/review-age-legal.md`, `docs/review-day0-parameters.md`, `docs/review-comptes-notionnels.md`, `docs/review-lvt-module.md`, `docs/citations.md`.
- **Catalogue unique des paramètres** : `src/engine/params.js` (352 paramètres avec valeur centrale, fourchette `low`/`high`, unité, source, statut et explication ; par statut au 30 déc. 2026 : 136 `sourcé`, 33 `sourcé (calcul)`, 3 `sourcé (secondaire)`, 75 `sourcé (fourchette), centre choisi`, 96 `estimé (analyse interne)`, 9 `estimé (littérature)`, 0 `à collecter`, 0 `à valider`, 0 `de mémoire`). Ne jamais dupliquer de constante économique dans les pages UI.
- **Seuils d'avertissement** : `src/config.js` (`WARNING_THRESHOLDS`, source unique).

## 2. Architecture du moteur v2 (`src/engine/`)

Le moteur projette les **administrations publiques consolidées (APU)** en comptabilité nationale (Maastricht), réparties en **3 blocs** : `centrales` (État et ODAC), `securiteSociale` (ASSO), `locales` (APUL). Les transferts entre blocs (105,7 Md€ en 2025) sont consolidés.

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

### Équations clés (E1–E12)
- **E1** : PIB nominal de référence `Yb(t) = Yb(t-1) * (1 + g + pi)` (croissance et inflation = médiane des prévisionnistes indépendants, jamais les prévisions du Gouvernement).
- **E2** : Effet ex ante d'un levier en part du PIB de base (`a(j,t)` positif = améliore le solde), indexé sur le PIB (zéro érosion nominale).
- **E3** : Réponse comportementale `θ` symétrique en paramètres, évaluée au taux après réforme, réduite à sa part non réelle `θ_non_réel(t)` quand `σ ≠ 0` ; pour l'IR, `θ = comp.theta.ir = 0,10` est l'évitement seul (net de ce que d'autres impôts récupèrent, même part en hausse et en baisse ; décision du 24 déc. 2026), la vraie baisse du travail passant par le PIB ; `θ = 0` sur les dépenses hors effets de report sociaux de l'âge légal (`comp.offset.age_legal = 0,20`) et décalage prestations (`comp.offset.prestations = 0,20`, Note IPP n° 129).
- **E4** : Effet de demande en niveau, qui s'estompe (`λ = 0,7`), par catégorie de multiplicateur `dem.m.*`.
- **E5** : Effets d'offre permanents sur le niveau du PIB (`yS`), isolés ligne par ligne avec cas `bas` / `central` / `haut` ordonnés par résultat PIB.
- **E6** : PIB réalisé `Y(t) = Yb(t) * (1 + yD(t) + yS(t))`.
- **E7 (D13)** : Passage au solde par deux coefficients distincts : `ε = 0,6` (`fisc.eps`) pour la demande `yD`, `ε_offre = 0,436` (`fisc.eps_offre`, fourchette révisée `0,34–0,47`, taux de prélèvements obligatoires 2025) pour l'offre `yS`. S'y ajoutent les allocations chômage économisées par les emplois des impôts sur le travail (E12), au crédit de `securiteSociale`.
- **E8** : Solde primaire par bloc = référence (`ref.spb`, déficits de la Commission européenne jusqu'en 2028, puis maintenu moins la dérive `dA + dB + dC` depuis 2028 ; `dC` : taxes sur les énergies fossiles, `ref.accises_fossiles` × recul de `assiette.fossile`) + mesures ex post + stabilisateurs. Une hausse de TVA relève l'année suivante les pensions et prestations indexées (`comp.offset.tva_indexation = 0,20`, sauf si `endogenousInflation`).
- **E9** : Taux à l'émission `i_new = clamp(i* + β * max(0, ratioPrev − 119 %) * 100, 0, 15 %)`, avec `i*` = `dette.taux_base` = 4,0 % (fourchette 3,75–4,4 ; la courbe d'octobre 2026, `cmp.marche.*`, n'est qu'un repère), et `β = 3 pb/pt` (fourchette 1–5 ; `1` si la réforme est crédible). Restructuration forcée si dette > `250 %` du PIB ou taux ≥ `14,5 %` (`result.restructuring`) : rien ne s'affiche après cette année. Option « panique » : `25 pb/pt` au-delà de `150 %`. Règle commune à CapiModel, paramètres `dette.*`.
- **E10** : Inertie du taux moyen du stock `φ = min(1, 1/M + max(0, ΔD)/D)`, `M = 8,45 ans`.
- **E11** : Intérêts `INT = i_moy * D(t-1)` et dette `D(t) = D(t-1) + INT - primary` (ajustements stock-flux nuls).
- **E12** : Chômage `u(t) = u*(t) + c(t) + Σ Δu*_j(t) − κ × 100 × yD(t)` : taux structurel, écart transitoire, effets des mesures sur le taux structurel, Okun (`κ = 0,35`) sur la demande seule. Un levier qui a à la fois σ et Δu* doit tirer les deux de la même variation d'emploi (exception documentée : impôts sur le travail et âge légal, où σ et Δu* décrivent des canaux distincts). Pour les impôts sur le travail, les emplois tirés de Δu* ont leur propre ligne (`<levier>:emploi`) dans le PIB et le solde.

## 3. Interface utilisateur (`src/pages/` et `src/components/`)

4 pages reliées par navigation hash (`src/hooks/useHashNavigation.js`) :
1. **`IntroPage.jsx`** : présentation pédagogique du moteur v2, chiffres 2025 lus depuis `PARAMS`, trajectoire de référence à 10 ans et sensibilité à `β` à 30 ans, limites assumées.
2. **`SimulateurBudgetPage.jsx`** (`src/pages/budget/`) : 42 leviers actifs en 6 groupes (recettes, énergie, successions et fortune, niches, dépenses, prestations), 2 leviers structurels désactivés, **6 scénarios types neutres** (`presets.js`, dont le comparateur macroéconomique RESF 2027), 3 horizons, 3 cas d'offre, décomposition exacte par cause (`decomposeAtYear`, somme = écart au centième de milliard), 3 blocs APU, restructuration forcée de la dette (E9 : les courbes s'arrêtent cette année-là) et signalement au-delà de `180 %` du PIB, **URL partageables** (`share.js`), **export CSV** (`exportCsv.js`).
3. **`SimulateurRetraitesPage.jsx`** (`src/pages/retraites/`) : variantes de productivité COR juin 2026 (`1,0 %` / `0,7 %` / `0,4 %`), variantes santé/dépendance Commission européenne 2024, leviers validés (`age_legal` 62–67 ans dès janv. 2028 avec effet d'offre emploi seniors, `indexation_pensions`), **préréglage Comptes notionnels (D8)** (`age_legal = 65 ans` + `NDC_MODULE`, `estimé (analyse interne)`, confiance basse), mesure désactivée (`plafonnement_pensions`), 4 graphiques, décomposition exacte et 3 blocs.
4. **`HypothesesPage.jsx`** (`src/pages/hypotheses/`) : lit 100 % de ses tableaux dans `PARAMS`, `LEVERS`, `STRUCTURAL_LEVERS`, `SUPPLY_EFFECTS`, `internal-derivations.js` et `WARNING_THRESHOLDS` (comptes APU 2025, COFOG 2025, équations E1–E12, catalogue leviers/σ, table filtrable des 352 paramètres, vue avancée repliable de méthodologie des dérivations internes, 4 questions ouvertes aux relecteurs).

## 4. Suite de tests (`npm test`)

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

## 5. Discipline Git, neutralité et rigueur scientifique

- **Branches** : travailler sur des branches dédiées issues de `main`, ouvrir les PR avec `--base main` (une seule préoccupation par PR ; une PR empilée vise la branche dont elle dépend, puis `main` une fois celle-ci fusionnée). **Ne jamais pousser directement sur `main`** ni fusionner soi-même : Patrick relit et fusionne chaque PR, après une revue indépendante. La branche `review/day0` est historique (Day 0) : ne plus l'utiliser comme base.
- **Comparateurs, jamais cibles** : les prévisions du Gouvernement (RESF 2027), de la Commission européenne et de la Cour des comptes servent de comparateurs nommés ; le moteur ne calibre jamais ses paramètres pour les reproduire artificiellement. Seule exception, décidée par Patrick le 24 déc. 2026 (D14) : les déficits 2026–2028 de la Commission à politique inchangée sont l'hypothèse d'entrée de la trajectoire sans réforme (`ref.spb`).
- **Neutralité politique** : aucun scénario partisan ; si une implémentation externe partisane est citée en comparaison (ex. simulateur du Parti libéral français `[S24]`), son éditeur est déclaré explicitement, ses chiffres non transposables (`−53 %`, marge de système) et ses éléments de programme sont exclus, et les textes sont rédigés depuis les sources primaires.
- **Honnêteté des statuts et modes de lecture** : distinguer `sourcé`, `sourcé (calcul)`, `sourcé (secondaire)`, `sourcé (fourchette), centre choisi`, `estimé (littérature)`, `estimé (analyse interne)`, `de mémoire`, `à collecter`, `à valider`. Un statut « estimé (…) » signifie que la valeur est **utilisée dans le calcul** et dit d'où elle vient (étude publiée, ou calcul/choix interne décrit dans `source` ; seule exception : `comp.tau0.ir`, simple repère) ; un levier sans estimation retenue (σ = 0) porte `à valider`, jamais `estimé`. Ne jamais présenter un chiffre lu via résumé ou source secondaire comme une lecture directe de PDF primaire, et ne jamais inventer un paramètre sans ancrage documenté.
- **Validation avant tout commit / PR** : exécuter impérativement :
  ```bash
  npm run lint && npm test && npm run build
  ```
  (sous Windows PowerShell 5.1, séparer avec `;` et vérifier chaque code de sortie). Zéro erreur et zéro avertissement lint exigés.

## 6. Limites connues (alignées sur `docs/model-note.md` §10–§12)

- **Paramètres à vérifier / collecter** : **0 paramètre `de mémoire` restant** ; **0 paramètre `à valider` restant** ; **0 `à collecter`** (`cmp.aft.taux_emission.2026` est `sourcé (calcul)` depuis la PR #62) ; 96 `estimé (analyse interne)` (dont 44 pour les nouveaux impôts , 9 pour l'IA et l'énergie et 5 pour la capitalisation ; `comp.tau0.ir`, les revenus par tranche de l'IR `offre.ir.tranche.{11,30,41,45}.parts`, `offre.ir.tranche.0.revenu`, `offre.ir.tranche.45.hors_bareme`, `ref.derive.b_autres = 0,03`, `dem.m.prestations = 0,45`, `lvt.capi.taux_actualisation`, `lvt.capi.part_bati_retenue`, et, pour le chômage, `emploi.productivite_retour`, `emploi.ecart.{annee_fermeture,persistance}`, `emploi.coin.part_travail.tva`, `emploi.u.lag.coin`, `emploi.u.assurance_chomage`, `emploi.u.age_legal` et ses `.pic` et `.fin` ; et, pour la crise de la dette, `dette.seuil_prime`, `dette.beta_credible`, `dette.credit.{baisse_min,dette_max}`, `dette.panique.{seuil,beta,beta_credible}`, `dette.taux_max`, `dette.restructuration.{dette,taux}`, choisis et non estimés) et 9 `estimé (littérature)` (`ia.captation`, `comp.pfu.asym_baisse`, `lvt.ys.ocde_par_point`, `emploi.u_star.{2025,2040}`, `emploi.u.coin`) ; `offre.sigma.defaut` (D2, jamais lu) a été retiré le 21 déc. 2026 ; l'interface signale aussi par un bandeau « estimé (analyse interne) » les effets d'offre de l'IR et de l'assurance chômage et les modules NDC et LVT (`docs/assumptions-guide.md`). Voir `docs/review-day0-parameters.md`.
- **Hors périmètre Day 0** : modèle déterministe (pas de distribution probabiliste), inflation exogène (optionnelle via boucle réduite opt-in), régime unique de multiplicateurs d'expansion par défaut (régimes récession/ELB/endogène opt-in), crise de la dette réduite à une règle de seuils (E9), sans effet sur le PIB, les banques ni aide de la BCE ; signalement au-delà de `180 %` du PIB.
- **Questions aux relecteurs (§12)** : Q1, Q4, Q5 et Q6 sont résolues et actives par défaut en mode microsimulé Day 2b (`policyengine-fr`, noyau statutaire incluant ASPA et APL) ; Q2 (`fisc.eps_offre` centre `0,436`, fourchette révisée `0,34–0,47`) et Q3 (`β = 3 pb/pt`, restructuration forcée au-delà des seuils d'E9, signalement > `180 %` PIB) intègrent les recommandations de la littérature primaire.

---

## 7. Security Review Process (HARD GATE)

**MANDATORY: No production deployment proceeds without Gemini security review sign-off.**

**Reviewer model: Gemini 4 Neon** (API model code `gemini-4-neon`, Google AI Studio / Gemini API). Do not substitute another model without Patrick's approval.

### Review Scope

1. **Security-by-design:** No injection vulnerabilities, proper input validation at system boundaries (URL parameters in `src/pages/budget/share.js`, CSV export in `src/pages/budget/exportCsv.js`)
2. **Coding excellence:** Clean code, no dead code, consistent patterns, proper error handling
3. **Robustness:** Edge cases handled (NaN, undefined, extreme lever values, 30-year horizon, debt-warning tiers)

### Process

1. Before any deployment to production, request a Gemini 4 Neon review of all changed files
2. Gemini must confirm: "APPROVED for production deployment"
3. If Gemini flags issues, fix them and re-request review
4. **No exceptions.** Preview deploys are allowed without review; production deploys are not.

### Review Checklist

- [ ] All interest-rate paths (`issuanceRate()`, `riskPremium`, `dette.taux_max` cap in `src/engine/project.js`) produce valid numbers (no NaN, no Infinity)
- [ ] All lever extreme combinations produce valid projections on every horizon
- [ ] No hardcoded credentials or API keys
- [ ] No eval(), innerHTML, dangerouslySetInnerHTML or other injection vectors
- [ ] All external data (user inputs, URL-decoded scenarios) are sanitized and clamped before use in calculations

---

## 8. Deployment Workflow

### Platform: Vercel

| Command | Purpose |
|---|---|
| `npm run dev` | Local development server |
| `npm run build` | Production build (`vite build`) |
| `npm run preview` | Preview production build locally |
| `npx vitest run` | Run test suite |

### Deployment Steps

1. **Development:** Work on a branch from `main`, run tests locally, open a PR with `--base main`
2. **Preview deploy:** Push branch → Vercel creates a preview deploy automatically
3. **Gemini 4 Neon review:** Request security review (HARD GATE — see §7)
4. **Production deploy:** Only after Gemini sign-off, merge to `main` (Patrick only) → Vercel deploys to production

### Pre-deployment Checklist

- [ ] `npm run lint && npx vitest run && npm run build` — zero errors, zero lint warnings
- [ ] Manual verification: load app, check baseline figures, test lever extremes
- [ ] No NaN in any chart or metric card
- [ ] All presets load correctly
- [ ] Hypothèses page displays all parameters with sources and statuses
- [ ] Gemini 4 Neon security review: APPROVED
