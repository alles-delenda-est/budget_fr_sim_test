// Énergie, successions et fortune, niches fiscales : exemples vérifiables à la main (docs/nouveaux-impots.md).
import { describe, expect, it } from 'vitest'
import { LEVERS, LEVER_BY_ID, isReplaced, lvtActifs, staticYield } from '../levers.js'
import { PARAM_BY_ID, resolveParams } from '../params.js'
import { projectScenario } from '../project.js'
import { LVT_MODULE } from '../lvt-module.js'
import { mergeOverrides, readerOverrides } from '../../pages/budget/presets.js'
import { decodeScenario, encodeScenario } from '../../pages/budget/share.js'
import { defaultScenarioLabel, leverSetting, replacedNote, scenariosEqual } from '../../pages/budget/helpers.js'
import { buildBriefData } from '../../pages/budget/exportBrief.js'

const P = resolveParams()
const PIB = P['base.pib.2025']
const rows = (levers, extra = {}) => projectScenario({ levers, horizon: 'trenteAns', ...extra }).total
/** Rendement en Md€ de 2025 (même part du PIB) l'année demandée : avant ou après réaction. */
const md = (levers, id, year, cle = 'exPost', extra = {}) => {
  const r = rows(levers, extra)[year - 2026]
  return (r.byInstrument[id][cle] / r.gdpBase) * PIB
}

describe('rendement avant réaction, assiette de 2025 (Md€ 2025)', () => {
  it.each([
    ['carbone', 10, 1.7], ['carbone', -40, -6.8], ['accise_electricite', 1, 0.31], ['gazole_pro', 100, 2.79], // (1,178 + 1,693) / 1,0286
    ['droits_succession', 10, 2.12], ['abattement_succession', 10, -0.35], ['dutreil', 25, 1.3], ['assurance_vie', 1, 1.25],
    ['ifi', -100, -2.8], ['isf_2017', 1, 4.5], ['plancher_100m', 1, 20], ['plancher_2m', 1, 2.1],
    ['cir', 10, 0.727], ['services_domicile', 10, 0.688], ['heures_sup', 10, 0.221], ['dons', 10, 0.217],
  ])('%s à %d : %d Md€', (id, x, attendu) => {
    expect(staticYield(LEVER_BY_ID[id], x, P)).toBeCloseTo(attendu, 2)
  })
})

describe('rendement après réaction, année par année', () => {
  it('impôt minimal de 2 % : 20 × (1 − 0,60) = 8, puis 1 % de moins par an', () => {
    expect(md({ plancher_100m: 1 }, 'plancher_100m', 2027)).toBeCloseTo(8 * 0.99, 6)
    expect(md({ plancher_100m: 1 }, 'plancher_100m', 2036)).toBeCloseTo(8 * 0.99 ** 10, 6) // 7,2
    expect(md({ plancher_100m: 1 }, 'plancher_100m', 2056)).toBeCloseTo(5.92, 2)
  })

  it('impôt minimal de 2 % : de 4 à 15 Md€ selon les réactions choisies par le lecteur', () => {
    const an1 = (reactions) => md({ plancher_100m: 1 }, 'plancher_100m', 2027, 'exPost', { overrides: readerOverrides({ reactions }) })
    expect(an1('faibles')).toBeCloseTo(15 * 0.99, 6)
    expect(an1('fortes')).toBeCloseTo(4 * 0.99, 6)
  })

  it('successions +10 % : 40 % la première année, puis plus vite que le PIB', () => {
    const y = (year) => md({ droits_succession: 10 }, 'droits_succession', year)
    expect(y(2027)).toBeCloseTo(2.12 * 0.4 * 0.85 * 1.01 ** 2, 6) // 0,7
    expect(y(2031)).toBeCloseTo(2.12 * 0.85 * 1.01 ** 6, 6) // 1,9
    expect(y(2036)).toBeCloseTo(2.12 * 0.85 * 1.01 ** 11, 6) // 2,0
    expect(y(2056)).toBeCloseTo(2.12 * 0.85 * 1.01 ** 15 * 1.005 ** 10, 6) // 2,2
  })

  it('taxe carbone +10 € : l\'assiette baisse et la réaction monte de 18 à 30 % en dix ans', () => {
    // sans l'indexation des pensions, vérifiée à part
    const o = { overrides: { 'comp.offset.tva_indexation': 0 } }
    const volume = (n) => (1 + P['macro.g.2026'] / 100) * (1 + P['macro.g.2027'] / 100) * (1 + P['macro.g.potentielle'] / 100) ** n
    expect(md({ carbone: 10 }, 'carbone', 2027, 'exPost', o)).toBeCloseTo((1.7 * 0.96 * (1 - 0.18)) / volume(0), 6)
    expect(md({ carbone: 10 }, 'carbone', 2036, 'exPost', o)).toBeCloseTo((1.7 * 0.81 * (1 - 0.30)) / volume(9), 6)
    // Objectifs climatiques tenus : l'assiette a presque disparu en 2056 (5 % de 2025, contre 62 %)
    const tenus = { overrides: { ...o.overrides, ...readerOverrides({ fossiles: 'objectifs' }) } }
    expect(md({ carbone: 10 }, 'carbone', 2056, 'exAnte', tenus) / md({ carbone: 10 }, 'carbone', 2056, 'exAnte', o)).toBeCloseTo(0.05 / 0.62, 6)
  })

  it('taxes sur l\'énergie payées par les ménages : une part repart en pensions indexées l\'année suivante, comme pour la TVA', () => {
    const r = rows({ carbone: 10 })
    expect(r[1].byInstrument.carbone.indexation).toBe(0)
    // 20 % × part des ménages (75 %) × 1,7 Md€ = 0,26 Md€ par an ; la hausse de prix est durable, même si l'assiette baisse
    for (const t of [2, 30]) expect(r[t].byInstrument.carbone.indexation / r[t].gdpBase).toBeCloseTo((0.20 * 0.75 * 1.7) / PIB, 12)
    expect(rows({ gazole_pro: 100 })[2].byInstrument.gazole_pro.indexation).toBe(0)
  })
})

