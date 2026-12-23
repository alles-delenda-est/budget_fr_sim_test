// Chômage (E12, décisions de Patrick des 21 et 22 décembre 2026) :
//   u(t) = u*(t) + c(t) + Σ_j Δu*_j(t) − κ × 100 × yD(t)
// u*(t) : taux structurel de référence (linéaire de 2025 à 2040, constant ensuite) ;
// c(t)  : écart transitoire au taux structurel (prévision Banque de France 2026–2029, refermé ensuite) ;
// Δu*_j : effet durable de chaque mesure sur le taux structurel (coin fiscal, assurance chômage, âge légal) ;
// κ     : loi d'Okun, sur l'écart de DEMANDE seulement (les effets d'offre passent par Δu*).
import { LEVER_BY_ID } from './levers.js'
import { PARAM_BY_ID } from './params.js'
import { supplyPhase } from './supply.js'

const finite = (v) => Number.isFinite(v)
const U_STAR_FROM = 2025
const U_STAR_TO = 2040
const FORECAST_LAST = 2029

/** Taux de chômage structurel de référence u*(année), en points : linéaire entre 2025 et 2040, constant au-delà. */
export function structuralRate(P, year) {
  const a = P['emploi.u_star.2025']
  const b = P['emploi.u_star.2040']
  const w = Math.min(1, Math.max(0, (year - U_STAR_FROM) / (U_STAR_TO - U_STAR_FROM)))
  return a + (b - a) * w
}

/** Chômage prévu (points) pour 2026–2029 : 2026 observé (base.chomage), 2027 et 2029 prévus, 2028 interpolé. */
function forecastRate(P, year) {
  if (year <= 2026) return P['base.chomage']
  if (year === 2027) return P['emploi.prev.2027']
  if (year === 2028) return (P['emploi.prev.2027'] + P['emploi.prev.2029']) / 2
  return P['emploi.prev.2029']
}

/**
 * Écart transitoire au taux structurel c(année), en points : prévision − u* jusqu'en 2029, puis fermeture linéaire
 * jusqu'à `emploi.ecart.annee_fermeture`, une part `emploi.ecart.persistance` de l'écart de 2029 restant durable.
 */
export function transitoryGap(P, year) {
  if (year <= FORECAST_LAST) return forecastRate(P, year) - structuralRate(P, year)
  const c0 = forecastRate(P, FORECAST_LAST) - structuralRate(P, FORECAST_LAST)
  const persist = Math.min(1, Math.max(0, P['emploi.ecart.persistance']))
  const end = P['emploi.ecart.annee_fermeture']
  const open = end > FORECAST_LAST ? Math.min(1, Math.max(0, (end - year) / (end - FORECAST_LAST))) : 0
  return c0 * (persist + (1 - persist) * open)
}

/** Profil de l'effet d'attente de l'âge légal : montée linéaire de 0 à 1 en `pic` années, puis retour linéaire à 0 à `fin`. */
export function ageProfile(tau, pic, fin) {
  if (!finite(tau) || !finite(pic) || !finite(fin) || tau < 0 || tau >= fin) return 0
  if (tau < pic) return tau / pic
  return Math.min(1, (fin - tau) / (fin - pic))
}

// Leviers fiscaux sur le travail : part du rendement qui pèse sur le coin fiscal (1 = entièrement).
const WEDGE_LEVERS = {
  cotis_patronales: { part: null, libelle: 'Cotisations patronales : coin fiscal et chômage structurel' },
  csg: { part: 'offre.csg.part_actifs', libelle: 'CSG : coin fiscal et chômage structurel' },
  ir: { part: 'offre.ir.part_actifs', libelle: 'Impôt sur le revenu : coin fiscal et chômage structurel' },
  tva_normal: { part: 'emploi.coin.part_travail.tva', libelle: 'TVA (taux normal) : coin fiscal et chômage structurel' },
  tva_tous_taux: { part: 'emploi.coin.part_travail.tva', libelle: 'TVA (tous taux) : coin fiscal et chômage structurel' },
}

