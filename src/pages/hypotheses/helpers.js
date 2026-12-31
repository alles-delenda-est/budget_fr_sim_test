// Fonctions pures de la page « Hypothèses & Paramètres » (moteur v2) :
// comptes 2025, COFOG, équations E1–E12, catalogue des leviers et effets d'offre σ,
// regroupement complet des paramètres PARAMS, formatage sans NaN et questions aux relecteurs.

import { PARAMS, PARAM_BY_ID, resolveParams, macroGrowthSourceLabel } from '../../engine/params.js'
import { LEVERS, staticYield } from '../../engine/levers.js'

export { macroGrowthSourceLabel }
import { SUPPLY_BY_LEVER, sigmaFiscal, sigmaFiscalCase } from '../../engine/supply.js'
import { wedgeEmploymentPerUnit } from '../../engine/unemployment.js'
import { IR_TRANCHES, irTranches, thetaIrTranches, thetaReelIr, facteurCsgDeductible, elasticiteReelle } from '../../engine/ir-tranches.js'
import { deriveBAutres, deriveMPrestations } from '../../engine/internal-derivations.js'
import { lvtComponents } from '../../engine/lvt-module.js'
import { LVT_PROVENANCE } from '../../engine/lvt-snapshot.js'
import { MICROSIM_SNAPSHOT } from '../../engine/microsim-snapshot.js'
import { START_YEAR, HORIZONS, projectScenario, crisisYears } from '../../engine/project.js'
import { fmt, isFlagged, paramRange, yearlyNote, BLOCK_LABELS } from '../budget/helpers.js'
import { crisisPhrase } from '../budget/warnings.js'

const APU_BLOCK_SPECS = [
  { id: 'centrales', label: 'Administrations centrales (État et ODAC)' },
  { id: 'locales', label: 'Collectivités locales (APUL)' },
  { id: 'secu', label: 'Sécurité sociale (ASSO)' },
  { id: 'apu', label: 'Total APU consolidé', isTotal: true },
]

/** Tableau des comptes 2025 des administrations publiques (Insee), dérivé de PARAMS. */
export function buildApu2025Accounts(P) {
  const rows = APU_BLOCK_SPECS.map((b) => ({
    ...b,
    depenses: P[`base.depenses.${b.id}`],
    interets: P[`base.interets.${b.id}`],
    solde: P[`base.solde.${b.id}`],
    recettes: P[`base.recettes.${b.id}`],
    soldeRatio: (P[`base.solde.${b.id}`] / P['base.pib.2025']) * 100,
  }))
  const nonConsolDepenses = P['base.depenses.centrales'] + P['base.depenses.locales'] + P['base.depenses.secu']
  const interBlockTransfers = nonConsolDepenses - P['base.depenses.apu']
  return { rows, nonConsolDepenses, interBlockTransfers }
}

const COFOG_LABELS = {
  protection_sociale: 'Protection sociale',
  sante: 'Santé',
  services_generaux: 'Services généraux (dont charge de la dette)',
  affaires_economiques: 'Affaires économiques',
  enseignement: 'Enseignement',
  defense: 'Défense',
  ordre_securite: 'Ordre et sécurité publics',
  culture: 'Loisirs, culture, culte',
  logement: 'Logement et équipements collectifs',
  environnement: 'Protection de l\'environnement',
}

/** Dépenses par fonction COFOG 2025 (Insee), triées par montant décroissant. */
export function buildCofogRows(P) {
  return PARAMS
    .filter((q) => q.id.startsWith('base.cofog.'))
    .map((q) => {
      const slug = q.id.replace('base.cofog.', '')
      return { id: q.id, label: COFOG_LABELS[slug] ?? slug, value: P[q.id], unit: q.unit, status: q.status }
    })
    .sort((a, b) => b.value - a.value)
}

