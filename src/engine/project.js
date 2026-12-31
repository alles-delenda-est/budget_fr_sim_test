// Moteur de projection v2 — équations E1 à E12 de la note de modèle v0.3 (§2), par bloc.
// Montants en Md€ courants ; ratios en fraction (0,01 = 1 %) dans le code, sauf mention ; t = 0 pour 2026.
// Interprétations (la note est silencieuse) : voir les commentaires « INTERPRÉTATION ».

import { resolveParams, interpolateSeries } from './params.js'
import { aiLevel } from './ai.js'
import { BLOCKS, LEVER_BY_ID, assietteFossile, leversToInstruments, lvtActifs } from './levers.js'
import { runModule } from './modules.js'
import { coreSupplyLines } from './supply.js'
import { structuralRate, transitoryGap, unemploymentLines, wedgeEmploymentLines, thetaNetOfEmployment } from './unemployment.js'

export const START_YEAR = 2026
/** Trois horizons prédéfinis (D10). */
export const HORIZONS = {
  dixAns: { id: 'dixAns', label: '10 ans', endYear: 2036 },
  jusqua2040: { id: 'jusqua2040', label: 'Jusqu\'en 2040', endYear: 2040 },
  trenteAns: { id: 'trenteAns', label: '30 ans', endYear: 2056 },
}

const SECU = { centrales: 'centrales', securiteSociale: 'secu', locales: 'locales' } // clé de bloc -> suffixe de paramètre
/** Marge d'arrondi sur « la dette n'a pas augmenté » (E9), en fraction de PIB. */
const DEBT_FLAT_EPS = 1e-9

/**
 * Prime de risque sur la dette nouvelle (E9), en fraction : règle de crise commune à CapiModel, france-2040-sim et ce simulateur.
 * Nulle jusqu'à dette.seuil_prime, puis β points de base par point de dette (dette.beta_credible si la réforme est créditée).
 * En panique : dette.panique.beta au-delà de dette.panique.seuil, jamais moins que la prime ordinaire. Jamais négative.
 */
export function riskPremium(debtRatio, P, { credited = false, panic = false } = {}) {
  const over = (thresholdPct) => Math.max(0, debtRatio * 100 - thresholdPct)
  const slope = (full, reduced) => (credited ? Math.min(P[reduced], P[full]) : P[full]) / 1e4
  const calm = slope('dette.beta', 'dette.beta_credible') * over(P['dette.seuil_prime'])
  if (!panic) return calm
  return Math.max(calm, slope('dette.panique.beta', 'dette.panique.beta_credible') * over(P['dette.panique.seuil']))
}

/**
 * Première année où une restructuration forcée est supposée : dette au-delà de dette.restructuration.dette, ou taux d'une dette
 * nouvelle au moins égal à dette.restructuration.taux. `null` si aucune. Les années suivantes de `total` n'ont plus de sens.
 */
function findRestructuring(total, P) {
  for (const row of total) {
    const debtPct = 100 * row.debtRatio
    const ratePct = 100 * row.newRate
    const byDebt = debtPct > P['dette.restructuration.dette']
    if (byDebt || ratePct >= P['dette.restructuration.taux'] - 1e-9) {
      return { year: row.year, t: row.t, debtPct, ratePct, cause: byDebt ? 'dette' : 'taux' }
    }
  }
  return null
}

/** Régimes de multiplicateurs de demande (Phase 3, opt-in ; 'normal' par défaut = identique au Day 0). */
export const DEMAND_REGIMES = ['normal', 'recession', 'elb', 'endogene']
/** Modes de calibrage microsimulé (Day 2b : 'micro_emigration' actif par défaut ; 'off' pour le standard Day 1). */
export const MICRO_CALIBRATION_MODES = ['off', 'micro', 'micro_emigration']
export const DEFAULT_MICRO_CALIBRATION = 'micro_emigration'
/** Durées prédéfinies d'étalement pluriannuel des mesures nouvelles (1 = dès 2027 par défaut, 3 = 2027–2029, 5 = 2027–2031 type PSMT). */
export const PHASING_YEARS = [1, 3, 5]
export const DEFAULT_PHASING_YEARS = 1

const DEMAND_CAPS = {
  achats_invest: 1.60,
  remunerations: 1.50,
  prestations: 1.20,
  tva: 0.70,
  ir_csg: 0.70,
  cotisations: 0.70,
  is: 0.40,
}

/**
 * Multiplicateur effectif selon le régime de demande (E4 étendue, Phase 3).
 * En régime 'normal', renvoie strictement `baseM` (bit-identique au Day 0).
 */