/** Registre des effets sur le chômage structurel : levier => canal et paramètres lus. */
export const UNEMPLOYMENT_EFFECTS = [
  ...Object.entries(WEDGE_LEVERS).map(([lever, w]) => ({ lever, libelle: w.libelle, canal: 'coin',
    params: ['emploi.u.coin', 'emploi.remuneration_salaries.2025', 'emploi.u.lag.coin', ...(w.part ? [w.part] : [])] })),
  { lever: 'travail_assurance_chomage', libelle: 'Assurance chômage : retour à l\'emploi et chômage structurel', canal: 'assurance_chomage',
    params: ['emploi.u.assurance_chomage', 'offre.lag.assurance_chomage', 'offre.t0.assurance_chomage'] },
  { lever: 'age_legal', libelle: 'Âge légal : attente des seniors sur le marché du travail (temporaire)', canal: 'age_legal',
    params: ['emploi.u.age_legal', 'emploi.u.age_legal.pic', 'emploi.u.age_legal.fin'] },
]
const EFFECT_BY_LEVER = Object.fromEntries(UNEMPLOYMENT_EFFECTS.map((e) => [e.lever, e]))

/**
 * Δu*(t) d'un levier pour un jeu de paramètres (k = 0 bas, 1 central, 2 haut des paramètres eux-mêmes), en points.
 * Positif = plus de chômage.
 */
function leverDeltaU(effect, inst, P, ranges, k, t) {
  const tau = t - inst.start
  const size = inst.sizeByYear[t]
  if (!finite(size) || size === 0) return 0
  const pick = (id) => ranges[id][k]
  if (effect.canal === 'coin') {
    const lever = LEVER_BY_ID[effect.lever]
    const rend = lever.rendement(P)
    const part = WEDGE_LEVERS[effect.lever].part ? pick(WEDGE_LEVERS[effect.lever].part) : 1
    const d1 = P['emploi.remuneration_salaries.2025']
    if (!finite(rend) || !(d1 > 0)) return 0
    const dWedge = (rend * size * part / d1) * 100 // points de coin fiscal (part du coût du travail)
    return pick('emploi.u.coin') * dWedge * supplyPhase(tau, P['emploi.u.lag.coin'], 0)
  }
  if (effect.canal === 'assurance_chomage') {
    return pick('emploi.u.assurance_chomage') * size * supplyPhase(tau, P['offre.lag.assurance_chomage'], P['offre.t0.assurance_chomage'])
  }
  if (effect.canal === 'age_legal') {
    return pick('emploi.u.age_legal') * size * ageProfile(tau, P['emploi.u.age_legal.pic'], P['emploi.u.age_legal.fin'])
  }
  return 0
}

/**
 * Lignes Δu*(t) par levier actif, avec cas bas / central / haut ordonnés comme l'offre (haut = moins de chômage).
 * @param {Array} instruments  instruments du cœur (leversToInstruments)
 * @param {object} P           paramètres résolus
 * Fourchettes : la valeur centrale suit les remplacements éventuels, bas et haut le catalogue (même règle que supply.js).
 */
export function unemploymentLines(instruments, P, nYears) {
  const lines = []
  for (const inst of instruments) {
    if (inst.source !== 'levier' || !finite(inst.x) || inst.x === 0) continue
    const effect = EFFECT_BY_LEVER[inst.id]
    if (!effect) continue
    const ranges = Object.fromEntries(effect.params.map((id) => [id, [PARAM_BY_ID[id].low ?? P[id], P[id], PARAM_BY_ID[id].high ?? P[id]]]))
    const cas = { bas: [], central: [], haut: [] }
    for (let t = 0; t <= nYears; t++) {
      const v = [0, 1, 2].map((k) => leverDeltaU(effect, inst, P, ranges, k, t)).map((x) => (finite(x) ? x : 0))
      cas.bas.push(Math.max(...v)); cas.central.push(v[1]); cas.haut.push(Math.min(...v))
    }
    if (['bas', 'central', 'haut'].every((c) => cas[c].every((v) => v === 0))) continue
    lines.push({ id: inst.id, libelle: effect.libelle, cas })
  }
  return lines
}