/** Équations E1–E12 du moteur v2 (source : docs/model-note.md §2), valeurs numériques lues dans P. */
export function buildEquations(P) {
  const betaLo = PARAM_BY_ID['dette.beta'].low
  const betaHi = PARAM_BY_ID['dette.beta'].high
  return [
    { id: 'E1', titre: 'PIB de référence', formule: 'Yb(t) = Yb(t−1) × (1 + g(t) + π(t))', detail: `Croissance réelle g = ${macroGrowthSourceLabel()} pour 2026–2027, puis croissance potentielle ; inflation π exogène.` },
    { id: 'E2', titre: 'Leviers en part de PIB', formule: 'a(j,t) = signe × rendement(j) × x(j) × rampe(j,t) / Y(2025)', detail: 'Chaque mesure reste indexée sur le PIB de référence ; a > 0 améliore le solde.' },
    { id: 'E3', titre: 'Réaction comportementale (θ non réel)', formule: 'effet ex post = (1 − θ_non_réel(t)) × a(j,t) ; θ_non_réel = max(0, θ − θ_réel × phase(t)) ; pour l\'IR : 1 − (1 − θ) × (1 − θ_réel × (1 − phase(t)))', detail: `θ symétrique en paramètres (sauf l'IS et le prélèvement forfaitaire, voir ci-dessous) et évalué au taux après réforme (sauf l'IR, dont la part est fixe). Quand σ ≠ 0, la part réelle (déjà comptée par E5 + E7) est retirée pour éviter tout double compte, sauf pour la TVA et l'IS, dont le θ mesure une fuite non réelle (TVA : écart de conformité, fraude et achats transfrontaliers ; IS : bénéfices déplacés à l'étranger) : il ne contient pas la part réelle et n'en est donc pas diminué. IR : θ = ${fmt(P['comp.theta.ir'] * 100, 0)} % est l'évitement seul, même part pour une hausse et une baisse ; la vraie baisse du travail s'y ajoute tant qu'elle n'est pas passée dans le PIB. IS : une baisse de taux ne rapatrie qu'une part comp.is.asym_baisse = ${fmt(P['comp.is.asym_baisse'] * 100, 0)} % des bénéfices qu'une hausse équivalente ferait partir (actifs incorporels peu mobiles au retour). Prélèvement forfaitaire : même règle, comp.pfu.asym_baisse = ${fmt(P['comp.pfu.asym_baisse'] * 100, 0)} %. Dépenses : θ = 0, sauf effets de report sociaux sur l'âge légal (comp.offset.age_legal = ${fmt(P['comp.offset.age_legal'] * 100, 0)} %, DREES/DARES) et décalage sur prestations — indexation des pensions, assurance chômage, NDC (comp.offset.prestations = ${fmt(P['comp.offset.prestations'] * 100, 0)} % par défaut, IPP n° 129). En mode microsimulé, ce décalage et l'écart de conformité TVA sont composés avec le θ de policyengine-fr : θ = 1 − (1 − θ_micro)(1 − o).` },
    { id: 'E4', titre: 'Demande en niveau qui s\'estompe', formule: 'yD(t) = − Σ_j m_j × Σ_{k ≤ t} Δa(j,k) × λ^(t−k)', detail: `Un choc permanent de 1 % du PIB réduit le PIB de m % la première année, puis l'écart se referme au rythme λ = ${fmt(P['dem.lambda'], 1)}.` },
    { id: 'E5', titre: 'Effets d\'offre explicites (σ)', formule: 'yS_j(t) = σ_j × taille_j(t) × clamp((τ − t0_j) / (L_j − t0_j), 0, 1)', detail: 'Effet durable sur le niveau du PIB, ligne distincte par mesure (cas bas / central / haut). σ calculé pour les impôts sur le travail (via e_L) et l\'assurance chômage (même retour à l\'emploi que l\'effet sur le chômage, E12), décidé sur revue de preuves pour l\'IS, l\'âge légal et l\'enseignement.' },
    { id: 'E6', titre: 'PIB effectif', formule: 'Y(t) = Yb(t) × (1 + yD(t) + yS(t))', detail: 'Combinaison de la trajectoire tendancielle, de l\'écart de demande et des effets d\'offre.' },
    { id: 'E7', titre: 'Passage au solde (D13)', formule: 'Δsolde_PIB(t) = ε × yD(t) + ε_offre × yS(t) + allocations chômage économisées (E12)', detail: `La demande passe par les stabilisateurs cycliques (ε = ${fmt(P['fisc.eps'], 1)}) ; l'offre passe par le taux de prélèvements obligatoires (ε_offre = ${fmt(P['fisc.eps_offre'] * 100, 1)} %), sans dépense cyclique induite.` },
    { id: 'E8', titre: 'Solde primaire par bloc', formule: 'sp(t) = spb(t) + Σ_j (1 − θ_j) a(j,t) + ε yD(t) + ε_offre yS(t) + allocations économisées (E12) − pensions et prestations indexées', detail: `Une hausse de TVA relève l'année suivante les pensions et prestations indexées sur les prix : comp.offset.tva_indexation = ${fmt(P['comp.offset.tva_indexation'] * 100, 0)} % du rendement, versés par la sécurité sociale (sauf si l'inflation endogène est activée, qui calcule cet effet pour les pensions). Solde de référence spb(t) : jusqu'en 2028, celui qui donne les déficits prévus par la Commission européenne, mesures du projet de budget 2027 comprises (${fmt(-P['cmp.ce.solde.2026'], 1)}, ${fmt(-P['cmp.ce.solde.2027'], 1)} et ${fmt(-P['cmp.ce.solde.2028'], 1)} % du PIB, ref.spb) ; ensuite, spb(t) = spb(2028) − (d(t) − d(2028)). Dérive de référence d(t) = dA(t) (vieillissement COR retraites + santé Commission 2024, bloc ASSO) + dB(t) (autres dépenses : ${fmt(P['ref.derive.b_autres'], 2)} pt/an, estimation interne Eurostat 1995–2024) + dC(t) (taxes existantes sur les carburants et le gaz, ${fmt(P['ref.accises_fossiles'], 0)} Md€ en 2025, qui baissent avec la consommation d'énergies fossiles ; État et collectivités) − dD(t) (recettes en plus parce que le barème de l'impôt sur le revenu et la plupart des seuils suivent les prix et non les salaires : ${fmt(P['ref.derive.recettes'], 2)} pt/an, surtout pour l'État et la sécurité sociale).` },
    { id: 'E9', titre: 'Taux à l\'émission, prime de risque et restructuration', formule: `i_new(t) = clamp(i* + β × max(0, dette/PIB(t−1) − ${fmt(P['dette.seuil_prime'], 0)} %), 0 %, ${fmt(P['dette.taux_max'], 0)} %)`, detail: `Taux de base i* = ${fmt(P['dette.taux_base'], 1)} % avant la prime (dette.taux_base, fourchette ${fmt(PARAM_BY_ID['dette.taux_base'].low, 2)}–${fmt(PARAM_BY_ID['dette.taux_base'].high, 1)} %). β = ${fmt(P['dette.beta'], 0)} pb/pt (fourchette ${fmt(betaLo, 0)}–${fmt(betaHi, 0)}), ou ${fmt(P['dette.beta_credible'], 0)} pour une réforme crédible (dette moyenne abaissée d'au moins ${fmt(P['dette.credit.baisse_min'], 0)} points d'ici ${HORIZONS.trenteAns.endYear}, dette qui n'augmente pas et reste sous ${fmt(P['dette.credit.dette_max'], 0)} %). Option panique : ${fmt(P['dette.panique.beta'], 0)} pb/pt au-delà de ${fmt(P['dette.panique.seuil'], 0)} % (${fmt(P['dette.panique.beta_credible'], 0)} si crédible), jamais moins que la prime ordinaire. Restructuration forcée quand dette/PIB > ${fmt(P['dette.restructuration.dette'], 0)} % ou i_new ≥ ${fmt(P['dette.restructuration.taux'], 1)} %. Même règle que CapiModel, à deux différences près : la dette est comparée au seuil en fin d'année, et non en début d'année ; la crédibilité est jugée sur 30 ans, et non sur 70.` },
    { id: 'E10', titre: 'Taux moyen du stock de dette', formule: 'i_moy(t) = (1 − φ(t)) i_moy(t−1) + φ(t) i_new(t) ; φ = min(1, 1/M + max(0, ΔD)/D)', detail: `Inertie de la maturité moyenne M = ${fmt(P['dette.M'], 2)} ans plus part de dette nouvelle émise dans l'année.` },
    { id: 'E11', titre: 'Charge d\'intérêts et dette', formule: 'INT(t) = i_moy(t) × D(t−1) ; D(t) = D(t−1) + INT(t) − sp(t) × Yb(t)', detail: 'Ajustements stock-flux nuls ; charge d\'intérêts répartie entre les trois blocs selon leur part observée en 2025.' },
    { id: 'E12', titre: 'Chômage (taux structurel, écart transitoire et loi d\'Okun)', formule: 'u(t) = u*(t) + c(t) + Σ Δu*(t) − κ × 100 × yD(t)', detail: `Taux structurel u* : de ${fmt(P['emploi.u_star.2025'], 1)} % en 2025 à ${fmt(P['emploi.u_star.2040'], 1)} % en 2040. L'écart transitoire c suit la prévision de la Banque de France jusqu'en 2029 et se referme en ${P['emploi.ecart.annee_fermeture']}. Les mesures déplacent u* par trois canaux : impôts sur le travail, assurance chômage et, temporairement, âge légal. La loi d'Okun ne porte que sur la demande : 1 % de PIB de demande en moins relève le chômage de κ = ${fmt(P['emploi.kappa'], 2)} point. Un effet d'offre sur le PIB ne réduit donc plus le chômage à lui seul. À l'inverse, les emplois créés ou détruits par les impôts sur le travail entrent dans le PIB (E6) et dans le solde (E7), sur une ligne à part.` },
  ]
}

