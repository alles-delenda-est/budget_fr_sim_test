import { describe, it, expect } from 'vitest'
import { LVT_SCENARIO_BY_CODE } from '../../engine/lvt-snapshot.js'
import { MICROSIM_SNAPSHOT } from '../../engine/microsim-snapshot.js'
import { resolveParams } from '../../engine/params.js'
import { projectScenario } from '../../engine/project.js'
import { computeIncidenceAtYear } from './incidence.js'
import { computeStageBIncidence } from './incidence-stage-b.js'
import { SCENARIO_BY_ID } from './presets.js'
import { buildBriefData, formatBriefMarkdown } from './exportBrief.js'

const P = resolveParams()

describe('Stage B microsimulation ménages (policyengine-fr)', () => {
  it('détecte un scénario type exact et déclare la couverture < 100 % si des leviers macro sont actifs', () => {
    const sb = computeStageBIncidence({ values: SCENARIO_BY_ID.equilibre.levers, P })
    expect(sb.hasHouseholdMeasures).toBe(true)
    expect(sb.mode).toBe('exact_preset')
    expect(sb.presetId).toBe('equilibre')
    expect(sb.coveragePct).toBeGreaterThan(20)
    expect(sb.coveragePct).toBeLessThan(100)
    expect(sb.uncoveredLevers.length).toBeGreaterThan(0)
    expect(sb.deciles).toHaveLength(10)
    expect(sb.paretoTail).toHaveLength(4)
    expect(sb.inequalityDelta).not.toBeNull()
    expect(sb.casTypes).toHaveLength(8)
    expect(sb.unmodeledClawbacks).toEqual([])
  })

  it('signale la non-additivité et omet Δ Gini sur une combinaison multi-leviers hors preset', () => {
    const sb = computeStageBIncidence({ values: { ir: 10, csg: 1 }, P })
    expect(sb.hasHouseholdMeasures).toBe(true)
    expect(sb.mode).toBe('composite_linear')
    expect(sb.nonAdditivityWarning).toBeTruthy()
    expect(sb.inequalityDelta).toBeNull()
    expect(sb.coveragePct).toBeCloseTo(100, 6)
  })

  it('émet la section 4bis dans la note Markdown quand des mesures ménages sont actives', () => {
    const values = { ir: 10 }
    const reference = projectScenario({ levers: {}, horizon: 'dixAns' })
    const result = projectScenario({ levers: values, horizon: 'dixAns' })
    const sb = computeStageBIncidence({ values, P })
    const incidence = computeIncidenceAtYear(result, 5, P, { microsimSnapshot: sb })
    const brief = buildBriefData({
      result,
      reference,
      values,
      horizon: 'dixAns',
      ysCase: 'central',
      phasingYears: 1,
      incidence,
      paramIds: ['rend.ir'],
      P,
      eps: P['fisc.eps'],
      epsOffre: P['fisc.eps_offre'],
      stamp: 'test',
      dateIso: '2026-12-02',
    })
    const md = formatBriefMarkdown(brief)
    expect(md).toContain('### 4bis. Incidence microsimulée par déciles et haut de distribution (policyengine-fr)')
    expect(md).toContain('**Périmètre :** noyau statutaire complet (ASPA et APL inclus)')
    expect(md).not.toContain('**Hors champ :**')
    expect(md).toContain('| Top 0.1% |')
    // L'effet sur la pauvreté n'est pas publié : la population simulée place mal les ménages pauvres
    expect(md).toContain('Δ Gini')
    expect(md).not.toMatch(/Δ Pauvreté/)
  })

  it('résout distinctement S2_IFI et S3_IFI (sans rediriger S2 + IFI vers S3_IFI)', () => {
    const sbS2Ifi = computeStageBIncidence({ lvtScenario: LVT_SCENARIO_BY_CODE[3], P })
    const sbS3Ifi = computeStageBIncidence({ lvtScenario: LVT_SCENARIO_BY_CODE[5], P })
    const sbSynthS2Ifi = computeStageBIncidence({ lvtScenario: { code: 2, includeIfi: true }, P })
    expect(sbS2Ifi.inequalityDelta.gini_delta).toBeCloseTo(MICROSIM_SNAPSHOT.lvt_scenarios.S2_IFI.inequality_delta.gini_delta, 6)
    expect(sbSynthS2Ifi.inequalityDelta.gini_delta).toBeCloseTo(MICROSIM_SNAPSHOT.lvt_scenarios.S2_IFI.inequality_delta.gini_delta, 6)
    expect(sbS3Ifi.inequalityDelta.gini_delta).toBeCloseTo(MICROSIM_SNAPSHOT.lvt_scenarios.S3_IFI.inequality_delta.gini_delta, 6)
    expect(sbS2Ifi.inequalityDelta.gini_delta).not.toBeCloseTo(sbS3Ifi.inequalityDelta.gini_delta, 4)
  })

  it('retourne null (sans repli sur la variante sans IFI) quand la variante *_IFI demandée est absente du snapshot', () => {
    const { S2_IFI: _omitted, ...lvtWithoutS2Ifi } = MICROSIM_SNAPSHOT.lvt_scenarios
    const snapshotWithoutS2Ifi = { ...MICROSIM_SNAPSHOT, lvt_scenarios: lvtWithoutS2Ifi }

    for (const lvtScenario of [
      { id: 'S2', includeIfi: true },
      { code: 2, includeIfi: true },
    ]) {
      const sb = computeStageBIncidence({ lvtScenario, P, snapshot: snapshotWithoutS2Ifi })
      expect(sb.lvtKey).toBeNull()
      expect(sb.hasHouseholdMeasures).toBe(false)
      expect(sb.mode).toBe('none')
      expect(sb.deciles).toEqual([])
    }

    const sbS1Ifi = computeStageBIncidence({ lvtScenario: { id: 'S1', includeIfi: true }, P })
    expect(sbS1Ifi.lvtKey).toBeNull()
    expect(sbS1Ifi.hasHouseholdMeasures).toBe(false)
    expect(sbS1Ifi.mode).toBe('none')
    expect(sbS1Ifi.deciles).toEqual([])
  })

  it('produit des gains par décile non nuls pour une revalorisation positive des pensions (+1 %)', () => {
    const sb = computeStageBIncidence({ values: { indexation_pensions: 1 }, P })
    expect(sb.hasHouseholdMeasures).toBe(true)
    expect(sb.deciles).toHaveLength(10)
    expect(sb.deciles.some((d) => d.eur_yr > 0)).toBe(true)
    expect(sb.deciles.every((d) => d.eur_yr >= -1e-9)).toBe(true)
  })
})