it('inflation endogène : la hausse de prix d\'une taxe carbone constante ne s\'efface pas quand la consommation baisse', () => {
  const niveau = (levers) => projectScenario({ levers, horizon: 'trenteAns', endogenousInflation: true, overrides: { ...readerOverrides({ fossiles: 'objectifs' }), 'infl.phillips.gamma': 0 } }).total.map((r) => r.gdpBase)
  const [avec, sans] = [niveau({ carbone: 100 }), niveau({})]
  const hausse = avec.map((v, t) => v / sans[t] - 1)
  expect(hausse[1]).toBeGreaterThan(0.002)
  expect(hausse[24]).toBeCloseTo(hausse[1], 10)
})

describe('effet sur le PIB en 2056 (%)', () => {
  it.each([['plancher_100m', 1, -0.2], ['isf_2017', 1, -0.05], ['cir', 10, -0.05], ['accise_electricite', 10, -0.07], ['droits_succession', 10, 0], ['dons', 50, 0]])('%s à %d : %d', (id, x, attendu) => {
    expect(100 * rows({ [id]: x })[30].yS).toBeCloseTo(attendu, 8)
  })
  it('l\'effet de la taxe carbone recule avec son assiette', () => {
    const y = (year) => 100 * rows({ carbone: 10 })[year - 2026].yS
    expect(y(2032)).toBeLessThan(-0.028)
    expect(y(2056)).toBeGreaterThan(y(2032))
  })
})

describe('impôts sur la fortune : un seul à la fois', () => {
  const ids = (levers, extra) => Object.keys(rows(levers, extra)[5].byInstrument)
  it('l\'ISF remplace l\'IFI et les deux impôts minimaux ; celui de 2 % remplace celui de 0,5 %', () => {
    expect(ids({ isf_2017: 1, plancher_100m: 1, plancher_2m: 1, ifi: 10 })).toEqual(['isf_2017'])
    expect(ids({ plancher_100m: 1, plancher_2m: 1 })).toEqual(['plancher_100m'])
    expect(replacedNote(LEVER_BY_ID.ifi, [], { isf_2017: 1 })).toContain('Retour de l\'impôt sur la fortune de 2017')
  })
  it('l\'IFI n\'est sans effet que dans les scénarios de taxe sur le sol qui le remplacent (3 et 5)', () => {
    for (const scenario of [1, 2, 3, 4, 5]) {
      const actif = ids({ ifi: 10 }, { modules: [{ module: LVT_MODULE, levers: { scenario, offre_ocde: 0 } }] }).includes('ifi')
      expect(actif, `scénario ${scenario}`).toBe(![3, 5].includes(scenario))
      expect(isReplaced(LEVER_BY_ID.ifi, lvtActifs(scenario), {})).toBe(!actif)
    }
    expect(lvtActifs(0)).toEqual([])
    expect(lvtActifs(undefined)).toEqual([])
  })
  it('une valeur aberrante ne remplace rien', () => {
    for (const x of ['1', -5, NaN, null, {}]) expect(ids({ isf_2017: x, ifi: 10 })).toEqual(['ifi'])
  })
})

