// Fichier partagé des hypothèses économiques : public/data/economic-assumptions.json.
//
// Ce simulateur est la source des hypothèses économiques communes ; les autres dépôts (france-2040-sim) lisent ce fichier à un
// commit épinglé au lieu de recopier les valeurs à la main. Le fichier est GÉNÉRÉ (`npm run export:assumptions`) à partir du
// catalogue et du moteur ; un test échoue s'il n'est plus à jour. Il ne contient ni date ni commit : une différence dans ce
// fichier est toujours une différence d'hypothèse ou de résultat.
//
// - parametres : tout le catalogue (valeur, bas, haut, unité, statut). Les sources restent dans params.js.
// - effets_pib : effet de long terme de chaque mesure sur le PIB, en % du PIB par unité de levier. `offre` : σ (E5) ;
//   `emploi` : emplois liés au coût du travail (E12). Ils s'additionnent. low / value / high : petite / centrale / grande ampleur.
// - reference : trajectoire sans réforme.
// - reformes_types : écart à la référence de réformes simples, pour comparer un autre moteur à celui-ci. `mesure_pct` : montant
//   avant toute réaction ; `comportement_pct` : perte due aux réactions des contribuables, hors PIB (% du PIB).
import { LEVERS } from './levers.js'
import { PARAMS, resolveParams } from './params.js'
import { START_YEAR, projectScenario } from './project.js'
import { supplyForCase } from './supply.js'
import { wedgeEmploymentPerUnit } from './unemployment.js'

export const SHARED_SCHEMA_VERSION = 1
/** Années des résultats : 1, 5, 10 et 30 ans, plus 2040. */
export const SHARED_YEARS = [2027, 2031, 2036, 2040, 2056]

/** Réformes simples, une mesure chacune, dans l'unité du levier. */
export const STANDARD_REFORMS = [
  { id: 'tva_normal_plus_1', levers: { tva_normal: 1 } },
  { id: 'csg_plus_1', levers: { csg: 1 } },
  { id: 'ir_plus_10', levers: { ir: 10 } },
  { id: 'is_moins_5', levers: { is: -5 } },
  { id: 'cotis_patronales_moins_1', levers: { cotis_patronales: -1 } },
  { id: 'assurance_chomage_moins_10', levers: { travail_assurance_chomage: -10 } },
  { id: 'age_legal_plus_1', levers: { age_legal: 1 } },
  { id: 'indexation_pensions_moins_1', levers: { indexation_pensions: -1 } },
]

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
  for (const { id, unite } of LEVERS) {
    // hausse d'une unité ; bas / haut du moteur sont ordonnés par le PIB, on revient à petite / grande ampleur
    const cas = ['bas', 'central', 'haut'].map((c) => supplyForCase(id, 1, P, undefined, c))
    const emploi = wedgeEmploymentPerUnit(id, P)
    if (!cas[1] && !emploi) continue
    const [bas, central, haut] = cas.map((c) => c?.sigma ?? 0)
    const petitDabord = Math.abs(bas) <= Math.abs(haut)
    if (!bas && !central && !haut && !emploi) continue
    out[id] = {
      unite,
      offre: { low: petitDabord ? bas : haut, value: central, high: petitDabord ? haut : bas, L: cas[1]?.L ?? null, t0: cas[1]?.t0 ?? null },
      emploi: emploi && { low: emploi.low, value: emploi.value, high: emploi.high, L: P['emploi.u.lag.coin'], t0: 0 },
    }
  }
  return out
}

/** Contenu du fichier partagé, calculé par le moteur avec les hypothèses par défaut. */
export function buildSharedAssumptions() {
  const P = resolveParams()
  const base = project({}).total
  const at = (rows, year) => rows[year - START_YEAR]
  return clean({
    schemaVersion: SHARED_SCHEMA_VERSION,
    modele: 'budget_fr_sim_test',
    description: 'Hypothèses et résultats types du simulateur budgétaire. Fichier généré : npm run export:assumptions. Ne pas modifier à la main.',
    parametres: Object.fromEntries(PARAMS.map((p) => [p.id, { value: p.value, low: p.low, high: p.high, unite: p.unit, statut: p.status }])),
    effets_pib: gdpEffects(P),
    reference: base.map((x) => ({
      annee: x.year, pib_md: x.gdp, solde_primaire_pct: 100 * x.primaryBalanceRatio, interets_pct: 100 * x.interestRatio,
      solde_pct: 100 * x.balanceRatio, taux_emission_pct: 100 * x.newRate, prime_risque_pct: 100 * x.riskPremium, dette_pct: 100 * x.debtRatio,
    })),
    reformes_types: STANDARD_REFORMS.map(({ id, levers }) => {
      const result = project(levers)
      return {
        id, levers,
        ecarts: SHARED_YEARS.map((annee) => {
          const a = at(result.total, annee), b = at(base, annee)
          return {
            annee, mesure_pct: cumul(result, 'leviers', annee), comportement_pct: cumul(result, 'comportement', annee),
            pib_pct: 100 * (a.gdp / b.gdp - 1), solde_primaire_pct: 100 * (a.primaryBalanceRatio - b.primaryBalanceRatio),
            solde_pct: 100 * (a.balanceRatio - b.balanceRatio), dette_pct: 100 * (a.debtRatio - b.debtRatio),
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
