import { describe, it, expect } from 'vitest'
import { projectScenario } from './project.js'
import { recoveredTheta, LEVER_BY_ID } from './levers.js'
import { resolveParams, PARAM_BY_ID } from './params.js'
import { microBehavioralForLever } from './microsim-snapshot.js'
import { paramIdsFor } from '../pages/budget/helpers.js'

// Externalité fiscale de l'IR (comp.recup.ir, décision de Patrick du 7 déc. 2026) :
// θ' = θ − κ × max(0, θ_ETI − θ_réel), κ = part de la perte non réelle récupérée sur d'autres impôts.
const IR = LEVER_BY_ID.ir
const exPost2036 = (mc, overrides = {}, x = 10) =>
  projectScenario({ levers: { ir: x }, horizon: 'dixAns', microCalibration: mc, overrides }).total.at(-1).byInstrument.ir

describe('Part récupérée κ de l\'IR (externalité fiscale)', () => {
  it('catalogue : centre 0,20, fourchette 0,10–0,35, sources citées', () => {
    const q = PARAM_BY_ID['comp.recup.ir']
    expect([q.low, q.value, q.high]).toEqual([0.1, 0.2, 0.35])
    expect(q.source).toMatch(/Saez, Slemrod et Giertz/)
    expect(q.source).toMatch(/Follow the money/)
    expect(q.source).toMatch(/Lefebvre, Lehmann et Sicsic/)
    expect(q.source).toMatch(/décision de Patrick du 7 déc\. 2026/)
  })

  it('exemple chiffré : IR +10 %, instantané microsimulé, κ = 0,20', () => {
    const P = resolveParams()
    // θ_total 0,6423 ; θ_ETI 0,6387 ; θ_réel 0,3274 → 0,6423 − 0,20 × 0,3113 = 0,58004
    expect(recoveredTheta(IR, 0.6423, 0.6387, 0.3274, P)).toBeCloseTo(0.58004, 10)
    // Mode Day 1 : θ 0,354, θ_réel 0,258 → 0,354 − 0,20 × 0,096 = 0,3348
    expect(recoveredTheta(IR, 0.354, 0.354, 0.258, P)).toBeCloseTo(0.3348, 10)
  })

  it('cas limites : rien de non réel, κ hors bornes, valeurs non finies, levier sans paramètre', () => {
    const P = resolveParams()
    expect(recoveredTheta(IR, 0.3, 0.3, 0.4, P)).toBe(0.3) // θ_réel ≥ θ_ETI : rien à récupérer
    expect(recoveredTheta(IR, 0.5, 0.5, 0, { ...P, 'comp.recup.ir': 2 })).toBe(0) // κ ramené à 1, θ ≥ 0
    expect(recoveredTheta(IR, 0.5, 0.5, 0.1, { ...P, 'comp.recup.ir': -1 })).toBe(0.5) // κ ramené à 0
    expect(recoveredTheta(IR, 0.5, 0.5, 0.1, { ...P, 'comp.recup.ir': NaN })).toBe(0.5)
    expect(recoveredTheta(IR, 0.5, NaN, 0.1, P)).toBe(0.5)
    expect(recoveredTheta(LEVER_BY_ID.csg, 0.5, 0.5, 0.1, P)).toBe(0.5)
  })

  it('moteur, mode microsimulé : la recette après comportement monte de κ × (θ_ETI − θ_réel) × rendement statique', () => {
    for (const mc of ['micro', 'micro_emigration']) {
      const base = exPost2036(mc, { 'comp.recup.ir': 0 })
      const withK = exPost2036(mc)
      const mb = microBehavioralForLever('ir', 10, { mode: mc })
      expect(withK.exAnte).toBeCloseTo(base.exAnte, 10)
      expect(withK.exPost - base.exPost).toBeCloseTo(0.2 * (mb.thetaEti - mb.thetaReal) * withK.exAnte, 6)
    }
  })

  it('moteur, mode Day 1 : récupération seulement quand l\'effet d\'offre est actif', () => {
    expect(exPost2036('off').exPost).toBeGreaterThan(exPost2036('off', { 'comp.recup.ir': 0 }).exPost)
    const noSupply = (k) => projectScenario({ levers: { ir: 10 }, horizon: 'dixAns', microCalibration: 'off',
      sigma: { ir: { sigma: 0, L: 5 } }, overrides: { 'comp.recup.ir': k } }).total.at(-1).byInstrument.ir.exPost
    expect(noSupply(0.2)).toBeCloseTo(noSupply(0), 10)
  })

  it('symétrie : une baisse de l\'IR coûte davantage, les revenus qui reviennent à l\'IR quittant l\'IS et le PFU', () => {
    const cut = exPost2036('micro_emigration', {}, -10)
    const cut0 = exPost2036('micro_emigration', { 'comp.recup.ir': 0 }, -10)
    expect(cut.exPost).toBeLessThan(cut0.exPost) // plus négatif : la baisse coûte davantage
    expect(cut.exAnte).toBeLessThan(0)
  })
  it('années de montée en charge (rampe sur 3 ans) : la récupération suit le θ microsimulé de chaque année', () => {
    const run = (k) => projectScenario({ levers: { ir: 10 }, horizon: 'dixAns', microCalibration: 'micro_emigration',
      phasingYears: 3, overrides: { 'comp.recup.ir': k } }).total
    const a = run(0.2), b = run(0)
    for (const t of [1, 2, 3, 6]) {
      const ex = a[t].byInstrument.ir.exAnte
      expect(ex).toBeGreaterThan(0)
      expect(a[t].byInstrument.ir.exPost).toBeGreaterThan(b[t].byInstrument.ir.exPost)
      expect(a[t].byInstrument.ir.exPost).toBeLessThan(ex)
    }
    // Année 1 : rampe r = 1/3, instantané à x × r ; recouvrement = κ × (θ_ETI − θ_réel)(x r) × exAnte
    const mb = microBehavioralForLever('ir', 10 / 3, { mode: 'micro_emigration' })
    expect(a[1].byInstrument.ir.exPost - b[1].byInstrument.ir.exPost).toBeCloseTo(0.2 * (mb.thetaEti - mb.thetaReal) * a[1].byInstrument.ir.exAnte, 6)
  })

  it('le paramètre κ est listé avec les hypothèses du levier IR actif', () => {
    expect(paramIdsFor({ ir: 10 }, null)).toContain('comp.recup.ir')
    expect(paramIdsFor({ csg: 1 }, null)).not.toContain('comp.recup.ir')
  })
})
