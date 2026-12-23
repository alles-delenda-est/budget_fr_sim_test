import { describe, it, expect } from 'vitest'
import { projectScenario } from '../project.js'
import { resolveParams, PARAM_BY_ID } from '../params.js'
import { LEVERS } from '../levers.js'
import { structuralRate, transitoryGap, ageProfile, UNEMPLOYMENT_EFFECTS } from '../unemployment.js'

const P = resolveParams()
const run = (levers = {}, options = {}) => projectScenario({ levers, horizon: 'trenteAns', ...options })
const at = (r, year) => r.total.find((row) => row.year === year)

describe('chômage de référence (E12)', () => {
  it('suit l\'observé 2026, la prévision Banque de France, puis le taux structurel', () => {
    const attendu = { 2026: 8.2, 2027: 8.4, 2028: 8.2, 2029: 8.0, 2032: 7.8 - 0.8 * 7 / 15, 2040: 7.0, 2056: 7.0 }
    const base = run()
    for (const [y, u] of Object.entries(attendu)) expect(at(base, Number(y)).unemployment, y).toBeCloseTo(u, 10)
  })
  it('referme l\'écart transitoire en 2032, ou à moitié si la persistance vaut 0,5', () => {
    const c2029 = transitoryGap(P, 2029)
    expect(c2029).toBeCloseTo(8 - structuralRate(P, 2029), 12)
    expect(transitoryGap(P, 2030)).toBeCloseTo(c2029 * 2 / 3, 12)
    expect(transitoryGap(P, 2032)).toBe(0)
    const Q = resolveParams({ 'emploi.ecart.persistance': 0.5 })
    expect(transitoryGap(Q, 2032)).toBeCloseTo(c2029 / 2, 12)
    expect(transitoryGap(Q, 2056)).toBeCloseTo(c2029 / 2, 12)
  })
  it('se décompose exactement, à chaque année', () => {
    const r = run({ csg: 1, travail_assurance_chomage: -10, age_legal: 2, dep_defense: 10 })
    for (const x of r.total) expect(x.uStar + x.uGap + x.uReforms + x.uDemand).toBeCloseTo(x.unemployment, 12)
    r.total.forEach((x, t) => expect(r.chomage.lignes.reduce((s, l) => s + l.du[t], 0)).toBeCloseTo(x.uReforms, 12))
  })
})

