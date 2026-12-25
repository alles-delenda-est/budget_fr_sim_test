// Chargeur vendu et interpolation piecewise-linéaire de `microsim-snapshot.json` (policyengine-fr).
// Données statiques uniquement (aucun appel réseau au runtime ou au build, compatible CSP `connect-src 'self'`).

import snapshotData from './data/microsim-snapshot.json' with { type: 'json' }
import sourceMeta from './data/microsim-snapshot.source.json' with { type: 'json' }

function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.freeze(obj)
    for (const v of Object.values(obj)) deepFreeze(v)
  }
  return obj
}

export const MICROSIM_SNAPSHOT = deepFreeze(snapshotData)
export const MICROSIM_SOURCE = deepFreeze(sourceMeta)

export const MICROSIM_COVERED_LEVERS = Object.freeze([
  'ir',
  'csg',
  'tva_normal',
  'tva_tous_taux',
  'indexation_pensions',
  'travail_assurance_chomage',
])

const BANDS = ['low', 'central', 'high']
const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

function bandLerp(b0, b1, t) {
  const out = {}
  for (const k of BANDS) out[k] = lerp(b0?.[k] ?? 0, b1?.[k] ?? 0, t)
  return out
}

function zeroDistRows(templateRows) {
  return (templateRows ?? []).map((r) => ({
    id: r.id,
    eur_yr: 0,
    eur_mo: 0,
    pct_ndv: 0,
    households: r.households ?? 0,
    total_meur: 0,
  }))
}

function interpDistRows(rows0, rows1, t) {
  return (rows0 ?? []).map((r0, i) => {
    const r1 = rows1?.[i] ?? r0
    return {
      id: r0.id,
      eur_yr: lerp(r0.eur_yr ?? 0, r1.eur_yr ?? 0, t),
      eur_mo: lerp(r0.eur_mo ?? 0, r1.eur_mo ?? 0, t),
      pct_ndv: lerp(r0.pct_ndv ?? 0, r1.pct_ndv ?? 0, t),
      households: r1.households ?? r0.households ?? 0,
      total_meur: lerp(r0.total_meur ?? 0, r1.total_meur ?? 0, t),
    }
  })
}

function buildSortedKnots(leverId, snapshot = MICROSIM_SNAPSHOT) {
  const entry = snapshot?.levers?.[leverId]
  if (!entry || !Array.isArray(entry.knots) || entry.knots.length === 0) return null
  const sorted = [...entry.knots].sort((a, b) => a.param - b.param)
  if (sorted.some((k) => Math.abs(k.param) < 1e-9)) return sorted

  // Interpole les ratios sans dimension (m_effective, θ) à x = 0 entre les nœuds encadrants pour éviter tout saut ou pente artificielle près de 0.
  let nearest = sorted[0]
  let lastNeg = null
  let firstPos = null
  for (const k of sorted) {
    if (Math.abs(k.param) < Math.abs(nearest.param)) nearest = k
    if (k.param < 0) lastNeg = k
    else if (k.param > 0 && !firstPos) firstPos = k
  }
  const ratioAtZero = (field) => (
    lastNeg && firstPos
      ? bandLerp(lastNeg[field], firstPos[field], -lastNeg.param / (firstPos.param - lastNeg.param))
      : { ...nearest[field] }
  )
  const thReal0 = ratioAtZero('theta_real_micro')
  const thEti0 = ratioAtZero('theta_eti_micro')
  const thEmig0 = ratioAtZero('theta_emigration')
  const thTotal0 = ratioAtZero('theta_total_with_emigration')
  for (const b of BANDS) {
    thReal0[b] = clamp(thReal0[b], 0, 0.92)
    thEti0[b] = clamp(Math.max(thReal0[b], thEti0[b]), 0, 0.95)
    thEmig0[b] = clamp(thEmig0[b], 0, 0.95)
    thTotal0[b] = clamp(Math.max(thEti0[b], thTotal0[b]), 0, 0.95)
  }
  const zeroBand = { low: 0, central: 0, high: 0 }
  const zeroKnot = {
    param: 0,
    lever_family: entry.lever_family,
    r_stat_meur: 0,
    m_effective: ratioAtZero('m_effective'),
    theta_real_micro: thReal0,
    theta_eti_micro: thEti0,
    theta_emigration: thEmig0,
    theta_total_with_emigration: thTotal0,
    r_beh_meur: { ...zeroBand },
    emigration_exits_foyers: { ...zeroBand },
    deciles: zeroDistRows(nearest.deciles),
    pareto_tail: zeroDistRows(nearest.pareto_tail),
    inequality_delta: { gini_delta: 0, poverty_pp_delta: 0, d9_d1_delta: 0 },
  }
  return [...sorted, zeroKnot].sort((a, b) => a.param - b.param)
}