export function effectiveMultiplier(categorie, baseM, regime, slackProb, P) {
  if (!Number.isFinite(baseM) || baseM <= 0 || regime === 'normal') return baseM
  const f = Math.min(1, Math.max(0, slackProb))
  const elb = regime === 'elb' ? 1 : 0
  const elbBonus = P['dem.elb.bonus_depenses']
  let mult = 1
  let add = 0
  if (categorie === 'achats_invest' || categorie === 'remunerations') {
    mult = 1 + f * (P['dem.recession.mult_depenses'] - 1)
    add = elb * elbBonus
  } else if (categorie === 'prestations') {
    mult = 1 + f * (P['dem.recession.mult_prestations'] - 1)
    add = elb * 0.8 * elbBonus
  } else if (categorie === 'tva' || categorie === 'ir_csg' || categorie === 'cotisations') {
    mult = 1 + f * (P['dem.recession.mult_impots'] - 1)
    add = elb * 0.4 * elbBonus
  } else if (categorie === 'is') {
    mult = 1
    add = elb * 0.2 * elbBonus
  }
  const cap = DEMAND_CAPS[categorie] ?? Math.max(baseM * 1.5, 1.6)
  return Math.min(cap, Math.max(0, baseM * mult + add))
}

/** Gèle récursivement un objet (tableaux et objets imbriqués compris). */
export function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o)
    Object.values(o).forEach(deepFreeze)
  }
  return o
}

/** Taux de base à l'émission i* (fraction), avant la prime de risque. */
export const issuanceRate = (P) => P['dette.taux_base'] / 100

/** Moyenne de trois rendements (en %) pondérée par la part de chaque échéance dans les émissions : BTF, OAT 2–8 ans, OAT 10 ans et plus. */
export function weightedYieldPct(P, { btf, moyen, long }) {
  const w = P['dette.part_btf'] + P['dette.part_moyen'] + P['dette.part_long']
  if (!(w > 0)) return 0
  return (P['dette.part_btf'] * btf + P['dette.part_moyen'] * moyen + P['dette.part_long'] * long) / w
}

/** Repère de marché : courbe des taux d'octobre 2026, pondérée (en %). Affichage seul, borne haute du taux de base. */
export const octoberCurvePct = (P) => weightedYieldPct(P, { btf: P['cmp.marche.y_btf'], moyen: P['cmp.marche.y_moyen'], long: P['cmp.marche.y_long'] })

/**
 * @param {object} [options]
 * @param {object} [options.levers]     { idLevier: x } valeurs signées (voir levers.js)
 * @param {string} [options.horizon]    'dixAns' | 'jusqua2040' | 'trenteAns'
 * @param {object} [options.overrides]  remplacements de paramètres { id: valeur }
 * @param {Array}  [options.modules]    [{ module, levers }]
 * @param {'bas'|'central'|'haut'} [options.ysCase] cas retenu pour yS des modules (défaut : central)
 * @param {number[]} [options.yS]       chemin yS externe supplémentaire (fraction du PIB), t = 0..N
 * @param {number[]} [options.yDExog]   choc conjoncturel de demande exogène (fraction du PIB), t = 0..N (défaut : 0)
 * @param {object} [options.sigma]      { idLevier: { sigma | sigmaHausse, sigmaBaisse, L, t0 } } remplace les paramètres offre.* d'un levier (E5) ;
 *                                      σ en % du PIB par unité du levier, t0 = 0 par défaut (voir supply.js)
 * @param {object} [options.ramp]       { start, years } rampe commune forcée sur tous les leviers natifs (usage bas niveau)
 * @param {number} [options.phasingYears] étalement linéaire en années dès 2027 (défaut : 1) pour les leviers sans calendrier légal propre (`age_legal` préservé)
 * @param {'normal'|'recession'|'elb'|'endogene'} [options.demandRegime] régime des multiplicateurs E4 (défaut : 'normal')
 * @param {boolean} [options.endogenousInflation] active la boucle réduite d'inflation endogène et répercussion TVA (défaut : false)
 * @param {boolean} [options.panic]     prime de risque de panique (paramètres dette.panique.*) au lieu de la prime ordinaire (défaut : false)
 */
export function projectScenario(options = {}) {
  return project(options, { isCredible: once(() => isCredibleReform(options)) })
}

/** Calcule une fois, à la première demande : la crédibilité coûte deux projections et ne sert que si la dette baisse entre 119 et 200 % du PIB. */
function once(compute) {
  let value
  return () => (value ??= compute())
}