/** Décrit la répartition par bloc d'un levier. */
function formatBlocks(lever, P) {
  const shares = lever.blocs(P)
  const active = Object.entries(shares).filter(([, w]) => w > 0)
  if (active.length === 1) return BLOCK_LABELS[active[0][0]]
  return active.map(([b, w]) => `${BLOCK_LABELS[b]} (${fmt(w * 100, 0)} %)`).join(' · ')
}

/** Catalogue complet des leviers actifs avec rendement unitaire, rampe et σ (calculé ou décidé). */
export function buildLeverCatalog(P) {
  return LEVERS.map((l) => {
    const reg = SUPPLY_BY_LEVER[l.id]
    let supply = null
    if (reg?.sigmaFn) {
      const sg = sigmaFiscal(reg.sigmaFn, P)
      supply = {
        mode: 'calculé',
        low: sg.low,
        central: sg.value,
        high: sg.high,
        L: P[reg.L],
        t0: P[reg.t0] ?? 0,
        statut: reg.statut ?? null,
      }
    } else if (reg?.sigma) {
      const q = PARAM_BY_ID[reg.sigma]
      // « bas » = petit effet, « haut » = grand effet, comme pour les σ calculés, quel que soit le signe
      const [low, high] = [q.low ?? P[reg.sigma], q.high ?? P[reg.sigma]].sort((a, b) => Math.abs(a) - Math.abs(b))
      supply = {
        mode: 'décidé',
        low,
        central: P[reg.sigma],
        high,
        L: P[reg.L],
        t0: P[reg.t0] ?? 0,
        statut: q.status,
      }
    }
    const startYear = l.defaultRamp ? START_YEAR + l.defaultRamp.start : START_YEAR + 1
    const fullYear = l.defaultRamp ? startYear + l.defaultRamp.years - 1 : startYear
    let rampText = l.defaultRamp
      ? l.defaultRamp.years === 1 ? `Entière dès ${startYear}` : `Dès ${startYear}, rampe ${l.defaultRamp.years} ans (plein effet ${fullYear})`
      : `Plein effet dès ${startYear}`
    if (l.defaultRampDown) {
      const downStart = START_YEAR + l.defaultRampDown.start
      const downFull = downStart + l.defaultRampDown.years - 1
      rampText = `Hausse : dès ${startYear} (${l.defaultRamp.years} ans, plein effet ${fullYear}) · Baisse : dès ${downStart} (${l.defaultRampDown.years} ans, plein effet ${downFull})`
    }

    return {
      id: l.id,
      titre: l.titre,
      unite: l.unite,
      min: l.min,
      max: l.max,
      unitYield: l.nonLineaire || l.noteAnnuelle ? null : staticYield(l, 1, P),
      parAnnee: l.noteAnnuelle ? yearlyNote(l, P) : null,
      fullYield: l.nonLineaire ? staticYield(l, l.max, P) : null,
      unitYieldDown: l.asymmetric ? staticYield(l, -1, P) : null,
      blocsLabel: formatBlocks(l, P),
      statut: l.statut,
      rampText,
      supply,
      emploi: wedgeEmploymentPerUnit(l.id, P),
    }
  })
}

/** Effet d'offre décidé pour le module LVT (hors catalogue des leviers natifs). */
export function lvtSupplyInfo(P) {
  const q = PARAM_BY_ID['offre.sigma.lvt']
  return {
    id: q.id,
    low: q.low,
    central: P['offre.sigma.lvt'],
    high: q.high,
    L: P['offre.lag.lvt'],
    t0: P['offre.t0.lvt'],
    unit: q.unit,
    status: q.status,
    explanation: q.explanation,
  }
}

