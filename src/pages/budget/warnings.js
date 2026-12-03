// Avertissements « au-delà de l'expérience historique » : fonctions pures (testées dans warnings.test.js).
// Deux paliers, déclenchés par la trajectoire du scénario choisi (n'importe quelle année de l'horizon). Seuils : src/config.js.

import { WARNING_THRESHOLDS as W } from '../../config.js'
import { fmt } from './helpers.js'
import { PARAM_BY_ID } from '../../engine/params.js'
import { RATE_MAX, SPREAD_MAX } from '../../engine/project.js'

const above = (v, threshold) => Number.isFinite(v) && v > threshold

/** Part des intérêts dans les recettes publiques (%), ou null si les recettes ne sont pas un nombre positif. Recettes : voir `revenue` dans project.js. */
export const interestShareOfRevenue = (row) =>
  Number.isFinite(row.interest) && Number.isFinite(row.revenue) && row.revenue > 0 ? (100 * row.interest) / row.revenue : null

/** Autres grandeurs affichées en % du PIB pour une année (en %, valeur absolue) : intérêts et solde. La dette a son propre test (même seuil). */
const gdpFigures = (row) => [row.interestRatio, Math.abs(row.balanceRatio)].map((v) => 100 * v)

/**
 * Évalue les paliers sur la trajectoire du scénario (`result.total`).
 * Indicateur β hors échantillon (D-P4) : première année où la dette dépasse `betaOutOfSampleDebtPct` % du PIB (180 %).
 * Palier 1 : première année où la dette dépasse `tier1DebtPct` % du PIB.
 * Palier 2 : première année où la dette dépasse `tier2DebtPct` %, OU où les intérêts dépassent `tier2InterestShareRevenuePct` % des recettes,
 * OU où une grandeur affichée en % du PIB dépasse `tier2GdpFigurePct` % (règle générale).
 */
export function evaluateWarnings(result) {
  let betaRegime = null
  let tier1 = null
  let tier2 = null
  for (let t = 0; t < result.total.length; t++) {
    const row = result.total[t]
    const debtPct = 100 * row.debtRatio
    if (!betaRegime && above(debtPct, W.betaOutOfSampleDebtPct)) betaRegime = { year: row.year, t, debtPct }
    if (!tier1 && above(debtPct, W.tier1DebtPct)) tier1 = { year: row.year, t, debtPct }
    if (!tier2) {
      const share = interestShareOfRevenue(row)
      const reasons = []
      if (above(debtPct, W.tier2DebtPct)) reasons.push('dette')
      if (above(share, W.tier2InterestShareRevenuePct)) reasons.push('intérêts')
      if (gdpFigures(row).some((v) => above(v, W.tier2GdpFigurePct))) reasons.push('grandeur en % du PIB')
      if (reasons.length) tier2 = { year: row.year, t, debtPct, interestSharePct: share, reasons }
    }
    if (betaRegime && tier1 && tier2) break
  }
  return { betaRegime, tier1, tier2 }
}

/** Texte de l'indicateur β hors échantillon (> 180 % du PIB, rupture de régime §12 Q3 / D-P4). */
export const betaRegimeText = (w) =>
  `Rupture de régime hors modèle (β hors échantillon) : dès ${w.year} (dette à ${fmt(w.debtPct, 0)} % du PIB), la trajectoire dépasse le domaine empirique d'estimation de β (40–${W.betaOutOfSampleDebtPct} % du PIB, BCE WP 1131 ; Bernoth et al. 2012 ; Kirpson et Staehr 2025). La prime de risque souveraine est plafonnée à +${fmt(SPREAD_MAX * 10000, 0)} pb au-dessus de i* (alignement DSM) ; en pratique, consolidation forcée, intervention BCE/TPI ou restructuration interviendraient.`

/** Texte du palier 1 : le repère concerne les économies avancées seulement. */
export const tier1Text = (w) =>
  `Au-delà du plus haut niveau jamais atteint par une économie avancée (Japon : ${W.tier1ReferencePct} % du PIB en ${W.tier1ReferenceYear}, FMI). `
  + `Seuil franchi en ${w.year} : dette à ${fmt(w.debtPct, 0)} % du PIB.`

const TIER2_SUITE = 'Bien avant ce point, un défaut, une forte inflation ou une restructuration de la dette interviendraient ; le modèle ne décrit plus une situation réaliste.'

/**
 * Explication du palier 2 : pourquoi les intérêts dépassent les recettes à ces niveaux de dette (E9 : pente `dette.beta`, plafond RATE_MAX du taux à l'émission).
 * Présentée comme une hypothèse du modèle, jamais comme un fait ; β vient des paramètres (pb par point de dette), pas d'un littéral.
 * @param {number} [betaPb] pente β en points de base par point de dette (défaut : paramètre `dette.beta`)
 */
export function tier2Explanation(betaPb = PARAM_BY_ID['dette.beta'].value) {
  const b = Number.isFinite(betaPb) ? fmt(betaPb, Number.isInteger(betaPb) ? 0 : 1) : '—'
  return `Hypothèse du modèle : le taux d'intérêt monte de ${b} point${betaPb > 1 ? 's' : ''} de base par point de dette au-delà de la référence (prime souveraine plafonnée à +${fmt(SPREAD_MAX * 10000, 0)} pb, taux à l'émission plafonné à ${fmt(RATE_MAX * 100, 0)} %). `
    + 'Cette pente est une hypothèse, non un fait (voir « Hypothèses utilisées », paramètre dette.beta) : c\'est elle qui fait dépasser les recettes par les intérêts à ces niveaux.'
}