/**
 * Interpole l'évaluation microsimulée (recettes, θ, m_eff, déciles D1–D10 et Pareto) d'un levier couvert au réglage `x`.
 * En dehors de l'enveloppe des nœuds, borne les ratios sans dimensions (m, θ) aux extrêmes et met linéairement les flux en €.
 */
export function interpolateLeverKnot(leverId, x, snapshot = MICROSIM_SNAPSHOT) {
  const knots = buildSortedKnots(leverId, snapshot)
  if (!knots?.length || !Number.isFinite(x)) return null

  if (Math.abs(x) < 1e-9) {
    const k0 = knots.find((k) => Math.abs(k.param) < 1e-9) ?? knots[0]
    return k0 ? { ...k0 } : null
  }

  let k0, k1, t
  if (x <= knots[0].param) {
    const pivot = Math.abs(knots[0].param) <= 1e-9 && knots.length >= 2 ? knots[1] : knots[0]
    k0 = pivot
    k1 = pivot
    t = 0
  } else if (x >= knots[knots.length - 1].param) {
    const lastIdx = knots.length - 1
    const pivot = Math.abs(knots[lastIdx].param) <= 1e-9 && knots.length >= 2
      ? knots[lastIdx - 1]
      : knots[lastIdx]
    k0 = pivot
    k1 = pivot
    t = 0
  } else {
    const idx = knots.findIndex((k) => k.param >= x)
    const iHi = idx <= 0 ? 1 : idx
    k0 = knots[iHi - 1]
    k1 = knots[iHi]
    const span = k1.param - k0.param
    t = span > 0 ? clamp((x - k0.param) / span, 0, 1) : 0
  }

  // Facteur d'extrapolation doux pour les flux monétaires lorsque x dépasse la borne des nœuds
  const boundScale = k0 === k1 && Math.abs(k0.param) > 1e-9 ? x / k0.param : 1
  const rStat = lerp(k0.r_stat_meur, k1.r_stat_meur, t) * boundScale
  const dec0 = interpDistRows(k0.deciles, k1.deciles, t)
  const tail0 = interpDistRows(k0.pareto_tail, k1.pareto_tail, t)
  const scaleDist = (rows) => (boundScale === 1
    ? rows
    : rows.map((r) => ({
        ...r,
        eur_yr: r.eur_yr * boundScale,
        eur_mo: r.eur_mo * boundScale,
        pct_ndv: r.pct_ndv * boundScale,
        total_meur: r.total_meur * boundScale,
      })))

  const ineq0 = k0.inequality_delta ?? { gini_delta: 0, poverty_pp_delta: 0, d9_d1_delta: 0 }
  const ineq1 = k1.inequality_delta ?? ineq0
  const thReal = bandLerp(k0.theta_real_micro, k1.theta_real_micro, t)
  const thEti = bandLerp(k0.theta_eti_micro, k1.theta_eti_micro, t)
  const thEmig = bandLerp(k0.theta_emigration, k1.theta_emigration, t)
  const thTotal = bandLerp(k0.theta_total_with_emigration, k1.theta_total_with_emigration, t)

  for (const b of BANDS) {
    thReal[b] = clamp(thReal[b], 0, 0.92)
    thEti[b] = clamp(Math.max(thReal[b], thEti[b]), 0, 0.95)
    if (boundScale < 0) {
      thEmig[b] = 0
      thTotal[b] = thEti[b]
    } else {
      thEmig[b] = clamp(thEmig[b], 0, 0.95)
      thTotal[b] = clamp(Math.max(thEti[b], thTotal[b]), 0, 0.95)
    }
  }

  return {
    param: x,
    lever_family: k0.lever_family,
    r_stat_meur: rStat,
    m_effective: bandLerp(k0.m_effective, k1.m_effective, t),
    theta_real_micro: thReal,
    theta_eti_micro: thEti,
    theta_emigration: thEmig,
    theta_total_with_emigration: thTotal,
    r_beh_meur: Object.fromEntries(BANDS.map((b) => [
      b,
      boundScale < 0 ? rStat * (1 - thTotal[b]) : lerp(k0.r_beh_meur[b], k1.r_beh_meur[b], t) * boundScale,
    ])),
    emigration_exits_foyers: Object.fromEntries(BANDS.map((b) => [b, lerp(k0.emigration_exits_foyers[b], k1.emigration_exits_foyers[b], t) * Math.max(0, boundScale)])),
    deciles: scaleDist(dec0),
    pareto_tail: scaleDist(tail0),
    inequality_delta: {
      gini_delta: lerp(ineq0.gini_delta, ineq1.gini_delta, t) * boundScale,
      poverty_pp_delta: lerp(ineq0.poverty_pp_delta, ineq1.poverty_pp_delta, t) * boundScale,
      d9_d1_delta: lerp(ineq0.d9_d1_delta, ineq1.d9_d1_delta, t) * boundScale,
    },
    extrapolated: boundScale !== 1,
  }
}