/** Formate la valeur centrale et la fourchette d'un paramètre (nombre ou série annuelle), sans jamais afficher NaN. */
export function formatParamValue(q) {
  if (typeof q.value === 'number') return paramRange(q) || '—'
  if (q.value && typeof q.value === 'object') {
    // Série annuelle longue (COR) : résumée aux années clés (première, décennies, dernière).
    const sorted = Object.entries(q.value).sort(([a], [b]) => Number(a) - Number(b))
    // Les séries sont en % du PIB, sauf les parts et indices (2025 = 1).
    const pct = q.unit.startsWith('%') ? ' %' : ''
    const dec = q.id === 'ref.spb' || !pct ? 2 : 1
    const keep = sorted.length > 8
      ? sorted.filter(([y], i) => i === 0 || i === sorted.length - 1 || Number(y) % 10 === 0)
      : sorted
    const entries = keep
      .map(([y, v]) => `${y} : ${fmt(v, dec)}${pct}`)
      .join(' · ')
    const lastYear = Object.keys(q.value).map(Number).sort((a, b) => a - b).at(-1)
    const lo = q.low?.[lastYear]
    const hi = q.high?.[lastYear]
    if (Number.isFinite(lo) && !Number.isFinite(hi)) return `${entries} (${lastYear} : bas ${fmt(lo, dec)}${pct})`
    const range = Number.isFinite(lo) && Number.isFinite(hi) && (lo !== q.value[lastYear] || hi !== q.value[lastYear])
      ? ` (${lastYear} : bas ${fmt(lo, dec)}${pct} / haut ${fmt(hi, dec)}${pct})`
      : ''
    return `${entries}${range}`
  }
  return '—'
}

/** Groupes logiques couvrant 100 % de PARAMS (aucun paramètre omis ni dupliqué). */
export const PARAM_GROUP_DEFS = [
  { id: 'macro', titre: 'Macroéconomie et chômage (E1, E12)', match: (id) => id.startsWith('macro.') || id === 'base.chomage' || id.startsWith('emploi.') },
  { id: 'ref', titre: 'Trajectoire sans réforme : solde 2026–2028 et dérive (E8, D7, D14)', match: (id) => id.startsWith('ref.') },
  { id: 'dem', titre: 'Demande et multiplicateurs (E4)', match: (id) => id.startsWith('dem.') },
  { id: 'infl', titre: 'Inflation endogène et répercussion TVA (options avancées)', match: (id) => id.startsWith('infl.') },
  { id: 'comp', titre: 'Réaction comportementale et fiscalité (E3)', match: (id) => id.startsWith('comp.') },
  { id: 'ia', titre: 'Gains de l\'intelligence artificielle (option, non comptés par défaut)', match: (id) => id.startsWith('ia.') },
  { id: 'capi', titre: 'Retraites par capitalisation (CapiModel)', match: (id) => id.startsWith('capi.') },
  { id: 'assiette', titre: 'Assiettes qui ne suivent pas le PIB (énergie, successions, fortune)', match: (id) => id.startsWith('assiette.') },
  { id: 'offre', titre: 'Effets d\'offre (E5)', match: (id) => id.startsWith('offre.') },
  { id: 'lvt', titre: 'Module taxe sur la valeur du sol (D11, D12)', match: (id) => id.startsWith('lvt.') },
  { id: 'fisc', titre: 'Stabilisateurs et prélèvements obligatoires (E7, D13)', match: (id) => id.startsWith('fisc.') },
  { id: 'incid', titre: 'Incidence statutaire et repères démographiques (Vue « Qui paie ? »)', match: (id) => id.startsWith('incid.') || id.startsWith('demog.') },
  { id: 'dette', titre: 'Dette et taux d\'intérêt (E9–E10)', match: (id) => id.startsWith('dette.') },
  { id: 'rend', titre: 'Rendements statiques et étalons (§3.1)', match: (id) => id.startsWith('rend.') },
  { id: 'base', titre: 'Comptes de base 2025, agrégats et clés de bloc (§1)', match: (id) => (id.startsWith('base.') && !id.startsWith('base.cofog.') && id !== 'base.chomage') || id.startsWith('bloc.') },
  { id: 'cofog', titre: 'Dépenses par fonction COFOG 2025 (§1.1)', match: (id) => id.startsWith('base.cofog.') },
  { id: 'cmp', titre: 'Comparateurs officiels (jamais des cibles, sauf le solde de la Commission 2026–2028, §5)', match: (id) => id.startsWith('cmp.') },
]

/** Partitionne tous les paramètres dans les groupes définis, avec filtre optionnel sur les statuts à vérifier. */
export function groupParams(params = PARAMS, { flaggedOnly = false } = {}) {
  const filtered = flaggedOnly ? params.filter((q) => isFlagged(q.status)) : params
  const assigned = new Set()
  const groups = PARAM_GROUP_DEFS.map((def) => {
    const items = filtered.filter((q) => {
      if (assigned.has(q.id)) return false
      if (def.match(q.id)) {
        assigned.add(q.id)
        return true
      }
      return false
    })
    return { id: def.id, titre: def.titre, items }
  })
  const extras = filtered.filter((q) => !assigned.has(q.id))
  if (extras.length > 0) groups.push({ id: 'autres', titre: 'Autres paramètres', items: extras })
  return groups.filter((g) => g.items.length > 0)
}

/** Compte total des paramètres et nombre de paramètres portant un statut à vérifier. */
export function paramStatusCounts(params = PARAMS) {
  const flagged = params.filter((q) => isFlagged(q.status)).length
  return { total: params.length, flagged, sourced: params.length - flagged }
}

const lastRow = (r) => r.total[r.total.length - 1]

/** Remplacements donnant la même élasticité réelle e à toutes les tranches de l'IR (lève les plafonds par tranche). */
export const elasticiteUniforme = (e) => ({ 'offre.e_L': e, 'offre.ir.tranche.45.plafond_reel': e, ...Object.fromEntries(IR_TRANCHES.map((t) => [`offre.ir.tranche.${t}.eti`, e])) })
/** Remplacements plaçant e_L et les élasticités par tranche de l'IR au même cas ('low' | 'value' | 'high') du catalogue. */
const elasticitesCas = (c) => Object.fromEntries(['offre.e_L', 'offre.ir.tranche.45.plafond_reel', ...IR_TRANCHES.map((t) => `offre.ir.tranche.${t}.eti`)].map((id) => [id, PARAM_BY_ID[id][c]]))

