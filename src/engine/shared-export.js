// Fichier partagé des hypothèses économiques : public/data/economic-assumptions.json.
//
// Ce simulateur est la source des hypothèses économiques communes ; les autres dépôts (france-2040-sim) lisent ce fichier à un
// commit épinglé au lieu de recopier les valeurs à la main. Le fichier est GÉNÉRÉ (`npm run export:assumptions`) à partir du
// catalogue et du moteur ; un test échoue s'il n'est plus à jour. Il ne contient ni date ni commit : une différence dans ce
// fichier est toujours une différence d'hypothèse ou de résultat.
//
// Le sens de chaque champ est dans le fichier lui-même (DEFINITIONS) : ses lecteurs n'ont pas ce code sous les yeux.
import { LEVERS, effectiveRampFor } from './levers.js'
import { PARAMS, resolveParams } from './params.js'
import { START_YEAR, crisisYears, projectScenario } from './project.js'
import { supplyForCase } from './supply.js'
import { wedgeEmploymentPerUnit } from './unemployment.js'

/** 2 : `restructuration` ajoutée ; intérêts, solde, taux et dette peuvent valoir null (après une restructuration). */
export const SHARED_SCHEMA_VERSION = 2
/** Années des résultats : 1, 5, 10 et 30 ans, plus 2040. */
export const SHARED_YEARS = [2027, 2031, 2036, 2040, 2056]

/** Réformes simples, une mesure chacune, dans l'unité du levier ; dans les deux sens quand l'effet sur le budget est très asymétrique. */
export const STANDARD_REFORMS = [
  { id: 'tva_normal_plus_1', levers: { tva_normal: 1 } },
  { id: 'csg_plus_1', levers: { csg: 1 } },
  { id: 'ir_plus_10', levers: { ir: 10 } },
  { id: 'is_moins_5', levers: { is: -5 } },
  { id: 'is_plus_5', levers: { is: 5 } },
  { id: 'cotis_patronales_moins_1', levers: { cotis_patronales: -1 } },
  { id: 'assurance_chomage_moins_10', levers: { travail_assurance_chomage: -10 } },
  { id: 'age_legal_plus_1', levers: { age_legal: 1 } },
  { id: 'age_legal_moins_1', levers: { age_legal: -1 } },
  { id: 'indexation_pensions_moins_1', levers: { indexation_pensions: -1 } },
]