/**
 * Texte du palier 2. Les intérêts ne sont dits supérieurs à la totalité des recettes que si X ≥ 100 % ; sinon, ils « absorbent X % ».
 * Le palier se déclenche sur la valeur non arrondie (> 50 %) : si l'arrondi retombe sur le seuil, on écrit « plus de 50 % » (jamais « absorberaient 50 % »).
 * Si les recettes ne sont pas calculables, la phrase sur les intérêts est omise plutôt qu'inventée.
 */
export function tier2Text(w) {
  const x = w.interestSharePct
  const debut = 'Trajectoire hors de toute expérience historique : '
  const seuil = W.tier2InterestShareRevenuePct
  const byInterest = Array.isArray(w.reasons) ? w.reasons.includes('intérêts') : (x !== null && Number.isFinite(x) && x > seuil)
  if (!byInterest || x === null || !Number.isFinite(x)) return `${debut}en ${w.year}, la dette atteindrait ${fmt(w.debtPct, 0)} % du PIB. ${TIER2_SUITE}`
  if (x >= 100) return `${debut}en ${w.year}, les intérêts dépasseraient la totalité des recettes publiques (${fmt(x, 0)} %). ${TIER2_SUITE}`
  if (x > seuil && Number(fmt(x, 0)) === seuil) return `${debut}en ${w.year}, les intérêts absorberaient plus de ${seuil} % des recettes publiques. ${TIER2_SUITE}`
  return `${debut}en ${w.year}, les intérêts absorberaient ${fmt(x, 0)} % des recettes publiques. ${TIER2_SUITE}`
}

/**
 * Découpe indépendamment les séries du scénario actif (B), de sa bande d'incertitude, et d'un éventuel scénario épinglé (A)
 * à leurs années respectives de palier 2 : `kBeyond` porte la partie à partir de l'année du palier (comprise), `k` n'est
 * conservée que jusqu'à cette année. Les séries de référence (`*Ref`) et les bornes d'infobulle (`*Bas`, `*Haut`) ne changent pas.
 */
export function splitSeriesAtYear(data, tier2Year, tier2YearA = null) {
  const hasB = Number.isFinite(tier2Year)
  const hasA = Number.isFinite(tier2YearA)
  if (!hasB && !hasA) return data
  return data.map((row) => {
    const out = { ...row }
    for (const k of Object.keys(row)) {
      if (k === 'year' || k.endsWith('Ref') || k.endsWith('Bas') || k.endsWith('Haut')) continue
      if (k.endsWith('Pin')) {
        if (hasA) {
          if (row.year >= tier2YearA) out[`${k}Beyond`] = row[k]
          if (row.year > tier2YearA) out[k] = null
        }
        continue
      }
      if (k.endsWith('Band')) {
        if (hasB && row.year > tier2Year) out[k] = null
        continue
      }
      if (hasB) {
        if (row.year >= tier2Year) out[`${k}Beyond`] = row[k]
        if (row.year > tier2Year) out[k] = null
      }
    }
    return out
  })
}

/**
 * Bornes de l'axe vertical qui ignorent la partie au-delà du palier 2 : minimum et maximum du scénario jusqu'à l'année du palier et de la
 * référence entière, plus une marge. `null` sans palier 2 (axe automatique) ou sans valeur finie.
 */
export function visibleDomain(data, key, refKey, tier2Year) {
  if (!Number.isFinite(tier2Year)) return null
  const vals = []
  for (const r of data) {
    if (r.year <= tier2Year && Number.isFinite(r[key])) vals.push(r[key])
    if (Number.isFinite(r[refKey])) vals.push(r[refKey])
  }
  if (vals.length === 0) return null
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const pad = Math.max((hi - lo) * 0.1, 0.5)
  return [Math.floor(lo - pad), Math.ceil(hi + pad)]
}

/**
 * Domaine vertical borné lorsque le scénario actif B, sa borne basse `bas`, ou le scénario épinglé A franchit le palier 2.
 * Protège l'échelle contre l'explosion asymptotique du cas `bas` même quand `central` reste sous 500 %.
 */
export function chartYDomain(data, spec, { tier2Year = null, bandTier2Year = null, tier2YearA = null } = {}) {
  const hasB = Number.isFinite(tier2Year)
  const hasBandClip = Number.isFinite(bandTier2Year)
  const hasA = Number.isFinite(tier2YearA)
  if (!hasB && !hasBandClip && !hasA) return null
  const finiteClipYears = [tier2Year, bandTier2Year].filter(Number.isFinite)
  const bandClipYear = finiteClipYears.length ? Math.min(...finiteClipYears) : Infinity
  const vals = []
  for (const r of data) {
    if (Number.isFinite(r[spec.ref])) vals.push(r[spec.ref])
    if (spec.centralRef && Number.isFinite(r[spec.centralRef])) vals.push(r[spec.centralRef])
    if ((!hasB || r.year <= tier2Year) && Number.isFinite(r[spec.key])) vals.push(r[spec.key])
    if (spec.pin && (!hasA || r.year <= tier2YearA) && Number.isFinite(r[spec.pin])) vals.push(r[spec.pin])
    const band = r[`${spec.key}Band`]
    if (Array.isArray(band) && r.year <= bandClipYear) {
      if (Number.isFinite(band[0])) vals.push(band[0])
      if (Number.isFinite(band[1])) vals.push(band[1])
    }
  }
  if (vals.length === 0) return null
  const lo = Math.min(...vals)
  const hi = Math.max(...vals)
  const pad = Math.max((hi - lo) * 0.1, 0.5)
  return [Math.floor(lo - pad), Math.ceil(hi + pad)]
}
