// Bascule vers la capitalisation : flux de CapiModel, vérifiables à la main (docs/capitalisation-retraites.md).
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { projectScenario } from '../project.js'
import { evaluateFiscalTargets, extremeChoice, replacedNote, yearlyNote } from '../../pages/budget/helpers.js'
import { buildBriefData, formatBriefMarkdown } from '../../pages/budget/exportBrief.js'
import { PolicyBriefPrint } from '../../pages/budget/PolicyBriefPrint.jsx'
import { computeIncidenceAtYear } from '../../pages/budget/incidence.js'
import { computeStageBIncidence } from '../../pages/budget/incidence-stage-b.js'
import { LEVER_BY_ID } from '../levers.js'
import { resolveParams } from '../params.js'

const run = (levers) => projectScenario({ levers, horizon: 'trenteAns' })
const BASCULE = { capitalisation: 1, capi_prelevements: 1 }

describe('retraites par capitalisation', () => {
  it.each([[2027, -354, 9], [2040, -476, 456], [2050, -523, 544], [2056, -423, 519]])('%d : coût %d Md€, prélèvements %d Md€ (euros courants)', (year, cout, preleve) => {
    const r = run(BASCULE).total[year - 2026]
    expect(r.byInstrument.capitalisation.exPost).toBeGreaterThan(cout - 1.5)
    expect(r.byInstrument.capitalisation.exPost).toBeLessThan(cout + 1.5)
    expect(Math.abs(r.byInstrument.capi_prelevements.exPost - preleve)).toBeLessThan(1.5)
  })

  it('même dette que france-2040-sim avec Équinoxe 2025, à 0,5 point près jusqu\'en 2040', () => {
    // france-2040-sim ne compte pas encore la baisse des taxes sur les énergies fossiles : comparaison sans elle. Ses dettes, avec la même hausse des recettes (ref.derive.recettes).
    const r = projectScenario({ levers: { ...BASCULE, equinoxe: 100 }, horizon: 'trenteAns', overrides: { 'ref.accises_fossiles': 0 } }).total
    for (const [year, dette] of [[2027, 130.63], [2032, 167.1], [2040, 224.94]]) expect(Math.abs(100 * r[year - 2026].debtRatio - dette), String(year)).toBeLessThan(0.5)
  })

  it('ni demande ni effet propre sur le PIB : le PIB ne bouge pas', () => {
    const [r, ref] = [run(BASCULE), run({})]
    r.total.forEach((y, t) => expect(y.gdp).toBeCloseTo(ref.total[t].gdp, 6))
  })

  it('les prélèvements seuls ne font rien, et le panneau le dit', () => {
    expect(run({ capi_prelevements: 1 }).total[14].byInstrument).toEqual({})
    expect(replacedNote(LEVER_BY_ID.capi_prelevements, [], {})).toContain('sans effet sans')
    expect(replacedNote(LEVER_BY_ID.capi_prelevements, [], BASCULE)).toBeNull()
  })

  it('montants affichés à PIB de 2025', () => {
    // 356,4 / 1,0286 × 0,9961 × 0,966 = 333
    expect(yearlyNote(LEVER_BY_ID.capitalisation, resolveParams(), [2027])).toMatch(/^[-−]333 en 2027$/)
  })

  it('note de synthèse : montant de la dernière année, pas des cotisations entières qui s\'annulent', () => {
    const P = resolveParams()
    const h = (levers) => projectScenario({ levers, horizon: 'jusqua2040' })
    const result = h(BASCULE)
    const data = buildBriefData({ result, reference: h({}), values: BASCULE, horizon: 'jusqua2040', P, targets: evaluateFiscalTargets(result, P), incidence: computeIncidenceAtYear(result, 1, P) })
    // Cotisations 356,4 / 1,0286 × 0,9961^t ; parts nettes de CapiModel : petit coût en 2040, jamais zéro.
    const fin = data.endYear ?? data.decomposition.endYear
    expect(data.permanent).toBe(`en ${fin}`)
    expect(data.totalExAnteMd).toBeLessThan(-5)
    expect(data.measures[0].exAnteMd).toBeGreaterThan(-346)
    expect(data.measures[0].calendar).toBe('Entière dès 2027')
    expect(formatBriefMarkdown(data)).toContain('compte bloqué')
    // Version imprimée : mêmes mentions que la version à télécharger.
    const imprime = renderToString(createElement(PolicyBriefPrint, { data })).replace(/<!-- -->/g, '')
    expect(imprime).toContain('compte bloqué')
    expect(imprime).toContain(`Total ex ante en ${fin}`)
    expect(imprime).not.toContain('régime permanent')
  })

  it('« Qui paie ? » : les moyennes par ménage et par emploi laissent la capitalisation de côté', () => {
    const P = resolveParams()
    const inc = (levers) => computeIncidenceAtYear(run(levers), 1, P)
    expect(inc(BASCULE).benchmarks.filter((b) => ['total_per_household', 'g123_per_household', 'g1_per_job'].includes(b.id))).toEqual([])
    expect(inc(BASCULE).capiNote).toContain('compte bloqué')
    expect(inc({ ir: 10 }).capiNote).toBeNull()
    const valeur = (levers) => inc(levers).benchmarks.find((b) => b.id === 'total_per_household').valueEur
    expect(valeur({ ...BASCULE, ir: 10 })).toBeCloseTo(valeur({ ir: 10 }), 4)
  })

  it('« Qui paie ? » : la mention reste affichée même quand coût et prélèvements se compensent', () => {
    // Même trajectoire pour les deux flux : leur somme est nulle chaque année, alors que des centaines de Md€ se déplacent.
    const egaux = { 'capi.prelevements': resolveParams()['capi.cout'] }
    const r = projectScenario({ levers: BASCULE, horizon: 'trenteAns', overrides: egaux })
    for (const t of [1, 19, 30]) {
      const b = r.total[t].byInstrument
      expect(b.capitalisation.exAnte + b.capi_prelevements.exAnte).toBeCloseTo(0, 6)
      expect(computeIncidenceAtYear(r, t, resolveParams(egaux)).capiNote).toContain('compte bloqué')
    }
  })

  it('« Tout au maximum » garde le réglage du lecteur pour la capitalisation', () => {
    expect(extremeChoice('max', {})).toMatchObject({ capitalisation: 0, capi_prelevements: 0, ir: LEVER_BY_ID.ir.max })
    expect(extremeChoice('min', BASCULE)).toMatchObject(BASCULE)
  })

  it('prélèvements sans capitalisation : hors du taux de couverture de la microsimulation', () => {
    const P = resolveParams()
    const part = (values) => computeStageBIncidence({ values, P }).coveragePct
    expect(part({ tva_normal: 1, capi_prelevements: 1 })).toBe(part({ tva_normal: 1 }))
  })
})
