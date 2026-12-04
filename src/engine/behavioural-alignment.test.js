import { describe, it, expect } from 'vitest'
import { projectScenario } from './project.js'
import { PARAM_BY_ID, resolveParams } from './params.js'

// Audit inter-dépôts du 4 déc. 2026, §3.2 : en mode microsimulé, l'effet d'offre E5 utilise l'élasticité réelle de policyengine-fr.
describe('Alignement comportemental sur policyengine-fr (offre.e_L.micro)', () => {
  const ySAt = (opts, t = 6) => projectScenario({ levers: { csg: 1 }, horizon: 'dixAns', ...opts }).total[t].yS

  it('paramètre catalogué : 0,15 (0,08–0,30), sous offre.e_L = 0,25', () => {
    const m = PARAM_BY_ID['offre.e_L.micro']
    expect([m.value, m.low, m.high, m.status]).toEqual([0.15, 0.08, 0.30, 'sourcé (calcul)'])
    expect(PARAM_BY_ID['offre.e_L'].value).toBe(0.25)
  })

  it('effet d\'offre proportionnel à e_L : micro = 0,15 / 0,25 du mode Day 1, dans les trois cas', () => {
    for (const ysCase of ['bas', 'central', 'haut']) {
      const off = ySAt({ microCalibration: 'off', ysCase })
      const micro = ySAt({ microCalibration: 'micro_emigration', ysCase })
      expect(off).toBeLessThan(0)
      const ratio = { central: 0.15 / 0.25, bas: PARAM_BY_ID['offre.e_L.micro'].high / PARAM_BY_ID['offre.e_L'].high, haut: PARAM_BY_ID['offre.e_L.micro'].low / PARAM_BY_ID['offre.e_L'].low }[ysCase]
      expect(micro / off).toBeCloseTo(ratio, 9)
    }
  })

  it('le mode « micro » (sans émigration) applique aussi l\'élasticité microsimulée', () => {
    expect(ySAt({ microCalibration: 'micro' })).toBeCloseTo(ySAt({ microCalibration: 'micro_emigration' }), 12)
  })

  it('une surcharge explicite de offre.e_L reste prioritaire en mode microsimulé', () => {
    const forced = ySAt({ microCalibration: 'micro_emigration', overrides: { 'offre.e_L': 0.25 } })
    expect(forced).toBeCloseTo(ySAt({ microCalibration: 'off' }), 12)
  })

  it('bornes de cas non forgeables : une surcharge à clé « # » est rejetée par resolveParams', () => {
    expect(() => resolveParams({ 'offre.e_L#low': 9 })).toThrow()
    expect(() => resolveParams({ 'offre.e_L#high': -1 })).toThrow()
  })

  it('une surcharge offre.e_L à undefined est rejetée en amont par resolveParams (pas de contournement silencieux)', () => {
    expect(() => resolveParams({ 'offre.e_L': undefined })).toThrow(/valeur invalide/)
  })
})