/**
 * Paramètres comportementaux microsimulés (m_effective, θ_réel, θ_ETI, θ_émig, θ_total) pour le couplage macro opt-in.
 * En mode `micro` ou `micro_emigration`, renvoie les scalaires alignés sur `ysCase` (`bas` : le moins favorable aux finances publiques).
 */
export function microBehavioralForLever(leverId, x, { mode = 'off', ysCase = 'central', snapshot = MICROSIM_SNAPSHOT } = {}) {
  if (mode === 'off' || !MICROSIM_COVERED_LEVERS.includes(leverId) || !Number.isFinite(x) || x === 0) return null
  const interp = interpolateLeverKnot(leverId, x, snapshot)
  if (!interp) return null

  // « bas » = cas le moins favorable aux finances publiques, « haut » = le plus favorable. Pour une mesure qui améliore les
  // comptes (hausse d'impôt, économie), une forte réaction et une forte perte de demande sont défavorables ; pour une mesure
  // qui les dégrade (baisse d'impôt, dépense), elles sont favorables, car davantage d'argent revient.
  const amelioreComptes = interp.r_stat_meur > 0
  const band = ysCase === 'central' ? 'central' : (ysCase === 'bas') === amelioreComptes ? 'high' : 'low'

  const thetaReal = clamp(interp.theta_real_micro[band], 0, 0.92)
  const thetaEti = clamp(Math.max(thetaReal, interp.theta_eti_micro[band]), 0, 0.95)
  const thetaEmig = mode === 'micro_emigration' ? clamp(interp.theta_emigration[band], 0, 0.95) : 0
  const thetaTotal = mode === 'micro_emigration'
    ? clamp(Math.max(thetaEti, interp.theta_total_with_emigration[band]), 0, 0.95)
    : thetaEti

  return {
    mEffective: clamp(interp.m_effective[band], 0.05, 0.95),
    thetaReal,
    thetaEti,
    thetaEmig,
    thetaTotal,
  }
}
