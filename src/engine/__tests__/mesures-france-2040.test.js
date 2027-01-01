// Mesures reprises de france-2040-sim : montants vérifiables à la main, montée en charge et recoupements.
import { describe, expect, it } from 'vitest'
import { LEVER_BY_ID, leverTheta, staticYield } from '../levers.js'
import { resolveParams } from '../params.js'
import { projectScenario } from '../project.js'
import { LVT_MODULE } from '../lvt-module.js'
import { buildBriefData } from '../../pages/budget/exportBrief.js'
import { buildCsv } from '../../pages/budget/exportCsv.js'
import { computeStageBIncidence } from '../../pages/budget/incidence-stage-b.js'
import { decodeScenario } from '../../pages/budget/share.js'
import { LVT_SCENARIO_BY_CODE } from '../lvt-snapshot.js'
import { payerSharesForInstrument } from '../../pages/budget/incidence.js'

const P = resolveParams()
const CROISSANCE_2026 = 1.0286 // PIB en valeur 2026 / 2025 : +0,40 % en volume, +2,46 % de prix
const effet = (id, x) => staticYield(LEVER_BY_ID[id], x, P) * CROISSANCE_2026
const an = (levers, year, extra = {}) => projectScenario({ levers, horizon: 'trenteAns', ...extra }).total[year - 2026]

describe('montants en euros de 2026 (effet sur le solde, avant réactions)', () => {
  it.each([
    ['pfu', 1, 0.45], // 1 point
    ['dmto', -100, -13.8], // suppression : 100 × 0,138
    ['plafond_qf', 50, -0.95], // plafond relevé de moitié : 0,5 × 1,9
    ['abattement_pensions', 100, 1.9], // 5,9 − 4,0 déjà pris par le plafond de 1 000 €
    ['rgdu', 25, 0.37], // une petite réforme rapporte
    ['rgdu', 50, 0.20],
    ['rgdu', 75, -0.60],
    ['rgdu', 100, -2.14],
    ['rgdu', 87.5, -1.37], // à mi-chemin entre 0,60 et 2,14
    ['dep_admin', 10, 42], // 10 × 4,2
    ['af_deplafonnement', 100, -1.0],
    ['af_premier_enfant', 16, -3.2], // 16 × 0,2
    ['equinoxe', 100, 17.7],
  ])('%s à %d : %d Md€', (id, x, attendu) => {
    expect(effet(id, x)).toBeCloseTo(attendu, 2)
  })

  it('même part du PIB que dans france-2040-sim : 1,0286 est bien la croissance en valeur de 2026', () => {
    const [r] = projectScenario({}).total
    expect(r.gdpBase / P['base.pib.2025']).toBeCloseTo(CROISSANCE_2026, 6)
  })
})

describe('réactions', () => {
  it('prélèvement forfaitaire : 35 % d\'une hausse sont perdus, une baisse n\'en ramène que la moitié (17,5 %)', () => {
    expect(leverTheta(LEVER_BY_ID.pfu, 5, P)).toBe(0.35)
    expect(leverTheta(LEVER_BY_ID.pfu, -5, P)).toBeCloseTo(0.175, 12)
    expect(leverTheta(LEVER_BY_ID.pfu, -5, resolveParams({ 'comp.pfu.asym_baisse': 0 }))).toBe(0)
    // −5 points en 2027 : −5 × 0,45 = −2,25 Md€ de 2026 ; 17,5 % reviennent, soit −1,86 (en part du PIB, comme les autres mesures).
    const baisse = an({ pfu: -5 }, 2027)
    expect(baisse.byInstrument.pfu.exPost / baisse.gdpBase * 2991 * CROISSANCE_2026).toBeCloseTo(-1.86, 2)
    expect(leverTheta(LEVER_BY_ID.pfu, -5, resolveParams({ 'comp.pfu.asym_baisse': 1 }))).toBe(0.35)
  })

  it('Équinoxe 2025 : 17,7 Md€ bruts, 12,0 après 32 % d\'impôts perdus, en dix ans', () => {
    const part = (year) => { const r = an({ equinoxe: 100 }, year); return r.byInstrument.equinoxe.exPost / r.gdpBase }
    const plein = 17.7 / CROISSANCE_2026 / 2991
    expect(part(2027)).toBeCloseTo(0.68 * plein / 10, 8)
    expect(part(2036)).toBeCloseTo(0.68 * plein, 8)
    expect(17.7 * 0.68).toBeCloseTo(12.0, 1)
  })

  it('refonte des allègements : +0,10 % de PIB à terme, rien d\'autre ne touche le PIB à long terme', () => {
    expect(an({ rgdu: 100 }, 2056).yS).toBeCloseTo(0.001, 8)
    for (const id of ['pfu', 'dmto', 'plafond_qf', 'abattement_pensions', 'dep_admin', 'af_deplafonnement', 'af_premier_enfant', 'equinoxe']) {
      expect(an({ [id]: LEVER_BY_ID[id].max }, 2056).yS, id).toBe(0)
    }
  })
})

