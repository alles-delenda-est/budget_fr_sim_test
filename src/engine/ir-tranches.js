// Barème de l'IR par tranche (docs/review-day0-parameters.md §9) : données communes au θ de l'IR et à son effet d'offre σ.
//
// Revenu imposable par tranche (non publié par la DGFiP) estimé par inversion du barème : dans la tranche de taux τ_i,
// l'impôt par part vaut τ_i × q − k_i, d'où Z_i = (T_i + k_i × foyers_i × parts_i) / τ_i (T_45 net de l'impôt hors barème et de la CEHR).
// Coin marginal complet : w_i = CSG + CRDS + τ_i × (1 − CSG déductible) (+ CEHR en tranche 45 %).
// Le levier IR du moteur est proportionnel (« +1 % du produit ») : chaque taux est multiplié par 1,01, donc Δτ_i = 0,01 × τ_i.

import { PARAM_BY_ID } from './params.js'

export const IR_TRANCHES = [11, 30, 41, 45]
const SEUILS = ['offre.ir.bareme.seuil1', 'offre.ir.bareme.seuil2', 'offre.ir.bareme.seuil3', 'offre.ir.bareme.seuil4']
const finite = (v) => Number.isFinite(v)
/** Valeur d'un paramètre dans un cas : `value` suit les remplacements, low et high le catalogue (à défaut, la valeur courante). */
const pc = (P, id, c) => (c === 'value' ? P[id] : (PARAM_BY_ID[id]?.[c] ?? P[id]))

/** Constante k_i (€ par part) telle que l'impôt par part dans la tranche i vaut τ_i × q − k_i. */
function constantesBareme(P) {
  const s = SEUILS.map((id) => P[id])
  const k = []
  let impotAuSeuil = 0
  IR_TRANCHES.forEach((t, i) => {
    if (i > 0) impotAuSeuil += (IR_TRANCHES[i - 1] / 100) * (s[i] - s[i - 1])
    k.push((t / 100) * s[i] - impotAuSeuil)
  })
  return k
}

/** Coin marginal complet w_i (fraction) de la tranche de taux t (%), pour un cas de CEHR. */
export function coinMarginal(P, t, c = 'value') {
  const csg = P['comp.tau0.csg'] / 100
  const deductible = csg * P['offre.csg.part_deductible']
  const cehr = t === 45 ? pc(P, 'offre.ir.coin.cehr', c) / 100 : 0
  return csg + P['offre.ir.coin.crds'] / 100 + (t / 100) * (1 - deductible) + cehr
}

/**
 * Tranches estimées : [{ taux, revenu Z_i (Md€), parts (M), impot (Md€), coin w_i }], plus revenu à 0 %, total, assiette B d'une hausse
 * de 1 point (revenu au-delà du premier seuil) et impôt total. Renvoie null si une entrée n'est pas finie ou si un revenu est ≤ 0.
 */
export function irTranches(P, c = 'value') {
  const k = constantesBareme(P)
  const tranches = IR_TRANCHES.map((t, i) => {
    const parts = (P[`offre.ir.tranche.${t}.foyers`] * P[`offre.ir.tranche.${t}.parts`]) / 1e6 // millions de parts
    const impot = P[`offre.ir.tranche.${t}.impot`] - (t === 45 ? P['offre.ir.tranche.45.hors_bareme'] : 0)
    const revenu = (impot + (k[i] * parts) / 1e3) / (t / 100) // Md€ (k en €, parts en millions → k × parts / 1e3 Md€)
    return { taux: t, revenu, parts, impot, coin: coinMarginal(P, t, c) }
  })
  const revenu0 = P['offre.ir.tranche.0.revenu']
  const total = revenu0 + tranches.reduce((a, r) => a + r.revenu, 0)
  const assiettePoint = tranches.reduce((a, r) => a + r.revenu - (P[SEUILS[0]] * r.parts) / 1e3, 0)
  const impot = tranches.reduce((a, r) => a + r.impot, 0)
  const ok = [revenu0, total, assiettePoint, impot].every(finite) && revenu0 >= 0 && assiettePoint > 0 && impot > 0
    && tranches.every((r) => finite(r.revenu) && r.revenu > 0 && finite(r.coin) && r.coin < 1)
  return ok ? { tranches, revenu0, total, assiettePoint, impot } : null
}