/**
 * Réforme crédible (règle de CapiModel) : sans prime de risque de part et d'autre, elle abaisse la dette moyenne 2027–2056 d'au moins
 * dette.credit.baisse_min points par rapport à l'absence de mesures. Toujours jugée jusqu'en 2056, quel que soit l'horizon affiché.
 */
function isCredibleReform(options) {
  const hasPolicy = Object.values(options.levers ?? {}).some(Boolean) || (options.modules?.length ?? 0) > 0 || Boolean(options.yS?.some(Boolean))
  if (!hasPolicy) return false
  const meanDebtPct = (o) => {
    const rows = project({ ...o, horizon: 'trenteAns' }, { noPremium: true }).total.slice(1)
    return (100 * rows.reduce((s, r) => s + r.debtRatio, 0)) / rows.length
  }
  const P = resolveParams(options.overrides)
  return meanDebtPct({ ...options, levers: {}, modules: [], yS: undefined }) - meanDebtPct(options) >= P['dette.credit.baisse_min']
}

/** Année de restructuration forcée d'ici 2056 (`null` : aucune), avec la prime ordinaire puis en panique, quel que soit l'horizon affiché. */
export function crisisYears(options = {}) {
  const isCredible = once(() => isCredibleReform(options))
  const yearOf = (panic) => project({ ...options, horizon: 'trenteAns', panic }, { isCredible }).restructuring?.year ?? null
  return { calm: yearOf(false), panic: yearOf(true) }
}

/** Modules qui remplacent un impôt existant : la taxe sur la valeur du sol, dès qu'un scénario est choisi. */
export const activeModules = (modules = []) => modules.flatMap(({ module, levers }) => (module.id === 'taxe_valeur_sol' ? lvtActifs(levers?.scenario) : []))