const DEFINITIONS = {
  parametres: 'Tout le catalogue : valeur centrale, bas, haut, unité, statut. Sources et explications : src/engine/params.js. '
    + 'comp.theta.ir : évitement net de ce que d\'autres impôts récupèrent, pour une variation de tous les taux ensemble (pas pour la seule tranche à 45 %). '
    + 'comp.theta.csg ne sert que si la microsimulation est désactivée ; par défaut, la réaction à la CSG vient de policyengine-fr (voir pertes_long_terme).',
  effets_pib: 'Effet durable de +1 unité du levier sur le niveau du PIB, en % ; proportionnel à la taille de la mesure, de signe opposé pour une baisse. '
    + 'offre : heures travaillées et investissement pour les impôts, retour à l\'emploi pour l\'assurance chômage et l\'âge légal, qualifications pour l\'enseignement. '
    + 'emploi : pour les impôts sur le travail, emplois liés à son coût, à ajouter à offre ; null : rien à ajouter. '
    + 'low, value, high : petite, centrale, grande ampleur (si signe_incertain : PIB le plus bas, central, le plus haut). L : années pour atteindre le plein effet ; t0 : années sans aucun effet au début ; l\'effet monte en ligne droite de t0 à L. '
    + 'Les deux se comptent depuis l\'année d\'entrée en vigueur (debut, selon le sens de la mesure), où l\'effet est nul. '
    + 'part_assiette (taxes sur les énergies fossiles) : assiette taxée rapportée au PIB, 2025 = 1 ; l\'effet de l\'année est offre × montée en charge (t0, L) × part_assiette.',
  pertes_long_terme: 'Part du rendement d\'un impôt perdue (hausse) ou regagnée (baisse) à long terme sans passer par le PIB, pour +1 et −1 unité : évitement de l\'impôt et, '
    + 'pour les cotisations patronales, perte par l\'emploi et les salaires non comptée dans effets_pib ; pour la TVA, fraude et pensions et prestations indexées sur les prix ; pour carbone et accise_electricite, consommation réduite et pensions et prestations indexées. null : la mesure ne peut pas aller dans ce sens. La part varie avec la taille de la mesure, sauf pour l\'impôt sur le revenu.',
  restructuration: 'Sans réforme : première année où la restructuration de la dette est forcée (dette au-delà de dette.restructuration.dette, ou emprunts nouveaux à dette.restructuration.taux), '
    + 'avec la prime de risque ordinaire (calme) et si les marchés paniquent (panique) ; null : pas d\'ici 2056. Seuils choisis, non estimés. '
    + 'Après cette année (calme), les intérêts, le solde, les taux et la dette n\'ont plus de sens et valent null ; le PIB et le solde primaire n\'en dépendent pas dans ce modèle.',
  reference: 'Trajectoire sans réforme : pib_md en Md€ courants, taux_emission_pct et prime_risque_pct en % par an, le reste en % du PIB. null après la restructuration.',
  reformes_types: 'Écart à la trajectoire sans réforme, mesure en vigueur en entier dès 2027, sauf l\'âge légal, qui monte en charge à partir de 2028 (hausse) ou 2029 (baisse). '
    + 'mesure_pct : montant avant toute réaction. reactions_pct : évitement de l\'impôt (pour la TVA, aussi les prestations indexées sur les prix), ou, pour les prestations et l\'âge légal, impôts perdus et autres prestations versées (comp.offset.*) ; '
    + 'les premières années, il contient aussi la baisse d\'activité qui passe ensuite dans le PIB. '
    + 'solde_primaire_pct contient en plus l\'effet du PIB et les allocations chômage. restructuration : comme ci-dessus, avec la mesure ; solde_pct et dette_pct valent null dès que l\'une des deux trajectoires a été restructurée. '
    + 'Ne pas déduire une baisse d\'une hausse par symétrie.',
}

// Arrondi à 6 décimales : gomme les écarts du dernier bit entre versions de Node. Une valeur non finie (qui deviendrait `null`) est refusée.
const r6 = (v) => {
  if (!Number.isFinite(v)) throw new Error(`fichier partagé : valeur non finie (${v})`)
  return Math.round(v * 1e6) / 1e6 + 0
}
const clean = (v) => {
  if (typeof v === 'number') return r6(v)
  if (Array.isArray(v)) return v.map(clean)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x)]))
  return v ?? null
}

const project = (levers) => projectScenario({ levers, horizon: 'trenteAns', phasingYears: 1 })
/** Cumul d'une ligne de la décomposition jusqu'à une année, en % du PIB de l'année. */
const cumul = (result, cle, year) => {
  const t = year - START_YEAR
  return 100 * result.decomposition.slice(1, t + 1).reduce((sum, d) => sum + d[cle], 0) / result.total[t].gdp
}

function gdpEffects(P) {
  const out = {}
  for (const lever of LEVERS) {
    const { id, unite } = lever
    // hausse d'une unité ; bas / haut du moteur sont ordonnés par le PIB, on revient à petite / grande ampleur
    const cas = ['bas', 'central', 'haut'].map((c) => supplyForCase(id, 1, P, undefined, c))
    const emploi = wedgeEmploymentPerUnit(id, P)
    const [bas, central, haut] = cas.map((c) => c?.sigma ?? 0)
    const signeIncertain = bas * haut < 0 // aucune direction établie : bas et haut sont alors rangés par le PIB
    const petitDabord = signeIncertain || Math.abs(bas) <= Math.abs(haut)
    if (!bas && !central && !haut && !emploi) continue
    const debut = (x) => START_YEAR + (effectiveRampFor(lever, x)?.start ?? 1)
    out[id] = {
      unite,
      debut: { hausse: debut(1), baisse: debut(-1) },
      offre: { low: petitDabord ? bas : haut, value: central, high: petitDabord ? haut : bas, L: cas[1]?.L ?? null, t0: cas[1]?.t0 ?? null },
      ...(lever.assietteSurPib ? { part_assiette: Object.fromEntries(SHARED_YEARS.map((y) => [y, lever.assiette(P, y - START_YEAR)])) } : {}),
      ...(signeIncertain ? { signe_incertain: true } : {}),
      emploi: emploi && { low: emploi.low, value: emploi.value, high: emploi.high, L: P['emploi.u.lag.coin'], t0: 0 },
    }
  }
  return out
}

