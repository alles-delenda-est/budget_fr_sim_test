// Gains de productivité de l'intelligence artificielle : option du lecteur, éteinte par défaut (docs/gains-ia.md).
import { START_YEAR } from './project.js'

/** Part des gains que la France obtient : captation actuelle, relevée par la réforme de l'énergie et des permis (0 à 1), sous un plafond. */
export function aiCapture(P, reforme = 0) {
  const r = Number.isFinite(reforme) ? Math.min(1, Math.max(0, reforme)) : 0
  const base = P['ia.captation']
  const plafond = Math.max(base, P['ia.captation.plafond'])
  return Math.min(plafond, base + (plafond - base) * P['ia.poids.energie_permis'] * r)
}

/**
 * Niveau de PIB gagné chaque année (fraction), t = 0 pour 2026. La hausse annuelle suit une courbe en cloche autour de `ia.annee_pointe`,
 * dont l'aire vaut dix années de pointe ; après `ia.derniere_annee`, le niveau reste acquis.
 */
export function aiLevel(P, nYears, reforme = 0) {
  if (!(P['ia.actif'] > 0)) return Array.from({ length: nYears + 1 }, () => 0)
  const part = P['ia.actif'] * aiCapture(P, reforme)
  const s = P['ia.largeur']
  if (!(s > 0)) return Array.from({ length: nYears + 1 }, () => 0) // étalement nul ou négatif : pas de courbe, donc pas de gain
  let cumul = 0
  return Array.from({ length: nYears + 1 }, (_, t) => {
    const annee = START_YEAR + t
    if (annee <= P['ia.derniere_annee']) {
      cumul += (P['ia.pointe'] / 100) * part * Math.exp(-0.5 * ((annee - P['ia.annee_pointe']) / s) ** 2) * (10 / (s * Math.sqrt(2 * Math.PI)))
    }
    return cumul
  })
}
