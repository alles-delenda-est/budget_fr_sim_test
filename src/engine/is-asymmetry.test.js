// IS : recalibrage France (η = 0,8) et réaction asymétrique hausse / baisse (décisions de Patrick du 7 déc. 2026).
import { describe, it, expect } from 'vitest'
import { leverTheta, LEVER_BY_ID } from './levers.js'
import { resolveParams, PARAM_BY_ID } from './params.js'

const IS = LEVER_BY_ID.is

describe('IS : semi-élasticité France et asymétrie hausse / baisse', () => {
  const P = resolveParams()

  it('centre η = 0,8 (θ = 0,20 à 25 %), fourchette 0,15–0,30 ; asymétrie 0,5 (0–1)', () => {
    expect(PARAM_BY_ID['comp.theta.is']).toMatchObject({ value: 0.2, low: 0.15, high: 0.3 })
    expect(PARAM_BY_ID['comp.is.asym_baisse']).toMatchObject({ value: 0.5, low: 0, high: 1 })
  })

  it('hausse : θ = η × τ1, sans asymétrie', () => {
    expect(leverTheta(IS, 1, P)).toBeCloseTo(0.8 * 0.26, 12)
    expect(leverTheta(IS, 5, P)).toBeCloseTo(0.8 * 0.30, 12)
  })

  it('baisse : θ = asym × η × τ1 (une baisse rapatrie moitié moins qu’une hausse ne fait partir)', () => {
    expect(leverTheta(IS, -1, P)).toBeCloseTo(0.5 * 0.8 * 0.24, 12)
    expect(leverTheta(IS, -5, P)).toBeCloseTo(0.5 * 0.8 * 0.20, 12)
  })

  it('bornes : asym 1 = symétrie, asym 0 = aucun retour ; valeurs hors bornes ramenées dans [0, 1]', () => {
    const sym = resolveParams({ 'comp.is.asym_baisse': 1 })
    expect(leverTheta(IS, -5, sym)).toBeCloseTo(0.8 * 0.20, 12)
    expect(leverTheta(IS, -5, resolveParams({ 'comp.is.asym_baisse': 0 }))).toBe(0)
    expect(leverTheta(IS, -5, { ...P, 'comp.is.asym_baisse': 3 })).toBeCloseTo(0.8 * 0.20, 12)
    expect(leverTheta(IS, -5, { ...P, 'comp.is.asym_baisse': -1 })).toBe(0)
    expect(leverTheta(IS, -5, { ...P, 'comp.is.asym_baisse': Number.NaN })).toBeCloseTo(0.8 * 0.20, 12)
  })

  it('aucun autre levier n’est concerné, sauf le prélèvement forfaitaire', () => {
    for (const l of Object.values(LEVER_BY_ID)) if (!['is', 'pfu'].includes(l.id)) expect(l.theta?.asymBaisse).toBeUndefined()
  })
})

describe('IS : asymétrie à travers leversToInstruments (rampe, horizon 30 ans)', async () => {
  const { leversToInstruments } = await import('./levers.js')
  const P = resolveParams()
  it('baisse de 10 pts étalée sur 5 ans : θ reste celui d’une baisse à chaque année de la rampe, fini sur 30 ans', () => {
    const th = leversToInstruments({ is: -10 }, P, 30, undefined, { phasingYears: 5 })[0].theta
    expect(th[0]).toBe(0)
    for (let t = 1; t <= 30; t++) {
      const r = Math.min(1, t / 5)
      expect(th[t]).toBeCloseTo(0.5 * 0.8 * (0.25 - 0.10 * r), 12)
      expect(Number.isFinite(th[t])).toBe(true)
    }
  })
  it('hausse de 10 pts : aucune asymétrie, même étalée', () => {
    const th = leversToInstruments({ is: 10 }, P, 30, undefined, { phasingYears: 5 })[0].theta
    expect(th[30]).toBeCloseTo(0.8 * 0.35, 12)
  })
})