/** Facteur (1 − CSG déductible) : le revenu imposable à l'IR est net de la CSG déductible (6,8 points sur 9,2 %). */
export const facteurCsgDeductible = (P) => 1 - (P['comp.tau0.csg'] / 100) * P['offre.csg.part_deductible']

/**
 * Prélèvements d'un euro de salaire brut en plus, hors IR, et part imposable de cet euro (décision de Patrick du 23 déc. 2026 : même base
 * que la CSG, supply.js). Les cotisations salariales sont déduites du salaire net marginal de l'OCDE (comp.coin.part_nette, salaire moyen,
 * tranche offre.csg.tmi_salarie) : 1 − part_nette = cot + (CSG + CRDS) × assiette + TMI × (1 − abattement) × (1 − cot − CSG déductible × assiette).
 * Renvoie null si le résultat n'est pas un partage plausible du salaire (cotisations négatives, abattement hors bornes, net nul) : σ vaut alors 0.
 */
export function baseSalaireBrut(P) {
  const assiette = P['offre.csg.assiette']
  const social = (P['comp.tau0.csg'] / 100 + P['offre.ir.coin.crds'] / 100) * assiette
  const deductible = (P['comp.tau0.csg'] / 100) * P['offre.csg.part_deductible'] * assiette
  const ab = 1 - P['offre.ir.abattement'] / 100
  const tmi = P['offre.csg.tmi_salarie'] / 100
  const cot = (1 - P['comp.coin.part_nette'] - social - tmi * ab * (1 - deductible)) / (1 - tmi * ab)
  const horsIr = cot + social
  const imposable = ab * (1 - cot - deductible)
  const cehr = P['offre.ir.coin.cehr'] / 100
  const netMin = 1 - horsIr - 0.45 * imposable - cehr // tranche la plus taxée
  const ok = [horsIr, imposable, netMin].every(finite) && cot >= 0 && social >= 0 && cehr >= 0 && imposable > 0 && imposable <= 1 && netMin > 0.01
  return ok ? { horsIr, imposable } : null
}

/** Δ ln(salaire net marginal) dans la tranche t (%) pour +1 % du produit de l'IR (chaque taux × 1,01) ; 0 si la base n'est pas valide.
 * CEHR : appliquée à tout le brut (légère surestimation à 45 %, sans effet visible sur σ). */
export function deltaLnNetTranche(P, t) {
  const base = baseSalaireBrut(P)
  if (!base) return 0
  const { horsIr, imposable } = base
  const taux = (t / 100) * imposable
  const net = 1 - horsIr - taux - (t === 45 ? P['offre.ir.coin.cehr'] / 100 : 0)
  return finite(net) && net > 0 ? (0.01 * taux) / net : 0
}

/**
 * Élasticité réelle (offre de travail) de la tranche t : e_L, sans dépasser l'élasticité du revenu imposable de la tranche, ni, à 45 %,
 * la part réelle maximale de Piketty, Saez et Stantcheva (2014).
 */
export function elasticiteReelle(P, t, c = 'value') {
  const bornes = [pc(P, 'offre.e_L', c), pc(P, `offre.ir.tranche.${t}.eti`, c)]
  if (t === 45) bornes.push(pc(P, 'offre.ir.tranche.45.plafond_reel', c))
  return Math.min(...bornes)
}

/**
 * σ de l'IR (% du PIB pour +1 % du produit, négatif) : −100 × part_actifs × Σ_i (Z_i / Z_total) × e_i × Δ ln(net)_i, revenus à 0 % compris
 * dans Z_total. part_actifs (DGFiP Stat n° 53) : pensions et capital sont hors offre de travail.
 */