/**
 * Écart de solde primaire (Md€) à 30 ans d'une hausse de 1 % de l'IR, mode Day 1.
 * @param {number|'low'|'value'|'high'} e  élasticité uniforme, ou cas du catalogue
 */
export function irPrimaryGap30(e, refRow = null) {
  const overrides = typeof e === 'number' ? elasticiteUniforme(e) : elasticitesCas(e)
  const ref = refRow ?? lastRow(projectScenario({ horizon: 'trenteAns', microCalibration: 'off' }))
  const res = lastRow(projectScenario({ horizon: 'trenteAns', overrides, levers: { ir: 1 }, microCalibration: 'off' }))
  return res.primaryBalance - ref.primaryBalance
}

/** Écart de solde primaire (Md€) à dix ans d'une hausse de l'IR de 10 %, en mode par défaut (microsimulé), et année lue. */
export function irPrimaryGap10() {
  const ref = lastRow(projectScenario({ horizon: 'dixAns' }))
  const res = lastRow(projectScenario({ horizon: 'dixAns', levers: { ir: 10 } }))
  return { gap: res.primaryBalance - ref.primaryBalance, year: res.year }
}

/** Élasticité réelle uniforme qui annule l'écart de solde primaire à 30 ans d'une hausse de l'IR en mode Day 1 (bissection sur [0 ; 2 × haut]) ; null si aucun changement de signe. */
export function irBreakEvenEL(refRow = null) {
  const ref = refRow ?? lastRow(projectScenario({ horizon: 'trenteAns', microCalibration: 'off' }))
  let lo = 0
  let hi = 2 * PARAM_BY_ID['offre.e_L'].high
  let fLo = irPrimaryGap30(lo, ref)
  if (Math.sign(fLo) === Math.sign(irPrimaryGap30(hi, ref))) return null
  for (let k = 0; k < 14; k++) {
    const mid = (lo + hi) / 2
    const fMid = irPrimaryGap30(mid, ref)
    if (Math.sign(fMid) === Math.sign(fLo)) { lo = mid; fLo = fMid } else hi = mid
  }
  return (lo + hi) / 2
}

/**
 * Quatre fiches de synthèse aux relecteurs (docs/model-note.md §12 ; la quatrième correspond à la question 6 de la note).
 * Les fiches 1 et 4 intègrent la résolution Day 2b (policyengine-fr, actif par défaut) ; les fiches 2 et 3 ajoutent les réponses
 * de la littérature primaire. Toutes les valeurs viennent de PARAMS, d'une projection du moteur ou de MICROSIM_SNAPSHOT (zéro chiffre en dur).
 */