describe('recoupements', () => {
  const lvt = (scenario) => ({ modules: [{ module: LVT_MODULE, levers: { scenario, offre_ocde: 0 } }] })

  it('la taxe sur la valeur du sol remplace déjà les droits de mutation : le levier est alors sans effet', () => {
    for (const s of [1, 2, 3, 4, 5]) {
      expect(an({ dmto: -100 }, 2036, lvt(s)).debt).toBe(an({}, 2036, lvt(s)).debt)
    }
    expect(an({ dmto: -100 }, 2036, lvt(0)).debt).toBeGreaterThan(an({}, 2036, lvt(0)).debt + 100)
  })

  it('et les exports le disent, sans compter de montant', () => {
    const values = { dmto: -100 }
    const lvtScenario = LVT_SCENARIO_BY_CODE[1]
    const run = (l) => projectScenario({ levers: l, ...lvt(1) })
    const brief = (sc) => buildBriefData({ result: run(values), reference: projectScenario({}), values, lvtScenario: sc }).measures.find((m) => m.id === 'dmto')
    expect(brief(lvtScenario)).toMatchObject({ exAnteMd: 0, status: expect.stringContaining('sans effet') })
    expect(brief(null).exAnteMd).toBeCloseTo(-13.8 / CROISSANCE_2026, 2)
    expect(computeStageBIncidence({ values, lvtScenario, P }).uncoveredLevers).toEqual([])
    const csv = (modulesActifs) => buildCsv({ stamp: '', url: '', horizonLabel: '', ysCase: 'central', values, rows: [], modulesActifs })
    expect(csv([LVT_MODULE.id])).toContain('sans effet')
    expect(csv([])).not.toContain('sans effet')
  })

  it('un lien partagé se cale sur les points connus du coût des allègements', () => {
    expect(decodeScenario('rgdu=60').values.rgdu).toBe(50)
    expect(decodeScenario('rgdu=10').values.rgdu).toBeUndefined()
  })

  it('chaque mesure a ses payeurs : familles, retraités, épargnants et propriétaires, employeurs, services publics', () => {
    const payeur = (id) => Object.entries(payerSharesForInstrument(id, P)).find(([, w]) => w === 1)?.[0]
    expect(Object.fromEntries(['plafond_qf', 'af_deplafonnement', 'af_premier_enfant', 'abattement_pensions', 'equinoxe', 'pfu', 'dmto', 'rgdu', 'dep_admin'].map((id) => [id, payeur(id)])))
      .toEqual({ plafond_qf: 'G1', af_deplafonnement: 'G1', af_premier_enfant: 'G1', abattement_pensions: 'G2', equinoxe: 'G2', pfu: 'G3', dmto: 'G3', rgdu: 'G4', dep_admin: 'G5' })
  })
})