export const sigmaIr = (P, c = 'value') => sigmaPour(P, (t) => elasticiteReelle(P, t, c))

/** σ de l'IR pour une élasticité réelle par tranche donnée par `eOf(taux)`. */
function sigmaPour(P, eOf) {
  const d = irTranches(P)
  if (!d) return -0
  return -100 * (P['offre.ir.part_actifs'] ?? 1) * d.tranches.reduce((a, r) => a + (r.revenu / d.total) * eOf(r.taux) * deltaLnNetTranche(P, r.taux), 0)
}

/** Σ_i poids_i × e_i × w_i / (1 − w_i) × (1 − CSG déductible), e_i donné par `eOf(taux)` ; 0 si les données sont incohérentes. */
function sommeTheta(P, mode, c, eOf) {
  const d = irTranches(P, c)
  if (!d) return 0
  const f = facteurCsgDeductible(P)
  return d.tranches.reduce((a, r) => {
    const poids = mode === 'proportionnel' ? ((r.taux / 100) * r.revenu) / d.impot : r.revenu / d.assiettePoint
    return a + poids * eOf(r.taux) * (r.coin / (1 - r.coin)) * f
  }, 0)
}

/**
 * θ de l'IR par tranche (dérivation documentée, docs/review-day0-parameters.md §9 ; réaction TOTALE,
 * vraie baisse d'activité comprise). Repère affiché, plus utilisé par le moteur depuis le 24 déc. 2026 : comp.theta.ir ne compte que l'évitement. Une hausse du taux d'IR de Δτ relève le coin du salaire brut de Δτ × (1 − CSG déductible), même facteur que σ :
 *   +1 point sur tous les taux : θ = Σ_i (Z_i / B) × e_i × w_i / (1 − w_i) × (1 − CSG déductible)
 *   hausse proportionnelle (levier du moteur) : θ = Σ_i (τ_i × Z_i / T) × e_i × w_i / (1 − w_i) × (1 − CSG déductible)
 * @param {'point'|'proportionnel'} mode
 * @param {'low'|'value'|'high'} c  cas des élasticités et de la CEHR
 */
export function thetaIrTranches(P, mode = 'point', c = 'value') {
  return sommeTheta(P, mode, c, (t) => pc(P, `offre.ir.tranche.${t}.eti`, c))
}

/**
 * Part réelle de θ pour le levier IR proportionnel, cohérente avec θ (mêmes poids τ_i Z_i / T, mêmes coins w_i / (1 − w_i), même facteur
 * de CSG déductible), avec l'élasticité réelle de chaque tranche (`elasticiteReelle`), à l'échelle du σ retenu :
 *   θ_réel = σ / σ_central × part_actifs × Σ_i (τ_i Z_i / T) × e_i × w_i / (1 − w_i) × (1 − CSG déductible).
 * Aux cas bas et haut, les poids restent ceux du cas central (approximation : 0,397 au lieu de 0,387 au cas bas, 0,086 au lieu de 0,097 au
 * cas haut). Si σ_central est nul (e_L = 0) mais σ imposé par l'option `sigma`, l'élasticité est supposée uniforme.
 * σ en % du PIB par unité de levier (négatif pour une hausse). Vaut 0 si σ ≥ 0, si σ n'est pas fini ou si les données sont incohérentes.
 */
export function thetaReelIr(P, sigma) {
  if (!finite(sigma)) return 0
  const nul = !(sigmaIr(P) < 0)
  const eOf = nul ? () => 1 : (t) => elasticiteReelle(P, t)
  const central = sigmaPour(P, eOf)
  if (!(central < 0)) return 0
  const r = (sigma / central) * (P['offre.ir.part_actifs'] ?? 1) * sommeTheta(P, 'proportionnel', 'value', eOf)
  return finite(r) ? Math.max(0, r) : 0
}