describe('choix du lecteur', () => {
  it('réactions faibles ou fortes : tous les θ du catalogue au bas ou au haut de leur fourchette, rien au défaut', () => {
    expect(readerOverrides()).toBeUndefined()
    expect(mergeOverrides(undefined, undefined)).toBeUndefined()
    const fortes = readerOverrides({ reactions: 'fortes' })
    for (const l of LEVERS) if (l.theta && l.id !== 'csg' && PARAM_BY_ID[l.theta.id].high !== null) expect(fortes[l.theta.id], l.id).toBe(PARAM_BY_ID[l.theta.id].high)
    expect(fortes).not.toHaveProperty(['comp.theta.csg']) // sans effet : la microsimulation s'en charge
    expect(Object.keys(fortes).every((id) => id.startsWith('comp.theta.'))).toBe(true)
  })
  it('liens : les deux choix et les réformes sans dosage survivent, y compris pour le scénario A ; valeurs inconnues ignorées', () => {
    const s = { values: { isf_2017: 1 }, horizon: 'dixAns', ysCase: 'central', reactions: 'fortes', fossiles: 'objectifs', pinned: { label: 'A', values: { carbone: 10 }, reactions: 'faibles' } }
    const back = decodeScenario(encodeScenario(s))
    expect(back).toMatchObject({ values: { isf_2017: 1 }, reactions: 'fortes', fossiles: 'objectifs', pinned: { values: { carbone: 10 }, reactions: 'faibles' } })
    expect(back.pinned.fossiles).toBeUndefined()
    expect(scenariosEqual(s, { ...s, reactions: 'centrales' })).toBe(false)
    expect(decodeScenario('h=dixAns&reac=folles&fossiles=__proto__&isf_2017=0.3')).toEqual(decodeScenario('h=dixAns'))
  })
  it('taxe carbone et objectifs climatiques : le net devient négatif vers 2045 (dit dans l\'aide et la documentation)', () => {
    const net = (y) => md({ carbone: 10 }, 'carbone', y, 'exPost', { overrides: readerOverrides({ fossiles: 'objectifs' }) })
    expect(net(2040)).toBeGreaterThan(0)
    expect(net(2046)).toBeLessThan(0)
    expect(net(2050)).toBeCloseTo(-0.21, 2)
  })
  it('nom proposé pour le scénario A : la mesure, puis le choix de lecture', () => {
    expect(defaultScenarioLabel({ values: { plancher_100m: 1 }, reactions: 'fortes' })).toBe('Minimal 2 % [réactions fortes]')
    expect(defaultScenarioLabel({ values: { plancher_100m: 1 } })).toBe('Minimal 2 %')
    const long = defaultScenarioLabel({ values: Object.fromEntries(LEVERS.map((l) => [l.id, l.max])), reactions: 'fortes', fossiles: 'objectifs' })
    expect(long.length).toBeLessThanOrEqual(40) // au-delà, le lien de partage le couperait
    expect(long).toMatch(/\(\+\d+\) \[2 options\]$/)
  })
  it('réglages en toutes lettres et choix cités dans la note', () => {
    expect(leverSetting(LEVER_BY_ID.isf_2017, 1)).toBe('activée')
    const values = { isf_2017: 1, ifi: 10 }
    const result = projectScenario({ levers: values })
    const brief = buildBriefData({ result, reference: projectScenario({}), values, reactions: 'fortes', fossiles: 'objectifs' })
    expect(brief.measures.find((m) => m.id === 'ifi')).toMatchObject({ exAnteMd: 0 })
    expect(JSON.stringify(brief)).toContain('Réactions des contribuables fortes')
  })
})