export function buildReviewerQuestions() {
  const P = resolveParams()
  const eL = PARAM_BY_ID['offre.e_L']
  const tauIr = PARAM_BY_ID['comp.tau0.ir']
  const epsOffre = PARAM_BY_ID['fisc.eps_offre']
  const beta = PARAM_BY_ID['dette.beta']
  const endYear = HORIZONS.trenteAns.endYear
  const sigmaIr = sigmaFiscalCase('ir', P, 'value')
  const eTr = (t, c) => fmt(elasticiteReelle(P, t, c), 2)
  const tr = irTranches(P)
  const tauImplicite = tr ? tr.tranches.reduce((a, r) => a + (r.taux / 100) * r.revenu, 0) / tr.total : Number.NaN
  const ref30 = lastRow(projectScenario({ horizon: 'trenteAns' }))
  const gapCentral = irPrimaryGap30('value', ref30)
  const gapLow = irPrimaryGap30('low', ref30)
  const gapHigh = irPrimaryGap30('high', ref30)
  const breakEven = irBreakEvenEL(ref30)
  const outcome = (gap) => (gap >= 0 ? 'la hausse reste rentable' : 'elle coûte')
  const pctTxt = (v) => `${fmt(v * 100, 1)} %`
  const crises = [beta.low, beta.value, beta.high, 0].map((b) => ({ b, year: crisisYears({ overrides: { 'dette.beta': b } }).calm }))
  const thetaIr = PARAM_BY_ID['comp.theta.ir']
  const emploiIr = wedgeEmploymentPerUnit('ir', P).value
  const { gap: gap10, year: year10 } = irPrimaryGap10()
  const thetaReel = thetaReelIr(P, sigmaIr)
  const partActifs = P['offre.ir.part_actifs']
  const md = (v) => `${fmt(v, 2).replace('-', '−')} Md€`
  const irMs = MICROSIM_SNAPSHOT.behavioral_summary.ir
  const csgMs = MICROSIM_SNAPSHOT.behavioral_summary.csg

  return [
    {
      numero: 1,
      titre: 'Une hausse uniforme de l\'impôt sur le revenu perd-elle de l\'argent à long terme ?',
      resume: `En mode Day 1 (mc=off), avec e_L = ${fmt(eL.value, 2)} et un effet d'offre calculé tranche par tranche (revenus DGFiP 2024 estimés, salaire net de cotisations, CSG/CRDS, IR et CEHR ; élasticité réelle plafonnée à celle de chaque tranche : ${eTr(11)} à 11 et 30 %, ${eTr(41)} à 41 %, ${eTr(45)} à 45 % ; taux marginal moyen implicite ${fmt(tauImplicite * 100, 1)} %, contre ${fmt(tauIr.value, 0)} % (fourchette ${fmt(tauIr.low, 0)}–${fmt(tauIr.high, 0)} %) pour le repère comp.tau0.ir), +1 % du produit de l'IR génère un effet d'offre calculé σ = ${fmt(sigmaIr, 3).replace('-', '−')} % du PIB, auquel s'ajoutent les emplois perdus par la hausse du coin fiscal (E12, ${fmt(emploiIr, 3).replace('-', '−')} % du PIB). Passé au solde par ε_offre = ${pctTxt(epsOffre.value)}, avec les allocations chômage correspondantes, l'ensemble ${gapCentral < 0 ? 'dépasse' : 'reste inférieur à'} la recette statique à l'horizon ${endYear}${breakEven === null ? '' : ` (seuil de rentabilité : élasticité réelle uniforme ≈ ${fmt(breakEven, 2)})`}. Avec toutes les élasticités (e_L et tranches) au bas de leur fourchette, ${outcome(gapLow)} ; au haut, ${outcome(gapHigh)}. En mode microsimulé Day 2b (défaut actif, policyengine-fr sur actifs uniquement et EMTR statutaire complet incluant ASPA/APL, choc IR +${fmt(irMs.reference_param, 0)} %), la vraie baisse du travail retire d'abord ${fmt(irMs.theta_real_micro.central * 100, 0)} % du rendement, l'évitement ${fmt(thetaIr.value * 100, 0)} % (comp.theta.ir, fourchette ${fmt(thetaIr.low * 100, 0)}–${fmt(thetaIr.high * 100, 0)} %, net de ce que d'autres impôts récupèrent) : la hausse reste rentable la première année. À dix ans, quand la baisse du travail est passée dans le PIB (effet d'offre et emplois), une hausse de 10 % ${gap10 < 0 ? `dégrade le solde primaire de ${md(-gap10)}` : `améliore le solde primaire de ${md(gap10)}`} en ${year10}. Le signe dépend surtout de l'élasticité réelle du travail : au haut de sa fourchette, la hausse coûte à long terme. L'effet sur le PIB reste supérieur à celui de Mésange, qui applique un taux moyen unique ; voir docs/model-note.md, E12 et §12 Q1.`,
      statut: 'Revu le 23 déc. 2026 : effet d\'offre de l\'IR réduit d\'environ 28 % (salaire net, élasticité par tranche ; policyengine-fr actif par défaut) ; signe du résultat incertain. 24 déc. 2026 : évitement ramené à 10 %.',
    },
    {
      numero: 2,
      titre: `Le taux de prélèvements obligatoires (ε_offre = ${pctTxt(epsOffre.value)}) est-il le bon coefficient de passage des effets d'offre au solde ?`,
      resume: `Décision D13 et révision de fourchette (§12 Q2) : les écarts de demande passent par la semi-élasticité cyclique ε = ${fmt(P['fisc.eps'], 1)} (recettes + dépenses automatiques de chômage), alors que les effets d'offre passent par ε_offre = ${pctTxt(epsOffre.value)} (taux de PO Insee 2025 ; fourchette ${pctTxt(epsOffre.low)}–${pctTxt(epsOffre.high)}). La littérature primaire (Mourre et al. EC DP 098 ; Girouard et André OCDE WP 434) confirme le centre à moyen terme (absence de dépense cyclique de chômage) et justifie le bas à ${pctTxt(epsOffre.low)} (ajustement tendanciel des dépenses à 20–30 ans) ainsi que le haut à ${pctTxt(epsOffre.high)} (hors recettes non fiscales peu élastiques).`,
      statut: `Fourchette révisée (${pctTxt(epsOffre.low)}–${pctTxt(epsOffre.high)}) — paramètres fisc.eps_offre (D13) et fisc.eps (E7).`,
    },
    {
      numero: 3,
      titre: `La pente de taux β = ${fmt(beta.value, 0)} pb/pt (fourchette ${fmt(beta.low, 0)}–${fmt(beta.high, 0)}) est-elle bien calibrée pour la France en zone euro ?`,
      resume: `La littérature primaire zone euro/OCDE (BCE WP 1131 ; Bernoth et al. 2012 ; FMI WP 10/184 ; Gruber et Kamin 2012 ; Kirpson et Staehr 2025 ; EC DSM 2025) conforte β = ${fmt(beta.value, 0)} pb/pt entre 100 % et 150 % du PIB ; aucune étude ne couvre plus de 180 %. Sans réforme, la restructuration forcée (dette au-delà de ${fmt(P['dette.restructuration.dette'], 0)} % du PIB) viendrait ${crises.map(({ b, year }) => `${year === null ? `après ${endYear}` : `vers ${year}`} à β = ${fmt(b, 0)}`).join(', ')}.`,
      statut: `Règle de crise commune à CapiModel (24 déc. 2026) : prime sans plafond propre, taux total plafonné à ${fmt(P['dette.taux_max'], 0)} %, restructuration forcée au-delà des seuils, avertissement au-delà de 180 % du PIB — paramètre dette.beta : ${beta.status}.`,
    },
    {
      numero: 4,
      titre: 'Élasticité réelle de l\'offre de travail (e_L) et élasticité totale de l\'IR (θ) : laquelle retenir ?',
      resume: `Depuis le 24 déc. 2026, les deux ne se recoupent plus. L'évitement de l'IR (comp.theta.ir = ${fmt(thetaIr.value * 100, 0)} %, fourchette ${fmt(thetaIr.low * 100, 0)}–${fmt(thetaIr.high * 100, 0)} %) ne compte que les revenus qui échappent à l'impôt ; la vraie baisse du travail passe par le PIB, avec e_L = ${fmt(eL.value, 2)} plafonnée à l'élasticité de chaque tranche et pondérée par ${fmt(partActifs * 100, 0)} % de revenus d'activité (θ_réel ≈ ${fmt(thetaReel, 2)} du rendement). Contrôle : leur somme (${fmt(thetaIr.value + thetaReel, 2)}) reste sous la réaction totale calculée tranche par tranche avec les élasticités du revenu imposable (${fmt(thetaIrTranches(P, 'proportionnel'), 2)}). En outre, l'effet d'offre et les emplois liés au coût du travail (E12) passent au solde par ε_offre = ${pctTxt(epsOffre.value)} sur toutes les recettes publiques : une hausse de 1 % de l'IR ${gapCentral < 0 ? `coûte ${md(-gapCentral)}` : `rapporte ${md(gapCentral)}`} au solde primaire en ${endYear}. Le seuil de rentabilité de la question 1 se lit donc sur une élasticité réelle uniforme (toutes les tranches), non sur θ. Dans l'instantané policyengine-fr, chaque tranche impose e_L ≤ ETI et le schéma garantit θ_réel ≤ θ_ETI ≤ θ_total (pour l'IR, le moteur n'en lit que θ_réel) — IR (+${fmt(irMs.reference_param, 0)} %) : ${fmt(irMs.theta_real_micro.central, 3)} ≤ ${fmt(irMs.theta_eti_micro.central, 3)} ≤ ${fmt(irMs.theta_total_with_emigration.central, 3)} ; CSG (+${fmt(csgMs.reference_param, 0)} pt) : ${fmt(csgMs.theta_real_micro.central, 3)} ≤ ${fmt(csgMs.theta_eti_micro.central, 3)} ≤ ${fmt(csgMs.theta_total_with_emigration.central, 3)}.`,
      statut: 'Résolu le 24 déc. 2026 : évitement et baisse du travail ont chacun leur paramètre (question 6 de la note de modèle).',
    },
  ]
}

