// Bascule vers la capitalisation : flux de CapiModel, vérifiables à la main (docs/capitalisation-retraites.md).
import { describe, expect, it } from 'vitest'
import { projectScenario } from '../project.js'
import { replacedNote, yearlyNote } from '../../pages/budget/helpers.js'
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
    const r = run({ ...BASCULE, equinoxe: 100 }).total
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

  it('montants affichés en euros de 2025', () => {
    // 356,4 / 1,0286 × 0,9961 × 0,966 = 333
    expect(yearlyNote(LEVER_BY_ID.capitalisation, resolveParams(), [2027])).toMatch(/^[-−]333 en 2027$/)
  })
})
