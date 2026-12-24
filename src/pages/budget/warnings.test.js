import { describe, it, expect } from 'vitest'
import { WARNING_THRESHOLDS as W } from '../../config.js'
import { projectScenario } from '../../engine/project.js'
import { LEVERS } from '../../engine/levers.js'
import { PARAM_BY_ID } from '../../engine/params.js'
import { evaluateWarnings, interestShareOfRevenue, betaRegimeText, restructuringText, crisisPhrase } from './warnings.js'

/** Trajectoire synthétique : une ligne par année avec dette (en fraction du PIB), intérêts et recettes en Md€. */
const row = (year, debtPct, { interest = 100, revenue = 1000, interestPct = 5, balancePct = -5 } = {}) =>
  ({ year, debtRatio: debtPct / 100, interest, revenue, interestRatio: interestPct / 100, balanceRatio: balancePct / 100 })
const path = (debts, extra) => ({ total: debts.map((d, i) => row(2026 + i, d, typeof extra === 'function' ? extra(i) : extra)) })

describe('evaluateWarnings', () => {
  it('dette hors du domaine étudié : première année strictement au-dessus de 180 %', () => {
    expect(W.betaOutOfSampleDebtPct).toBe(180)
    expect(evaluateWarnings(path([120, 150, 180]))).toEqual({ betaRegime: null, restructuring: null })
    expect(evaluateWarnings(path([120, 180, 185, 260])).betaRegime).toMatchObject({ year: 2028, t: 2 })
  })
  it('restructuration : reprise du moteur, avec la part des recettes absorbée par les intérêts', () => {
    const result = { ...path([120, 200, 251], { interest: 300, revenue: 1000 }), restructuring: { year: 2028, t: 2, debtPct: 251, ratePct: 8, cause: 'dette' } }
    expect(evaluateWarnings(result).restructuring).toEqual({ year: 2028, t: 2, debtPct: 251, ratePct: 8, cause: 'dette', interestSharePct: 30 })
  })
  it('valeurs non finies ou recettes nulles : pas de faux avertissement', () => {
    expect(evaluateWarnings({ total: [{ year: 2026, debtRatio: NaN, interest: NaN, revenue: NaN }] })).toEqual({ betaRegime: null, restructuring: null })
    expect(interestShareOfRevenue({ interest: 10, revenue: 0 })).toBeNull()
    expect(interestShareOfRevenue({ interest: 10, revenue: 40 })).toBe(25)
  })
})

describe('textes', () => {
  it('restructuration par la dette ou par le taux, seuils lus dans les paramètres', () => {
    const byDebt = restructuringText({ year: 2049, cause: 'dette', debtPct: 250.5, ratePct: 7.58, interestSharePct: 29 })
    expect(byDebt).toContain('vers 2049')
    expect(byDebt).toContain(`${PARAM_BY_ID['dette.restructuration.dette'].value} % du PIB`)
    expect(byDebt).toContain('7,6 %')
    expect(byDebt).toContain('29 % des recettes publiques')
    const byRate = restructuringText({ year: 2044, cause: 'taux', debtPct: 222, ratePct: 15, interestSharePct: null })
    expect(byRate).toContain('14,5 %')
    expect(byRate).toContain('222 % du PIB')
    expect(byRate).not.toContain('recettes publiques')
  })
  it('dette hors du domaine étudié : dit que c\'est une hypothèse', () => {
    expect(betaRegimeText({ year: 2042, debtPct: 183 })).toContain('c\'est une hypothèse, pas une estimation')
  })
  it('phrase de crise : les quatre cas', () => {
    expect(crisisPhrase({ calm: 2049, panic: 2044 })).toBe('restructuration forcée vers 2049, ou 2044 si les marchés paniquent')
    expect(crisisPhrase({ calm: 2049, panic: 2049 })).toBe('restructuration forcée vers 2049')
    expect(crisisPhrase({ calm: null, panic: 2050 })).toBe('pas de restructuration forcée d\'ici 2056, mais vers 2050 si les marchés paniquent')
    expect(crisisPhrase({ calm: null, panic: null })).toBe('pas de restructuration forcée d\'ici 2056, même si les marchés paniquent')
  })
})

describe('moteur : recettes et avertissements de bout en bout', () => {
  it('recettes 2026 de référence ≈ part de recettes APU de 2025 × PIB ; intérêts / recettes ≈ 5 % en 2026', () => {
    const r = projectScenario({})
    expect(r.total[0].revenue).toBeCloseTo((1562.5 / 2991) * r.total[0].gdp, 6)
    expect(interestShareOfRevenue(r.total[0])).toBeGreaterThan(4)
    expect(interestShareOfRevenue(r.total[0])).toBeLessThan(6)
  })
  it('un levier de recette augmente les recettes de son effet ex post ; une dépense ne les touche pas', () => {
    const ref = projectScenario({}).total[3].revenue
    const tva = projectScenario({ levers: { tva_normal: 2 } }).total[3]
    expect(tva.revenue - ref).toBeGreaterThan(10) // 2 pts ≈ 15 Md€ moins la baisse du PIB
    const dep = projectScenario({ levers: { dep_defense: 10 } }).total[3]
    const gdpEffect = (dep.gdp - projectScenario({}).total[3].gdp) * (1562.5 / 2991)
    expect(dep.revenue - ref).toBeCloseTo(gdpEffect, 6)
  })
  it('référence 10 ans : aucun avertissement ; pires mesures sur 30 ans : dette hors du domaine étudié, puis restructuration', () => {
    expect(evaluateWarnings(projectScenario({ horizon: 'dixAns' }))).toEqual({ betaRegime: null, restructuring: null })
    const worst = Object.fromEntries(LEVERS.map((l) => [l.id, l.signe > 0 ? l.min : l.max]))
    const r = projectScenario({ horizon: 'trenteAns', levers: worst })
    const w = evaluateWarnings(r)
    expect(w.betaRegime.year).toBeLessThan(w.restructuring.year)
    expect(w.restructuring.year).toBeLessThan(2049)
    for (const x of r.total) expect(Number.isFinite(x.revenue)).toBe(true)
  })
})