/** Part du rendement perdue sans passer par le PIB (évitement ; pour la TVA, aussi les prestations indexées) une fois les effets installés, pour une hausse et une baisse d'une unité de chaque impôt. */
function longRunLosses() {
  const share = (id, x) => {
    const result = project({ [id]: x })
    const year = SHARED_YEARS.at(-1)
    return -cumul(result, 'comportement', year) / cumul(result, 'leviers', year)
  }
  // Certains leviers ne vont que dans un sens : `null` pour l'autre
  return Object.fromEntries(LEVERS.filter((l) => l.type === 'recette' && !l.sansMontant && !l.noteAnnuelle)
    .map(({ id, min, max }) => [id, { hausse: max > 0 ? share(id, 1) : null, baisse: min < 0 ? share(id, -1) : null }]))
}

/** Contenu du fichier partagé, calculé par le moteur avec les hypothèses par défaut. */
export function buildSharedAssumptions() {
  const P = resolveParams()
  const ref = project({})
  const base = ref.total
  const at = (rows, year) => rows[year - START_YEAR]
  /** Une grandeur qui dépend de la dette n'est publiée que jusqu'à la première restructuration des trajectoires citées. */
  const until = (year, value, ...results) => (results.some((r) => r.restructuring && year > r.restructuring.year) ? null : value)
  const crisis = (levers) => { const { calm, panic } = crisisYears({ levers, phasingYears: 1 }); return { calme: calm, panique: panic } }
  return clean({
    schemaVersion: SHARED_SCHEMA_VERSION,
    modele: 'budget_fr_sim_test',
    description: 'Hypothèses et résultats types du simulateur budgétaire. Fichier généré : npm run export:assumptions. Ne pas modifier à la main.',
    definitions: DEFINITIONS,
    parametres: Object.fromEntries(PARAMS.map((p) => [p.id, { value: p.value, low: p.low, high: p.high, unite: p.unit, statut: p.status }])),
    effets_pib: gdpEffects(P),
    pertes_long_terme: longRunLosses(),
    restructuration: crisis({}),
    reference: base.map((x) => ({
      annee: x.year, pib_md: x.gdp, solde_primaire_pct: 100 * x.primaryBalanceRatio,
      ...Object.fromEntries(Object.entries({
        interets_pct: x.interestRatio, solde_pct: x.balanceRatio, taux_emission_pct: x.newRate, prime_risque_pct: x.riskPremium, dette_pct: x.debtRatio,
      }).map(([k, v]) => [k, until(x.year, 100 * v, ref)])),
    })),
    reformes_types: STANDARD_REFORMS.map(({ id, levers }) => {
      const result = project(levers)
      return {
        id, levers, restructuration: crisis(levers),
        ecarts: SHARED_YEARS.map((annee) => {
          const a = at(result.total, annee), b = at(base, annee)
          return {
            annee, mesure_pct: cumul(result, 'leviers', annee), reactions_pct: cumul(result, 'comportement', annee),
            pib_pct: 100 * (a.gdp / b.gdp - 1), solde_primaire_pct: 100 * (a.primaryBalanceRatio - b.primaryBalanceRatio),
            solde_pct: until(annee, 100 * (a.balanceRatio - b.balanceRatio), ref, result), dette_pct: until(annee, 100 * (a.debtRatio - b.debtRatio), ref, result),
          }
        }),
      }
    }),
  })
}

/** Texte du fichier : une ligne par entrée, pour des différences lisibles en revue. */
export function serializeSharedAssumptions(data) {
  const block = (entries) => entries.map((e) => `    ${e}`).join(',\n')
  const parts = Object.entries(data).map(([k, v]) => {
    if (Array.isArray(v)) return `  ${JSON.stringify(k)}: [\n${block(v.map((x) => JSON.stringify(x)))}\n  ]`
    if (v && typeof v === 'object') return `  ${JSON.stringify(k)}: {\n${block(Object.entries(v).map(([id, x]) => `${JSON.stringify(id)}: ${JSON.stringify(x)}`))}\n  }`
    return `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`
  })
  return `{\n${parts.join(',\n')}\n}\n`
}