/**
 * Vue avancée « Méthodologie des dérivations internes » de la page Hypothèses.
 * Toutes les valeurs sont calculées en direct depuis PARAMS, internal-derivations.js, lvt-module.js et ir-tranches.js.
 */
export function buildInternalDerivations(P) {
  const bParam = PARAM_BY_ID['ref.derive.b_autres']
  const bCalc = deriveBAutres(P)
  const debt2036Sensitivity = [bParam.low, bParam.value, bParam.high].map((b) => {
    const r = projectScenario({ horizon: 'dixAns', overrides: { 'ref.derive.b_autres': b } })
    const end = lastRow(r)
    return { b, debt2036Pct: end.debtRatio * 100, balance2036Pct: end.balanceRatio * 100 }
  })

  const mParam = PARAM_BY_ID['dem.m.prestations']
  const mCalc = deriveMPrestations(P)

  const capiParam = PARAM_BY_ID['lvt.capi.part']
  const partSolParam = PARAM_BY_ID['lvt.capi.part_sol']
  const batiParam = PARAM_BY_ID['lvt.capi.part_bati_retenue']
  const tauxParam = PARAM_BY_ID['lvt.capi.taux_actualisation']
  const lvtScenarios = [1, 2, 3, 4, 5].map((code) => {
    const c = lvtComponents(code, P)
    return {
      code,
      id: c.scenario.id,
      totalMd: c.totalNouvelle,
      solPct: -c.partSolPerdue * 100,
      capiBrutePct: (c.capiBrute / c.pib) * 100,
      capiInversePct: (c.capiInverse / c.pib) * 100,
      netPct: (c.capitalisation / c.pib) * 100,
    }
  })

  const tr = irTranches(P)
  const pParts16 = resolveParams({ 'offre.ir.tranche.30.parts': 1.6 })
  const tr16 = irTranches(pParts16)
  const irSensitivity = [
    { id: 'central', label: `Base actuelle (e_L = ${fmt(P['offre.e_L'], 2)}, part actifs IR = ${fmt(P['offre.ir.part_actifs'] * 100, 1)} %, parts TMI 30 % = ${fmt(P['offre.ir.tranche.30.parts'], 1)})`, p: P },
    { id: 'stat53_16', label: 'Audit DGFiP Stat 53 (parts TMI 30 % = 1,6)', p: pParts16 },
    { id: 'el_040', label: 'Sensibilité : 0,40 dans toutes les tranches, θ prop. compris (repère : le moteur garde comp.theta.ir) (ancien centre, Chetty et al. 2011, non corrigé du biais de publication)', p: resolveParams(elasticiteUniforme(0.40)) },
  ].map(({ id, label, p: Pi }) => {
    const sig = sigmaFiscalCase('ir', Pi, 'value')
    return {
      id,
      label,
      sigmaPct: sig,
      thetaProp: thetaIrTranches(Pi, 'proportionnel'),
      thetaReel: thetaReelIr(Pi, sig),
      totalRevenu: (id === 'stat53_16' ? tr16 : tr)?.total ?? Number.NaN,
    }
  })
  return {
    bAutres: {
      param: bParam,
      ...(bCalc ?? { share2024Pct: Number.NaN, gPotPct: Number.NaN, windows: [], rawMedian: Number.NaN, window2007: null, window2007Implied: Number.NaN, ols2000ExCovid: Number.NaN, rounded: Number.NaN }),
      endYear10: HORIZONS.dixAns.endYear,
      debt2036Sensitivity,
    },
    mPrestations: {
      param: mParam,
      ...(mCalc ?? { lambda: Number.NaN, profile: [], mesange: null, cum4: Number.NaN, cum2: Number.NaN, e4Factor4: Number.NaN, e4Factor2: Number.NaN, frBdfEq4: Number.NaN, frBdfEq2: Number.NaN, mesangeIrCsgY1: Number.NaN, mesangeResidualUnit: Number.NaN, mesangeResidualEngine: Number.NaN, coenenSecondary: Number.NaN, rounded: Number.NaN }),
      mRem: P['dem.m.remunerations'],
      mAchats: P['dem.m.achats_invest'],
    },
    lvtCapi: {
      param: capiParam,
      partSolParam,
      batiParam,
      tauxParam,
      provenance: LVT_PROVENANCE,
      resteBatiPct: P['lvt.capi.part_bati_retenue'] * (1 - P['lvt.capi.part_sol']) * 100,
      scenarios: lvtScenarios,
    },
    irTranches: {
      paramTheta: PARAM_BY_ID['comp.theta.ir'],
      paramPartActifs: PARAM_BY_ID['offre.ir.part_actifs'],
      paramPartActifsCsg: PARAM_BY_ID['offre.csg.part_actifs'],
      tranches: tr?.tranches ?? [],
      totalRevenu: tr?.total ?? Number.NaN,
      facteurCsg: facteurCsgDeductible(P),
      csgCrdsPct: P['comp.tau0.csg'] + P['offre.ir.coin.crds'],
      topTranchePct: IR_TRANCHES.at(-1),
      thetaProp: thetaIrTranches(P, 'proportionnel'),
      thetaPoint: thetaIrTranches(P, 'point'),
      sensitivity: irSensitivity,
    },
  }
}