/** Projection proprement dite (options : voir projectScenario). `isCredible` et `noPremium` règlent la prime de risque (E9). */
function project(options, { isCredible = () => false, noPremium = false }) {
  const hKey = options.horizon ?? 'dixAns'
  const horizon = Object.hasOwn(HORIZONS, hKey) ? HORIZONS[hKey] : null
  if (!horizon) throw new Error(`horizon inconnu « ${options.horizon} »`)
  const N = horizon.endYear - START_YEAR
  const P = resolveParams(options.overrides)
  if (!(P['base.pib.2025'] > 0)) throw new Error('params: base.pib.2025 doit être strictement positif')
  const ysCase = options.ysCase ?? 'central'
  if (!['bas', 'central', 'haut'].includes(ysCase)) throw new Error(`ysCase invalide « ${ysCase} »`)
  const demandRegime = options.demandRegime ?? 'normal'
  if (!DEMAND_REGIMES.includes(demandRegime)) throw new Error(`demandRegime invalide « ${demandRegime} »`)
  const phasingYears = options.phasingYears ?? DEFAULT_PHASING_YEARS
  if (!Number.isInteger(phasingYears) || phasingYears < 1 || phasingYears > 30) {
    throw new Error(`phasingYears invalide « ${options.phasingYears} »`)
  }
  const microCalibration = options.microCalibration ?? DEFAULT_MICRO_CALIBRATION
  if (!MICRO_CALIBRATION_MODES.includes(microCalibration)) {
    throw new Error(`microCalibration invalide « ${options.microCalibration} »`)
  }
  const endogenousInflation = Boolean(options.endogenousInflation)
  const panic = Boolean(options.panic)

  // ---- Instruments : leviers natifs + modules ----
  const years = Array.from({ length: N + 1 }, (_, t) => START_YEAR + t)
  // Contrat de module (note §7) : le module reçoit une copie profondément gelée, jamais l'objet vivant des paramètres.
  // Évite le coût de structuredClone + deepFreeze lorsqu'aucun module n'est actif.
  const hasModules = (options.modules?.length ?? 0) > 0
  const context = hasModules
    ? deepFreeze(structuredClone({ startYear: START_YEAR, endYear: horizon.endYear, nYears: N, years, gdpBase2025: P['base.pib.2025'], params: P }))
    : null
  const instruments = leversToInstruments(options.levers, P, N, options.ramp, {
    sigma: options.sigma, ysCase, phasingYears, microCalibration, modulesActifs: activeModules(options.modules),
  })
  const moduleRuns = []
  for (const { module, levers } of options.modules ?? []) {
    const inst = runModule(module, levers, context)
    instruments.push(inst)
    moduleRuns.push(inst)
  }
  const aTot = (inst, t) => BLOCKS.reduce((s, b) => s + inst.aBlocks[b][t], 0)
  const mOf = (inst, t, slackProb) => {
    const cat = inst.categorieByYear ? inst.categorieByYear[t] : inst.categorie
    const baseM = (microCalibration !== 'off' && Number.isFinite(inst.mMicro))
      ? inst.mMicro
      : (inst.mByYear ? inst.mByYear[t] : P[`dem.m.${cat}`])
    return cat ? effectiveMultiplier(cat, baseM, demandRegime, slackProb, P) : baseM
  }
  const tvaShareAt = (t) => instruments.reduce((s, inst) => s + (inst.prix?.[t] ?? 0), 0)

  // Pensions et prestations suivent les prix avec un an de retard : une part du rendement de la TVA et des taxes sur l'énergie est reversée par la sécurité
  // sociale. L'inflation endogène calcule déjà cet effet (inflFiscal) : pas de double compte.
  const indexationTva = (inst, t) => (!endogenousInflation && t > 0 && inst.prix ? P['comp.offset.tva_indexation'] * inst.prix[t - 1] : 0)

  // ---- Paramètres convertis ----
  const lambda = P['dem.lambda']
  const eps = P['fisc.eps'] // demande (stabilisateurs cycliques)
  const epsOffre = P['fisc.eps_offre'] // offre : taux de prélèvements obligatoires (D13), sans dépense cyclique
  const kappa = P['emploi.kappa']
  const M = P['dette.M']
  const iStar = issuanceRate(P)
  // Solde primaire de référence : série ancrée (ref.spb), maintenue après sa dernière année, moins la dérive depuis cette année.
  const spbAt = (t) => interpolateSeries(P['ref.spb'], START_YEAR + t) / 100
  const lastAnchorT = Math.max(0, Math.max(...Object.keys(P['ref.spb']).map(Number)) - START_YEAR)
  const corAt = (y) => interpolateSeries(P['ref.derive.a_retraites'], y)
  const share = (kind, b) => P[`bloc.part_${kind}.${SECU[b]}`]
  // Dérive d(t) = dA + dB + dC − dD mesurée depuis l'année de base 2025 (note, D7) ; (a) retraites (écart COR à 2025) + santé -> sécurité sociale ;
  // (b) autres dépenses -> au prorata des dépenses des blocs ; les trajectoires santé et (b) sont des placeholders à 0.
  // INTERPRÉTATION : le solde primaire de référence est ancré jusqu'à la dernière année de ref.spb (2028), qui contient déjà la dérive
  // depuis 2025 ; on ne retranche ensuite que l'écart d(t) − d(2028) pour ne pas la compter deux fois. d(t) est publié depuis 2025.
  const BASE_YEAR = START_YEAR - 1
  const driftA = (t) => (corAt(START_YEAR + t) - corAt(BASE_YEAR)) / 100 + P['ref.derive.a_sante'] / 100 * (t + 1)
  const driftB = (t) => (P['ref.derive.b_autres'] / 100) * (t + 1)
  // (c) taxes existantes sur les énergies fossiles : même assiette que les mesures (assiette.fossile), donc même choix du lecteur.
  const driftC = (t) => (P['ref.accises_fossiles'] / P['base.pib.2025']) * (1 - assietteFossile(P, t))
  // (d) recettes : barème et seuils suivent les prix, moins vite que les salaires (D17, docs/seuils-et-prix.md). Un gain, compté en positif.
  const driftD = (t) => (P['ref.derive.recettes'] / 100) * (t + 1)
  const partD = { centrales: P['ref.derive.recettes.part_centrales'], securiteSociale: 1 - P['ref.derive.recettes.part_centrales'] - P['ref.derive.recettes.part_locale'], locales: P['ref.derive.recettes.part_locale'] }
  const partC = { centrales: 1 - P['ref.accises_fossiles.part_locale'], securiteSociale: 0, locales: P['ref.accises_fossiles.part_locale'] }

  const g = (t) => (t === 0 ? P['macro.g.2026'] : t === 1 ? P['macro.g.2027'] : P['macro.g.potentielle']) / 100
  const pi = (t) => (t === 0 ? P['macro.pi.2026'] : t === 1 ? P['macro.pi.2027'] : P['macro.pi.long']) / 100

  // ---- Effets d'offre (E5) : une ligne distincte et étiquetée par mesure, avec son cas (bas / central / haut) ----
  // Mesures du cœur (paramètres offre.*), modules (yS fourni par le module) et chemin externe : trois sources, mêmes lignes.
  // Effets des mesures sur le chômage structurel (E12), puis emplois créés par les impôts sur le travail (PIB et allocations, E5 et E7).
  const uCases = unemploymentLines(instruments, P, N)
  const jobLines = wedgeEmploymentLines(uCases, P, ysCase, options.sigma)
  for (const inst of instruments) if (inst.source === 'levier') inst.theta = thetaNetOfEmployment(inst, jobLines.find((l) => l.leverId === inst.id), P)
  const ysLines = [
    ...coreSupplyLines(instruments, P, N, options.sigma).map((l) => ({ id: l.id, libelle: l.libelle, origine: 'levier', statut: l.statut, nomCourt: l.nomCourt, sigma: l.sigma, L: l.L, t0: l.t0, yS: l.cas[ysCase] })),
    ...jobLines,
    ...moduleRuns.filter((inst) => inst.yS).map((inst) => ({ id: inst.id, libelle: inst.titre, origine: 'module', yS: inst.yS[ysCase] })),
    { id: 'ia', libelle: 'Gains de l\'intelligence artificielle', origine: 'ia', statut: 'estimé (analyse interne)', nomCourt: 'Gains de l\'IA', yS: aiLevel(P, N, (instruments.find((i) => i.id === 'energie_permis')?.x ?? 0) / 100) },
    { id: 'externe', libelle: 'Chemin yS externe', origine: 'externe', yS: years.map((_, t) => (Number.isFinite(options.yS?.[t]) ? options.yS[t] : 0)) },
  ].filter((l) => l.yS.some((v) => v !== 0) || l.alloc?.some((v) => v !== 0))
  const allocOf = (t) => ysLines.reduce((sum, l) => sum + (l.alloc?.[t] ?? 0), 0)
  const yOf = (t) => ysLines.reduce((sum, l) => sum + l.yS[t], 0)

  // ---- Chômage (E12) : taux structurel u*(t), écart transitoire c(t), effets des mesures sur u* (Δu*), Okun sur yD ----
  const uLines = uCases.map((l) => ({ id: l.id, libelle: l.libelle, du: l.cas[ysCase] }))
  const uStarAt = (t) => structuralRate(P, START_YEAR + t)
  const uGapAt = (t) => transitoryGap(P, START_YEAR + t)
  const uReformsAt = (t) => uLines.reduce((sum, l) => sum + l.du[t], 0)

  // ---- État initial : 2025 observé ----
  let YbPrev = P['base.pib.2025']
  let YbExogPrev = P['base.pib.2025']
  let Dprev = P['base.dette.2025']
  let Dprev2 = P['base.dette.2024']
  let iAvgPrev = P['dette.i_moy_2025'] / 100
  let ratioPrev = Dprev / YbPrev
  let ratioPrev2 = null
  // 2025 : écart nul au taux structurel (observé 7,7 % contre u* ≈ 7,8 %), comme l'ancienne convention u(2025) = u_ref.
  let uStarPrev = structuralRate(P, START_YEAR - 1)
  let uPrev = uStarPrev
  let deltaPiPhilPrev = 0
  let relDefl = 1
  let relCpi = 1
  const S = instruments.map(() => 0) // demande cumulée pondérée par m (E4), par instrument

  const clampInfl = (x) => {
    const c = Math.max(0, P['infl.clamp_max'] / 100)
    return Math.min(c, Math.max(-c, x))
  }
  const tvaToCpiRatio = P['base.conso_menages'] > 0 ? P['base.pib.2025'] / P['base.conso_menages'] : 1

  const total = []
  const blocks = Object.fromEntries(BLOCKS.map((b) => [b, []]))
  const decomposition = []
  const levels = []

  for (let t = 0; t <= N; t++) {
    // Probabilité de récession (E4 étendue, Phase 3) : nulle en 'normal', 1 en 'recession'/'elb', logistique retardée en 'endogene'.
    let slackProb = 0
    if (demandRegime === 'recession' || demandRegime === 'elb') slackProb = 1
    else if (demandRegime === 'endogene') {
      const z = (uPrev - uStarPrev) - P['dem.slack.z_mid'] // écart du chômage de l'an passé à son taux structurel
      slackProb = 1 / (1 + Math.exp(-P['dem.slack.gamma'] * z))
    }

    // E4 : demande en niveau, qui s'estompe (augmentée d'un éventuel choc conjoncturel exogène yDExog).
    const yDEx = Number.isFinite(options.yDExog?.[t]) ? options.yDExog[t] : 0
    let yD = yDEx
    instruments.forEach((inst, j) => {
      const da = aTot(inst, t) - (t > 0 ? aTot(inst, t - 1) : 0)
      S[j] = lambda * S[j] + mOf(inst, t, slackProb) * da
      yD -= S[j]
    })
    const yS = yOf(t) // E5 (cœur + modules + chemin externe)
    const gap = yD + yS

    // E1b : inflation endogène & répercussion TVA (opt-in Phase 3 ; strictement nul si désactivé).
    let deltaPiPhil = 0
    let deltaPiCpi = 0
    let deltaPiDefl = 0
    if (endogenousInflation) {
      const dTva = tvaShareAt(t) - (t > 0 ? tvaShareAt(t - 1) : 0)
      const psi = P['infl.tva.passthrough']
      deltaPiPhil = P['infl.phillips.rho'] * deltaPiPhilPrev + P['infl.phillips.gamma'] * yD
      deltaPiCpi = clampInfl(deltaPiPhil + psi * dTva * tvaToCpiRatio)
      deltaPiDefl = clampInfl(P['infl.deflateur.ratio'] * deltaPiPhil + psi * dTva)
    }

    // E1
    const YbExog = YbExogPrev * Math.max(1e-6, 1 + g(t) + pi(t))
    const Yb = YbPrev * Math.max(1e-6, 1 + g(t) + pi(t) + deltaPiDefl)
    const Y = Yb * Math.max(1e-6, 1 + gap) // E6

    // E9 : taux à l'émission. La prime dépend de la dette de l'année précédente. Une réforme crédible paie la pente réduite les années
    // où la dette n'a pas augmenté l'année d'avant et reste sous dette.credit.dette_max.
    const mayBeCredited = !noPremium && ratioPrev2 !== null && ratioPrev <= ratioPrev2 + DEBT_FLAT_EPS
      && ratioPrev * 100 > P['dette.seuil_prime'] && ratioPrev * 100 <= P['dette.credit.dette_max']
    const credited = mayBeCredited && isCredible()
    const premium = noPremium ? 0 : riskPremium(ratioPrev, P, { credited, panic })
    const inflRateFeedback = endogenousInflation ? P['infl.zone_euro.poids_fr'] * 1.5 * deltaPiCpi : 0
    const uncappedRate = iStar + premium + inflRateFeedback
    const rateCapped = uncappedRate > P['dette.taux_max'] / 100
    const iNew = rateCapped ? P['dette.taux_max'] / 100 : Math.max(0, uncappedRate)
    // E10 : taux moyen du stock
    const invM = M > 0 ? 1 / M : 1
    const phi = Math.min(1, Math.max(0, invM + Math.max(0, Dprev - Dprev2) / Math.max(Dprev, 1)))
    const iAvg = (1 - phi) * iAvgPrev + phi * iNew
    // E11 : intérêts (+ indexation directe OATi si inflation endogène active)
    const oatiAdj = endogenousInflation ? P['infl.oati.part_stock'] * deltaPiCpi * Dprev : 0
    const INT = Math.max(0, iAvg * Dprev + oatiAdj)

    // E8 : effet budgétaire de l'indexation retardée des pensions (CSS L. 161-25) en mode inflation endogène :
    // écart cumulé de niveaux de prix entre IPC(t−1) et déflateur du PIB(t) par rapport à la référence.
    const relCpiLag = relCpi
    if (endogenousInflation) {
      relDefl *= Math.max(1e-6, 1 + deltaPiDefl)
      relCpi *= Math.max(1e-6, 1 + deltaPiCpi)
    }
    const inflFiscal = endogenousInflation ? (corAt(START_YEAR + t) / 100) * (1 - relCpiLag / relDefl) * Yb : 0

    // E2/E3/E8 par bloc
    const dA = driftA(t)
    const dB = driftB(t)
    const dC = driftC(t)
    const tAnchor = Math.min(t, lastAnchorT) // jusqu'à cette année, l'ancrage contient la dérive
    const fossilLoss = dC - driftC(tAnchor) // recettes en moins depuis l'ancrage, part du PIB
    const bracketGain = driftD(t) - driftD(tAnchor) // recettes en plus depuis l'ancrage, part du PIB
    const blk = {}
    let exAnteTot = 0
    let behavTot = 0
    let refTot = 0
    let refExogTot = 0
    let indexationTot = 0
    let stabTot = 0
    const perInstrument = {}
    for (const b of BLOCKS) {
      const refShare = spbAt(t) * share('primaire', b) - (b === 'securiteSociale' ? dA - driftA(tAnchor) : 0) - (dB - driftB(tAnchor)) * share('depenses', b) - fossilLoss * partC[b] + bracketGain * partD[b]
      const ref = refShare * Yb
      refExogTot += refShare * YbExog
      let exAnte = 0
      let behav = 0
      instruments.forEach((inst) => {
        const a = inst.aBlocks[b][t] * Yb
        const th = inst.theta[t]
        const reverse = b === 'securiteSociale' ? indexationTva(inst, t) * Yb : 0
        exAnte += a
        behav -= th * a + reverse
        indexationTot += reverse
        perInstrument[inst.id] ??= { exAnte: 0, exPost: 0, indexation: 0 }
        perInstrument[inst.id].exAnte += a
        perInstrument[inst.id].exPost += (1 - th) * a - reverse
        perInstrument[inst.id].indexation += reverse // pensions et prestations versées en plus (TVA)
      })
      // E7 : la demande passe au solde par ε (stabilisateurs), l'offre par le taux de prélèvements obligatoires (D13).
      // Les allocations chômage économisées par les emplois créés (jobLines) vont à la sécurité sociale (Unédic).
      const stab = ((eps * yD + epsOffre * yS) * share('recettes', b) + (b === 'securiteSociale' ? allocOf(t) : 0)) * Yb
      const inflBlk = b === 'securiteSociale' ? inflFiscal : 0
      const primary = ref + exAnte + behav + stab + inflBlk
      const interest = INT * share('interets', b)
      blk[b] = { ref, exAnte, behav, stab, inflBlk, primary, interest, balance: primary - interest }
      exAnteTot += exAnte; behavTot += behav; refTot += ref; stabTot += stab
    }
    const primary = BLOCKS.reduce((s, b) => s + blk[b].primary, 0)
    // Recettes publiques (Md€), grandeur d'AFFICHAGE : le moteur n'a pas de série de recettes (il raisonne en solde primaire).
    // Dérivée ainsi : recettes de référence (part de recettes APU dans le PIB de 2025 × PIB, élasticité unitaire, comme la référence)
    // − taxes perdues sur les énergies fossiles + recettes en plus (seuils qui suivent les prix) + effet ex post (après θ) des seuls leviers de recette. Les leviers de dépense et les modules n'y figurent pas.
    // Cohérence : cette série d'affichage prend la part de TOUTES les recettes APU dans le PIB (base.recettes.apu / base.pib.2025 ≈ 0,522, élasticité
    // unitaire) alors que le solde passe l'écart de PIB par ε (0,6, demande) et ε_offre (0,436, offre). L'écart sur X (intérêts / recettes) est ≤ 2 %
    // en valeur relative ; il est assumé, la série n'entre ni dans le solde ni dans la dette.
    // Elle sert au seul indicateur « intérêts / recettes » des avertissements ; elle n'entre jamais dans le solde ni dans la dette.
    const revenue = (P['base.recettes.apu'] / P['base.pib.2025']) * Y + (bracketGain - fossilLoss) * Yb
      + Object.entries(perInstrument).reduce((sum, [id, v]) => sum + (LEVER_BY_ID[id]?.type === 'recette' ? v.exPost : 0), 0) + indexationTot // les prestations indexées sont une dépense, pas une recette en moins
    const balance = primary - INT
    // E11 : dette
    const D = Dprev + INT - primary
    const ratio = D / Y

    // E12 : chômage = taux structurel + écart transitoire + effets des mesures sur u* − Okun sur la demande seule (points)
    const uStar = uStarAt(t)
    const uGap = uGapAt(t)
    const uReforms = uReformsAt(t)
    const uDemand = -kappa * 100 * yD
    const u = uStar + uGap + uReforms + uDemand

    for (const b of BLOCKS) {
      blocks[b].push({
        year: START_YEAR + t, primaryBalance: blk[b].primary, interest: blk[b].interest, balance: blk[b].balance,
        balanceRatio: blk[b].balance / Y, referencePrimary: blk[b].ref, leversExAnte: blk[b].exAnte,
        behavioural: blk[b].behav, stabilisers: blk[b].stab, inflation: blk[b].inflBlk,
        // Affichage seulement : flux bruts des modules (% du PIB et Md€), jamais ajoutés au solde. Appliqués dès 2027 (leviers dès 2027, D1).
        moduleFlux: t === 0 ? [] : moduleRuns.flatMap((inst) => inst.flux.filter((f) => f.bloc === b)
          .map((f) => ({ moduleId: inst.id, libelle: f.libelle, montantPibPct: f.montant, montant: f.montant * Y }))),
        // Effet net ex ante de chaque module sur ce bloc (Md€, déjà inclus dans leversExAnte) : ligne distincte du module (D9).
        moduleExAnte: moduleRuns.map((inst) => ({ moduleId: inst.id, montantPibPct: inst.aBlocks[b][t], montant: inst.aBlocks[b][t] * Yb })),
      })
    }
    total.push({
      year: START_YEAR + t, t, gdp: Y, gdpBase: Yb, gdpBaseExog: YbExog, gdpEffect: gap, yD, yS,
      balance, balanceRatio: balance / Y, primaryBalance: primary, primaryBalanceRatio: primary / Y,
      refPrimaryExog: refExogTot,
      revenue, interest: INT, interestRatio: INT / Y, avgRate: iAvg, newRate: iNew, riskPremium: premium, premiumCredited: credited, rateCapped,
      debt: D, debtRatio: ratio, unemployment: u, uStar, uGap, uReforms, uDemand, byInstrument: perInstrument, driftA: dA, driftB: dB, driftC: dC, fossilLoss, bracketGain, issuanceRate: iStar,
      slackProb, deltaPiCpi, deltaPiDefl, inflFiscal, oatiAdj,
    })

    // Décomposition de la variation du solde (Md€) : exacte par construction.
    // E7 : la demande passe par ε, chaque effet d'offre par ε_offre : on isole la part due à chaque effet d'offre.
    const offreLvl = ysLines.map((l) => (epsOffre * l.yS[t] + (l.alloc?.[t] ?? 0)) * Yb)
    const lv = { Yb, ref: refTot, exAnte: exAnteTot, behav: behavTot, stab: stabTot, inflFiscal, offre: offreLvl, iAvg, INT, balance, Dprev, Dprev2, dA, dB }
    if (t > 0) {
      const q = levels[t - 1]
      const refGrowth = (q.ref / q.Yb) * (Yb - q.Yb)
      const offre = ysLines.map((l, k) => ({ id: l.id, libelle: l.libelle, cas: ysCase, montant: lv.offre[k] - q.offre[k] }))
      const offreSum = offre.reduce((sum, o) => sum + o.montant, 0)
      const interetsStock = (INT === 0 && q.INT === 0) ? 0 : -q.iAvg * (Dprev - Dprev2)
      const interetsTaux = -(INT - q.INT) - interetsStock
      decomposition.push({
        year: START_YEAR + t,
        refGrowth,
        refDrift: lv.ref - q.ref - refGrowth,
        leviers: lv.exAnte - q.exAnte,
        comportement: lv.behav - q.behav,
        stabilisateurs: lv.stab - q.stab - offreSum, // demande seule ; l'offre est dans `offre`
        offre,
        inflation: lv.inflFiscal - q.inflFiscal,
        interetsTaux,
        interetsStock,
        total: balance - q.balance,
      })
    } else decomposition.push(null)
    levels.push(lv)

    ratioPrev2 = ratioPrev
    YbPrev = Yb; YbExogPrev = YbExog; Dprev2 = Dprev; Dprev = D; iAvgPrev = iAvg; ratioPrev = ratio; uPrev = u; uStarPrev = uStar + uReforms
    deltaPiPhilPrev = deltaPiPhil
  }

  return {
    horizon: horizon.id, startYear: START_YEAR, endYear: horizon.endYear, years, total, blocks, decomposition,
    demandRegime, endogenousInflation, phasingYears, panic, restructuring: findRestructuring(total, P),
    supply: { cas: ysCase, lignes: ysLines.map(({ id, leverId, libelle, origine, statut, nomCourt, sigma, L, t0, yS, alloc }) => ({ id, ...(leverId ? { leverId, alloc } : {}), libelle, origine, statut, nomCourt, cas: ysCase, sigma, L, t0, yS })) },
    chomage: { cas: ysCase, lignes: uLines.map(({ id, libelle, du }) => ({ id, libelle, cas: ysCase, du })) },
    modules: moduleRuns.map(({ id, titre, statut, flux, explications }) => ({ id, titre, statut, flux, explications })),
    instruments: instruments.map(({ id, source }) => ({ id, source })),
  }
}

export const DECOMPOSITION_LABELS = {
  refGrowth: 'Croissance de l\'économie sur le solde de référence',
  refDrift: 'Dérive de référence (vieillissement, autres dépenses, taxes sur les énergies fossiles, seuils des impôts)',
  leviers: 'Mesures (effet ex ante)',
  comportement: 'Réactions : contribuables et prestations (θ)',
  stabilisateurs: 'Stabilisateurs automatiques (écart de PIB dû à la demande)',
  offre: 'Effets d\'offre (E5), une ligne par mesure',
  inflation: 'Inflation endogène (indexation retardée des pensions)',
  interetsTaux: 'Intérêts : hausse du taux moyen',
  interetsStock: 'Intérêts : dette supplémentaire',
}
