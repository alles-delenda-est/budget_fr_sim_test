// Gains de l'IA et réforme de l'énergie : même calcul que france-2040-sim (docs/gains-ia.md).
import { describe, expect, it } from 'vitest'
import { aiCapture, aiLevel } from '../ai.js'
import { LEVER_BY_ID, staticYield } from '../levers.js'
import { resolveParams } from '../params.js'
import { projectScenario } from '../project.js'
import { IA, readerOverrides } from '../../pages/budget/presets.js'
import { decodeScenario, encodeScenario } from '../../pages/budget/share.js'
import { IA_OPTIONS, decomposeAtYear, hasSupplyEffect } from '../../pages/budget/helpers.js'

const P = resolveParams()
const ON = resolveParams({ 'ia.actif': 1 })
const run = (levers, ia) => projectScenario({ levers, overrides: readerOverrides({ ia }), horizon: 'trenteAns' })

describe('gains de l\'IA', () => {
  it('non comptés par défaut : rien ne change', () => {
    expect(readerOverrides({ ia: 'non' })).toBeUndefined()
    expect(aiLevel(P, 30, 1).every((v) => v === 0)).toBe(true)
    expect(run({}, 'non').supply.lignes).toEqual([])
  })

  it('niveau de PIB, cas central : mêmes valeurs que compute_ai_tfp_path (Python), avec 72 % au lieu de 62', () => {
    const attendu = { 0: [0.0899635, 1.1690375, 2.0918706, 2.1248795], 1: [0.0980852, 1.2745756, 2.2807200, 2.3167089] }
    for (const [reforme, v] of Object.entries(attendu)) {
      const a = aiLevel(ON, 30, Number(reforme));
      [1, 7, 14, 30].forEach((t, k) => expect(100 * a[t]).toBeCloseTo(v[k], 6))
    }
    expect(aiLevel(ON, 30)[30]).toBe(aiLevel(ON, 30)[18]) // acquis après 2044
  })

  it('étalement nul, négatif ou non fini : aucun gain, jamais de NaN', () => {
    for (const s of [0, -1, NaN]) expect(aiLevel({ ...ON, 'ia.largeur': s }, 30)).toEqual(Array(31).fill(0))
  })

  it('part obtenue par la France : 72 %, 78,5 % avec la réforme complète, jamais plus que le plafond', () => {
    expect(aiCapture(P)).toBeCloseTo(0.72, 12)
    expect(aiCapture(P, 1)).toBeCloseTo(0.72 + 0.13 * 0.5, 12)
    expect(aiCapture(resolveParams({ 'ia.poids.energie_permis': 3 }), 1)).toBeCloseTo(0.85, 12)
    expect(aiCapture(P, NaN)).toBeCloseTo(0.72, 12)
  })

  it('comptés avec et sans mesures : seule la hausse due à la réforme sépare les deux', () => {
    const ref = run({}, 'centraux')
    const ligne = (r) => decomposeAtYear(r, ref, 14, P['fisc.eps'], P['fisc.eps_offre']).lines.find((l) => l.key === 'offre:ia')
    expect(ligne(run({ tva_normal: 1 }, 'centraux')).montant).toBeCloseTo(0, 9)
    expect(ligne(run({ energie_permis: 100 }, 'centraux')).gdpPct).toBeCloseTo(2.2807200 - 2.0918706, 6)
    expect(hasSupplyEffect(ref)).toBe(false)
  })

  it('les libellés du menu donnent le gain de 2044 calculé par le moteur', () => {
    for (const { id, label } of IA_OPTIONS.filter((o) => o.id !== 'non')) {
      const gain = 100 * aiLevel(resolveParams(readerOverrides({ ia: id })), 30)[18]
      expect(label, id).toContain(`+${gain.toFixed(1).replace('.', ',')} %`)
    }
  })

  it('option dans les liens ; valeur inconnue ignorée', () => {
    for (const ia of IA) expect(decodeScenario(encodeScenario({ values: {}, horizon: 'dixAns', ysCase: 'central', ia })).ia ?? 'non').toBe(ia)
    expect(decodeScenario('h=dixAns&ia=constructor').ia).toBeUndefined()
  })
})

describe('nucléaire, raccordements et permis industriels', () => {
  it('aucun montant direct ; +0,10 % de PIB à terme, dont la moitié en 2031', () => {
    expect(staticYield(LEVER_BY_ID.energie_permis, 100, P)).toBe(0)
    const r = run({ energie_permis: 100 }, 'non').total
    expect(r[30].yS).toBeCloseTo(0.001, 10)
    expect(r[5].yS).toBeCloseTo(0.0005, 10)
    expect(r.every((y) => Number.isFinite(y.debtRatio))).toBe(true)
  })
})
