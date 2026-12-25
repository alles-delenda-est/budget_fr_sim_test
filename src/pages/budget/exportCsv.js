// Export CSV du scénario courant et de la référence, année par année. Fonctions pures (testées dans exportCsv.test.js) ;
// le téléchargement lui-même est dans downloadCsv. Format pour Excel français : séparateur « ; », virgule décimale,
// UTF-8 avec BOM, fins de ligne CRLF.

import { LEVERS } from '../../engine/levers.js'
import { decomposeAtYear, rowAt, lastValidIdx, OWN_CALENDAR_NOTE, replacedNote } from './helpers.js'

const SEP = ';'
const EOL = '\r\n'
const BOM = '\uFEFF'
const FORMULA_TRIGGER = /^\s*[=+\-@]|^[\t\r\n]/

/** Nombre avec virgule décimale et sans séparateur de milliers ; cellule vide si la valeur n'est pas un nombre fini. */
export function csvNumber(v, decimals = 3) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return ''
  const r = Number(v.toFixed(decimals))
  return String(Math.abs(r) < 1e-12 ? 0 : r).replace('.', ',')
}

/** Cellule de texte : neutralise les préfixes de formule tableur (CWE-1236) et protège « ; », guillemets ou sauts de ligne. */
export function csvText(s) {
  let t = String(s ?? '')
  if (FORMULA_TRIGGER.test(t)) t = `'${t}`
  return /[;"\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
}

const KIND_SUM = ['macro', 'statique', 'comportement', 'demande', 'offre', 'inflation', 'interets']

export const COLUMNS = [
  'Année',
  'PIB scénario (Md€)', 'Solde scénario (% du PIB)', 'Dette scénario (% du PIB)', 'Intérêts scénario (Md€)', 'Chômage scénario (%)',
  'PIB référence (Md€)', 'Solde référence (% du PIB)', 'Dette référence (% du PIB)', 'Intérêts référence (Md€)', 'Chômage référence (%)',
  'Écart de solde total (Md€)',
  'Cause : hypothèses macroéconomiques et énergies fossiles (Md€)',
  'Cause : mesures, effet statique (Md€)', 'Cause : réaction comportementale et reports (Md€)', 'Cause : demande (Md€)',
  'Cause : effets d\'offre (Md€)', 'Cause : inflation endogène (Md€)', 'Cause : intérêts (Md€)',
]

export const COLUMNS_VS_A = [
  'Année',
  'PIB scénario B (Md€)', 'Solde scénario B (% du PIB)', 'Dette scénario B (% du PIB)', 'Intérêts scénario B (Md€)', 'Chômage scénario B (%)',
  'PIB scénario A (Md€)', 'Solde scénario A (% du PIB)', 'Dette scénario A (% du PIB)', 'Intérêts scénario A (Md€)', 'Chômage scénario A (%)',
  'Écart de solde total B − A (Md€)',
  'Cause : hypothèses macroéconomiques et énergies fossiles (Md€)',
  'Cause : mesures, effet statique (Md€)', 'Cause : réaction comportementale et reports (Md€)', 'Cause : demande (Md€)',
  'Cause : effets d\'offre (Md€)', 'Cause : inflation endogène (Md€)', 'Cause : intérêts (Md€)',
]

/** Lignes numériques du tableau, une par année (2026 comprise). Ratios en %, montants en Md€. Cellules vides après une restructuration forcée. */
export function buildExportRows(result, reference, eps, epsOffre) {
  const last = lastValidIdx(result, reference)
  return result.years.map((year, t) => {
    const r = rowAt(result, t)
    const b = rowAt(reference, t)
    const d = t <= last ? decomposeAtYear(result, reference, t, eps, epsOffre) : null
    const byKind = Object.fromEntries(KIND_SUM.map((k) => [k, d ? d.lines.filter((l) => l.kind === k).reduce((s, l) => s + l.montant, 0) : null]))
    return [
      year,
      r.gdp, r.balanceRatio * 100, r.debtRatio * 100, r.interest, r.unemployment,
      b.gdp, b.balanceRatio * 100, b.debtRatio * 100, b.interest, b.unemployment,
      d ? d.ecart : null,
      byKind.macro, byKind.statique, byKind.comportement, byKind.demande, byKind.offre, byKind.inflation, byKind.interets,
    ]
  })
}

/**
 * Contenu complet du CSV (avec BOM) : bloc d'en-tête (version, lien, horizon, cas, variante macro éventuelle, dynamiques avancées, crise de la dette, modules actifs, leviers),
 * ligne vide, tableau. `modules` : [[libellé du module, réglage]] des modules actifs (p. ex. taxe sur la valeur du sol).
 */
export function buildCsv({ stamp, url, horizonLabel, ysCase, phasingYears = 1, macroLabel = null, stressLabel = null, dynamicsLabel = null, crisisLabel = null, pinnedMeta = null, modules = [], modulesActifs = [], values, rows, columns = COLUMNS }) {
  const headerRows = [
    [pinnedMeta ? 'Simulateur Budget France : comparaison scénario B vs scénario A' : 'Simulateur Budget France : export du scénario'],
    ['Version', stamp],
    ['Lien du scénario', url],
    ['Horizon', horizonLabel],
    ['Cas des effets d\'offre', ysCase],
  ]
  if (Number.isInteger(phasingYears) && phasingYears > 1) {
    headerRows.push(['Montée en charge des leviers', `Progressive sur ${phasingYears} ans (2027–${2026 + phasingYears}, ${OWN_CALENDAR_NOTE})`])
  }
  if (macroLabel) headerRows.push(['Hypothèses macroéconomiques', macroLabel])
  if (stressLabel) headerRows.push(['Choc macroéconomique (stress-test)', stressLabel])
  if (dynamicsLabel) headerRows.push(['Dynamiques avancées', dynamicsLabel])
  if (crisisLabel) headerRows.push(['Crise de la dette', crisisLabel])
  if (pinnedMeta) {
    headerRows.push(['Scénario épinglé (A)', pinnedMeta.label])
    if (pinnedMeta.summary) headerRows.push(['Réglages scénario A', pinnedMeta.summary])
  }
  for (const m of modules ?? []) headerRows.push(m.map(String))
  const leverHeading = Number.isInteger(phasingYears) && phasingYears > 1
    ? `Leviers (étalés sur ${phasingYears} ans [2027–${2026 + phasingYears}], âge légal dès 2028 en hausse [2028–2034] ou 2029 en baisse [2029–2033], économies sur l'État sur 6 ans, Équinoxe 2025 sur 10 ans, successions sur 2 ans, capitalisation entière dès 2027)`
    : 'Leviers (dès 2027, âge légal dès 2028 en hausse [2028–2034] ou 2029 en baisse [2029–2033], économies sur l\'État sur 6 ans, Équinoxe 2025 sur 10 ans, successions sur 2 ans, capitalisation entière dès 2027)'
  headerRows.push([leverHeading])
  const lines = headerRows.map((cells) => cells.map(csvText).join(SEP))
  const active = LEVERS.filter((l) => typeof values?.[l.id] === 'number' && Number.isFinite(values[l.id]) && values[l.id] !== 0)
  if (active.length === 0) {
    const why = modules?.length ? 'Aucun levier actif (modules seuls)' : stressLabel ? 'Aucun levier actif (stress-test macroéconomique seul)' : macroLabel ? 'Aucun levier actif (comparateur macroéconomique seul)' : 'Aucun levier actif (scénario identique à la référence)'
    lines.push(csvText(why))
  }
  for (const l of active) lines.push([csvText(l.titre), csvNumber(values[l.id], 2), csvText(l.unite), ...(replacedNote(l, modulesActifs, values) ? [csvText(replacedNote(l, modulesActifs, values))] : [])].join(SEP))
  lines.push('')
  lines.push(columns.map(csvText).join(SEP))
  for (const row of rows) lines.push(row.map((v, i) => (i === 0 ? String(v) : csvNumber(v))).join(SEP))
  return BOM + lines.join(EOL) + EOL
}

/** Déclenche le téléchargement d'un texte CSV (Blob + lien « download »). */
export function downloadCsv(content, filename) {
  // Neutralise séparateurs de chemin et caractères de contrôle (cohérent avec exportBrief.js).
  // eslint-disable-next-line no-control-regex
  const safeName = String(filename ?? '').replace(/[/\\:*?"<>|\x00-\x1f\x7f]+/g, '-').replace(/^\.+/, '').slice(0, 120) || 'export-budget.csv'
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = safeName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
