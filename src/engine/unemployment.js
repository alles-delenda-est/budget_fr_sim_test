// Chômage (E12, décisions de Patrick des 21 et 22 décembre 2026) :
//   u(t) = u*(t) + c(t) + Σ_j Δu*_j(t) − κ × 100 × yD(t)
// u*(t) : taux structurel de référence (linéaire de 2025 à 2040, constant ensuite) ;
// c(t)  : écart transitoire au taux structurel (prévision Banque de France 2026–2029, refermé ensuite) ;
// Δu*_j : effet durable de chaque mesure sur le taux structurel (coin fiscal, assurance chômage, âge légal) ;
// κ     : loi d'Okun, sur l'écart de DEMANDE seulement (les effets d'offre passent par Δu*).
import { LEVER_BY_ID } from './levers.js'
import { PARAM_BY_ID } from './params.js'
import { supplyPhase, partReelle } from './supply.js'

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
  // CSG : une part est déductible de l'IR ; le coin fiscal ne bouge que du montant net (même base que σ, supply.js)
  csg: { part: 'offre.csg.part_actifs', netParams: ['offre.csg.part_deductible', 'offre.csg.tmi_salarie'],
    net: (P) => 1 - P['offre.csg.part_deductible'] * P['offre.csg.tmi_salarie'] / 100, libelle: 'CSG : coin fiscal et chômage structurel' },
  ir: { part: 'offre.ir.part_actifs', libelle: 'Impôt sur le revenu : coin fiscal et chômage structurel' },
  tva_normal: { part: 'emploi.coin.part_travail.tva', libelle: 'TVA (taux normal) : coin fiscal et chômage structurel' },
  tva_tous_taux: { part: 'emploi.coin.part_travail.tva', libelle: 'TVA (tous taux) : coin fiscal et chômage structurel' },
}

/** Registre des effets sur le chômage structurel : levier => canal et paramètres lus. */
export const UNEMPLOYMENT_EFFECTS = [
  ...Object.entries(WEDGE_LEVERS).map(([lever, w]) => ({ lever, libelle: w.libelle, canal: 'coin',
    params: ['emploi.u.coin', 'emploi.remuneration_salaries.2025', 'emploi.u.lag.coin', ...(w.part ? [w.part] : []), ...(w.netParams ?? []),
      'emploi.productivite_retour', 'base.unedic.allocations', 'comp.offset.prestations'] })),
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
    const rend = LEVER_BY_ID[effect.lever].rendement(P) * (WEDGE_LEVERS[effect.lever].net?.(P) ?? 1)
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
    lines.push({ id: inst.id, libelle: effect.libelle, canal: effect.canal, cas })
  }
  return lines
}

/**
 * Effet budgétaire des emplois créés ou détruits par un impôt sur le travail (demande de Patrick du 23 déc. 2026), tiré des lignes Δu* :
 *   yS(t)    = −Δu*(t) / 100 / (1 − u) × productivité relative : production, passée au solde par ε_offre (E7) ;
 *   alloc(t) = −Δu*(t) / u × allocations chômage / PIB × (1 − décalage prestations) : allocations nettes économisées.
 * u : chômage observé (base.chomage, 2026) ; avec le taux de 2025 (7,7 %), l'économie d'allocations serait 6 % plus forte : choix prudent. S'ajoute à σ : e_L mesure les heures et la participation, pas le chômage.
 * Assurance chômage : σ est déjà calculé depuis Δu* et l'économie d'allocations est la mesure elle-même. Âge légal : l'emploi est
 * dans σ, les allocations dans comp.offset.age_legal. Ces deux leviers n'ont donc pas de ligne ici.
 * Un σ explicite (options.sigma) remplace tout l'effet du levier sur le PIB : pas de ligne non plus.
 */
export function wedgeEmploymentLines(uLines, P, ysCase, explicit) {
  const u = P['base.chomage'] / 100
  const parPoint = P['emploi.productivite_retour'] / 100 / (1 - u)
  const allocParPoint = P['base.unedic.allocations'] / P['base.pib.2025'] / P['base.chomage'] * (1 - P['comp.offset.prestations'])
  if (!finite(parPoint) || !finite(allocParPoint)) return []
  return uLines.filter((l) => l.canal === 'coin' && typeof (explicit?.[l.id] ?? undefined) !== 'object').map((l) => ({
    id: `${l.id}:emploi`, leverId: l.id, libelle: `${LEVER_BY_ID[l.id].titre} : emplois liés au coût du travail (production et allocations chômage)`,
    origine: 'emploi', statut: 'estimé (analyse interne)', nomCourt: `${LEVER_BY_ID[l.id].titre} : effet sur l'emploi`,
    yS: l.cas[ysCase].map((du) => (du === 0 ? 0 : -du * parPoint)),
    alloc: l.cas[ysCase].map((du) => (du === 0 ? 0 : -du * allocParPoint)),
  })).filter((l) => l.yS.some((v) => v !== 0) || l.alloc.some((v) => v !== 0))
}

/**
 * θ des cotisations patronales (comp.theta.cotis) mesure le rendement perdu « via l'emploi et les salaires » : la part due aux emplois
 * de `wedgeEmploymentLines` est déjà comptée par E7, on la retire de θ (même règle que θ_réel pour σ, supply.js). Les θ de la CSG et
 * de l'IR sont des élasticités du revenu déclaré des personnes en emploi : rien à retirer.
 */
export function thetaNetOfEmployment(inst, line, P) {
  if (inst.id !== 'cotis_patronales' || !line) return inst.theta
  const rend = LEVER_BY_ID[inst.id].rendement(P)
  return inst.theta.map((th, t) => {
    const size = inst.sizeByYear[t]
    return size ? Math.max(0, th - partReelle(inst.id, (100 * line.yS[t]) / size, rend, P)) : th
  })
}

/** Vrai si le levier est un impôt sur le travail, dont les emplois entrent dans le PIB et le solde. */
export const hasWedgeChannel = (leverId) => Object.hasOwn(WEDGE_LEVERS, leverId)

/** Effet sur le PIB (% par unité de levier, à plein effet) des emplois d'un impôt sur le travail : { low, value, high } ou null (affichage). */
export function wedgeEmploymentPerUnit(leverId, P) {
  if (!hasWedgeChannel(leverId)) return null
  const tau = Math.ceil(P['emploi.u.lag.coin']) + 1
  const inst = { id: leverId, source: 'levier', x: 1, start: 0, sizeByYear: Array(tau + 1).fill(1) }
  const lines = unemploymentLines([inst], P, tau)
  const at = (ysCase) => 100 * (wedgeEmploymentLines(lines, P, ysCase)[0]?.yS[tau] ?? 0)
  // même convention que σ : low / high = petite / grande ampleur
  return { low: at('haut'), value: at('central'), high: at('bas') }
}