describe('effets des mesures sur le chômage structurel (exemples chiffrés)', () => {
  // [mesure, bas (moins favorable), central, haut (plus favorable)] à plein effet, en points
  it.each([
    ['cotis_patronales', -1, -0.0674, -0.1349, -0.2698],
    ['csg', -1, -0.0830, -0.1698, -0.3411],
    ['ir', -10, -0.0597, -0.1257, -0.2591],
    ['tva_normal', -1, 0, 0, -0.0820],
    ['travail_assurance_chomage', -10, -0.18, -0.35, -0.53],
  ])('%s %d', (id, x, bas, central, haut) => {
    const u = (ysCase) => at(run({ [id]: x }, { ysCase }), 2045).uReforms
    expect(u('bas')).toBeCloseTo(bas, 3)
    expect(u('central')).toBeCloseTo(central, 3)
    expect(u('haut')).toBeCloseTo(haut, 3)
  })
  it('l\'âge légal relève le chômage pendant 5 ans puis l\'effet disparaît en 15 ans', () => {
    expect([0, 2.5, 5, 10, 15, 30].map((tau) => ageProfile(tau, 5, 15))).toEqual([0, 0.5, 1, 0.5, 0, 0])
    const r = run({ age_legal: 1 }) // en vigueur en 2028
    expect(at(r, 2028).uReforms).toBe(0)
    expect(at(r, 2033).uReforms).toBeCloseTo(0.15, 10)
    expect(at(r, 2038).uReforms).toBeCloseTo(0.075, 10)
    expect(at(r, 2043).uReforms).toBe(0)
  })
  it('sans canal chômage : IS et enseignement ne déplacent pas u*', () => {
    for (const levers of [{ is: -5 }, { dep_enseignement: 20 }]) expect(run(levers).total.every((x) => x.uReforms === 0)).toBe(true)
  })
  it('impôts sur le travail : les emplois créés entrent dans le PIB et le solde (cotisations −1 point, exemple chiffré)', () => {
    const levers = { cotis_patronales: -1 }
    const r = run(levers)
    const t = 2045 - 2026
    const l = r.supply.lignes.find((x) => x.id === 'cotis_patronales:emploi')
    const pts = 0.28 * (7.4 / 1536.2) * 100 // 0,135 point : élasticité × coin fiscal
    expect(l.yS[t]).toBeCloseTo((pts / 0.918) * 0.85 / 100, 10) // +0,125 % du PIB
    expect(l.alloc[t]).toBeCloseTo((pts / 8.2) * (37.2 / P['base.pib.2025']) * 0.8, 9) // ≈ 0,49 Md€ de 2025
    expect(at(r, 2045).uReforms).toBeCloseTo(-pts, 10)
    // repère : Mésange, ≈ 0,3 % du PIB à 10 ans pour 1 point
    expect(100 * at(r, 2045).yS).toBeCloseTo(0.308, 2)
    // l'effet passe au solde, allocations à la sécurité sociale
    const sans = run(levers, { overrides: { 'emploi.u.coin': 0 } })
    expect(at(r, 2045).primaryBalance).toBeGreaterThan(at(sans, 2045).primaryBalance)
    const sansAlloc = run(levers, { overrides: { 'comp.offset.prestations': 1 } })
    const d = (b) => r.blocks[b][t].stabilisers - sansAlloc.blocks[b][t].stabilisers
    expect(d('securiteSociale')).toBeCloseTo(l.alloc[t] * at(r, 2045).gdpBase, 6)
    expect(d('centrales')).toBeCloseTo(0, 9)
  })
  it('cotisations : la part de θ due à l\'emploi est retirée (pas de double compte) ; CSG et IR : θ inchangé', () => {
    const leak = (id, o) => { const v = at(run({ [id]: -1 }, o), 2045).byInstrument[id]; return 1 - v.exPost / v.exAnte }
    const sans = { overrides: { 'emploi.u.coin': 0 } }
    expect(leak('cotis_patronales') - leak('cotis_patronales', sans)).toBeCloseTo(-(0.1249 * 36.4) / 100, 3)
    for (const id of ['csg', 'ir']) expect(leak(id)).toBeCloseTo(leak(id, sans), 12)
  })
  it('IR et TVA : ligne emploi chiffrée ; TVA seulement dans un cas extrême (haut pour une baisse, bas pour une hausse)', () => {
    const ligne = (id, x, ysCase) => run({ [id]: x }, { ysCase }).supply.lignes.find((l) => l.id === `${id}:emploi`)
    const part = P['offre.ir.part_actifs']
    expect(ligne('ir', -10, 'central').yS.at(-1)).toBeCloseTo((0.28 * 10 * part / 1536.2 * 100) / 0.918 * 0.85 / 100, 10)
    expect(ligne('tva_normal', -1, 'central')).toBeUndefined()
    expect(ligne('tva_normal', -1, 'bas')).toBeUndefined()
    expect(ligne('tva_normal', -1, 'haut').yS.at(-1)).toBeGreaterThan(0)
    expect(ligne('tva_normal', 1, 'haut')).toBeUndefined()
    expect(ligne('tva_normal', 1, 'bas').yS.at(-1)).toBeLessThan(0)
  })
  it('cas ordonnés : bas ≤ central ≤ haut pour le PIB ; un σ explicite remplace aussi la ligne emploi', () => {
    for (const x of [-1, 1]) {
      const [b, c, h] = ['bas', 'central', 'haut'].map((ysCase) => run({ csg: x }, { ysCase }).supply.lignes.find((l) => l.id === 'csg:emploi').yS.at(-1))
      expect(b).toBeLessThan(c)
      expect(c).toBeLessThan(h)
    }
    expect(run({ csg: 1 }, { sigma: { csg: { sigma: 0, L: 5 } } }).supply.lignes).toEqual([])
  })
  it('âge légal : l\'attente des seniors ne modifie ni le PIB ni le solde (déjà dans σ et le report social)', () => {
    const levers = { age_legal: 1 }
    const a = run(levers)
    const b = run(levers, { overrides: { 'emploi.u.age_legal': 0 } })
    a.total.forEach((x, t) => ['gdp', 'balance', 'debt'].forEach((k) => expect(x[k]).toBe(b.total[t][k])))
  })
  it('assurance chômage : σ suit Δu* (une seule variation d\'emploi), y compris quand le paramètre est remplacé', () => {
    const f = (u) => {
      const r = run({ travail_assurance_chomage: -10 }, { overrides: { 'emploi.u.assurance_chomage': u } })
      return [at(r, 2045).uReforms, at(r, 2045).yS]
    }
    const [u1, y1] = f(0.035)
    const [u2, y2] = f(0.07)
    expect(u2 / u1).toBeCloseTo(2, 10)
    expect(y2 / y1).toBeCloseTo(2, 10)
    expect(y1).toBeCloseTo((0.35 / 0.918) * 0.85 / 100, 10)
  })
  it('le régime endogène mesure l\'écart au taux structurel après mesures : Δu* n\'y compte pas', () => {
    const sansDemande = (o) => run({ travail_assurance_chomage: 30 }, { demandRegime: 'endogene', overrides: { 'emploi.kappa': 0, ...o } })
    const a = sansDemande({})
    const b = sansDemande({ 'emploi.u.assurance_chomage': 0 })
    a.total.forEach((x, t) => expect(x.slackProb).toBeCloseTo(b.total[t].slackProb, 12))
  })
  it('étalement sur 3 ou 5 ans : même effet final, atteint plus tard ; baisse de l\'âge légal symétrique', () => {
    for (const phasingYears of [3, 5]) {
      const r = run({ csg: -1 }, { phasingYears })
      expect(Math.abs(at(r, 2028).uReforms)).toBeLessThan(Math.abs(at(run({ csg: -1 }), 2028).uReforms))
      expect(at(r, 2045).uReforms).toBeCloseTo(at(run({ csg: -1 }), 2045).uReforms, 10)
    }
    const baisse = run({ age_legal: -1 }).total.map((x) => x.uReforms)
    expect(Math.min(...baisse)).toBeCloseTo(-0.15, 10)
    expect(baisse.at(-1)).toBeCloseTo(0, 12)
  })
  it('remplacements inhabituels : résultats finis', () => {
    for (const overrides of [{ 'emploi.ecart.annee_fermeture': 2028 }, { 'emploi.u.age_legal.pic': 0 }, { 'emploi.u.age_legal.pic': 20 }, { 'emploi.u.lag.coin': 0 }]) {
      expect(run({ age_legal: 2, csg: 1 }, { overrides }).total.every((x) => Number.isFinite(x.unemployment))).toBe(true)
    }
  })
  it('reste entre 0 et 100 % aux bornes de tous les leviers, dans les trois cas', () => {
    for (const side of ['min', 'max']) for (const ysCase of ['bas', 'central', 'haut']) {
      const r = run(Object.fromEntries(LEVERS.map((l) => [l.id, l[side]])), { ysCase })
      for (const x of r.total) { expect(x.unemployment).toBeGreaterThan(0); expect(x.unemployment).toBeLessThan(100) }
    }
  })
  it('chaque effet du registre lit des paramètres existants', () => {
    for (const e of UNEMPLOYMENT_EFFECTS) for (const id of e.params) expect(PARAM_BY_ID[id], id).toBeDefined()
  })
})