const PLAIN_DRIVERS_SPEC = [
  {
    id: 'macro.pi.long',
    titreClair: 'Inflation de long terme (taux d\'augmentation des prix)',
    ceQueCest: 'Une inflation un peu plus forte fait monter le PIB en euros plus vite que la dette déjà émise à taux fixe ; une inflation trop basse alourdit mécaniquement le poids de la dette existante.',
  },
  {
    id: 'ref.derive.b_autres',
    titreClair: 'Tendance spontanée des dépenses hors retraites et santé',
    ceQueCest: 'Estime de combien les autres dépenses publiques (administration, investissement, aides) augmentent chaque année par rapport à la croissance sans décision nouvelle.',
  },
  {
    id: 'dette.beta',
    titreClair: 'Réaction des taux d\'intérêt quand la dette augmente',
    ceQueCest: 'Combien les investisseurs réclament d\'intérêts en plus lorsque le ratio dette/PIB grimpe (effet modéré à 10 ans, mais décisif à 30 ans).',
  },
  {
    id: 'dette.taux_base',
    titreClair: 'Taux d\'intérêt de la dette nouvelle, avant la prime de risque',
    ceQueCest: 'Ce que la France paie pour emprunter tant que la dette ne dépasse pas 119 % du PIB. Il ne touche que la dette nouvelle ou renouvelée (en moyenne tous les 8,5 ans environ).',
  },
  {
    id: 'macro.g.potentielle',
    titreClair: 'Croissance de fond de l\'économie (hors inflation)',
    ceQueCest: 'La vitesse à laquelle la richesse produite en France progresse durablement ; plus elle est élevée, plus les recettes rentrent et plus la dette pèse moins lourd.',
  },
]

/**
 * Synthèse en langage clair des hypothèses par priorité d'impact (zéro constante codée en dur :
 * sensibilités recalculées en direct depuis PARAM_BY_ID et projectScenario).
 */
export function buildPlainAssumptionsGuide(P = resolveParams()) {
  const ref10 = projectScenario({ horizon: 'dixAns' })
  const ref30 = projectScenario({ horizon: 'trenteAns' })
  const base10 = lastRow(ref10).debtRatio * 100

  const priorite1 = PLAIN_DRIVERS_SPEC.map((spec) => {
    const q = PARAM_BY_ID[spec.id]
    const rLo10 = lastRow(projectScenario({ horizon: 'dixAns', overrides: { [spec.id]: q.low } })).debtRatio * 100
    const rHi10 = lastRow(projectScenario({ horizon: 'dixAns', overrides: { [spec.id]: q.high } })).debtRatio * 100
    return {
      id: spec.id,
      titreClair: spec.titreClair,
      ceQueCest: spec.ceQueCest,
      valeurRetenue: paramRange(q),
      base10Pct: base10,
      lo10Pct: Math.min(rLo10, rHi10),
      hi10Pct: Math.max(rLo10, rHi10),
      impact2036Pp: Math.abs(rHi10 - rLo10),
      statut: q.status,
    }
  }).sort((a, b) => b.impact2036Pp - a.impact2036Pp)

  const eL = PARAM_BY_ID['offre.e_L']
  const irRef30 = lastRow(ref30)
  const irGapLow = irPrimaryGap30('low', irRef30)
  const irGapCentral = irPrimaryGap30('value', irRef30)
  const irGapHigh = irPrimaryGap30('high', irRef30)
  const crisis = crisisYears()
  const crisisB0 = crisisYears({ overrides: { 'dette.beta': 0 } })

  const priorite2 = [
    {
      id: 'ir_offre',
      titreClair: 'Effet économique d\'une hausse de l\'impôt sur le revenu',
      ceQueCest: 'Selon la sensibilité retenue pour l\'offre de travail, une hausse de l\'impôt sur le revenu peut soit rapporter des recettes à long terme, soit freiner suffisamment l\'activité pour peser sur le solde.',
      valeurRetenue: `Sensibilité travail ${fmt(eL.value, 2)} (fourchette ${fmt(eL.low, 2)} à ${fmt(eL.high, 2)})`,
      impactLabel: `À 30 ans pour +1 % d'IR : ${fmt(irGapHigh, 1, { signed: true })} Md€ (cas bas) à ${fmt(irGapLow, 1, { signed: true })} Md€ (cas haut), centre ${fmt(irGapCentral, 1, { signed: true })} Md€`,
      statut: 'estimé (analyse interne)',
    },
    {
      id: 'modules_optionnels',
      titreClair: 'Modules expérimentaux (taxe sur la valeur du sol et comptes notionnels)',
      ceQueCest: 'Désactivés par défaut ; reposent sur des études ou ordres de grandeur provisoires qui méritent relecture si vous les mettez en avant.',
      valeurRetenue: 'Désactivés par défaut (opt-in)',
      impactLabel: `Actualisation foncière ${fmt(P['lvt.capi.taux_actualisation'], 1)} % ; stabilisation retraites NDC en forme réduite provisoire`,
      statut: 'estimé (analyse interne)',
    },
    {
      id: 'extrapolation_dette',
      titreClair: 'Crise de la dette : prime de risque et restructuration forcée',
      ceQueCest: 'Au-delà des niveaux étudiés (180 % du PIB), la hausse des taux et les seuils de restructuration forcée sont des conventions de calcul, communes à CapiModel, pas une prévision des marchés financiers.',
      valeurRetenue: `Restructuration forcée au-delà de ${fmt(P['dette.restructuration.dette'], 0)} % du PIB ou à ${fmt(P['dette.restructuration.taux'], 1)} % de taux`,
      impactLabel: `Sans réforme : ${crisisPhrase(crisis)} (${crisisB0.calm === null ? 'aucune' : `vers ${crisisB0.calm}`} sans prime de risque)`,
      statut: 'estimé (analyse interne)',
    },
  ]

  return { priorite1, priorite2 }
}
