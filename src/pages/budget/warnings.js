// Avertissements sur la dette : fonctions pures (testées dans warnings.test.js).
// Restructuration forcée : calculée par le moteur (`result.restructuring`, seuils dette.restructuration.*).
// Dette hors du domaine étudié (β) : seuil dans src/config.js.

import { WARNING_THRESHOLDS as W } from '../../config.js'
import { fmt } from './helpers.js'
import { PARAM_BY_ID } from '../../engine/params.js'
import { HORIZONS } from '../../engine/project.js'

const LAST_YEAR = HORIZONS.trenteAns.endYear

/** Part des intérêts dans les recettes publiques (%), ou null si les recettes ne sont pas un nombre positif. Recettes : voir `revenue` dans project.js. */
export const interestShareOfRevenue = (row) =>
  Number.isFinite(row.interest) && Number.isFinite(row.revenue) && row.revenue > 0 ? (100 * row.interest) / row.revenue : null

/**
 * Avertissements du scénario : `betaRegime`, première année où la dette dépasse `betaOutOfSampleDebtPct` % du PIB ;
 * `restructuring`, année de restructuration forcée trouvée par le moteur, avec la part des recettes absorbée par les intérêts.
 */
export function evaluateWarnings(result) {
  const over = result.total.findIndex((row) => 100 * row.debtRatio > W.betaOutOfSampleDebtPct)
  const row = result.total[over]
  const crisis = result.restructuring ?? null
  return {
    betaRegime: row ? { year: row.year, t: over, debtPct: 100 * row.debtRatio } : null,
    restructuring: crisis && { ...crisis, interestSharePct: interestShareOfRevenue(result.total[crisis.t]) },
  }
}

/** Texte de l'indicateur « dette hors du domaine étudié » (> 180 % du PIB, §12 Q3 / D-P4). */
export const betaRegimeText = (w) =>
  `Dès ${w.year} (dette à ${fmt(w.debtPct, 0)} % du PIB), la dette dépasse les niveaux étudiés par la recherche (40 à ${W.betaOutOfSampleDebtPct} % du PIB ; Pamies et al. 2021, Kirpson et Staehr 2025). Au-delà, le simulateur prolonge la même hausse des taux par point de dette : c'est une hypothèse, pas une estimation.`

/** Texte de la restructuration forcée : année, seuil franchi, poids des intérêts. */
export function restructuringText(w) {
  const why = w.cause === 'dette'
    ? `la dette dépasserait ${fmt(PARAM_BY_ID['dette.restructuration.dette'].value, 0)} % du PIB, avec des emprunts nouveaux à ${fmt(w.ratePct, 1)} %`
    : `les emprunts nouveaux coûteraient ${fmt(w.ratePct, 1)} % par an (seuil : ${fmt(PARAM_BY_ID['dette.restructuration.taux'].value, 1)} %), avec une dette à ${fmt(w.debtPct, 0)} % du PIB`
  const share = Number.isFinite(w.interestSharePct) ? ` Les intérêts absorberaient ${fmt(w.interestSharePct, 0)} % des recettes publiques.` : ''
  return `Restructuration forcée de la dette vers ${w.year} : ${why}.${share} Plus aucun prêteur ne suivrait : les courbes et les chiffres s'arrêtent à cette année.`
}

/** Phrase courte sur la crise de la dette d'ici 2056 (`years` : voir crisisYears dans project.js). */
export function crisisPhrase({ calm, panic }) {
  if (calm !== null) return `restructuration forcée vers ${calm}${panic !== null && panic !== calm ? `, ou ${panic} si les marchés paniquent` : ''}`
  if (panic !== null) return `pas de restructuration forcée d'ici ${LAST_YEAR}, mais vers ${panic} si les marchés paniquent`
  return `pas de restructuration forcée d'ici ${LAST_YEAR}, même si les marchés paniquent`
}
