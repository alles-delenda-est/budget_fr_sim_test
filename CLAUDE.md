# CLAUDE.md

Règles de travail pour les agents et contributeurs sur **Simulateur Budget France (moteur v2)**. Ce fichier ne contient que des consignes. La description du projet (moteur, équations, pages, tests, limites) est dans [`ARCHITECTURE.md`](ARCHITECTURE.md) : la lire avant de modifier le moteur ou une page.

## 1. Où trouver quoi

| Besoin | Fichier |
|---|---|
| Rôle de chaque fichier, flux de calcul, équations dans le code, pages, tests, limites | `ARCHITECTURE.md` |
| Spécification du modèle et registre des décisions (D1, D2…) | `docs/model-note.md` |
| Hypothèses en langage clair, nombre de paramètres par statut | `docs/assumptions-guide.md` |
| Données de base et comparateurs | `docs/baseline-data.md` |
| Preuves et calculs par sujet | `docs/sigma-fiscal.md`, `docs/seuils-et-prix.md`, `docs/nouveaux-impots.md`, `docs/gains-ia.md`, `docs/capitalisation-retraites.md`, `docs/review-*.md`, `docs/citations.md` |

## 2. Règles du moteur et des données

- **Une seule source par valeur.** Toute constante économique est dans `src/engine/params.js` (centre, fourchette, unité, source, statut, explication), les seuils d'avertissement dans `src/config.js`. Ne jamais en recopier une dans une page.
- **Fichiers copiés ou générés : ne pas les éditer à la main.** `src/engine/data/lvt-yields*.json` : `npm run sync:lvt -- <commit>`. `src/engine/data/microsim-snapshot*.json` : `npm run sync:microsim -- <commit>`. `public/data/economic-assumptions.json` : `npm run export:assumptions` après toute modification d'une hypothèse ou du moteur, puis relire le diff ; `france-2040-sim` lit ce fichier à un commit épinglé.
- **Modules** (`src/engine/modules.js`) : un module n'écrit jamais dans la dette ni dans les intérêts.
- **Pas de double compte.** `θ` est réduit à sa part non réelle quand le levier a un effet d'offre (`θ_non_réel`). Un levier qui a à la fois `σ` et `Δu*` tire les deux de la même variation d'emploi (exception documentée : impôts sur le travail et âge légal, deux canaux distincts).
- **Après une restructuration forcée, rien ne s'affiche.** Une nouvelle vue passe par `rowAt` / `blockAt` (`src/pages/budget/helpers.js`), pas par `result.total`.

## 3. Tenir la documentation à jour, dans la même PR

- Décision de modèle : `docs/model-note.md` (registre et équation concernée), puis la note du sujet.
- Équation, fichier, page ou suite de tests ajoutés ou changés : `ARCHITECTURE.md`.
- Paramètre ajouté, retiré ou changé de statut : les décomptes de `docs/assumptions-guide.md`, `README.md` et `ARCHITECTURE.md`. `src/__tests__/doc-counts.test.js` échoue s'ils sont faux, ou si un décompte revient dans ce fichier.
- Ce fichier ne change qu'avec l'accord de Patrick.

## 4. Commandes

| Commande | Usage |
|---|---|
| `npm ci` | Installer |
| `npm run lint && npm test && npm run build` | Obligatoire avant tout commit ou PR |
| `npx vitest run <fichier>` | Une seule suite |
| `npm run export:assumptions` | Fichier partagé avec `france-2040-sim` |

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

---

## 6. Limites du modèle

Voir `ARCHITECTURE.md` §6 et `docs/model-note.md` §10–§12.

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
