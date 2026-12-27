import { describe, it, expect } from 'vitest'
import { projectScenario, MICRO_CALIBRATION_MODES } from './project.js'
import { interpolateLeverKnot, microBehavioralForLever } from './microsim-snapshot.js'
import { encodeScenario, decodeScenario } from '../pages/budget/share.js'
import { leversToInstruments, microResidualTheta, composeTheta, leverTheta, LEVER_BY_ID } from './levers.js'
import { resolveParams } from './params.js'
import { partReelle, supplyForCase, supplyPhase, thetaNonReel } from './supply.js'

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

  it('cas « bas » et « haut » : le bas est le moins favorable aux finances publiques, pour une hausse comme pour une baisse', () => {
    const recette = (levers, ysCase, microCalibration) => {
      const id = Object.keys(levers)[0]
      return projectScenario({ levers, ysCase, microCalibration, horizon: 'dixAns' }).total[1].byInstrument[id].exPost
    }
    for (const mode of ['micro', 'micro_emigration']) for (const [id, x] of [['ir', 10], ['csg', 1], ['tva_normal', 1], ['tva_tous_taux', 1]]) for (const signe of [1, -1]) {
      const [bas, central, haut] = ['bas', 'central', 'haut'].map((c) => recette({ [id]: signe * x }, c, mode))
      expect(bas, `${mode} ${id} ${signe * x}`).toBeLessThan(central)
      expect(central, `${mode} ${id} ${signe * x}`).toBeLessThan(haut)
    }
    // Demande : la perte est forte dans le cas bas d'une mesure qui améliore les comptes, faible dans celui d'une mesure qui les dégrade.
    const m = (id, x, ysCase) => microBehavioralForLever(id, x, { mode: 'micro_emigration', ysCase }).mEffective
    for (const [id, x] of [['tva_normal', 1], ['csg', 1], ['indexation_pensions', -1], ['travail_assurance_chomage', -10]]) {
      expect(m(id, x, 'bas'), `${id} ${x}`).toBeGreaterThan(m(id, x, 'haut'))
      expect(m(id, -x, 'bas'), `${id} ${-x}`).toBeLessThan(m(id, -x, 'haut'))
    }
    // Solde public de la première année : même ordre, tous effets compris.
    const solde = (levers, ysCase) => {
      const an1 = (l) => projectScenario({ levers: l, ysCase, horizon: 'dixAns' }).total[1].balance
      return an1(levers) - an1({})
    }
    for (const levers of [{ tva_normal: 1 }, { tva_normal: -1 }, { ir: 10 }, { ir: -10 }, { indexation_pensions: -1 }, { indexation_pensions: 1 }]) {
      const [bas, central, haut] = ['bas', 'central', 'haut'].map((c) => solde(levers, c))
      expect(bas, JSON.stringify(levers)).toBeLessThan(central)
      expect(central, JSON.stringify(levers)).toBeLessThan(haut)
    }
    // Baisse de 10 % de l'IR en 2027 : l'État perd 8,4 Md€ dans le cas bas, 7,3 au centre, 6,1 dans le cas haut (instantané du 27 déc. 2026).
    expect(recette({ ir: -10 }, 'bas', 'micro_emigration')).toBeCloseTo(-8.365, 1)
    expect(recette({ ir: -10 }, 'haut', 'micro_emigration')).toBeCloseTo(-6.124, 1)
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

describe('Mode microsimulé : θ résiduel non couvert par policyengine-fr (audit inter-dépôts §2.1)', () => {
  const P = resolveParams()
  const thetaAt = (id, x, mode, t = 3) => leversToInstruments({ [id]: x }, P, 6, undefined, { microCalibration: mode })[0].theta[t]

  it('indexation des pensions : le décalage prestations (20 %) survit au mode micro au lieu d\'être remplacé par θ = 0', () => {
    for (const mode of MICRO_CALIBRATION_MODES) {
      // Pour x > 0 (sur-indexation), policyengine-fr mesure depuis le 18 déc. 2026 une émigration minime
      // (θ_émigration ≈ 0,0002) : en mode micro_emigration, le décalage se compose avec elle au lieu d'être remplacé.
      for (const x of [-1, 2]) {
        const mb = microBehavioralForLever('indexation_pensions', x, { mode })
        const micro = mb === null ? 0 : mode === 'micro_emigration' ? mb.thetaTotal : mb.thetaEti
        expect(thetaAt('indexation_pensions', x, mode)).toBeCloseTo(composeTheta(micro, P['comp.offset.prestations']), 12)
        expect(thetaAt('indexation_pensions', x, mode)).toBeGreaterThanOrEqual(P['comp.offset.prestations'] - 1e-12)
      }
    }
  })

  it('assurance chômage : même décalage prestations dans tous les modes (auparavant 0 partout)', () => {
    expect(LEVER_BY_ID.travail_assurance_chomage.offsetGroup).toBe('prestations')
    for (const mode of MICRO_CALIBRATION_MODES) expect(thetaAt('travail_assurance_chomage', -10, mode)).toBeCloseTo(0.2, 12)
    const P0 = resolveParams({ 'comp.offset.prestations': 0 })
    const inst = leversToInstruments({ travail_assurance_chomage: -10 }, P0, 4, undefined, { microCalibration: 'micro_emigration' })[0]
    expect(inst.theta[3]).toBe(0)
  })

  it('TVA : l\'écart de conformité est conservé tout au long de la montée en charge et composé avec la part non réelle microsimulée, 1 − (1 − θ_micro)(1 − θ_écart)', () => {
    for (const id of ['tva_normal', 'tva_tous_taux']) {
      const mb = microBehavioralForLever(id, 1, { mode: 'micro_emigration' })
      const sup = supplyForCase(id, 1, P)
      const gap = leverTheta(LEVER_BY_ID[id], 1, P) // écart de conformité au taux après réforme : fuite NON réelle, jamais diminuée de la part réelle
      expect(gap).toBeGreaterThan(0.02)
      for (let t = 1; t <= 6; t++) {
        const micro = thetaAt(id, 1, 'micro_emigration', t)
        const phase = supplyPhase(t - 1, sup.L, sup.t0)
        const expected = composeTheta(thetaNonReel(mb.thetaTotal, mb.thetaReal * phase), gap)
        expect(micro).toBeCloseTo(expected, 12)
        expect(micro).toBeGreaterThanOrEqual(gap - 1e-12) // la part réelle n'est retirée qu'une fois, de θ_micro
      }
      // À pleine montée en charge E5 (phase = 1) : écart ≈ 0,03 + émigration ≈ 0,0001 (auparavant ≈ 0,0001 seulement : l'écart était effacé).
      expect(thetaAt(id, 1, 'micro_emigration', 6)).toBeGreaterThan(0.02)
    }
  })

  it('Day 1 (off) : l\'écart de conformité TVA n\'est jamais diminué de la part réelle ; la CSG, elle, l\'est toujours', () => {
    for (const id of ['tva_normal', 'tva_tous_taux']) {
      expect(LEVER_BY_ID[id].theta.nonReel).toBe(true)
      const gap = leverTheta(LEVER_BY_ID[id], 1, P)
      for (let t = 1; t <= 6; t++) expect(thetaAt(id, 1, 'off', t)).toBeCloseTo(gap, 12)
    }
    // IS : bénéfices déplacés à l'étranger, fuite non réelle (l'effet réel passe par le coût du capital, E5) ; sans entrée
    // microsimulée, même résultat dans tous les modes.
    expect(LEVER_BY_ID.is.theta.nonReel).toBe(true)
    const gapIs = leverTheta(LEVER_BY_ID.is, 1, P)
    for (const mode of ['off', ...MICRO_CALIBRATION_MODES]) {
      for (let t = 1; t <= 6; t++) expect(thetaAt('is', 1, mode, t)).toBeCloseTo(gapIs, 12)
    }
    // Contrôle : le θ de la CSG (élasticité, contient la part réelle) reste diminué de θ_réel à pleine montée en charge.
    expect(LEVER_BY_ID.csg.theta.nonReel).toBeUndefined()
    expect(thetaAt('csg', 1, 'off', 6)).toBeLessThan(leverTheta(LEVER_BY_ID.csg, 1, P) - 0.01)
  })

  it('composeTheta borne chaque θ à [0, 1] et neutralise les valeurs non finies', () => {
    expect(composeTheta(0.1, 0.2)).toBeCloseTo(0.28, 12)
    expect(composeTheta(-0.5, 0.2)).toBeCloseTo(0.2, 12)
    expect(composeTheta(1.5, 0.2)).toBe(1)
    expect(composeTheta(Number.NaN, 0.2)).toBeCloseTo(0.2, 12)
  })

  it('IR : θ(t) = 1 − (1 − évitement) × (1 − θ_réel × (1 − phase)), exactement, chaque année, dans chaque mode et avec ou sans étalement', () => {
    for (const mode of MICRO_CALIBRATION_MODES) {
      for (const phasingYears of [1, 3, 5]) {
        for (const x of [-10, 10]) {
          const { theta } = leversToInstruments({ ir: x }, P, 12, undefined, { microCalibration: mode, phasingYears })[0]
          const sup = supplyForCase('ir', x, P)
          expect(theta[0]).toBe(0)
          for (let t = 1; t <= 12; t++) {
            const applied = x * Math.min(1, t / phasingYears) // mesure en vigueur l'année t
            const real = mode === 'off'
              ? partReelle('ir', sup.sigma, LEVER_BY_ID.ir.rendement(P, x), P)
              : microBehavioralForLever('ir', applied, { mode }).thetaReal
            expect(real).toBeGreaterThan(0.1) // sinon le test ne prouverait rien
            const expected = 1 - (1 - P['comp.theta.ir']) * (1 - real * (1 - supplyPhase(t - 1, sup.L, sup.t0)))
            expect(theta[t]).toBeCloseTo(expected, 12)
          }
          expect(theta[12]).toBeCloseTo(0.1, 12)
        }
      }
    }
  })

  it('IR : l\'évitement ne dépend ni de la taille de la mesure, ni du taux de départ (comp.tau0.ir, simple repère)', () => {
    for (const tau0 of [0, 21, 99]) {
      const Q = resolveParams({ 'comp.tau0.ir': tau0 })
      for (const x of [-30, -1, 1, 30]) expect(leverTheta(LEVER_BY_ID.ir, x, Q)).toBe(0.1)
    }
  })

  it('CSG : le θ microsimulé remplace entièrement le θ du catalogue (aucun résidu composé) ; IR : évitement du catalogue, seule la baisse du travail est microsimulée', () => {
    expect(microResidualTheta(LEVER_BY_ID.ir, 10, P)).toBe(P['comp.theta.ir'])
    const ir = microBehavioralForLever('ir', 10, { mode: 'micro_emigration' })
    expect(thetaAt('ir', 10, 'micro_emigration', 1)).toBeLessThanOrEqual(composeTheta(ir.thetaReal, P['comp.theta.ir']) + 1e-12)
    expect(microResidualTheta(LEVER_BY_ID.csg, 1, P)).toBe(0)
    const mb = microBehavioralForLever('csg', 1, { mode: 'micro_emigration' })
    expect(thetaAt('csg', 1, 'micro_emigration', 1)).toBeLessThanOrEqual(mb.thetaTotal + 1e-12)
  })

  it('composeTheta : bornes et commutativité', () => {
    expect(composeTheta(0, 0)).toBe(0)
    expect(composeTheta(0.2, 0)).toBeCloseTo(0.2, 15)
    expect(composeTheta(0.2, 0.1)).toBeCloseTo(0.28, 15)
    expect(composeTheta(0.1, 0.2)).toBeCloseTo(composeTheta(0.2, 0.1), 15)
    expect(composeTheta(1, 0.3)).toBe(1)
  })

  // Instantané synthétique, indépendant du fichier vendu : policyengine-fr ajoutera des nœuds positifs
  // (pensions ±0,5/1/2, ARE 5/10), ce qui rendrait +1 % / +5 % interpolés et non plus extrapolés.
  const syntheticKnot = (family, param, scale) => {
    const band = (v) => ({ low: v, central: v, high: v })
    const rows = (ids) => ids.map((id, i) => ({
      id, eur_yr: -10 * (i + 1) * scale, eur_mo: (-10 * (i + 1) * scale) / 12, pct_ndv: -0.1 * scale, households: 1000, total_meur: -scale * (i + 1),
    }))
    return {
      param,
      lever_family: family,
      r_stat_meur: 1000 * scale,
      m_effective: band(0.4),
      theta_real_micro: { low: 0.02, central: 0.04, high: 0.06 },
      theta_eti_micro: { low: 0.03, central: 0.05, high: 0.08 },
      theta_emigration: { low: 0.01, central: 0.02, high: 0.03 },
      theta_total_with_emigration: { low: 0.04, central: 0.07, high: 0.11 },
      r_beh_meur: { low: 960 * scale, central: 930 * scale, high: 890 * scale },
      emigration_exits_foyers: { low: 100 * scale, central: 200 * scale, high: 300 * scale },
      deciles: rows(['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10']),
      pareto_tail: rows(['Top 1%', 'Top 0.1%']),
      inequality_delta: { gini_delta: 0.001 * scale, poverty_pp_delta: 0.1 * scale, d9_d1_delta: 0.01 * scale },
    }
  }
  // Nœuds uniquement négatifs (gel / sous-indexation, baisse d'allocation) : r_stat > 0, déciles perdants, émigration > 0.
  const NEG_ONLY_SNAPSHOT = {
    levers: {
      indexation_pensions: { lever_family: 'pensions', knots: [-2, -1].map((x) => syntheticKnot('pensions', x, -x)) },
      travail_assurance_chomage: { lever_family: 'are', knots: [-10, -5].map((x) => syntheticKnot('are', x, -x / 5)) },
    },
  }

  it('extrapolation opposée au-delà de zéro (pensions +1 %, ARE +5 %, instantané synthétique) : ne s’écrase pas à 0 et neutralise l’émigration', () => {
    for (const [id, x, nearest] of [['indexation_pensions', 1, -1], ['travail_assurance_chomage', 5, -5]]) {
      const pivot = NEG_ONLY_SNAPSHOT.levers[id].knots.find((k) => k.param === nearest)
      const k = interpolateLeverKnot(id, x, NEG_ONLY_SNAPSHOT)
      expect(k, id).not.toBeNull()
      expect(k.extrapolated, `${id} extrapolated`).toBe(true)
      // Pivot = nœud non nul le plus proche (pas le nœud 0 inséré), mis à l'échelle x / param < 0.
      expect(k.r_stat_meur, `${id} r_stat_meur`).toBeCloseTo(pivot.r_stat_meur * (x / nearest), 9)
      expect(k.r_stat_meur, `${id} r_stat_meur < 0`).toBeLessThan(0)
      expect(k.deciles.every((d) => d.eur_yr > 0), `${id} positive decile gains`).toBe(true)
      for (const b of ['low', 'central', 'high']) {
        expect(pivot.theta_emigration[b], `${id}.${b} pivot emigration > 0`).toBeGreaterThan(0)
        expect(k.theta_emigration[b], `${id}.${b} theta_emigration`).toBe(0)
        expect(k.emigration_exits_foyers[b], `${id}.${b} exits`).toBe(0)
        expect(k.theta_total_with_emigration[b], `${id}.${b} total = eti`).toBe(k.theta_eti_micro[b])
        expect(k.theta_real_micro[b], `${id}.${b} real <= eti`).toBeLessThanOrEqual(k.theta_eti_micro[b] + 1e-12)
        expect(k.r_beh_meur[b], `${id}.${b} r_beh consistent`).toBeCloseTo(
          k.r_stat_meur * (1 - k.theta_total_with_emigration[b]),
          9,
        )
      }
    }
  })

  it('même signe que les nœuds (pensions −3 %, instantané synthétique) : extrapolation proportionnelle, émigration conservée', () => {
    const pivot = NEG_ONLY_SNAPSHOT.levers.indexation_pensions.knots.find((k) => k.param === -2)
    const k = interpolateLeverKnot('indexation_pensions', -3, NEG_ONLY_SNAPSHOT)
    expect(k.extrapolated).toBe(true)
    expect(k.r_stat_meur).toBeCloseTo(pivot.r_stat_meur * 1.5, 9)
    for (const b of ['low', 'central', 'high']) {
      expect(k.theta_emigration[b]).toBeCloseTo(pivot.theta_emigration[b], 12)
      expect(k.emigration_exits_foyers[b]).toBeCloseTo(pivot.emigration_exits_foyers[b] * 1.5, 9)
      expect(k.r_beh_meur[b]).toBeCloseTo(pivot.r_beh_meur[b] * 1.5, 9)
    }
  })

  it('avec des nœuds positifs (instantané synthétique), +1 % est interpolé et non extrapolé', () => {
    const withPos = {
      levers: { indexation_pensions: { lever_family: 'pensions', knots: [-1, 1, 2].map((x) => syntheticKnot('pensions', x, -x)) } },
    }
    const k = interpolateLeverKnot('indexation_pensions', 1, withPos)
    expect(k.extrapolated).toBe(false)
    expect(k.r_stat_meur).toBeCloseTo(-1000, 9)
  })
})
