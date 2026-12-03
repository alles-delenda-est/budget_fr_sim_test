import { describe, it, expect } from 'vitest'
import { projectScenario, MICRO_CALIBRATION_MODES } from './project.js'
import { interpolateLeverKnot, microBehavioralForLever } from './microsim-snapshot.js'
import { encodeScenario, decodeScenario } from '../pages/budget/share.js'

describe('Couplage microsimulé opt-in C1–C4', () => {
  it('C1 : mode par défaut est "micro_emigration" (Day 2b) et "off" reste accessible explicitement en Day 1', () => {
    const levers = { tva_normal: 2, csg: 0.5, ir: 10, indexation_pensions: -1, ondam: -2 }
    const rDefault = projectScenario({ levers, horizon: 'dixAns' })
    const rEmig = projectScenario({ levers, horizon: 'dixAns', microCalibration: 'micro_emigration' })
    expect(rDefault).toEqual(rEmig)

    const qsDef = encodeScenario({ values: levers, microCalibration: 'micro_emigration' })
    expect(qsDef).not.toContain('mc=')
    expect(decodeScenario(qsDef).microCalibration).toBeUndefined()
  })

  it('C1b : encodeScenario / decodeScenario préservent mc=off et mc=micro (micro_emigration omis car défaut)', () => {
    for (const mode of ['off', 'micro']) {
      const qs = encodeScenario({ values: { ir: 10 }, microCalibration: mode })
      expect(qs).toContain(`mc=${mode}`)
      expect(decodeScenario(qs).microCalibration).toBe(mode)
    }
    expect(MICRO_CALIBRATION_MODES).toEqual(['off', 'micro', 'micro_emigration'])
  })

  it('C2 : l’interpolation des nœuds est lisse à 0 et active en mode "micro"', () => {
    const z = interpolateLeverKnot('ir', 0)
    expect(z.r_stat_meur).toBe(0)
    expect(z.r_beh_meur.central).toBe(0)
    expect(z.theta_eti_micro.central).toBeGreaterThan(0)
    expect(microBehavioralForLever('ir', 0, { mode: 'micro' })).toBeNull()

    const mid = interpolateLeverKnot('ir', 7.5)
    expect(mid.r_stat_meur).toBeGreaterThan(5000)
    expect(mid.r_stat_meur).toBeLessThan(12000)
    expect(mid.deciles).toHaveLength(10)

    const rOff = projectScenario({ levers: { ir: 10 }, microCalibration: 'off' })
    const rMicro = projectScenario({ levers: { ir: 10 }, microCalibration: 'micro' })
    const endOff = rOff.total[rOff.total.length - 1]
    const endMic = rMicro.total[rMicro.total.length - 1]
    expect(Number.isFinite(endMic.balanceRatio)).toBe(true)
    expect(endMic.balanceRatio).not.toBe(endOff.balanceRatio)
  })

  it('C3 & C4 : micro_emigration >= micro en érosion et sans double compte sur cas randomisés', () => {
    const mbMicro = microBehavioralForLever('ir', 10, { mode: 'micro', ysCase: 'central' })
    const mbEmig = microBehavioralForLever('ir', 10, { mode: 'micro_emigration', ysCase: 'central' })
    expect(mbEmig.thetaTotal).toBeGreaterThanOrEqual(mbMicro.thetaTotal)
    expect(mbMicro.thetaReal).toBeLessThanOrEqual(mbMicro.thetaEti)

    const rMicro = projectScenario({ levers: { ir: 20, csg: 1 }, microCalibration: 'micro', horizon: 'jusqua2040' })
    const rEmig = projectScenario({ levers: { ir: 20, csg: 1 }, microCalibration: 'micro_emigration', horizon: 'jusqua2040' })
    const balMicro = rMicro.total[rMicro.total.length - 1].balance
    const balEmig = rEmig.total[rEmig.total.length - 1].balance
    expect(balEmig).toBeLessThanOrEqual(balMicro)

    // Fuzze 20 combinaisons aléatoires sur 30 ans pour C4 (finitude et absence d’explosion)
    let s = 20261202
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    for (let i = 0; i < 20; i += 1) {
      const mode = MICRO_CALIBRATION_MODES[i % 3]
      const sim = projectScenario({
        levers: {
          ir: Math.round((rnd() * 60 - 30) * 2) / 2,
          csg: Math.round((rnd() * 6 - 3) * 2) / 2,
          tva_normal: Math.round((rnd() * 10 - 5) * 2) / 2,
          indexation_pensions: Math.round((rnd() * 6 - 3) * 2) / 2,
        },
        microCalibration: mode,
        horizon: 'trenteAns',
      })
      for (const row of sim.total) {
        expect(Number.isFinite(row.debtRatio)).toBe(true)
        expect(Number.isFinite(row.balanceRatio)).toBe(true)
        expect(row.debtRatio * 100).toBeLessThan(1000)
      }
    }
  })
})
