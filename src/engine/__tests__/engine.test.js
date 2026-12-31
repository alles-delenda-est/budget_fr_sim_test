import { describe, it, expect } from 'vitest'
import { PARAMS, PARAM_BY_ID, STATUSES, ESTIMATED_STATUSES, isEstimated, resolveParams, interpolateSeries } from '../params.js'
import { LEVERS, LEVER_BY_ID, STRUCTURAL_LEVERS, QUALITATIVE_NOTES, staticYield, thetaElasticity, thetaAtRate, leverTheta, effectiveRampFor, BLOCKS } from '../levers.js'
import { projectScenario, HORIZONS, issuanceRate, octoberCurvePct, deepFreeze, crisisYears, riskPremium, effectiveMultiplier, DEMAND_REGIMES, PHASING_YEARS, DEFAULT_PHASING_YEARS, DECOMPOSITION_LABELS } from '../project.js'
import { TEST_MODULE, validateModuleDefinition, runModule } from '../modules.js'
import { NDC_MODULE } from '../ndc-module.js'
import { LVT_MODULE } from '../lvt-module.js'
import { irTranches, sigmaIr, baseSalaireBrut, deltaLnNetTranche, elasticiteReelle, thetaIrTranches, thetaReelIr, facteurCsgDeductible, coinMarginal } from '../ir-tranches.js'
import { deriveBAutres, deriveMPrestations } from '../internal-derivations.js'
import { supplyPhase, sigmaFiscal, sigmaFiscalCase, partReelle, supplyForCase, impliedJobs, roundJobs, SUPPLY_BY_LEVER } from '../supply.js'
import { NEUTRAL_SCENARIOS } from '../../pages/budget/presets.js'

const P = resolveParams()
const Y0 = P['base.pib.2025']
// σ explicitement nul pour tous les leviers fiscaux : isole les tests de trajectoire (excédent, etc.) de l'effet d'offre calculé.
const SANS_OFFRE = Object.fromEntries(['tva_normal', 'tva_tous_taux', 'csg', 'ir', 'is', 'cotis_patronales'].map((id) => [id, { sigma: 0, L: 5 }]))

// Étalons de la note (§3.1). Les lignes IS et cotisations sont des valeurs provisoires : on teste la cohérence avec la table.
const YARDSTICKS = {
  tva_normal: { x: 1, md: 7.5 },
  tva_tous_taux: { x: 1, md: 11.4 },
  csg: { x: 1, md: 17 },
  ir: { x: 1, md: 1.0 },
  is: { x: 1, md: P['rend.is'] },
  cotis_patronales: { x: 1, md: P['rend.cotis'] },
  dep_enseignement: { x: -1, md: 1.496 }, // COFOG 2025 (base.cofog.*, Insee tableau 3.301)
  dep_defense: { x: -1, md: 0.567 },
  dep_ordre_securite: { x: -1, md: 0.531 },
  dep_affaires_eco: { x: -1, md: 1.688 },
  ondam: { x: -1, md: 2.676 },
  indexation_pensions: { x: -1, md: 4.223 }, // 1 % de 14,12 % × 2 991 Md€ (COR annuel 2025)
  travail_assurance_chomage: { x: -1, md: 0.372 },
  age_legal: { x: 1, md: 4.95, t: 8 },
}

/** Effet d'offre σ seul (sans la ligne « emploi » des impôts sur le travail). */
const ySigma = (r) => r.supply.lignes.find((l) => !l.leverId).yS

describe('paramètres', () => {
  it('chaque paramètre a les champs requis et un statut valide', () => {
    for (const q of PARAMS) {
      for (const k of ['id', 'value', 'low', 'high', 'unit', 'source', 'status', 'explanation']) expect(q).toHaveProperty(k)
      expect(STATUSES).toContain(q.status)
      expect(q.explanation.length).toBeGreaterThan(5)
    }
  })
  it('deux statuts d\'estimation qui disent la source ; l\'ancien « estimé » seul n\'existe plus (décision du 20 déc. 2026)', () => {
    expect(ESTIMATED_STATUSES).toEqual(['estimé (littérature)', 'estimé (analyse interne)'])
    expect(STATUSES).not.toContain('estimé')
    expect(isEstimated('estimé')).toBe(false)
    const statuts = [
      ...PARAMS.map((q) => q.status),
      ...LEVERS.map((l) => l.statut), ...STRUCTURAL_LEVERS.map((l) => l.statut),
      ...Object.values(SUPPLY_BY_LEVER).map((e) => e.statut).filter(Boolean),
      TEST_MODULE.statut, NDC_MODULE.statut, LVT_MODULE.statut,
    ]
    expect(statuts).not.toContain('estimé')
    // Un levier sans aucune estimation utilisée (σ = 0, désactivé) ne porte pas de statut « estimé (…) ».
    for (const l of STRUCTURAL_LEVERS) expect(isEstimated(l.statut)).toBe(false)
    expect(PARAM_BY_ID['offre.sigma.defaut']).toBeUndefined() // paramètre D2 jamais lu, retiré
  })
  it('le contrat de module refuse l\'ancien statut « estimé » et accepte les deux nouveaux', () => {
    for (const statut of ['validé', ...ESTIMATED_STATUSES]) expect(validateModuleDefinition({ ...TEST_MODULE, statut })).toEqual([])
    expect(validateModuleDefinition({ ...TEST_MODULE, statut: 'estimé' }).join(' ')).toMatch(/statut/)
  })
  it('les valeurs provisoires sont étiquetées comme telles', () => {
    for (const q of PARAMS.filter((x) => x.status === 'à collecter')) expect(q.explanation).toMatch(/provisoire|placeholder/i)
  })
  it('rejette un identifiant inconnu ou une valeur non finie', () => {
    expect(() => resolveParams({ nope: 1 })).toThrow()
    expect(() => resolveParams({ 'dem.lambda': NaN })).toThrow()
  })
})

describe('étalons statiques (§5)', () => {
  for (const [id, { x, md, t = 1 }] of Object.entries(YARDSTICKS)) {
    it(`${id} restitue son étalon à 0,1 Md€ près`, () => {
      const r = projectScenario({ levers: { [id]: x }, overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
      const at = BLOCKS.reduce((s, b) => s + r.blocks[b][t].leversExAnte, 0) / r.total[t].gdpBase * Y0
      expect(at).toBeCloseTo(md, 0)
      expect(Math.abs(at - md)).toBeLessThan(0.1)
      expect(staticYield(LEVER_BY_ID[id], x, P) * Math.sign(md)).toBeCloseTo(Math.abs(md), 1)
    })
  }
})

describe('référence', () => {
  it('à leviers nuls, le scénario égale la référence', () => {
    const base = projectScenario({})
    const zero = projectScenario({ levers: Object.fromEntries(LEVERS.map((l) => [l.id, 0])) })
    expect(zero.total).toEqual(base.total)
    for (const row of base.total) { expect(row.gdpEffect).toBe(0); expect(row.gdp).toBe(row.gdpBase) }
  })
  it('2026 reste proche des repères officiels (intérêts, solde)', () => {
    const r = projectScenario({}).total[0]
    expect(r.interest).toBeGreaterThan(75)
    expect(r.interest).toBeLessThan(85)
    expect(r.balanceRatio * 100).toBeCloseTo(-5.4, 0)
  })
})

describe('dérive de référence mesurée depuis 2025', () => {
  it('dA et dB partent de 2025 : les trajectoires santé et « autres dépenses » comptent t + 1 années', () => {
    const r = projectScenario({ overrides: { 'ref.derive.a_sante': 0.1, 'ref.derive.b_autres': 0.05 } })
    expect(r.total[0].driftA).toBeCloseTo(0.0011, 10) // (14,13 − 14,12) + 0,1 pt × 1 an depuis 2025 (COR annuel)
    expect(r.total[0].driftB).toBeCloseTo(0.0005, 10)
    expect(r.total[4].driftA).toBeCloseTo(0.0045, 10) // (14,07 − 14,12) + 0,1 pt × 5 ans
    expect(r.total[4].driftB).toBeCloseTo(0.0025, 10)
  })
  it('le solde reste ancré jusqu\'en 2028 (pas de double compte), et se dégrade ensuite de d(t) − d(2028)', () => {
    const base = projectScenario({})
    const r = projectScenario({ overrides: { 'ref.derive.a_sante': 0.1 } })
    for (const t of [0, 1, 2]) expect(r.blocks.securiteSociale[t].referencePrimary).toBeCloseTo(base.blocks.securiteSociale[t].referencePrimary, 8)
    const Yb = base.total[5].gdpBase
    expect(r.blocks.securiteSociale[5].referencePrimary - base.blocks.securiteSociale[5].referencePrimary).toBeCloseTo(-((0.1 - P['ref.derive.a_sante']) / 100) * 3 * Yb, 6) // 2031 : 3 ans après 2028 ; écart mesuré par rapport à la valeur centrale
  })
  it('une série réduite à 2026 ancre la seule année 2026 : la dérive part alors de 2026', () => {
    const only = (extra = {}) => projectScenario({ overrides: { 'ref.spb': { 2026: -2.8 }, 'ref.derive.b_autres': 0, ...extra } }).total
    expect(only()[0].primaryBalanceRatio * 100).toBeCloseTo(-2.8, 10)
    expect((only({ 'ref.derive.b_autres': 0.1 })[2].primaryBalanceRatio - only()[2].primaryBalanceRatio) * 100).toBeCloseTo(-0.2, 10)
  })
})

describe('trajectoire sans réforme (décision de Patrick du 24 déc. 2026)', () => {
  const total = (o = {}) => projectScenario({ horizon: 'trenteAns', ...o }).total
  it('déficits prévus par la Commission européenne : 5,5 / 5,4 / 5,7 % en 2026, 2027, 2028', () => {
    const r = total()
    for (const [t, y] of [2026, 2027, 2028].entries()) expect(r[t].balanceRatio * 100).toBeCloseTo(P[`cmp.ce.solde.${y}`], 2)
  })
  it('intérêts du moteur à moins de 0,11 point de ceux de la Commission, donc solde primaire aussi', () => {
    const r = total()
    for (const [t, y] of [2026, 2027, 2028].entries()) expect(Math.abs(r[t].interestRatio * 100 - P[`cmp.ce.interets.${y}`])).toBeLessThan(0.11)
  })
  it('exemple chiffré, 2031 : solde de 2028 maintenu, moins la dérive depuis 2028, plus les recettes des seuils', () => {
    // retraites : 14,03 − 14,23 = −0,20 (COR) ; santé et dépendance : 3 × 1,37 / 45 = +0,0913 ; autres dépenses : 3 × 0,03 = +0,09
    // taxes fossiles : 34 / 2 991 × (0,9205 − 0,8351) = +0,0970 ; −2,47 − (−0,20 + 0,0913 + 0,09 + 0,0970) = −2,5483 % du PIB
    // seuils qui suivent les prix : + 3 × 0,04 = −2,4283 %
    expect(total()[5].primaryBalanceRatio * 100).toBeCloseTo(-2.4283, 3)
  })
  it('taxes sur les énergies fossiles : 0,50 point de PIB perdu en 2050, 0,95 si les objectifs climatiques sont tenus, rien avant 2029', () => {
    const at = (rows, y) => rows[y - 2026]
    const perte = (o, y) => 100 * (at(total({ overrides: { ...o, 'ref.accises_fossiles': 0 } }), y).refPrimaryExog - at(total({ overrides: o }), y).refPrimaryExog) / at(total(), y).gdp
    const objectifs = { 'assiette.fossile': PARAM_BY_ID['assiette.fossile'].low }
    for (const [y, centre, climat] of [[2028, 0, 0], [2031, 0.097, 0.160], [2036, 0.217, 0.407], [2040, 0.310, 0.588], [2050, 0.498, 0.946]]) {
      expect(perte({}, y), String(y)).toBeCloseTo(centre, 2)
      expect(perte(objectifs, y), String(y)).toBeCloseTo(climat, 2)
    }
  })
  it('cette perte va à l\'État (63 %) et aux collectivités (37 %), jamais à la sécurité sociale', () => {
    const bloc = (b, v) => projectScenario({ horizon: 'trenteAns', overrides: { 'ref.accises_fossiles': v } }).blocks[b][14].referencePrimary
    const d = ['centrales', 'locales', 'securiteSociale'].map((b) => bloc(b, 0) - bloc(b, 34))
    expect(d[1] / (d[0] + d[1])).toBeCloseTo(0.37, 6)
    expect(d[2]).toBeCloseTo(0, 9)
    const [avec, sans] = [34, 0].map((v) => total({ overrides: { 'ref.accises_fossiles': v } })[14].revenue)
    expect(sans - avec).toBeCloseTo(d[0] + d[1], 6) // autant de recettes en moins
  })
  it('seuils qui suivent les prix : 0,48 point de PIB de recettes en plus en 2040, rien avant 2029, 70 % à l\'État, 40 % à la sécurité sociale, −10 % aux collectivités', () => {
    const avec = projectScenario({ horizon: 'trenteAns' })
    const sans = projectScenario({ horizon: 'trenteAns', overrides: { 'ref.derive.recettes': 0 } })
    for (const [y, points] of [[2026, 0], [2028, 0], [2029, 0.04], [2040, 0.48], [2056, 1.12]]) {
      const [a, s] = [avec.total[y - 2026], sans.total[y - 2026]]
      expect(100 * (a.refPrimaryExog - s.refPrimaryExog) / a.gdp, String(y)).toBeCloseTo(points, 8)
      expect(a.revenue - s.revenue, String(y)).toBeCloseTo(a.refPrimaryExog - s.refPrimaryExog, 6)
    }
    const d = ['centrales', 'securiteSociale', 'locales'].map((b) => avec.blocks[b][14].referencePrimary - sans.blocks[b][14].referencePrimary)
    const total = d[0] + d[1] + d[2]
    expect(d.map((x) => x / total)).toEqual([0.7, 0.4, -0.1].map((x) => expect.closeTo(x, 8)))
  })
  it('un autre taux d\'intérêt ou une mesure ne change pas le solde primaire de référence', () => {
    const ref = total()
    for (const o of [{ overrides: { 'dette.taux_base': PARAM_BY_ID['dette.taux_base'].high } }, { levers: { tva_normal: 2 } }]) {
      total(o).forEach((row, t) => expect(row.refPrimaryExog).toBeCloseTo(ref[t].refPrimaryExog, 8))
    }
  })
  it('taux de base 4,0 % : une valeur décidée, entre les émissions de 2026 et la courbe d\'octobre ; restructuration en 2048, 2050 ou 2051 selon le taux', () => {
    const q = PARAM_BY_ID['dette.taux_base']
    expect([q.low, q.value, q.high]).toEqual([3.75, 4.0, 4.4])
    expect(q.value).toBeGreaterThan(P['cmp.aft.taux_emission.2026'])
    expect(octoberCurvePct(P)).toBeCloseTo(4.39, 2)
    expect(total()[0].newRate).toBeCloseTo(issuanceRate(P), 12) // pas de prime en 2026
    expect([q.low, q.value, q.high].map((r) => crisisYears({ overrides: { 'dette.taux_base': r } }).calm)).toEqual([2051, 2050, 2048])
  })
})

describe('solde primaire de référence : le Gouvernement reste un comparateur', () => {
  it('la référence n\'est pas forcée sur la trajectoire du Gouvernement (−2,1 % en 2027)', () => {
    const r = projectScenario({}).total
    expect(r[1].primaryBalanceRatio * 100).toBeCloseTo(-2.50, 10)
    const gouv = P['cmp.gouv.solde.2027'] + P['cmp.gouv.interets.2027'] // −2,1
    expect(gouv).toBeCloseTo(-2.1, 10)
    expect(r[1].primaryBalanceRatio * 100 - gouv).toBeLessThan(-0.3) // écart rapporté, non comblé
  })
})

describe('multiplicateurs (E4)', () => {
  for (const l of LEVERS.filter((x) => P[`dem.m.${x.categorie}`] > 0)) { // multiplicateur nul : capitalisation.test.js
    it(`${l.id} : multiplicateur cumulé sur 10 ans < m, égal à m(1−λ^T)/((1−λ)T)`, () => {
      const m = P[`dem.m.${l.categorie}`]
      const lambda = P['dem.lambda']
      // a = 1 % du PIB, injecté via un module qui porte la catégorie d'instrument (les bornes des leviers natifs sont plus étroites)
      const mod = { ...TEST_MODULE, leviers: [{ ...TEST_MODULE.leviers[0], bornes: [-1, 1] }, TEST_MODULE.leviers[1]],
        calculer: (v, c) => ({ annees: Array.from({ length: c.nYears + 1 }, (_, t) => ({ a: { centrales: t >= 1 ? 0.01 : 0, securiteSociale: 0, locales: 0 }, theta: 0, categorie: l.categorie })) }) }
      const r = projectScenario({ modules: [{ module: mod, levers: {} }], overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
      const cum = r.total.slice(1, 11).reduce((s, row) => s - row.yD / 0.01, 0) / 10
      expect(cum).toBeLessThan(m)
      expect(cum).toBeCloseTo((m * (1 - lambda ** 10)) / ((1 - lambda) * 10), 6)
      expect(-r.total[1].yD / 0.01).toBeCloseTo(m, 6) // le pic vaut m
    })
  }
  it('exemple de la note : m = 0,8, λ = 0,7, T = 10 donne 0,26', () => {
    expect((0.8 * (1 - 0.7 ** 10)) / (0.3 * 10)).toBeCloseTo(0.26, 2)
  })
})

describe('taux et prime', () => {
  it('un excédent ne déclenche aucune prime', () => {
    const r = projectScenario({
      levers: { tva_tous_taux: 5, csg: 3, ir: 30, is: 10, cotis_patronales: 5, dep_enseignement: -30, dep_affaires_eco: -30 },
      horizon: 'trenteAns', sigma: SANS_OFFRE,
    })
    expect(Math.min(...r.total.map((x) => x.balance))).toBeLessThan(Infinity)
    expect(r.total[r.total.length - 1].balance).toBeGreaterThan(0)
    // Au-dessous du seuil (119 % du PIB), prime nulle : ni majoration, ni rabais.
    for (let t = 1; t < r.total.length; t++) {
      if (r.total[t - 1].debtRatio * 100 <= P['dette.seuil_prime']) {
        expect(r.total[t].riskPremium).toBe(0)
        expect(r.total[t].newRate).toBeCloseTo(issuanceRate(P), 12)
      }
    }
    expect(r.total.at(-1).debtRatio * 100).toBeLessThan(P['dette.seuil_prime'])
    expect(r.total.at(-1).riskPremium).toBe(0)
  })
})

describe('E9 : pente de la dette et taux à l\'émission pondéré', () => {
  const SEUIL = P['dette.seuil_prime']
  it('β = 3 pb par point de dette au-delà de 119 % du PIB, rien au-dessous', () => {
    const r = projectScenario({}).total
    for (let t = 1; t < r.length; t++) {
      expect(r[t].newRate - issuanceRate(P)).toBeCloseTo(Math.max(0, r[t - 1].debtRatio * 100 - SEUIL) * 0.0003, 12)
    }
    expect(r[2].riskPremium).toBeGreaterThan(0) // 119,8 % en 2027 : première prime en 2028
    const doubled = projectScenario({ overrides: { 'dette.beta': 6 } }).total
    expect(doubled[2].riskPremium).toBeCloseTo(2 * r[2].riskPremium, 12) // la dette de 2027 ne dépend pas de β
  })
  it('exemples chiffrés : prime ordinaire, réforme crédible, panique (mêmes valeurs que CapiModel)', () => {
    const pts = (debtPct, o) => riskPremium(debtPct / 100, P, o) * 100
    // [dette, ordinaire, crédible, panique, panique crédible] en points de taux
    for (const [d, calm, cred, panic, panicCred] of [
      [100, 0, 0, 0, 0],
      [119, 0, 0, 0, 0],
      [149, 0.9, 0.3, 0.9, 0.3], // 30 points × 0,03 ; × 0,01
      [160, 1.23, 0.41, 2.5, 0.5], // 41 × 0,03 = 1,23 ; panique 10 × 0,25 = 2,5 ; crédible 10 × 0,05 = 0,5
      [200, 2.43, 0.81, 12.5, 2.5],
    ]) {
      expect(pts(d)).toBeCloseTo(calm, 10)
      expect(pts(d, { credited: true })).toBeCloseTo(cred, 10)
      expect(pts(d, { panic: true })).toBeCloseTo(panic, 10)
      expect(pts(d, { panic: true, credited: true })).toBeCloseTo(panicCred, 10)
    }
    expect(riskPremium(1.51, P, { panic: true }) * 100).toBeCloseTo(0.96, 10) // juste au-dessus de 150 % : jamais moins que la prime ordinaire
    const noBeta = { ...P, 'dette.beta': 0 }
    expect(riskPremium(2, noBeta, { credited: true })).toBe(0) // β = 0 : la pente « crédible » ne peut pas dépasser la pente ordinaire
  })
  it('la courbe d\'octobre 2026 est un repère affiché : moyenne pondérée BTF / OAT 2–8 ans / OAT 10 ans+, sans effet sur la projection', () => {
    expect(P['dette.part_btf'] + P['dette.part_moyen'] + P['dette.part_long']).toBeCloseTo(1, 10)
    const w = P['dette.part_btf'] * P['cmp.marche.y_btf'] + P['dette.part_moyen'] * P['cmp.marche.y_moyen'] + P['dette.part_long'] * P['cmp.marche.y_long']
    expect(octoberCurvePct(P)).toBeCloseTo(w, 10)
    const moved = projectScenario({ overrides: { 'cmp.marche.y_btf': 0.5, 'cmp.marche.y_long': 9 } }).total
    expect(moved.at(-1).debtRatio).toBe(projectScenario({}).total.at(-1).debtRatio)
  })
  it('taux total plafonné à 15 %, jamais au-delà', () => {
    const r = projectScenario({ horizon: 'trenteAns', panic: true }).total
    const capped = r.filter((row) => row.rateCapped)
    expect(capped.length).toBeGreaterThan(0)
    for (const row of r) expect(row.newRate).toBeLessThanOrEqual(P['dette.taux_max'] / 100 + 1e-12)
    for (const row of capped) expect(row.newRate).toBeCloseTo(P['dette.taux_max'] / 100, 12)
  })
})

describe('crise de la dette : restructuration forcée et réforme crédible', () => {
  const SEUIL_PRIME = P['dette.seuil_prime']
  const recettes = { levers: NEUTRAL_SCENARIOS.find((x) => x.id === 'recettes').levers }
  const excedent = { levers: { tva_tous_taux: 5, csg: 1.5, dep_enseignement: -10, dep_affaires_eco: -30 } } // csg 3 avant l'instantané du 27 déc. 2026
  it('sans mesure : 2050 par la dette (258,0 % du PIB), 2044 en panique par le taux', () => {
    const calm = projectScenario({ horizon: 'trenteAns' }).restructuring
    expect(calm).toMatchObject({ year: 2050, t: 24, cause: 'dette' })
    expect(calm.debtPct).toBeCloseTo(258.0, 1)
    const panic = projectScenario({ horizon: 'trenteAns', panic: true }).restructuring
    expect(panic).toMatchObject({ year: 2044, cause: 'taux' })
    expect(panic.ratePct).toBeGreaterThanOrEqual(P['dette.restructuration.taux'])
    expect(crisisYears()).toEqual({ calm: 2050, panic: 2044 })
  })
  it('selon la hausse des taux par point de dette : 2056 à 0, 2053 à 1, 2050 à 3, 2048 à 5', () => {
    expect([0, 1, 3, 5].map((b) => crisisYears({ overrides: { 'dette.beta': b } }).calm)).toEqual([2056, 2053, 2050, 2048])
  })
  it('crisisYears juge toujours jusqu\'en 2056, quel que soit l\'horizon demandé ; à 10 ans, aucune restructuration', () => {
    expect(crisisYears({ horizon: 'dixAns' })).toEqual(crisisYears())
    expect(projectScenario({}).restructuring).toBeNull()
  })
  it('première année où un seuil est franchi, dette ou taux', () => {
    const r = projectScenario({ horizon: 'trenteAns', panic: true })
    const first = r.total.find((x) => x.debtRatio * 100 > P['dette.restructuration.dette'] || x.newRate * 100 >= P['dette.restructuration.taux'])
    expect(r.restructuring.year).toBe(first.year)
  })
  it('une réforme qui réduit la dette repousse la crise ; une mesure négligeable ne change rien', () => {
    expect(crisisYears(recettes).calm).toBeGreaterThan(2049)
    expect(crisisYears({ levers: { tva_normal: 0.01 } })).toEqual(crisisYears())
  })
  it('prime allégée seulement si la réforme est crédible, si la dette ne monte plus et reste sous 200 %', () => {
    const run = (o) => projectScenario({ horizon: 'trenteAns', ...o }).total
    expect(run({}).some((r) => r.premiumCredited)).toBe(false) // rien n'est fait : jamais
    const rows = run(excedent)
    const credited = rows.filter((r) => r.premiumCredited)
    expect(credited.length).toBeGreaterThan(0)
    for (const r of credited) {
      const [prev, prev2] = [rows[r.t - 1], rows[r.t - 2]]
      expect(prev.debtRatio).toBeLessThanOrEqual(prev2.debtRatio + 1e-6)
      expect(prev.debtRatio * 100).toBeLessThanOrEqual(P['dette.credit.dette_max'])
      expect(r.riskPremium).toBeCloseTo((prev.debtRatio * 100 - SEUIL_PRIME) * 1e-4, 12) // 0,01 point par point
    }
    // même trajectoire, mais baisse exigée hors d'atteinte : la prime ordinaire s'applique
    expect(run({ ...excedent, overrides: { 'dette.credit.baisse_min': 1000 } }).some((r) => r.premiumCredited)).toBe(false)
  })
  it('jamais moins de dette en panique qu\'en temps normal', () => {
    for (const o of [{}, recettes, excedent]) {
      const calm = projectScenario({ horizon: 'trenteAns', ...o }).total
      const panic = projectScenario({ horizon: 'trenteAns', panic: true, ...o }).total
      calm.forEach((r, t) => expect(panic[t].debtRatio).toBeGreaterThanOrEqual(r.debtRatio - 1e-12))
    }
  })
})

describe('θ symétrique évalué au taux après réforme (§3.2)', () => {
  it('θ(50 %) = 1,0·e et θ(40 %) = 0,67·e', () => {
    expect(thetaElasticity(0.3, 0.5) / 0.3).toBeCloseTo(1.0, 6)
    expect(thetaElasticity(0.3, 0.4) / 0.3).toBeCloseTo(2 / 3, 6)
  })
  for (const id of ['ir', 'csg', 'tva_normal', 'is', 'cotis_patronales']) {
    it(`${id} : une hausse rapporte moins qu'une baisse égale ne coûte`, () => {
      const lever = LEVER_BY_ID[id]
      const x = Math.min(lever.max, 3)
      const up = (1 - leverTheta(lever, x, P)) * staticYield(lever, x, P)
      const down = (1 - leverTheta(lever, -x, P)) * staticYield(lever, -x, P)
      expect(up).toBeGreaterThan(0)
      expect(down).toBeLessThan(0)
      if (id === 'ir') { // évitement : même part pour une hausse et une baisse (décision du 24 déc. 2026)
        expect(Math.abs(down)).toBeCloseTo(up, 12)
        return
      }
      expect(Math.abs(down)).toBeGreaterThan(up)
      expect(leverTheta(lever, x, P)).toBeGreaterThan(leverTheta(lever, -x, P))
    })
  }
  it('θ = 0 pour une dépense, sauf décalage sur les prestations (0,20 par défaut, surchargeable)', () => {
    expect(leverTheta(LEVER_BY_ID.dep_defense, -5, P)).toBe(0)
    expect(leverTheta(LEVER_BY_ID.indexation_pensions, -1, P)).toBe(0.20)
    expect(leverTheta(LEVER_BY_ID.indexation_pensions, -1, resolveParams({ 'comp.offset.prestations': 0 }))).toBe(0)
    expect(leverTheta(LEVER_BY_ID.indexation_pensions, -1, resolveParams({ 'comp.offset.prestations': 0.25 }))).toBe(0.25)
  })
})

describe('robustesse', () => {
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const finiteDeep = (o) => Object.values(o).every((v) => (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'object' && v ? finiteDeep(v) : true))
  it('aucun NaN ni Infinity sur un balayage aléatoire, pour les trois horizons', () => {
    const rand = rng(42)
    for (const horizon of Object.keys(HORIZONS)) {
      for (let k = 0; k < 120; k++) {
        const levers = Object.fromEntries(LEVERS.map((l) => [l.id, k < 4 ? (k % 2 ? l.max : l.min) : l.min + rand() * (l.max - l.min)]))
        const r = projectScenario({ levers, horizon, modules: [{ module: TEST_MODULE, levers: { taille: rand() * 2 - 1, effet_offre: rand() * 4 - 2 } }] })
        expect(r.total.length).toBe(HORIZONS[horizon].endYear - 2026 + 1)
        expect(finiteDeep(r.total)).toBe(true)
        expect(finiteDeep(r.blocks)).toBe(true)
        expect(finiteDeep(r.decomposition.filter(Boolean))).toBe(true)
      }
    }
  }, 30_000) // 360 projections complètes : plus de 5 s sur une machine lente
  it('entrées non finies : traitées comme zéro', () => {
    const r = projectScenario({ levers: { ir: NaN, tva_normal: undefined, csg: Infinity } })
    expect(r.total.every((x) => Number.isFinite(x.debt))).toBe(true)
  })
})

describe('cohérence par bloc', () => {
  it('les trois blocs somment aux totaux', () => {
    const r = projectScenario({ levers: { tva_normal: 2, dep_enseignement: -10, indexation_pensions: -1, is: -2 }, horizon: 'jusqua2040',
      modules: [{ module: TEST_MODULE, levers: { taille: 0.3 } }] })
    r.total.forEach((row, t) => {
      const sum = (k) => BLOCKS.reduce((s, b) => s + r.blocks[b][t][k], 0)
      expect(sum('primaryBalance')).toBeCloseTo(row.primaryBalance, 8)
      expect(sum('interest')).toBeCloseTo(row.interest, 8)
      expect(sum('balance')).toBeCloseTo(row.balance, 8)
    })
  })
  it('la décomposition somme à la variation du solde', () => {
    const r = projectScenario({ levers: { tva_normal: 2, is: -2, dep_defense: -10 } })
    for (let t = 1; t < r.total.length; t++) {
      const d = r.decomposition[t]
      const s = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((a, o) => a + o.montant, 0) + d.interetsTaux + d.interetsStock
      expect(s).toBeCloseTo(d.total, 8)
      expect(d.total).toBeCloseTo(r.total[t].balance - r.total[t - 1].balance, 8)
    }
  })
})

describe('modules', () => {
  it('le module de test est conforme au contrat', () => {
    expect(validateModuleDefinition(TEST_MODULE)).toEqual([])
  })
  it('ses sorties atterrissent dans le bon bloc', () => {
    const o = { 'fisc.eps': 0, 'fisc.eps_offre': 0 }
    const base = projectScenario({ overrides: o })
    const r = projectScenario({ overrides: o, modules: [{ module: TEST_MODULE, levers: { taille: 0.4 } }] })
    const Yb = base.total[1].gdpBase
    const diff = (b) => r.blocks[b][1].primaryBalance - base.blocks[b][1].primaryBalance
    expect(diff('centrales')).toBeCloseTo(0.004 * Yb, 6)
    expect(diff('securiteSociale')).toBeCloseTo(-0.002 * Yb, 6)
    expect(diff('locales')).toBeCloseTo(0, 6)
    expect(r.blocks.centrales[0].primaryBalance).toBeCloseTo(base.blocks.centrales[0].primaryBalance, 6) // rien en 2026
  })
  it('le flux est affiché mais n\'entre pas dans le solde', () => {
    const base = projectScenario({})
    const r = projectScenario({ modules: [{ module: { ...TEST_MODULE, calculer: (v, c) => {
      const o = TEST_MODULE.calculer({ taille: 0, effet_offre: 0 }, c); o.flux = [{ libelle: 'brut', bloc: 'locales', montant: 0.05 }]; return o } }, levers: {} }] })
    expect(r.modules[0].flux).toHaveLength(1)
    const strip = (rows) => rows.map(({ byInstrument, ...rest }) => rest) // eslint-disable-line no-unused-vars
    expect(strip(r.total)).toEqual(strip(base.total))
  })
  it('yS (bas/central/haut) alimente PIB et solde, sans passer par Okun ; le cas est sélectionnable', () => {
    const base = projectScenario({})
    const run = (ysCase) => projectScenario({ ysCase, modules: [{ module: TEST_MODULE, levers: { effet_offre: 1 } }] })
    expect(run('central').total[3].gdp / base.total[3].gdp - 1).toBeCloseTo(0.01, 8)
    expect(run('bas').total[3].yS).toBeCloseTo(0.005, 8)
    expect(run('haut').total[3].yS).toBeCloseTo(0.02, 8)
    expect(run('central').total[3].unemployment).toBeCloseTo(base.total[3].unemployment, 8)
    expect(run('central').total[3].balance).toBeGreaterThan(base.total[3].balance)
  })
  it('chemin yS externe accepté', () => {
    const base = projectScenario({})
    const r = projectScenario({ yS: Array(11).fill(0.02) })
    expect(r.total[5].gdp / base.total[5].gdp - 1).toBeCloseTo(0.02, 8)
  })
  it('un module ne peut pas écrire dans la dette ni dans les intérêts', () => {
    const bad = { ...TEST_MODULE, calculer: (v, c) => ({ ...TEST_MODULE.calculer(v, c), dette: [1] }) }
    expect(() => projectScenario({ modules: [{ module: bad, levers: {} }] })).toThrow(/dette/)
    const bad2 = { ...TEST_MODULE, calculer: (v, c) => { const o = TEST_MODULE.calculer(v, c); o.annees[1].interets = 5; return o } }
    expect(() => projectScenario({ modules: [{ module: bad2, levers: {} }] })).toThrow(/interets/)
  })
  it('le contexte transmis est gelé : un module ne peut pas modifier les paramètres', () => {
    const base = projectScenario({})
    let threw = false
    const evil = { ...TEST_MODULE, calculer: (v, c) => {
      expect(Object.isFrozen(c.params)).toBe(true)
      try { c.params['dette.y_long'] = 0.1 } catch { threw = true }
      try { c.years.push(9999) } catch { threw = threw && true }
      return TEST_MODULE.calculer(v, c)
    } }
    const r = projectScenario({ modules: [{ module: evil, levers: {} }] })
    expect(threw).toBe(true)
    expect(r.total).toEqual(base.total.map((row, i) => ({ ...row, byInstrument: r.total[i].byInstrument })))
    expect(resolveParams()['dette.y_long']).toBe(P['dette.y_long'])
    expect(r.years).toEqual(base.years)
  })
  it('deepFreeze gèle les objets imbriqués', () => {
    const o = deepFreeze({ a: { b: [1, { c: 2 }] } })
    expect(Object.isFrozen(o.a.b[1])).toBe(true)
  })
  it('flux[] est exposé par bloc en affichage seulement', () => {
    const base = projectScenario({})
    const r = projectScenario({ modules: [{ module: TEST_MODULE, levers: { taille: 0.4 } }] })
    expect(r.blocks.locales[0].moduleFlux).toEqual([])
    const f = r.blocks.locales[2].moduleFlux
    expect(f).toHaveLength(1)
    expect(f[0].moduleId).toBe('module_test')
    expect(f[0].montantPibPct).toBeCloseTo(0.004, 10)
    expect(f[0].montant).toBeCloseTo(0.004 * r.total[2].gdp, 6)
    expect(r.blocks.centrales[2].moduleFlux).toEqual([])
    expect(base.blocks.locales[2].moduleFlux).toEqual([])
    // Le flux n'entre pas dans le solde local
    const noFlux = projectScenario({ modules: [{ module: { ...TEST_MODULE, calculer: (v, c) => ({ ...TEST_MODULE.calculer(v, c), flux: [] }) }, levers: { taille: 0.4 } }] })
    expect(r.blocks.locales[2].balance).toBeCloseTo(noFlux.blocks.locales[2].balance, 8)
  })
  it('σ du cœur : nul pour une dépense sans effet d\'offre, calculé pour un levier fiscal, remplaçable par l\'option sigma', () => {
    expect(projectScenario({ levers: { dep_defense: -10 } }).total[5].yS).toBe(0)
    const base = projectScenario({ levers: { is: -2 } })
    expect(base.total[5].yS).toBeGreaterThan(0) // baisse d'IS : le PIB monte
    const r = projectScenario({ levers: { is: -2 }, sigma: { is: { sigma: -1, L: 10 } } })
    expect(r.total[5].yS).not.toBe(base.total[5].yS)
  })
  it('un module non conforme est refusé', () => {
    expect(validateModuleDefinition({ id: 'x' }).length).toBeGreaterThan(0)
  })
})

describe('E5 : forme fonctionnelle de l\'effet d\'offre (σ, σ_hausse / σ_baisse, L, t0)', () => {
  const yS = (r) => r.total.map((x) => x.yS)
  it('σ = 0 : résultat identique à l\'absence d\'effet d\'offre', () => {
    const levers = { tva_normal: 2, is: -2, dep_defense: -10 }
    const base = projectScenario({ levers, overrides: { 'offre.e_L': 0, 'offre.sigma.is': 0 } }) // σ nul
    const zero = projectScenario({ levers, sigma: { tva_normal: { sigma: 0, L: 5 }, is: { sigma: 0, L: 0, t0: 3 } } })
    expect(zero.total).toEqual(base.total)
    expect(zero.supply.lignes).toEqual([])
  })
  it('σ_hausse et σ_baisse : chaque signe du levier prend sa branche', () => {
    const sigma = { is: { sigmaHausse: 0.5, sigmaBaisse: 0.1, L: 4 } }
    const up = projectScenario({ levers: { is: 2 }, sigma })
    const down = projectScenario({ levers: { is: -2 }, sigma })
    expect(yS(up)[8]).toBeCloseTo((0.5 * 2) / 100, 8)
    expect(yS(down)[8]).toBeCloseTo((0.1 * -2) / 100, 8)
  })
  it('σ seul vaut pour les deux branches', () => {
    const sigma = { is: { sigma: 0.3, L: 4 } }
    expect(yS(projectScenario({ levers: { is: 1 }, sigma }))[8]).toBeCloseTo(0.003, 8)
    expect(yS(projectScenario({ levers: { is: -1 }, sigma }))[8]).toBeCloseTo(-0.003, 8)
  })
  it('t0 retarde l\'effet ; la rampe atteint σ × a à τ = L', () => {
    // mesure en vigueur en 2027 (t = 1) : τ = t − 1
    const r = projectScenario({ levers: { tva_normal: 1 }, sigma: { tva_normal: { sigma: 1, L: 6, t0: 3 } } })
    const y = yS(r)
    expect(y[0]).toBe(0)
    expect(y[1]).toBe(0)
    expect(y[4]).toBe(0) // τ = 3 = t0
    expect(y[5]).toBeCloseTo(0.01 / 3, 8) // τ = 4
    expect(y[6]).toBeCloseTo((0.01 * 2) / 3, 8)
    expect(y[7]).toBeCloseTo(0.01, 8) // τ = 6 = L
    expect(y[10]).toBeCloseTo(0.01, 8) // plateau
    const r0 = projectScenario({ levers: { tva_normal: 1 }, sigma: { tva_normal: { sigma: 1, L: 5 } } })
    expect(yS(r0)[5]).toBeCloseTo(0.01 * 0.8, 8) // τ = 4
    expect(yS(r0)[6]).toBeCloseTo(0.01, 8) // τ = L = 5
  })
  it('supplyPhase : bornes, échelon si L ≤ t0, entrées non finies', () => {
    expect(supplyPhase(-1, 5, 0)).toBe(0)
    expect(supplyPhase(2.5, 5, 0)).toBe(0.5)
    expect(supplyPhase(5, 5, 0)).toBe(1)
    expect(supplyPhase(50, 5, 0)).toBe(1)
    expect(supplyPhase(8, 35, 8)).toBe(0)
    expect(supplyPhase(3, 3, 3)).toBe(1) // L = t0 : échelon en t0
    expect(supplyPhase(2, 3, 3)).toBe(0)
    expect(supplyPhase(4, 2, 3)).toBe(1) // L < t0 : échelon en t0
    expect(supplyPhase(0, 0, 0)).toBe(1)
    expect(supplyPhase(3, 5, -2)).toBeCloseTo(0.6, 10) // t0 négatif ramené à 0
    for (const bad of [NaN, Infinity, -Infinity, undefined]) {
      expect(supplyPhase(bad, 5, 0)).toBe(0)
      expect(supplyPhase(3, bad, 0)).toBe(0)
      expect(supplyPhase(3, 5, bad === undefined ? 0 : bad)).toBe(bad === undefined ? 0.6 : 0)
    }
  })
  it('L ≤ t0 dans le moteur : échelon en t0, sans NaN', () => {
    const r = projectScenario({ levers: { tva_normal: 1 }, sigma: { tva_normal: { sigma: 1, L: 0, t0: 2 } } })
    expect(yS(r).slice(0, 4)).toEqual([0, 0, 0, 0.01])
    expect(r.total.every((x) => Number.isFinite(x.debt) && Number.isFinite(x.unemployment))).toBe(true)
  })
  it('entrées non finies : l\'effet est ignoré', () => {
    const base = projectScenario({ levers: { tva_normal: 1 }, overrides: { 'offre.e_L': 0 } })
    for (const bad of [{ sigma: NaN, L: 5 }, { sigma: 1, L: NaN }, { sigma: 1, L: Infinity }, { sigma: 1, L: 5, t0: NaN }]) {
      const r = projectScenario({ levers: { tva_normal: 1 }, sigma: { tva_normal: bad } })
      expect(r.total.every((x) => Number.isFinite(x.gdp))).toBe(true)
      expect(yS(r).every(Number.isFinite)).toBe(true)
    }
    expect(projectScenario({ levers: { tva_normal: 1 }, sigma: { tva_normal: { sigma: NaN, L: 5 } } }).total).toEqual(base.total)
  })
  it('chaque effet non nul est une ligne distincte, étiquetée, avec son cas ; la décomposition reste exacte', () => {
    const levers = { tva_normal: 2, is: -2 }
    const sigma = { tva_normal: { sigma: -0.1, L: 5 }, is: { sigma: -0.5, L: 7, t0: 1 } }
    for (const ysCase of ['bas', 'central', 'haut']) {
      const r = projectScenario({ levers, sigma, ysCase })
      expect(r.supply.cas).toBe(ysCase)
      expect(r.supply.lignes.map((l) => l.id).sort()).toEqual(['is', 'tva_normal'])
      for (const l of r.supply.lignes) { expect(l.cas).toBe(ysCase); expect(l.libelle.length).toBeGreaterThan(3) }
      for (let t = 1; t < r.total.length; t++) {
        const d = r.decomposition[t]
        expect(d.offre.map((o) => o.id).sort()).toEqual(['is', 'tva_normal'])
        const s = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((a, o) => a + o.montant, 0) + d.interetsTaux + d.interetsStock
        expect(s).toBeCloseTo(d.total, 8)
      }
      const sum = (t) => r.supply.lignes.reduce((a, l) => a + l.yS[t], 0)
      expect(sum(8)).toBeCloseTo(r.total[8].yS, 12)
    }
  })
  it('sans effet d\'offre, la décomposition n\'a pas de ligne d\'offre', () => {
    const r = projectScenario({ levers: { dep_defense: -2 } })
    expect(r.decomposition[3].offre).toEqual([])
  })
  it('aucun NaN : tous les leviers au minimum et au maximum, trois cas, deux horizons, σ extrêmes', () => {
    const lo = Object.fromEntries(LEVERS.map((l) => [l.id, l.min]))
    const hi = Object.fromEntries(LEVERS.map((l) => [l.id, l.max]))
    const wild = Object.fromEntries(LEVERS.map((l) => [l.id, { sigmaHausse: 3, sigmaBaisse: -3, L: 1, t0: 40 }]))
    const finiteAll = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '__NF__' : v)).indexOf('__NF__') === -1
    for (const horizon of ['dixAns', 'trenteAns']) for (const ysCase of ['bas', 'central', 'haut']) for (const levers of [lo, hi]) for (const sigma of [undefined, wild]) {
      const r = projectScenario({ levers, horizon, ysCase, sigma })
      expect(finiteAll(r.total)).toBe(true)
      expect(finiteAll(r.decomposition.filter(Boolean))).toBe(true)
      expect(finiteAll(r.supply)).toBe(true)
    }
  })
})

describe('paramètres d\'offre décidés le 17 novembre (offre.sigma.*, offre.lag.*, offre.t0.*)', () => {
  const yS = (r) => r.total.map((x) => x.yS)
  const triple = (id) => [PARAM_BY_ID[id].low, PARAM_BY_ID[id].value, PARAM_BY_ID[id].high]
  it('valeurs bas / central / haut, délais L et t0', () => {
    const edHaut = (0.8 * LEVER_BY_ID.dep_enseignement.rendement(P)) / (P['base.pib.2025'] / 100) // 0,8 % du PIB par point de PIB -> par % de la ligne
    expect(triple('offre.sigma.enseignement')).toEqual([0, 0, edHaut])
    expect(edHaut).toBeCloseTo(0.04001, 4) // 0,8 × 1,496 / 29,91 (COFOG 2025)
    expect([P['offre.lag.enseignement'], P['offre.t0.enseignement']]).toEqual([35, 8])
    expect(P['offre.lag.tva']).toBe(5)
    expect(triple('offre.sigma.age_legal')).toEqual([0.30, 0.50, 0.70]) // décision du 23 nov. 2026 (DG Trésor mars 2026, COR juin 2026 Tableau 2.10)
    expect([P['offre.lag.age_legal'], P['offre.t0.age_legal']]).toEqual([6, 0])
    expect(triple('offre.sigma.lvt')).toEqual([0.10, 0.20, 0.45])
    expect([P['offre.lag.lvt'], P['offre.t0.lvt']]).toEqual([12, 1])
    // une seule source de vérité : pas de σ saisi pour les impôts sur le travail et la TVA, ils sont calculés
    for (const id of ['tva', 'ir', 'cotis', 'csg']) expect(PARAM_BY_ID[`offre.sigma.${id}`]).toBeUndefined()
    expect([P['offre.lag.is'], P['offre.t0.is'], P['offre.lag.cotis'], P['offre.t0.cotis'], P['offre.lag.ir'], P['offre.lag.csg']]).toEqual([16, 1, 5, 0, 5, 5])
  })
  it('éducation : centre et bas nuls, haut non nul ; effet retardé de t0 = 8 ans puis lent', () => {
    const run = (ysCase, levers = { dep_enseignement: 10 }) => projectScenario({ levers, horizon: 'trenteAns', ysCase })
    expect(run('central').supply.lignes).toEqual([])
    expect(run('bas').supply.lignes).toEqual([])
    const h = run('haut')
    expect(h.supply.lignes.map((l) => l.id)).toEqual(['dep_enseignement'])
    const sig = PARAM_BY_ID['offre.sigma.enseignement'].high
    expect(yS(h)[9]).toBe(0) // τ = 8 = t0
    expect(yS(h)[10]).toBeCloseTo((sig * 10 / 100) * (1 / 27), 10)
    expect(yS(h)[30]).toBeCloseTo((sig * 10 / 100) * (21 / 27), 10)
    // hausse de la dépense : PIB plus haut ; baisse : PIB plus bas (symétrique)
    expect(yS(h)[30]).toBeGreaterThan(0)
    // pour une baisse, le cas « bas » (PIB le plus bas) est celui qui porte la perte
    expect(yS(run('bas', { dep_enseignement: -10 }))[30]).toBeCloseTo(-(sig * 10 / 100) * (21 / 27), 10)
    expect(yS(run('haut', { dep_enseignement: -10 }))[30]).toBe(0)
  })
  it('TVA : σ calculé (−0,12 par point au centre), symétrique ; « tous taux » à l\'échelle de son rendement ; plus de cas nul', () => {
    const run = (levers, ysCase) => projectScenario({ levers, ysCase })
    const sg = sigmaFiscal('tva_normal', P)
    expect([sg.low, sg.value, sg.high].map((v) => Number(v.toFixed(3)))).toEqual([-0.073, -0.121, -0.194])
    // 1 point relevé, L = 5 : plein effet à τ = 5 (t = 6) ; τ = 2 : 40 %
    expect(ySigma(run({ tva_normal: 1 }, 'central'))[6]).toBeCloseTo(sg.value / 100, 10)
    expect(ySigma(run({ tva_normal: 1 }, 'central'))[3]).toBeCloseTo((sg.value / 100) * 0.4, 10)
    expect(ySigma(run({ tva_normal: 1 }, 'bas'))[6]).toBeCloseTo(sg.high / 100, 10) // « bas » = PIB le plus bas = σ haut en valeur absolue
    expect(ySigma(run({ tva_normal: 1 }, 'haut'))[6]).toBeCloseTo(sg.low / 100, 10)
    expect(ySigma(run({ tva_tous_taux: 1 }, 'central'))[6]).toBeCloseTo(sg.value / 100 * (P['rend.tva_tous_taux'] / P['rend.tva_normal']), 10)
    // baisse du taux : gain symétrique
    expect(ySigma(run({ tva_normal: -1 }, 'central'))[6]).toBeCloseTo(-sg.value / 100, 10)
    expect(ySigma(run({ tva_normal: -1 }, 'haut'))[6]).toBeCloseTo(-sg.high / 100, 10)
  })
  it('leviers fiscaux : une ligne d\'offre par levier (plus une ligne emploi pour les impôts sur le travail), remplaçable par l\'option sigma ; e_L remplacé suit', () => {
    for (const [id, x] of [['ir', 5], ['is', -2], ['cotis_patronales', 1], ['csg', 1]]) {
      expect(projectScenario({ levers: { [id]: x } }).supply.lignes.map((l) => l.id)).toEqual(id === 'is' ? ['is'] : [id, `${id}:emploi`])
    }
    const r = projectScenario({ levers: { is: -2 }, sigma: { is: { sigma: -0.15, L: 7, t0: 1 } } })
    expect(yS(r)[8]).toBeCloseTo((-0.15 * -2) / 100, 10) // L = 7, t0 = 1 : τ = 7 -> plein effet
    expect(yS(r)[2]).toBe(0) // τ = 1 = t0
    const r2 = projectScenario({ levers: { cotis_patronales: 1 }, overrides: { 'offre.e_L': 0.2 } })
    expect(ySigma(r2)[6]).toBeCloseTo(-0.2 / 1.364 / 100, 6)
  })
  it('chaque effet d\'offre du registre est une ligne étiquetée avec cas et source', () => {
    for (const id of Object.keys(P).filter((k) => k.startsWith('offre.') && !k.startsWith('offre.lag.') && !k.startsWith('offre.t0.'))) {
      const q = PARAM_BY_ID[id]
      expect(q.unit.length).toBeGreaterThan(0)
      expect(q.source.length).toBeGreaterThan(10)
      expect(q.explanation.length).toBeGreaterThan(20)
    }
  })
})

describe('assurance chômage : levier de dépense actif', () => {
  const yS = (r) => r.total.map((x) => x.yS)
  it('n\'est plus un levier structurel inactif ; logement_offre et travail_licenciement restent inactifs et logement_loyers est reclassé en note qualitative (D-P5)', () => {
    expect(STRUCTURAL_LEVERS.map((l) => l.id)).toEqual(['logement_offre', 'travail_licenciement'])
    expect(STRUCTURAL_LEVERS.every((l) => l.actif === false)).toBe(true)
    expect(QUALITATIVE_NOTES.map((n) => n.id)).toEqual(['logement_loyers'])
    const l = LEVER_BY_ID.travail_assurance_chomage
    expect([l.unite, l.min, l.max, l.type, l.signe, l.categorie]).toEqual(['% de la ligne', -30, 30, 'depense', -1, 'prestations'])
    expect(P['base.unedic.allocations']).toBe(37.2)
  })
  it('plus de générosité = plus de dépense, dans le seul bloc sécurité sociale ; resserrement = économie', () => {
    const base = projectScenario({})
    const more = projectScenario({ levers: { travail_assurance_chomage: 10 }, overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
    const less = projectScenario({ levers: { travail_assurance_chomage: -10 }, overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
    const Yb = more.total[2].gdpBase
    expect(more.blocks.securiteSociale[2].leversExAnte / Yb * Y0).toBeCloseTo(-3.72, 6)
    expect(less.blocks.securiteSociale[2].leversExAnte / Yb * Y0).toBeCloseTo(3.72, 6)
    for (const r of [more, less]) for (const b of ['centrales', 'locales']) expect(r.blocks[b][2].leversExAnte).toBe(0)
    expect(more.total[3].balance).toBeLessThan(projectScenario({ overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } }).total[3].balance)
    expect(less.total[3].balance).toBeGreaterThan(projectScenario({ overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } }).total[3].balance)
    expect(base.supply.lignes).toEqual([])
  })
  it('effet d\'offre : un resserrement de 10 % donne +0,17 / +0,32 / +0,49 % du PIB après 3 ans ; plus de générosité, l\'inverse', () => {
    const run = (x, ysCase) => projectScenario({ levers: { travail_assurance_chomage: x }, ysCase })
    // σ × 10 % ÷ 100 = Δu* × productivité 0,85 ÷ (1 − 8,2 %) ÷ 10, pour Δu* = 0,018 / 0,035 / 0,053
    const [bas, central, haut] = [0.018, 0.035, 0.053].map((u) => (u * 0.85) / 0.918 / 10)
    // en vigueur en 2027 (t = 1), L = 3 : plein effet à t = 4
    expect(yS(run(-10, 'bas'))[4]).toBeCloseTo(bas, 10)
    expect(yS(run(-10, 'central'))[4]).toBeCloseTo(central, 10)
    expect(yS(run(-10, 'haut'))[4]).toBeCloseTo(haut, 10)
    expect(yS(run(-10, 'central'))[2]).toBeCloseTo(central / 3, 10) // τ = 1
    expect(yS(run(-10, 'central'))[1]).toBe(0)
    expect(yS(run(10, 'central'))[4]).toBeCloseTo(-central, 10)
    expect(yS(run(10, 'bas'))[4]).toBeCloseTo(-haut, 10) // « bas » = PIB le plus bas
    expect(yS(run(10, 'haut'))[4]).toBeCloseTo(-bas, 10)
    const r = run(-10, 'central')
    expect(r.supply.lignes.map((l) => l.id)).toEqual(['travail_assurance_chomage'])
    expect(r.supply.lignes[0].cas).toBe('central')
    expect(r.total[6].gdp).toBeGreaterThan(r.total[6].gdpBase * (1 + r.total[6].yD))
  })
})

describe('remarques de la revue de la PR n° 6', () => {
  it('comp.tau0.cotis : statut « sourcé (calcul) » et formule dans l\'explication ; le calcul est exact', () => {
    const q = PARAM_BY_ID['comp.tau0.cotis']
    expect(STATUSES).toContain('sourcé (calcul)')
    expect(q.status).toBe('sourcé (calcul)')
    expect(q.explanation).toContain('1 + e = (1 − 0,430) / (1 − 0,582)')
    expect((1 - 0.430) / (1 - 0.582) - 1).toBeCloseTo(q.value / 100, 3)
  })
  it('ref.derive.a_sante : le haut (longue durée comprise) est documenté et seule cette composante porte la longue durée', () => {
    const q = PARAM_BY_ID['ref.derive.a_sante']
    expect(q.high).toBeCloseTo((1.37 + 2.89) / 45, 10) // scénario de risque de la Commission (santé + longue durée)
    expect(q.explanation).toMatch(/double comptage/)
    // b_autres est estimé hors GF07 (santé) et GF1002 (vieillesse) : aucun double comptage avec la longue durée
    expect(PARAM_BY_ID['ref.derive.b_autres'].explanation).toMatch(/GF07.*GF1002/)
    const hi = projectScenario({ overrides: { 'ref.derive.a_sante': q.high } })
    const base = projectScenario({})
    // la dérive supplémentaire est portée par la seule sécurité sociale
    for (const b of ['centrales', 'locales']) expect(hi.blocks[b][5].referencePrimary).toBeCloseTo(base.blocks[b][5].referencePrimary, 8)
    expect(hi.blocks.securiteSociale[5].referencePrimary).toBeLessThan(base.blocks.securiteSociale[5].referencePrimary)
  })
})

describe('TVA : pensions et prestations suivent les prix avec un an de retard (comp.offset.tva_indexation)', () => {
  const sans = { 'comp.offset.tva_indexation': 0 }
  const primaire = (r, b, t) => (b ? r.blocks[b][t].primaryBalance : r.total[t].primaryBalance)
  it('exemple chiffré : 1 point de TVA = 7,5 Md€, dont 1,5 Md€ reversés par la sécurité sociale, en euros de 2025', () => {
    for (const x of [1, -1]) {
      const avec = projectScenario({ levers: { tva_normal: x } }), nul = projectScenario({ levers: { tva_normal: x }, overrides: sans })
      for (const t of [2, 5, 10]) {
        const euros2025 = P['base.pib.2025'] / avec.total[t].gdpBase
        expect((primaire(avec, null, t) - primaire(nul, null, t)) * euros2025).toBeCloseTo(-1.5 * x, 8)
        expect((primaire(avec, 'securiteSociale', t) - primaire(nul, 'securiteSociale', t)) * euros2025).toBeCloseTo(-1.5 * x, 8)
        expect(primaire(avec, 'centrales', t)).toBeCloseTo(primaire(nul, 'centrales', t), 8)
      }
      expect(primaire(avec, null, 1)).toBeCloseTo(primaire(nul, null, 1), 10) // rien la première année
    }
  })
  it('suit la montée en charge de la mesure, avec un an de retard', () => {
    // 3 points étalés sur 3 ans : 1, 2 puis 3 points ; reversement de 0, 1,5, 3 puis 4,5 Md€ de 2025
    const r = projectScenario({ levers: { tva_normal: 3 }, phasingYears: 3 })
    const verse = [1, 2, 3, 4, 5].map((t) => r.total[t].byInstrument.tva_normal.indexation * P['base.pib.2025'] / r.total[t].gdpBase)
    ;[0, 1.5, 3, 4.5, 4.5].forEach((attendu, i) => expect(verse[i]).toBeCloseTo(attendu, 8))
  })
  it('ne touche ni les autres impôts, ni les recettes affichées', () => {
    for (const levers of [{}, { csg: 1, ir: 5, is: -2, indexation_pensions: -1 }]) {
      expect(projectScenario({ levers }).total).toEqual(projectScenario({ levers, overrides: sans }).total)
    }
    const r = (overrides) => projectScenario({ levers: { tva_tous_taux: 2 }, overrides }).total[8]
    expect(r({}).revenue).toBeCloseTo(r(sans).revenue, 8)
  })
  it('n\'est pas compté deux fois quand l\'inflation endogène est activée', () => {
    const f = (overrides) => projectScenario({ levers: { tva_normal: 3 }, overrides, endogenousInflation: true }).total
    expect(f({})).toEqual(f(sans))
  })
  it('garde l\'identité de la décomposition du solde', () => {
    const r = projectScenario({ levers: { tva_normal: 2, csg: 1 }, horizon: 'trenteAns' })
    for (const d of r.decomposition.slice(1)) {
      const somme = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((s, o) => s + o.montant, 0) + d.inflation + d.interetsTaux + d.interetsStock
      expect(somme).toBeCloseTo(d.total, 6)
    }
  })
})

describe('σ des leviers fiscaux : calculé depuis les paramètres (docs/sigma-fiscal.md, décisions du 18 nov.)', () => {
  const yS = (r) => r.total.map((x) => x.yS)
  const Pm = (id) => P[id]
  const eL = (c) => ({ low: 0.15, value: 0.25, high: 0.40 }[c])
  it('nouveaux paramètres : valeurs, fourchettes, statuts', () => {
    const t = (id) => [PARAM_BY_ID[id].low, PARAM_BY_ID[id].value, PARAM_BY_ID[id].high]
    expect(t('offre.e_L')).toEqual([0.15, 0.25, 0.40])
    expect(PARAM_BY_ID['offre.e_L'].status).toBe('sourcé (fourchette), centre choisi')
    expect(P['comp.coin.part_nette']).toBe(0.57)
    expect(t('offre.sigma.is')).toEqual([-0.20, -0.10, -0.04]) // revue de littérature du 23 déc. 2026, même valeur que france-2040-sim
    expect(PARAM_BY_ID['offre.sigma.is'].status).toBe('sourcé (fourchette), centre choisi')
    expect(['dette.beta'].map((id) => [PARAM_BY_ID[id].low, PARAM_BY_ID[id].value, PARAM_BY_ID[id].high])).toEqual([[1, 3, 5]]) // β : fourchette lue (Banque de France WP 494), centre choisi
    expect(PARAM_BY_ID['dette.beta'].status).toBe('sourcé (fourchette), centre choisi')
    expect(P['comp.tau0.is']).toBe(25) // le taux normal reste dans comp.tau0.is
    expect(t('comp.tau0.ir')).toEqual([18, 21, 23])
    expect(PARAM_BY_ID['comp.tau0.ir'].status).toBe('estimé (analyse interne)')
    expect(PARAM_BY_ID['comp.tau0.ir'].unit).toBe('%')
    expect(P['offre.ir.conv_brut']).toBeUndefined() // remplacé par le barème par tranche (ir-tranches.js)
    expect(P['base.conso_menages']).toBe(1545.9)
    expect(PARAM_BY_ID['base.conso_menages'].status).toBe('sourcé')
    expect(t('base.tva.2025')).toEqual([200, 208.8, 215])
    expect(PARAM_BY_ID['base.tva.2025'].status).toBe('sourcé')
    expect(P['base.ir.2025']).toBe(92.6)
  })
  it('σ par levier : formules et valeurs centrales (± 0,01), cas bas et haut', () => {
    // cotisations patronales : e_L × 0,01 / (1 + τ_patronal), en % du PIB par point
    for (const c of ['low', 'value', 'high']) expect(sigmaFiscalCase('cotis_patronales', P, c)).toBeCloseTo(-eL(c) / (1 + Pm('comp.tau0.cotis') / 100), 10)
    expect(sigmaFiscal('cotis_patronales', P).value).toBeCloseTo(-0.18, 2)
    expect(sigmaFiscal('cotis_patronales', P).low).toBeCloseTo(-0.11, 2)
    expect(sigmaFiscal('cotis_patronales', P).high).toBeCloseTo(-0.29, 2)
    // CSG : assiette 0,9825 ; part déductible 6,8 / 9,2 imposée à 30 % ; divisé par la part nette 0,57 (calcul par salarié, sans la part active de la CSG)
    const dlnCsg = (0.01 * 0.9825 * ((6.8 / 9.2) * 0.7 + (1 - 6.8 / 9.2))) / 0.57
    expect(sigmaFiscalCase('csg', P)).toBeCloseTo(-100 * 0.25 * dlnCsg, 10)
    expect(sigmaFiscal('csg', P).value).toBeCloseTo(-0.335, 3)
    expect(sigmaFiscal('csg', P).low).toBeCloseTo(-0.201, 3)
    expect(sigmaFiscal('csg', P).high).toBeCloseTo(-0.537, 3)
    // TVA : e_L × rendement du point / consommation des ménages
    expect(sigmaFiscalCase('tva_normal', P)).toBeCloseTo(-100 * 0.25 * (7.5 / 1545.9), 10)
    expect(sigmaFiscalCase('tva_tous_taux', P)).toBeCloseTo(-100 * 0.25 * (11.4 / 1545.9), 10)
    expect(sigmaFiscal('tva_normal', P).value).toBeCloseTo(-0.12, 2)
    expect(sigmaFiscal('tva_normal', P).low).toBeCloseTo(-0.07, 2)
    expect(sigmaFiscal('tva_normal', P).high).toBeCloseTo(-0.19, 2)
    // IR (révisé le 23 déc. 2026) : part_actifs × Σ_i (Z_i / Z) × e_i × 0,01 × τ_i × 0,738 / net_i ; calcul à la main
    const cot = (0.43 - 0.097 * 0.9825 - 0.27 * (1 - 0.068 * 0.9825)) / 0.73
    expect(baseSalaireBrut(P).horsIr).toBeCloseTo(cot + 0.097 * 0.9825, 10)
    expect(baseSalaireBrut(P).imposable).toBeCloseTo(0.9 * (1 - cot - 0.068 * 0.9825), 10)
    expect(deltaLnNetTranche(P, 30)).toBeCloseTo(0.003 * baseSalaireBrut(P).imposable / 0.57, 10) // net = 57 % (OCDE) à 30 %
    expect([11, 30, 41, 45].map((t) => elasticiteReelle(P, t))).toEqual([0.20, 0.20, 0.25, 0.20])
    const d = irTranches(P)
    const attendu = d.tranches.reduce((a, r) => a + r.revenu / d.total * { 11: 0.20, 30: 0.20, 41: 0.25, 45: 0.20 }[r.taux] * deltaLnNetTranche(P, r.taux), 0)
    expect(sigmaIr(P)).toBeCloseTo(-100 * (1017 / 1475) * attendu, 10)
    expect(sigmaFiscal('ir', P).value).toBeCloseTo(-0.0378, 4)
    expect(sigmaFiscal('ir', P).low).toBeCloseTo(-0.0149, 4)
    expect(sigmaFiscal('ir', P).high).toBeCloseTo(-0.0693, 4)
  })
  it('IS : 0,10 % de PIB par point, symétrique ; le cas « bas » est le PIB le plus bas dans les deux sens', () => {
    const s = (x, c) => supplyForCase('is', x, P, undefined, c).sigma
    expect(['bas', 'central', 'haut'].map((c) => s(1, c))).toEqual([-0.20, -0.10, -0.04])
    expect(['bas', 'central', 'haut'].map((c) => s(-1, c))).toEqual([-0.04, -0.10, -0.20])
  })
  it('IS : une baisse ne s\'autofinance pas, la moitié environ de son coût revient par la croissance', () => {
    const recupere = -P['offre.sigma.is'] / 100 * P['base.pib.2025'] * P['fisc.eps_offre'] / P['rend.is']
    expect(recupere).toBeCloseTo(0.50, 2)
  })
  it('le moteur applique le σ calculé : hausse = baisse du PIB, baisse = gain symétrique, L = 5 (IS : L = 16, t0 = 1)', () => {
    const up = projectScenario({ levers: { cotis_patronales: 1 } })
    const down = projectScenario({ levers: { cotis_patronales: -1 } })
    expect(ySigma(up)[6]).toBeCloseTo(sigmaFiscal('cotis_patronales', P).value / 100, 10)
    expect(yS(up)[6]).toBeLessThan(0)
    expect(yS(down)[6]).toBeCloseTo(-yS(up)[6], 12)
    expect(yS(up)[1]).toBe(0)
    const is = projectScenario({ levers: { is: 1 }, horizon: 'trenteAns' })
    expect(yS(is)[2]).toBe(0) // τ = 1 = t0
    expect(yS(is)[17]).toBeCloseTo(P['offre.sigma.is'] / 100, 10) // τ = 16 = L
    expect(yS(is)[11] / yS(is)[17]).toBeCloseTo(0.6, 10) // τ = 10 : 60 % de l'effet, contre 62 % dans Mésange
  })
  it('θ non réel : ≥ 0, valeurs centrales attendues, jamais supérieur à θ', () => {
    const attendu = { cotis_patronales: 0.09, csg: 0.01, tva_normal: 0, is: 0.20 }
    for (const [id, th] of Object.entries(attendu)) {
      const lever = LEVER_BY_ID[id]
      const theta = leverTheta(lever, 1, P)
      const sg = sigmaFiscal(id, P)
      for (const c of ['low', 'value', 'high']) {
        const reel = partReelle(id, sg[c], lever.rendement(P), P)
        expect(reel).toBeGreaterThanOrEqual(0)
        expect(Math.max(0, theta - reel)).toBeGreaterThanOrEqual(0)
        expect(Math.max(0, theta - reel)).toBeLessThanOrEqual(theta)
      }
      const nonReel = Math.max(0, theta - partReelle(id, sg.value, lever.rendement(P), P))
      expect(nonReel).toBeCloseTo(th, 1)
    }
    // plus σ est grand, plus la part réelle est grande (θ_réel dépend du cas)
    const l = LEVER_BY_ID.csg
    expect(partReelle('csg', sigmaFiscal('csg', P).high, l.rendement(P), P)).toBeGreaterThan(partReelle('csg', sigmaFiscal('csg', P).low, l.rendement(P), P))
  })
  it('θ est inchangé quand σ est remplacé par 0 (ou absent) ; réduit quand σ ≠ 0, au rythme de l\'effet d\'offre', () => {
    const run = (sigma) => projectScenario({ levers: { cotis_patronales: 1 }, horizon: 'trenteAns', sigma })
    const theta0 = leverTheta(LEVER_BY_ID.cotis_patronales, 1, P)
    const zero = run({ cotis_patronales: { sigma: 0, L: 5 } })
    const ex = (r, t) => r.total[t].byInstrument.cotis_patronales
    expect(1 - ex(zero, 30).exPost / ex(zero, 30).exAnte).toBeCloseTo(theta0, 10)
    expect(zero.supply.lignes).toEqual([])
    const calc = run(undefined)
    expect(1 - ex(calc, 30).exPost / ex(calc, 30).exAnte).toBeLessThan(theta0)
    expect(1 - ex(calc, 30).exPost / ex(calc, 30).exAnte).toBeCloseTo(0.09, 1)
    // l'année de l'entrée en vigueur, aucun effet d'offre n'a encore joué : θ est entier
    expect(1 - ex(calc, 1).exPost / ex(calc, 1).exAnte).toBeCloseTo(theta0, 10)
    // un σ explicite positif (sens contraire) ne réduit pas θ
    const pos = run({ cotis_patronales: { sigma: 0.3, L: 5 } })
    expect(1 - ex(pos, 30).exPost / ex(pos, 30).exAnte).toBeCloseTo(theta0, 10)
    // sans levier de recette : supplyForCase nul
    expect(supplyForCase('dep_defense', -10, P)).toBeNull()
  })
  it('pas de double compte : perte de recette propre à long terme = θ × statique (θ_non_réel + perte due au PIB), pas θ + θ_réel', () => {
    const r = projectScenario({ levers: { cotis_patronales: 1 }, horizon: 'trenteAns' })
    const t = 30
    const row = r.total[t]
    const a = row.byInstrument.cotis_patronales.exAnte
    const theta = leverTheta(LEVER_BY_ID.cotis_patronales, 1, P)
    // part réelle : effet d'offre σ et emplois liés au coût du travail (E12), tous deux dans yS
    const reel = partReelle('cotis_patronales', 100 * row.yS, LEVER_BY_ID.cotis_patronales.rendement(P), P)
    expect(100 * row.yS).toBeLessThan(sigmaFiscal('cotis_patronales', P).value)
    const ownRev = (P['comp.tau0.cotis'] * P['rend.cotis'] / Y0) * row.gdpBase // cotisations patronales propres, Md€, qui suivent le PIB
    const perteTheta = a - row.byInstrument.cotis_patronales.exPost // θ non réel × statique
    const perteGdp = -row.yS * ownRev // perte de la recette propre due au PIB d'offre (σ)
    expect(perteTheta + perteGdp).toBeCloseTo(theta * a, 6) // total = θ, une seule fois
    expect(Math.abs(perteTheta + perteGdp - (theta + reel) * a)).toBeGreaterThan(0.5) // et pas θ + θ_réel
    expect(perteGdp / a).toBeCloseTo(reel, 6)
  })
  it('IR +1 % du produit, cas central, trente ans : effet d\'offre négatif ; recette nette à long terme finie ; avec e_L = 0,20 le gain net de la seule recette propre reste positif', () => {
    const ref = projectScenario({ horizon: 'trenteAns' })
    const r = projectScenario({ levers: { ir: 1 }, horizon: 'trenteAns' })
    const t = 30
    const row = r.total[t]
    const dPrimary = row.primaryBalance - ref.total[t].primaryBalance // recette nette de long terme, Md€ par an, année 2056
    expect(Number.isFinite(dPrimary)).toBe(true)
    expect(row.yS).toBeLessThan(0)
    // e_L = 0,20 : θ + perte du PIB sur la seule recette propre de l'IR (92,6 Md€) laissent un gain positif
    const r2 = projectScenario({ levers: { ir: 1 }, horizon: 'trenteAns', overrides: { 'offre.e_L': 0.2 } })
    const row2 = r2.total[t]
    const ownLoss = -row2.yS * (P['base.ir.2025'] / Y0) * row2.gdpBase
    const netOwn = row2.byInstrument.ir.exPost - ownLoss
    expect(row2.yS).toBeLessThan(0)
    expect(netOwn).toBeGreaterThan(0)
    // Avec TOUTES les recettes qui suivent le PIB (effet d'offre passé au solde par ε_offre = taux de prélèvements obligatoires, E7, D13),
    // le seuil de rentabilité de l'IR se déplace (voir le rapport de la PR) ; on vérifie seulement qu'elle est finie et au-dessus de celle de e_L = 0,25 (centre).
    const dPrimary2 = row2.primaryBalance - ref.total[t].primaryBalance
    expect(Number.isFinite(dPrimary2)).toBe(true)
    expect(dPrimary2).toBeGreaterThan(dPrimary)
  })
  it('aucun NaN : tous les leviers au minimum et au maximum, trois cas, trois horizons', () => {
    const lo = Object.fromEntries(LEVERS.map((l) => [l.id, l.min]))
    const hi = Object.fromEntries(LEVERS.map((l) => [l.id, l.max]))
    const finiteAll = (o) => JSON.stringify(o, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '__NF__' : v)).indexOf('__NF__') === -1
    for (const horizon of Object.keys(HORIZONS)) for (const ysCase of ['bas', 'central', 'haut']) for (const levers of [lo, hi]) {
      const r = projectScenario({ levers, horizon, ysCase })
      expect(finiteAll(r.total)).toBe(true)
      expect(finiteAll(r.decomposition.filter(Boolean))).toBe(true)
      expect(finiteAll(r.supply)).toBe(true)
    }
    // un levier à la fois, y compris les leviers fiscaux seuls
    for (const l of LEVERS) for (const x of [l.min, l.max]) for (const ysCase of ['bas', 'central', 'haut']) {
      expect(finiteAll(projectScenario({ levers: { [l.id]: x }, horizon: 'trenteAns', ysCase }).total)).toBe(true)
    }
  })
})

describe('vérification primaire Day 0 : ventilation COFOG Eurostat 2024 et paramètres vérifiés (docs/review-day0-parameters.md)', () => {
  it('ventilation COFOG par sous-secteur (Eurostat 2024) : somme à 1, ordre et sécurité à ≈ 80,3 % État', () => {
    expect(PARAM_BY_ID['bloc.part_hors_secu.centrales']).toBeUndefined()
    expect(PARAM_BY_ID['bloc.part_hors_secu.locales']).toBeUndefined()
    for (const [slug, expectedCentral] of [
      ['enseignement', 0.698],
      ['ordre_securite', 0.803],
      ['affaires_economiques', 0.687],
    ]) {
      const c = P[`bloc.cofog.${slug}.centrales`]
      const l = P[`bloc.cofog.${slug}.locales`]
      expect(c + l).toBeCloseTo(1, 10)
      expect(c).toBeCloseTo(expectedCentral, 2)
      expect(PARAM_BY_ID[`bloc.cofog.${slug}.centrales`].status).toBe('sourcé (calcul)')
    }
    const r = projectScenario({ levers: { dep_ordre_securite: -10 }, overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
    const c1 = r.blocks.centrales[1].leversExAnte
    const l1 = r.blocks.locales[1].leversExAnte
    expect(c1 / (c1 + l1)).toBeCloseTo(P['bloc.cofog.ordre_securite.centrales'], 8)
  })
  it('fisc.eps, taux légaux (TVA, CSG, TMI 30 %) et ref.derive.b_autres : statuts et fourchettes mis à jour', () => {
    expect(PARAM_BY_ID['fisc.eps'].status).toBe('sourcé (fourchette), centre choisi')
    expect(PARAM_BY_ID['fisc.eps'].source).toMatch(/Discussion Paper 098.*0,630/)
    expect(PARAM_BY_ID['comp.tau0.tva'].status).toBe('sourcé')
    expect(PARAM_BY_ID['comp.tau0.csg'].status).toBe('sourcé')
    expect(PARAM_BY_ID['offre.csg.tmi_salarie'].status).toBe('sourcé')
    expect(PARAM_BY_ID['ref.derive.b_autres'].status).toBe('estimé (analyse interne)')
    expect([PARAM_BY_ID['ref.derive.b_autres'].low, PARAM_BY_ID['ref.derive.b_autres'].value, PARAM_BY_ID['ref.derive.b_autres'].high]).toEqual([0, 0.03, 0.09])
  })
  it('plus aucun paramètre « de mémoire », « à valider » ni « à collecter » (Phase 1)', () => {
    expect(PARAMS.filter((q) => q.status === 'de mémoire')).toEqual([])
    expect(PARAMS.filter((q) => q.status === 'à collecter')).toEqual([])
    expect(PARAMS.filter((q) => q.status === 'à valider')).toEqual([])
    expect(PARAMS.filter((q) => q.status === 'sourcé (secondaire)').map((q) => q.id)).toEqual(['dem.m.is', 'rend.tva_normal', 'rend.tva_tous_taux'])
    expect(PARAM_BY_ID['dem.m.ir_csg'].source).toMatch(/Mésange.*0,41/)
    expect(PARAM_BY_ID['comp.theta.cotis'].source).toMatch(/Bozio, Breda et Grenet/)
    expect([PARAM_BY_ID['comp.offset.prestations'].value, PARAM_BY_ID['comp.offset.prestations'].status]).toEqual([0.20, 'sourcé (fourchette), centre choisi'])
    expect([PARAM_BY_ID['comp.theta.csg'].value, PARAM_BY_ID['comp.theta.csg'].status]).toEqual([0.03, 'sourcé (fourchette), centre choisi'])
    expect([PARAM_BY_ID['cmp.marche.y_long'].value, PARAM_BY_ID['cmp.marche.y_long'].status]).toEqual([4.89, 'sourcé'])
    expect([PARAM_BY_ID['cmp.aft.taux_emission.2026'].value, PARAM_BY_ID['cmp.aft.taux_emission.2026'].status]).toEqual([3.61, 'sourcé (calcul)'])
    // Repères AFT sur le même périmètre (OAT nominales à taux fixe de moyen et long terme) : 2026 = moyenne pondérée adju_MT + adju_LT, indexées exclues
    expect(PARAM_BY_ID['cmp.aft.taux_emission.2025'].value).toBe(3.14)
    expect((145.31 * 3.219 + 146.29 * 3.989) / (145.31 + 146.29)).toBeCloseTo(3.605, 3)
    expect(PARAM_BY_ID['ref.derive.a_sante'].value).toBeCloseTo(1.37 / 45, 8) // santé + longue durée (décision du 8 déc. 2026)
    expect(PARAM_BY_ID['ref.derive.a_sante'].low).toBeCloseTo(0.66 / 45, 8)
    expect(PARAM_BY_ID['ref.derive.a_sante'].high).toBeCloseTo((1.37 + 2.89) / 45, 8)
    expect(PARAM_BY_ID['ref.derive.a_sante'].status).toBe('sourcé (fourchette), centre choisi')
    expect(PARAM_BY_ID['rend.is'].status).toBe('sourcé (calcul)')
    expect(PARAM_BY_ID['macro.pi.long'].status).toBe('sourcé (fourchette), centre choisi')
  })
})

describe('suivi de l\'audit Day 0 (PR #30/#32) : corrections de sources et fourchettes', () => {
  const range = (id) => [PARAM_BY_ID[id].low, PARAM_BY_ID[id].value, PARAM_BY_ID[id].high, PARAM_BY_ID[id].status]
  it('fourchettes approuvées : θ CSG 0,01–0,05, évitement de l\'IR 0,03–0,20 (centre 0,10 depuis le 24 déc. 2026), rend.cotis 7,0–10, prestations 0,45', () => {
    expect(range('comp.theta.csg')).toEqual([0.01, 0.03, 0.05, 'sourcé (fourchette), centre choisi'])
    expect(range('comp.theta.ir')).toEqual([0.03, 0.10, 0.20, 'sourcé (fourchette), centre choisi'])
    expect(range('rend.cotis')).toEqual([7.0, 7.4, 10, 'sourcé (fourchette), centre choisi'])
    expect(range('rend.is')).toEqual([2.3, 2.6, 2.9, 'sourcé (calcul)'])
    expect(range('comp.theta.cotis')).toEqual([0.05, 0.15, 0.30, 'sourcé (fourchette), centre choisi'])
    expect(range('dem.m.prestations')).toEqual([0.2, 0.45, 0.8, 'estimé (analyse interne)'])
    expect(range('dem.m.cotisations')).toEqual([0.2, 0.4, 0.7, 'sourcé (fourchette), centre choisi'])
  })
  it('sources corrigées : IS (DGFiP n° 51 : 257 Md€ à 25 %, 83,7/70,7 = IS + IR), cotisations (REPSS 7,3 / 6,9 ; 71,5 = total exonérations), prestations (FR-BDF 0,09–0,43)', () => {
    expect(PARAM_BY_ID['rend.is'].source).toMatch(/257 Md€/)
    expect(PARAM_BY_ID['rend.is'].source).toMatch(/83,7 Md€.*IS et IR/)
    expect(PARAM_BY_ID['rend.is'].source).not.toMatch(/70,5 \/ 25/)
    expect(PARAM_BY_ID['rend.cotis'].source).toMatch(/7,3 Md€ \(dont secteur privé 6,9 Md€/)
    expect(PARAM_BY_ID['rend.cotis'].source).toMatch(/71,5 Md€ = coût total 2026 des exonérations/)
    expect(PARAM_BY_ID['rend.cotis'].source).not.toMatch(/≈ 750/)
    expect(PARAM_BY_ID['dem.m.prestations'].source).toMatch(/FR-BDF.*\+0,09 \/ \+0,26 \/ \+0,37 \/ \+0,43/)
    expect(PARAM_BY_ID['dem.m.cotisations'].source).toMatch(/entre l'an 1 et l'an 2/)
    expect(PARAM_BY_ID['comp.theta.cotis'].source).toMatch(/Source indirecte.*11 estimations/)
    expect(PARAM_BY_ID['comp.theta.ir'].source).toMatch(/Cabannes, Houdré et Landais.*0,31/)
  })
  it('CSG : avec σ actif, θ_réel (0,031 au cas central) reste sous θ (0,034) ; au cas bas (e_L = 0,40), θ_réel (0,049) dépasse θ et la part non réelle est bloquée à 0', () => {
    const l = LEVER_BY_ID.csg
    const th = leverTheta(l, 1, P)
    expect(th).toBeCloseTo(0.0336, 4)
    const s = supplyForCase('csg', 1, P, undefined, 'central')
    const reel = partReelle('csg', s.sigma, l.rendement(P, 1), P)
    expect(reel).toBeCloseTo(0.0309, 3)
    expect(Math.max(0, th - reel)).toBeCloseTo(0.0027, 3)
    const bas = supplyForCase('csg', 1, P, undefined, 'bas')
    expect(partReelle('csg', bas.sigma, l.rendement(P, 1), P)).toBeCloseTo(0.0494, 3)
    expect(Math.max(0, th - partReelle('csg', bas.sigma, l.rendement(P, 1), P))).toBe(0)
    const haut = supplyForCase('csg', 1, P, undefined, 'haut')
    expect(Math.max(0, th - partReelle('csg', haut.sigma, l.rendement(P, 1), P))).toBeCloseTo(0.0151, 3)
  })
  it('COFOG : parts nettes des transferts entre sous-secteurs affichées (GF04 66,9 % contre 68,7 % retenu), valeurs moteur inchangées', () => {
    expect(P['bloc.cofog.affaires_economiques.centrales']).toBeCloseTo(123826.5 / (123826.5 + 56428.3), 10)
    expect(PARAM_BY_ID['bloc.cofog.affaires_economiques.centrales'].source).toMatch(/14,7 Md€ de transferts.*66,9 % contre 68,7 %/)
  })
})

describe('indexation des pensions : unité et signe cohérents', () => {
  it('unité « points par rapport à l\'inflation » et signe conservé (−1 améliore le solde de +4,223 Md€)', () => {
    const l = LEVER_BY_ID.indexation_pensions
    expect(l.unite).toBe('points par rapport à l\'inflation')
    expect(l.signe).toBe(-1)
    expect(staticYield(l, -1, P)).toBeCloseTo(4.223, 2)
    expect(staticYield(l, 1, P)).toBeCloseTo(-4.223, 2)
  })
})

describe('âge légal de départ en retraite (recalibré sur sources primaires le 23 nov. 2026)', () => {
  const yS = (r) => r.total.map((x) => x.yS)
  it('paramètres asymétriques rend.age_legal.hausse / baisse, comp.offset.age_legal et définition du levier', () => {
    expect(PARAM_BY_ID['rend.age_legal']).toBeUndefined()
    const up = PARAM_BY_ID['rend.age_legal.hausse']
    const dn = PARAM_BY_ID['rend.age_legal.baisse']
    const off = PARAM_BY_ID['comp.offset.age_legal']
    expect([up.low, up.value, up.high]).toEqual([4.20, 4.95, 6.10])
    expect([dn.low, dn.value, dn.high]).toEqual([2.60, 3.90, 4.95])
    expect([off.low, off.value, off.high]).toEqual([0.15, 0.20, 0.33])
    expect(up.status).toBe('sourcé (fourchette), centre choisi')
    expect(dn.status).toBe('sourcé (fourchette), centre choisi')
    expect(off.status).toBe('sourcé')
    expect(up.source).toMatch(/Cour des comptes.*2025/)
    expect(dn.source).toMatch(/Cour des comptes.*2025/)
    expect(off.source).toMatch(/DREES.*DARES/)
    expect(off.source).toMatch(/COR.*juin 2026.*près d'un tiers/)
    expect(dn.source).toMatch(/Tableau n° 6/)
    // Asymétrie résiduelle hausse / baisse (contrainte des 172 trimestres) : 4,95 / 3,90 ≈ 1,27 ; baisse < hausse
    expect(dn.value).toBeLessThan(up.value)
    expect(up.value / dn.value).toBeCloseTo(1.27, 2)
    expect(dn.high).toBe(up.value) // haut = symétrie complète avec la hausse
    expect(PARAM_BY_ID['offre.sigma.age_legal'].source).toMatch(/COR.*juin 2026/)
    const l = LEVER_BY_ID.age_legal
    expect([l.unite, l.min, l.max, l.type, l.signe, l.categorie, l.offsetParam, l.asymmetric, l.statut]).toEqual([
      'années par rapport au droit en vigueur', -2, 3, 'depense', 1, 'prestations', 'comp.offset.age_legal', true, 'sourcé (fourchette), centre choisi',
    ])
    expect(l.rendParams).toEqual(['rend.age_legal.hausse', 'rend.age_legal.baisse'])
    expect(l.defaultRamp).toEqual({ start: 2, years: 7, profile: [0.156, 0.281, 0.375, 0.625, 0.719, 0.781, 1] })
    expect(l.defaultRampDown).toEqual({ start: 3, years: 5, profile: [0.219, 0.406, 0.594, 0.781, 1] })
  })
  it('trajectoire budgétaire asymétrique : profils de cohortes LFSS 2026 (2028–2034 hausse, 2029–2033 baisse), bloc ASSO seul, reports 20 %', () => {
    const o = { 'fisc.eps': 0, 'fisc.eps_offre': 0 }
    // Hausse (+1 an, 64 → 65 ans) : profil accéléré +6m/gén. dès janv. 2028 (2028–2034)
    const rUp = projectScenario({ levers: { age_legal: 1 }, overrides: o })
    const exAnteUp25 = (t) => rUp.blocks.securiteSociale[t].leversExAnte / rUp.total[t].gdpBase * Y0
    expect(exAnteUp25(0)).toBe(0) // 2026
    expect(exAnteUp25(1)).toBe(0) // 2027 (gel LFSS 2026)
    const upProf = [0.156, 0.281, 0.375, 0.625, 0.719, 0.781, 1]
    upProf.forEach((share, i) => {
      expect(exAnteUp25(2 + i)).toBeCloseTo(4.95 * share, 8)
    })
    expect(exAnteUp25(10)).toBeCloseTo(4.95, 8) // plateau 2036
    for (let t = 0; t <= 10; t++) {
      expect(rUp.blocks.centrales[t].leversExAnte).toBe(0)
      expect(rUp.blocks.locales[t].leversExAnte).toBe(0)
    }
    // Baisse (−1 an, 64 → 63 ans) : gén. 1965 T2–T4 déjà à 63 ans 0 mois => nul en 2028, profil 2029–2033
    const rDn = projectScenario({ levers: { age_legal: -1 }, overrides: o })
    const exAnteDn25 = (t) => rDn.blocks.securiteSociale[t].leversExAnte / rDn.total[t].gdpBase * Y0
    expect(exAnteDn25(0)).toBe(0) // 2026
    expect(exAnteDn25(1)).toBe(0) // 2027
    expect(exAnteDn25(2)).toBe(0) // 2028
    const dnProf = [0.219, 0.406, 0.594, 0.781, 1]
    dnProf.forEach((share, i) => {
      expect(exAnteDn25(3 + i)).toBeCloseTo(-3.90 * share, 8)
    })
    expect(exAnteDn25(10)).toBeCloseTo(-3.90, 8) // plateau 2036
    // Effets de report sociaux DREES/DARES : comp.offset.age_legal = 0,20 par défaut (indépendant de comp.offset.prestations)
    expect(leverTheta(LEVER_BY_ID.age_legal, 1, P)).toBe(0.20)
    expect(leverTheta(LEVER_BY_ID.age_legal, -1, P)).toBe(0.20)
    expect(rUp.total[8].byInstrument.age_legal.exPost / rUp.total[8].byInstrument.age_legal.exAnte).toBeCloseTo(0.8, 10)
    expect(rDn.total[7].byInstrument.age_legal.exPost / rDn.total[7].byInstrument.age_legal.exAnte).toBeCloseTo(0.8, 10)
    const rZeroOff = projectScenario({ levers: { age_legal: 1 }, overrides: { ...o, 'comp.offset.age_legal': 0 } })
    expect(rZeroOff.total[8].byInstrument.age_legal.exPost / rZeroOff.total[8].byInstrument.age_legal.exAnte).toBeCloseTo(1, 10)
    // Une option ramp explicite remplace defaultRamp (y compris pour sizeByYear)
    const rCustom = projectScenario({ levers: { age_legal: 1 }, overrides: o, ramp: { start: 1, years: 1 } })
    expect(rCustom.blocks.securiteSociale[1].leversExAnte / rCustom.total[1].gdpBase * Y0).toBeCloseTo(4.95, 8)
    const rCustomMulti = projectScenario({ levers: { age_legal: 1 }, ramp: { start: 1, years: 4 } })
    expect(rCustomMulti.total[2].yS).toBeCloseTo(0.005 * (2 / 4) * (1 / 6), 10) // t=2: ramp=2/4, tau=1 -> 1/6
    // Demande E4 : nulle en 2026–2027 (gel LFSS 2026), puis négative pendant la montée en charge 2028–2034
    const rFull = projectScenario({ levers: { age_legal: 1 } })
    const refFull = projectScenario({})
    expect(rFull.total[0].yD).toBe(0)
    expect(rFull.total[1].yD).toBe(0)
    for (let t = 2; t <= 8; t++) expect(rFull.total[t].yD).toBeLessThan(0)
    // Recettes d'affichage : excluent age_legal.exPost (levier de dépense), ne varient qu'avec le PIB
    const revShare = P['base.recettes.apu'] / Y0
    for (const t of [2, 5, 8]) {
      expect(rFull.total[t].revenue - refFull.total[t].revenue).toBeCloseTo(revShare * (rFull.total[t].gdp - refFull.total[t].gdp), 8)
    }
  })
  it('effet d\'offre yS : +0,30 / +0,50 / +0,70 % PIB par année, L = 6 sans double comptage (dès 2028 hausse, 2029 baisse), sans double compte des cotisations', () => {
    const run = (x, ysCase, horizon = 'dixAns') => projectScenario({ levers: { age_legal: x }, ysCase, horizon })
    const c = run(1, 'central')
    const b = run(1, 'bas')
    const h = run(1, 'haut')
    // Hausse : nul avant 2028 (t = 0, 1) et à l'entrée en vigueur τ = 0 (t = 2), rampe linéaire L = 6 (t = 2..8)
    expect(yS(c).slice(0, 3)).toEqual([0, 0, 0])
    for (let tau = 1; tau <= 6; tau++) {
      expect(yS(c)[2 + tau]).toBeCloseTo((0.005 * tau) / 6, 10)
    }
    expect(yS(b)[8]).toBeCloseTo(0.0030, 10)
    expect(yS(c)[8]).toBeCloseTo(0.0050, 10)
    expect(yS(h)[8]).toBeCloseTo(0.0070, 10)
    expect(yS(c)[10]).toBeCloseTo(0.0050, 10) // plateau
    expect(c.supply.lignes.map((l) => l.id)).toEqual(['age_legal'])
    expect(c.supply.lignes[0].cas).toBe('central')
    // Décomposition exacte à chaque année pour les trois cas
    for (const r of [b, c, h]) {
      for (let t = 1; t < r.total.length; t++) {
        const d = r.decomposition[t]
        const s = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((a, o) => a + o.montant, 0) + d.interetsTaux + d.interetsStock
        expect(s).toBeCloseTo(d.total, 8)
      }
    }
    // Baisse (x = -1, 64 → 63 ans) : démarre en 2029 (t = 3), plein effet L = 6 en 2035 (t = 9)
    const ref = projectScenario({})
    const downC = run(-1, 'central')
    const downB = run(-1, 'bas')
    const downH = run(-1, 'haut')
    expect(yS(downC).slice(0, 4)).toEqual([0, 0, 0, 0]) // nul en 2026..2029 (τ = 0 en 2029)
    expect(yS(downC)[9]).toBeCloseTo(-0.0050, 10)
    expect(yS(downB)[9]).toBeCloseTo(-0.0070, 10) // « bas » = PIB le plus bas
    expect(yS(downH)[9]).toBeCloseTo(-0.0030, 10)
    expect(downC.total[9].balance).toBeLessThan(ref.total[9].balance)
    expect(c.total[8].balance).toBeGreaterThan(ref.total[8].balance)
    // Contrôle anti-double-compte (docs/review-age-legal.md) :
    // Hausse : 4,95 × (1 − 0,20) = 3,96 Md€ direct net + 0,436 × 0,50 % × 2 991 = 6,52 Md€ offre => +10,48 Md€ (+0,350 % PIB) au centre, +13,09 Md€ (+0,438 % PIB) au cas haut
    const totalApuUp25 = (c.total[8].byInstrument.age_legal.exPost + P['fisc.eps_offre'] * c.total[8].yS * c.total[8].gdpBase) / c.total[8].gdpBase * Y0
    expect(totalApuUp25).toBeCloseTo(4.95 * 0.8 + P['fisc.eps_offre'] * 0.005 * Y0, 6)
    expect(totalApuUp25 / Y0 * 100).toBeCloseTo(0.350, 2)
    const totalApuUpHigh25 = (h.total[8].byInstrument.age_legal.exPost + P['fisc.eps_offre'] * h.total[8].yS * h.total[8].gdpBase) / h.total[8].gdpBase * Y0
    expect(totalApuUpHigh25 / Y0 * 100).toBeCloseTo(0.438, 2)
    // Baisse : −3,90 × 0,80 − 0,436 × 0,50 % × 2 991 ≈ −9,64 Md€ (−0,322 % PIB) — asymétrie hausse > |baisse| (contrainte 172 trimestres)
    const totalApuDn25 = (downC.total[9].byInstrument.age_legal.exPost + P['fisc.eps_offre'] * downC.total[9].yS * downC.total[9].gdpBase) / downC.total[9].gdpBase * Y0
    expect(totalApuDn25).toBeCloseTo(-3.90 * 0.8 - P['fisc.eps_offre'] * 0.005 * Y0, 6)
    expect(totalApuUp25).toBeGreaterThan(Math.abs(totalApuDn25))
  })
})

describe('emplois implicites de l\'effet d\'offre de l\'âge légal (affichage seulement)', () => {
  const PC = resolveParams()
  it('paramètres : conversion DG Trésor (Tableau 4) et fourchette du COR (Tableau 2.10)', () => {
    const q = PARAM_BY_ID['offre.emplois_par_pt_pib.age_legal']
    expect(q.value).toBe(315000)
    expect(q.low).toBe(300000)
    expect(q.high).toBe(330000)
    expect(q.status).toBe('sourcé (calcul)')
    expect(q.source).toMatch(/Tableau 4/)
    expect(q.source).toMatch(/élasticité unitaire/)
    // bornes = ratios emplois / PIB de la DG Trésor à 20 et 10 ans
    expect(210000 / 0.7).toBeCloseTo(q.low, 6)
    expect(198000 / 0.6).toBeCloseTo(q.high, 6)
    expect(PARAM_BY_ID['cmp.cor.emplois.age_legal_10ans.bas'].value).toBe(160000)
    expect(PARAM_BY_ID['cmp.cor.emplois.age_legal_10ans.haut'].value).toBe(250000)
    expect(SUPPLY_BY_LEVER.age_legal.emplois).toBe('offre.emplois_par_pt_pib.age_legal')
  })
  it('σ(cas) × années × conversion : central, bas, haut pour +1 an', () => {
    expect(impliedJobs('age_legal', 1, PC, 'central')).toBeCloseTo(0.50 * 315000, 0) // 157 500
    expect(impliedJobs('age_legal', 1, PC, 'bas')).toBeCloseTo(0.30 * 315000, 0) // 94 500
    expect(impliedJobs('age_legal', 1, PC, 'haut')).toBeCloseTo(0.70 * 315000, 0) // 220 500
    expect(impliedJobs('age_legal', 2, PC)).toBeCloseTo(2 * 157500, 0)
  })
  it('0 pour x = 0, négatif pour x < 0 (même règle de cas que le moteur), null hors registre ou si non fini', () => {
    expect(impliedJobs('age_legal', 0, PC)).toBe(0)
    expect(impliedJobs('age_legal', -1, PC)).toBeCloseTo(-157500, 0)
    expect(impliedJobs('age_legal', -1, PC, 'bas')).toBeCloseTo(-220500, 0) // « bas » = PIB le plus bas
    expect(impliedJobs('age_legal', -1, PC, 'haut')).toBeCloseTo(-94500, 0)
    expect(impliedJobs('tva_normal', 1, PC)).toBeNull()
    expect(impliedJobs('age_legal', NaN, PC)).toBeNull()
  })
  it('suit les remplacements de paramètres', () => {
    const PO = resolveParams({ 'offre.emplois_par_pt_pib.age_legal': 300000, 'offre.sigma.age_legal': 0.6 })
    expect(impliedJobs('age_legal', 1, PO)).toBeCloseTo(180000, 0)
  })
  it('arrondi au multiple de 10 000 le plus proche, symétrique, sans −0', () => {
    expect(roundJobs(157500)).toBe(160000)
    expect(roundJobs(94500)).toBe(90000)
    expect(roundJobs(220500)).toBe(220000)
    expect(roundJobs(-157500)).toBe(-160000)
    expect(roundJobs(4000)).toBe(0)
    expect(Object.is(roundJobs(-4000), 0)).toBe(true)
    expect(roundJobs(Infinity)).toBeNull()
  })
})

describe('barème de l\'IR par tranche : données communes au θ (documenté) et à σ (docs/review-day0-parameters.md §9)', () => {
  const d = irTranches(P)
  it('données DGFiP (revenus 2024) et barème lus ; revenus estimés et quotients moyens dans leurs tranches', () => {
    expect([11, 30, 41, 45].map((t) => P[`offre.ir.tranche.${t}.foyers`])).toEqual([20930797, 6868031, 434112, 61476])
    expect([1, 2, 3, 4].map((n) => P[`offre.ir.bareme.seuil${n}`])).toEqual([11497, 29315, 83823, 180294])
    for (const t of [11, 30, 41, 45]) {
      expect(PARAM_BY_ID[`offre.ir.tranche.${t}.foyers`].status).toBe('sourcé')
      expect(PARAM_BY_ID[`offre.ir.tranche.${t}.parts`].status).toBe('estimé (analyse interne)')
    }
    expect(PARAM_BY_ID['offre.ir.tranche.0.revenu'].status).toBe('estimé (analyse interne)')
    expect(d.tranches.map((r) => Math.round(r.revenu * 10) / 10)).toEqual([476.0, 475.8, 74.0, 22.5])
    expect(d.total).toBeCloseTo(1144.3, 1)
    expect(d.assiettePoint).toBeCloseTo(519.2, 1)
    const seuils = [11497, 29315, 83823, 180294, Infinity]
    d.tranches.forEach((r, i) => {
      const q = (r.revenu * 1e3) / r.parts
      expect(q).toBeGreaterThan(seuils[i])
      expect(q).toBeLessThan(seuils[i + 1])
    })
    // taux marginal moyen pondéré par les revenus ≈ comp.tau0.ir (21 %, 18–23 %)
    const moyen = d.tranches.reduce((a, r) => a + (r.taux / 100) * r.revenu, 0) / d.total
    expect(moyen * 100).toBeGreaterThan(PARAM_BY_ID['comp.tau0.ir'].low)
    expect(moyen * 100).toBeLessThan(PARAM_BY_ID['comp.tau0.ir'].high)
  })
  it('coins marginaux complets : 19,95 / 37,66 / 47,91 / 54,64 % (CEHR 3 %) ; 55,64 % au cas haut', () => {
    expect([11, 30, 41, 45].map((t) => coinMarginal(P, t))).toEqual([11, 30, 41, 45].map((t) => expect.closeTo(0.097 + (t / 100) * 0.932 + (t === 45 ? 0.03 : 0), 10)))
    expect(coinMarginal(P, 45, 'high')).toBeCloseTo(0.5564, 4)
  })
  it('θ par tranche reproduit la dérivation documentée (facteur CSG déductible 0,932) : +1 pt 0,20 (0,07–0,36), proportionnel 0,35 (0,14–0,62) ; l\'évitement comp.theta.ir (0,10) et la part réelle (0,22) tiennent dans ce total', () => {
    expect(facteurCsgDeductible(P)).toBeCloseTo(0.932, 6)
    expect(thetaIrTranches(P, 'point')).toBeCloseTo(0.1987, 4)
    expect(thetaIrTranches(P, 'point', 'low')).toBeCloseTo(0.0690, 4)
    expect(thetaIrTranches(P, 'point', 'high')).toBeCloseTo(0.3646, 4)
    expect(thetaIrTranches(P, 'proportionnel')).toBeCloseTo(0.3465, 4)
    expect(thetaIrTranches(P, 'proportionnel', 'low')).toBeCloseTo(0.1400, 4)
    expect(thetaIrTranches(P, 'proportionnel', 'high')).toBeCloseTo(0.6183, 4)
    const total = P['comp.theta.ir'] + thetaReelIr(P, sigmaFiscalCase('ir', P))
    expect(total).toBeCloseTo(0.317, 3)
    expect(total).toBeLessThan(thetaIrTranches(P, 'proportionnel'))
    expect(LEVER_BY_ID.ir.aide).toContain('10 % du rendement (fourchette 3–20 %)')
    expect(LEVER_BY_ID.ir.aide).toContain('pas pour la seule tranche à 45 %')
    expect(LEVER_BY_ID.cotis_patronales.aide).toContain(`fourchette ${String(PARAM_BY_ID['rend.cotis'].low)}–${String(PARAM_BY_ID['rend.cotis'].high)} Md€`)
    expect(LEVER_BY_ID.is.aide).not.toMatch(/2,6–2,8/)
  })
  it('θ_réel de l\'IR cohérent avec θ et pondéré par offre.ir.part_actifs = 1 017 / 1 475 (DGFiP Stat n° 53)', () => {
    const l = LEVER_BY_ID.ir
    const sigma = sigmaFiscalCase('ir', P)
    const partActifs = P['offre.ir.part_actifs']
    expect(partActifs).toBeCloseTo(1017 / 1475, 10)
    const reelles = resolveParams(Object.fromEntries([11, 30, 41, 45].map((t) => [`offre.ir.tranche.${t}.eti`, elasticiteReelle(P, t) * partActifs])))
    expect(partReelle('ir', sigma, l.rendement(P, 1), P)).toBeCloseTo(thetaIrTranches(reelles, 'proportionnel'), 10)
    // la part réelle ne dépasse jamais la réponse totale
    expect(thetaReelIr(P, sigma)).toBeLessThan(thetaIrTranches(P, 'proportionnel'))
    // linéaire en e_L (via σ), nul si σ = 0 ou non fini, jamais négatif
    expect(thetaReelIr(P, sigma / 2)).toBeCloseTo(thetaReelIr(P, sigma) / 2, 10)
    expect(thetaReelIr(P, 0)).toBe(0)
    expect(thetaReelIr(P, Number.NaN)).toBe(0)
    expect(thetaReelIr(P, 0.1)).toBe(0)
    // ne dépend plus de la recette propre base.ir.2025
    expect(partReelle('ir', sigma, l.rendement(P, 1), resolveParams({ 'base.ir.2025': 1 }))).toBeCloseTo(partReelle('ir', sigma, l.rendement(P, 1), P), 12)
  })
  it('part réelle de l\'IR (avec offre.ir.part_actifs = 68,9 %, DGFiP Stat n° 53) : 0,217 au centre, 0,397 au bas, 0,086 au haut', () => {
    const l = LEVER_BY_ID.ir
    const reel = (c) => partReelle('ir', supplyForCase('ir', 1, P, undefined, c).sigma, l.rendement(P, 1), P)
    expect(reel('central')).toBeCloseTo(0.2166, 4)
    expect(reel('bas')).toBeCloseTo(0.3971, 4)
    expect(reel('haut')).toBeCloseTo(0.0856, 4)
  })
  it('sous_indexation_ciblee (D-P6) : +1,65 Md€ brut/pt, retour fiscal 38 % hautes pensions, bloc ASSO seul', () => {
    const l = LEVER_BY_ID.sous_indexation_ciblee
    expect([l.min, l.max, l.type, l.signe]).toEqual([-3, 0, 'depense', -1])
    expect(staticYield(l, -1, P)).toBeCloseTo(1.65, 6)
    expect(leverTheta(l, -1, P)).toBeCloseTo(0.38, 6)
    const r = projectScenario({ levers: { sous_indexation_ciblee: -1 }, overrides: { 'fisc.eps': 0, 'fisc.eps_offre': 0 } })
    const inst = r.total[1].byInstrument.sous_indexation_ciblee
    expect(inst.exPost / inst.exAnte).toBeCloseTo(1 - 0.38, 8)
    expect(r.blocks.centrales[1].leversExAnte).toBe(0)
    expect(r.blocks.locales[1].leversExAnte).toBe(0)
    expect(r.blocks.securiteSociale[1].leversExAnte).toBeGreaterThan(0)
  })
  it('évitement de l\'IR : 10 % à plein effet, dans tous les modes, pour toute taille et tout cas ; la baisse du travail s\'y ajoute puis passe dans le PIB', () => {
    for (const microCalibration of ['off', 'micro', 'micro_emigration']) {
      for (const [x, ysCase] of [[-30, 'bas'], [-10, 'central'], [-1, 'haut'], [1, 'bas'], [10, 'central'], [30, 'haut']]) {
        const r = projectScenario({ levers: { ir: x }, horizon: 'trenteAns', ysCase, microCalibration })
        const perte = r.total.slice(1).map((row) => 1 - row.byInstrument.ir.exPost / row.byInstrument.ir.exAnte)
        expect(perte.at(-1)).toBeCloseTo(0.10, 10)
        expect(perte[0]).toBeGreaterThan(0.10)
        perte.slice(1).forEach((v, k) => expect(v).toBeLessThanOrEqual(perte[k] + 1e-12))
      }
    }
  })
  it('évitement de l\'IR : réglable, et la part réelle n\'y entre pas quand l\'effet d\'offre est coupé (mode Day 1)', () => {
    const perte = (o) => { const v = projectScenario({ levers: { ir: 10 }, horizon: 'dixAns', microCalibration: 'off', ...o }).total.at(-1).byInstrument.ir; return 1 - v.exPost / v.exAnte }
    expect(perte({ overrides: { 'comp.theta.ir': 0.2 } })).toBeCloseTo(0.2, 10)
    expect(perte({ sigma: { ir: { sigma: 0, L: 5 } } })).toBeCloseTo(0.1, 10)
  })
  it('base du salaire brut invalide : σ = 0 pour tout le levier, jamais un σ explosif ou de mauvais signe', () => {
    for (const o of [{ 'comp.coin.part_nette': 0 }, { 'comp.coin.part_nette': 0.9 }, { 'offre.ir.abattement': 150 }, { 'offre.ir.abattement': -20 }]) {
      const Q = resolveParams(o)
      expect(baseSalaireBrut(Q), JSON.stringify(o)).toBeNull()
      expect(Math.abs(sigmaIr(Q))).toBe(0)
      expect(thetaReelIr(Q, -0.04)).toBe(0)
    }
  })
  it('σ explicite avec e_L = 0 : la part réelle reste retirée de θ (élasticité uniforme)', () => {
    const nul = thetaReelIr(resolveParams({ 'offre.e_L': 0 }), -0.04)
    const uniforme = thetaReelIr(resolveParams({ 'offre.e_L': 1e-6 }), -0.04)
    expect(nul).toBeGreaterThan(0.15)
    expect(nul).toBeCloseTo(uniforme, 6)
  })
  it('jamais de NaN : données incohérentes => irTranches null, σ et θ nuls', () => {
    const bad = resolveParams({ 'offre.ir.tranche.30.impot': -500 }) // revenu estimé négatif
    expect(irTranches(bad)).toBeNull()
    expect(sigmaFiscalCase('ir', bad)).toBe(-0)
    expect(thetaIrTranches(bad)).toBe(0)
  })
})

describe('dérivations internes documentées (src/engine/internal-derivations.js)', () => {
  it('ref.derive.b_autres correspond exactement à la médiane Eurostat D7 arrondie (0,03 pt/an à g_pot = 1,05 %)', () => {
    const b = deriveBAutres(P)
    expect(b.windows.length).toBe(5)
    expect(b.rawMedian).toBeCloseTo(b.window2007Implied, 10)
    expect(b.rawMedian).toBeCloseTo(0.0334, 3)
    expect(b.rounded).toBe(0.03)
    expect(PARAM_BY_ID['ref.derive.b_autres'].value).toBe(b.rounded)
    // Sensibilité à macro.g.potentielle : une croissance potentielle plus haute abaisse la dérive implicite
    const hiG = deriveBAutres(resolveParams({ 'macro.g.potentielle': 1.2 }))
    expect(hiG.rawMedian).toBeLessThan(b.rawMedian)
  })
  it('dem.m.prestations correspond exactement à l\'équivalent cumulé 4 ans FR-BDF dans E4 (0,45)', () => {
    const m = deriveMPrestations(P)
    expect(m.cum4).toBeCloseTo(1.15, 10)
    expect(m.e4Factor4).toBeCloseTo(2.533, 6)
    expect(m.frBdfEq4).toBeCloseTo(1.15 / 2.533, 10)
    expect(m.rounded).toBe(0.45)
    expect(PARAM_BY_ID['dem.m.prestations'].value).toBe(m.rounded)
    // Borne basse cohérente avec l'équivalent 2 ans (0,206)
    expect(m.frBdfEq2).toBeCloseTo(0.2059, 3)
    // Recoupements Mésange encadrant 0,45
    expect(m.mesangeIrCsgY1).toBe(0.41)
    expect(m.mesangeResidualUnit).toBeCloseTo(0.4678, 3)
    expect(m.mesangeResidualEngine).toBeCloseTo(0.6222, 3)
  })
  it('lvt.capi.part documente la non-héritabilité depuis LVTShift yields.json et conserve 0,80 [0,60 ; 1,00]', () => {
    const q = PARAM_BY_ID['lvt.capi.part']
    expect([q.low, q.value, q.high]).toEqual([0.60, 0.80, 1.00])
    expect(q.status).toBe('sourcé (fourchette), centre choisi')
    expect(q.source).toMatch(/yields\.json n'exporte aucun paramètre de capitalisation/)
    expect(q.source).toMatch(/dynamic-effects\.md §5\.4/)
  })
  it('jamais de NaN ni de sortie aberrante sur entrées invalides (g_pot non fini, λ hors [0 ; 1])', () => {
    expect(deriveBAutres({ 'macro.g.potentielle': Number.NaN })).toBeNull()
    expect(deriveBAutres({ 'macro.g.potentielle': Infinity })).toBeNull()
    expect(deriveMPrestations({ ...P, 'dem.lambda': Number.NaN })).toBeNull()
    expect(deriveMPrestations({ ...P, 'dem.lambda': -0.5 })).toBeNull()
    expect(deriveMPrestations({ ...P, 'dem.lambda': 1.2 })).toBeNull()
    expect(deriveMPrestations({ ...P, 'dem.m.remunerations': Number.NaN })).toBeNull()
    expect(deriveMPrestations({ ...P, 'dem.lambda': 0 }).frBdfEq4).toBeCloseTo(1.15, 10)
  })
})

describe('durcissement sécurité et robustesse (Gemini 4 Neon)', () => {
  it('resolveParams rejette les clés du prototype et les séries mal formées', () => {
    expect(() => resolveParams({ toString: 1 })).toThrow(/identifiant inconnu/)
    expect(() => resolveParams({ constructor: 1 })).toThrow(/identifiant inconnu/)
    expect(() => resolveParams(JSON.parse('{"__proto__": 1}'))).toThrow(/identifiant inconnu/)
    for (const bad of [null, [], {}, { 2025: NaN }, { foo: 13.7 }, { '': 13.7 }, { 2025: '13.7' }]) {
      expect(() => resolveParams({ 'ref.derive.a_retraites': bad })).toThrow(/valeur invalide/)
    }
  })
  it('divisions par zéro et dénominateurs non positifs neutralisés sans NaN ni Infinity', () => {
    expect(octoberCurvePct({ ...P, 'dette.part_btf': 0, 'dette.part_moyen': 0, 'dette.part_long': 0 })).toBe(0)
    expect(thetaAtRate(0.2, 0, 0.25, 'elasticite')).toBe(0)
    expect(thetaAtRate(0.2, 0, 0.25, 'is')).toBe(0)
    expect(() => projectScenario({ overrides: { 'base.pib.2025': 0 } })).toThrow(/base\.pib\.2025/)
    expect(() => projectScenario({ overrides: { 'base.pib.2025': -10 } })).toThrow(/base\.pib\.2025/)
    const rNegM = projectScenario({ overrides: { 'dette.M': -2 } })
    const rYS = projectScenario({ yS: Array(11).fill(-1.5) })
    const rCrash = projectScenario({ overrides: { 'macro.g.2026': -150, 'macro.pi.2026': 0 } })
    for (const r of [rNegM, rYS, rCrash]) {
      for (const row of r.total) {
        for (const k of ['gdp', 'gdpBase', 'balance', 'balanceRatio', 'debt', 'debtRatio', 'avgRate', 'interest']) {
          expect(Number.isFinite(row[k]), `${row.year}.${k}=${row[k]}`).toBe(true)
        }
        expect(row.gdp).toBeGreaterThan(0)
        expect(row.avgRate).toBeGreaterThanOrEqual(0)
      }
    }
  })
  it('modules : rejette les bornes inversées/non finies et les sorties nulles ou non objets', () => {
    const badBornes = { ...TEST_MODULE, leviers: [{ ...TEST_MODULE.leviers[0], bornes: [2, 1] }] }
    expect(validateModuleDefinition(badBornes).length).toBeGreaterThan(0)
    const nanBornes = { ...TEST_MODULE, leviers: [{ ...TEST_MODULE.leviers[0], bornes: [NaN, 1] }] }
    expect(validateModuleDefinition(nanBornes).length).toBeGreaterThan(0)
    const ctx = { startYear: 2026, endYear: 2036, nYears: 10, years: Array.from({ length: 11 }, (_, t) => 2026 + t), gdpBase2025: Y0, params: P }
    expect(() => runModule({ ...TEST_MODULE, calculer: () => null }, {}, ctx)).toThrow(/objet de sortie attendu/)
    expect(() => runModule({ ...TEST_MODULE, calculer: () => ({ annees: Array(11).fill(null) }) }, {}, ctx)).toThrow(/objet attendu/)
    expect(() => runModule({ ...TEST_MODULE, calculer: (v, c) => { const o = TEST_MODULE.calculer(v, c); o.annees[0].yS = null; return o } }, {}, ctx)).toThrow(/yS doit être un objet/)
    expect(() => runModule({ ...TEST_MODULE, calculer: (v, c) => ({ ...TEST_MODULE.calculer(v, c), flux: 'oops' }) }, {}, ctx)).toThrow(/flux doit être un tableau/)
  })
})

describe('Phase 3 (opt-in) : multiplicateurs de récession et inflation endogène', () => {
  it('par défaut (normal, endogenousInflation = false), le moteur reste strictement identique aux options omises', () => {
    const a = projectScenario({ levers: { tva_normal: 2, dep_defense: -10 }, horizon: 'trenteAns' })
    const b = projectScenario({ levers: { tva_normal: 2, dep_defense: -10 }, horizon: 'trenteAns', demandRegime: 'normal', endogenousInflation: false })
    expect(b.total).toEqual(a.total)
    expect(b.blocks).toEqual(a.blocks)
    expect(() => projectScenario({ demandRegime: 'inconnu' })).toThrow(/demandRegime/)
  })
  it('régimes récession / ELB / endogène : amplifient les dépenses plus que les impôts et respectent les plafonds', () => {
    expect(effectiveMultiplier('achats_invest', 0.9, 'recession', 1, P)).toBeCloseTo(0.9 * 1.35, 6)
    expect(effectiveMultiplier('achats_invest', 0.9, 'elb', 1, P)).toBeCloseTo(0.9 * 1.35 + 0.25, 6)
    expect(effectiveMultiplier('achats_invest', 5.0, 'elb', 1, P)).toBe(1.60)
    expect(effectiveMultiplier('is', 0.2, 'recession', 1, P)).toBeCloseTo(0.2, 6)
    expect(effectiveMultiplier('tva', 0.4, 'recession', 1, P)).toBeCloseTo(0.4 * 1.05, 6)

    const norm = projectScenario({ levers: { dep_affaires_eco: -10 }, demandRegime: 'normal' })
    const rec = projectScenario({ levers: { dep_affaires_eco: -10 }, demandRegime: 'recession' })
    const elb = projectScenario({ levers: { dep_affaires_eco: -10 }, demandRegime: 'elb' })
    expect(rec.total[1].yD).toBeLessThan(norm.total[1].yD)
    expect(elb.total[1].yD).toBeLessThan(rec.total[1].yD)
    // En régime endogène, un fort choc d'austérité élève u_{t-1} et active la transition logistique F_t > 0
    const endo = projectScenario({ levers: { dep_affaires_eco: -30, dep_enseignement: -30, dep_defense: -30 }, demandRegime: 'endogene' })
    const ref = projectScenario({ demandRegime: 'endogene' })
    expect(endo.total[2].slackProb).toBeGreaterThan(ref.total[2].slackProb + 0.3)
    expect(ref.total[0].slackProb).toBeCloseTo(1 / (1 + Math.exp(3)), 10) // écart nul en 2025
    expect(ref.total[2].slackProb).toBeCloseTo(1 / (1 + Math.exp(-2 * (ref.total[1].uGap - 1.5))), 10)
  })
  it('inflation endogène : hausse de TVA provoque une poussée IPC (~80 % pass-through), une hausse OATi et un décalage pensions t−1 ; identités de blocs et décomposition exactes', () => {
    const base = projectScenario({ levers: { tva_tous_taux: 3 }, endogenousInflation: false })
    const infl = projectScenario({ levers: { tva_tous_taux: 3 }, endogenousInflation: true })
    // En t = 1 (2027), +3 pts de TVA tous taux (~34,2 Md€ ≈ 1,14 % PIB ≈ 2,21 % conso) -> Δπ IPC > Δπ PIB > 0
    expect(infl.total[1].deltaPiCpi).toBeGreaterThan(0.01)
    expect(infl.total[1].deltaPiCpi).toBeGreaterThan(infl.total[1].deltaPiDefl)
    expect(infl.total[1].deltaPiDefl).toBeGreaterThan(0)
    // OATi accroît les intérêts en t = 1
    expect(infl.total[1].oatiAdj).toBeGreaterThan(0)
    expect(infl.total[1].interest).toBeGreaterThan(base.total[1].interest)
    // Année 1 : gain temporaire sur pensions (déflateur monte avant l'indexation) ; année 2 : rattrapage négatif (CSS L. 161-25)
    expect(infl.total[1].inflFiscal).toBeGreaterThan(0)
    expect(infl.total[2].inflFiscal).toBeLessThan(0)
    // Clamp ±3 pts respecté même sous chocs extrêmes ; identité blocs et décomposition exactes à 1e-6
    for (const regime of DEMAND_REGIMES) {
      const r = projectScenario({ levers: { tva_tous_taux: 5, dep_affaires_eco: -30, dep_defense: -30 }, horizon: 'trenteAns', demandRegime: regime, endogenousInflation: true })
      for (let t = 0; t < r.total.length; t++) {
        const row = r.total[t]
        expect(Math.abs(row.deltaPiCpi)).toBeLessThanOrEqual(P['infl.clamp_max'] / 100 + 1e-12)
        expect(Math.abs(row.deltaPiDefl)).toBeLessThanOrEqual(P['infl.clamp_max'] / 100 + 1e-12)
        const sumBal = BLOCKS.reduce((s, b) => s + r.blocks[b][t].balance, 0)
        expect(Math.abs(sumBal - row.balance)).toBeLessThan(1e-6)
        for (const b of BLOCKS) {
          const br = r.blocks[b][t]
          expect(br.referencePrimary + br.leversExAnte + br.behavioural + br.stabilisers + br.inflation).toBeCloseTo(br.primaryBalance, 6)
        }
        if (t > 0) {
          const d = r.decomposition[t]
          const s = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((a, o) => a + o.montant, 0) + d.inflation + d.interetsTaux + d.interetsStock
          expect(s).toBeCloseTo(d.total, 6)
        }
      }
    }
  })
  it('M-01..M-05 (durcissement QA) : coin cumulé IPC/déflateur persistant sur TVA, modules sensibles au régime E4, DECOMPOSITION_LABELS.inflation et garde INT=0', () => {
    // M-01 : hausse de +2 pts TVA normale -> l'écart de niveau de prix IPC/déflateur reste négatif sur les années 2 à 10 (ne disparaît pas en t = 3)
    const tvaInfl = projectScenario({ levers: { tva_normal: 2 }, horizon: 'dixAns', endogenousInflation: true })
    expect(tvaInfl.total[1].inflFiscal).toBeGreaterThan(0)
    for (let t = 2; t <= 10; t++) expect(tvaInfl.total[t].inflFiscal).toBeLessThan(-0.5)
    // M-03 : NDC_MODULE (categorie: 'prestations') suit demandRegime, contrairement à LVT_MODULE (m: 0 explicite)
    const ndcNorm = projectScenario({ modules: [{ module: NDC_MODULE, levers: { actif: 1 } }], horizon: 'dixAns', demandRegime: 'normal' })
    const ndcRec = projectScenario({ modules: [{ module: NDC_MODULE, levers: { actif: 1 } }], horizon: 'dixAns', demandRegime: 'recession' })
    expect(Math.abs(ndcRec.total[5].yD)).toBeGreaterThan(Math.abs(ndcNorm.total[5].yD) * 1.1)
    const lvtRec = projectScenario({ modules: [{ module: LVT_MODULE, levers: { scenario: 2 } }], horizon: 'dixAns', demandRegime: 'recession' })
    expect(lvtRec.total[5].yD).toBe(0)
    // M-05 : DECOMPOSITION_LABELS contient inflation ; INT=0 neutralise interetsStock
    expect(DECOMPOSITION_LABELS.inflation).toBeTruthy()
    const zeroInt = projectScenario({ overrides: { 'dette.i_moy_2025': 0, 'dette.taux_base': 0, 'dette.beta': 0 } })
    expect(zeroInt.total[2].interest).toBe(0)
    expect(zeroInt.decomposition[2].interetsStock).toBe(0)
  })
})

describe('montée en charge pluriannuelle (phasingYears : 1, 3, 5 ans)', () => {
  it('phasingYears = 1 par défaut est bit-identique à l\'option omise ; rejette les valeurs invalides', () => {
    expect(PHASING_YEARS).toEqual([1, 3, 5])
    expect(DEFAULT_PHASING_YEARS).toBe(1)
    const a = projectScenario({ levers: { tva_normal: 3, dep_affaires_eco: -15, age_legal: 1 }, horizon: 'trenteAns' })
    const b = projectScenario({ levers: { tva_normal: 3, dep_affaires_eco: -15, age_legal: 1 }, horizon: 'trenteAns', phasingYears: 1 })
    expect(b).toEqual(a)
    for (const bad of [0, -1, 1.5, NaN, Infinity, '3', 31]) {
      expect(() => projectScenario({ phasingYears: bad })).toThrow(/phasingYears/)
    }
  })

  it('étale linéairement les leviers ordinaires sur 3 et 5 ans, lisse le choc de demande E4 et préserve strictement age_legal (LFSS 2026)', () => {
    const o = { 'fisc.eps': 0, 'fisc.eps_offre': 0 }
    const r3 = projectScenario({ levers: { dep_defense: -15, age_legal: 1 }, overrides: o, phasingYears: 3 })
    const r1 = projectScenario({ levers: { dep_defense: -15, age_legal: 1 }, overrides: o, phasingYears: 1 })
    // dep_defense (centrales seul) monte à 1/3, 2/3, 3/3 en 2027..2029
    const defExAnte = (r, t) => r.blocks.centrales[t].leversExAnte / r.total[t].gdpBase * Y0
    const fullDef = staticYield(LEVER_BY_ID.dep_defense, -15, P)
    expect(defExAnte(r3, 0)).toBe(0)
    expect(defExAnte(r3, 1)).toBeCloseTo(fullDef / 3, 8)
    expect(defExAnte(r3, 2)).toBeCloseTo((2 * fullDef) / 3, 8)
    expect(defExAnte(r3, 3)).toBeCloseTo(fullDef, 8)
    expect(defExAnte(r3, 8)).toBeCloseTo(fullDef, 8)
    // age_legal (securiteSociale seul) conserve intégralement son calendrier légal LFSS 2026 et son yS sans double rampe
    for (let t = 0; t <= 10; t++) {
      expect(r3.blocks.securiteSociale[t].leversExAnte).toBeCloseTo(r1.blocks.securiteSociale[t].leversExAnte, 12)
      expect(r3.total[t].yS).toBeCloseTo(r1.total[t].yS, 12)
    }
    expect(effectiveRampFor(LEVER_BY_ID.age_legal, 1, 5)).toEqual(LEVER_BY_ID.age_legal.defaultRamp)
    expect(effectiveRampFor(LEVER_BY_ID.age_legal, -1, 5)).toEqual(LEVER_BY_ID.age_legal.defaultRampDown)
    expect(effectiveRampFor(LEVER_BY_ID.tva_normal, 2, 5)).toEqual({ start: 1, years: 5 })
    expect(effectiveRampFor(LEVER_BY_ID.tva_normal, 2, 1)).toBeNull()

    // Lissage du pic de demande E4 : sur 3 ans et 5 ans, le creux d'activité maximal |yD| est nettement réduit
    const shock1 = projectScenario({ levers: { dep_affaires_eco: -20 }, phasingYears: 1 })
    const shock3 = projectScenario({ levers: { dep_affaires_eco: -20 }, phasingYears: 3 })
    const shock5 = projectScenario({ levers: { dep_affaires_eco: -20 }, phasingYears: 5 })
    const peakAbsYd = (r) => Math.max(...r.total.map((row) => Math.abs(row.yD)))
    expect(Math.abs(shock3.total[1].yD)).toBeCloseTo(Math.abs(shock1.total[1].yD) / 3, 10)
    expect(Math.abs(shock5.total[1].yD)).toBeCloseTo(Math.abs(shock1.total[1].yD) / 5, 10)
    expect(peakAbsYd(shock3)).toBeCloseTo(peakAbsYd(shock1) * (1 + 0.7 + 0.49) / 3, 6)
    expect(peakAbsYd(shock5)).toBeLessThan(peakAbsYd(shock1) * 0.57)
  })

  it('évalue θ au taux effectif de l\'année pendant la rampe et conserve les identités de blocs et de décomposition', () => {
    // IS n'a pas de θ_réel dominant θ : θ(IS +10 pts) > θ(IS +2 pts en année 1 d'une rampe 5 ans)
    const is5 = projectScenario({ levers: { is: 10 }, phasingYears: 5, overrides: { 'offre.sigma.is': 0 } })
    const thY1 = 1 - is5.total[1].byInstrument.is.exPost / is5.total[1].byInstrument.is.exAnte
    const thY5 = 1 - is5.total[5].byInstrument.is.exPost / is5.total[5].byInstrument.is.exAnte
    expect(thY1).toBeCloseTo(leverTheta(LEVER_BY_ID.is, 2, P), 10)
    expect(thY5).toBeCloseTo(leverTheta(LEVER_BY_ID.is, 10, P), 10)
    expect(thY1).toBeLessThan(thY5)

    for (const k of [3, 5]) {
      const r = projectScenario({
        levers: { tva_normal: 3, ir: 15, is: 5, dep_enseignement: -15, age_legal: 1 },
        horizon: 'trenteAns',
        phasingYears: k,
        demandRegime: 'recession',
        endogenousInflation: true,
      })
      for (let t = 0; t < r.total.length; t++) {
        const sumBal = BLOCKS.reduce((s, b) => s + r.blocks[b][t].balance, 0)
        expect(sumBal).toBeCloseTo(r.total[t].balance, 8)
        if (t > 0) {
          const d = r.decomposition[t]
          const s = d.refGrowth + d.refDrift + d.leviers + d.comportement + d.stabilisateurs + d.offre.reduce((a, o) => a + o.montant, 0) + d.inflation + d.interetsTaux + d.interetsStock
          expect(s).toBeCloseTo(d.total, 6)
        }
      }
    }
  })

  it('options.yDExog : bit-identique quand omis et déclenche stabilisateurs + Okun lorsqu\'il est fourni', () => {
    const base = projectScenario({ levers: { tva_normal: 2 }, horizon: 'dixAns' })
    const undefYD = projectScenario({ levers: { tva_normal: 2 }, horizon: 'dixAns', yDExog: undefined })
    expect(undefYD.total).toEqual(base.total)

    const choc = projectScenario({ levers: {}, horizon: 'dixAns', yDExog: [0, -0.015, -0.0105] })
    const ref0 = projectScenario({ levers: {}, horizon: 'dixAns' })
    expect(choc.total[1].yD).toBeCloseTo(-0.015, 10)
    expect(choc.total[1].unemployment).toBeGreaterThan(ref0.total[1].unemployment)
    expect(choc.total[1].balance).toBeLessThan(ref0.total[1].balance)
  })

  it('garde prototype sur HORIZONS, immutabilité de COR et validation d\'année dans interpolateSeries', () => {
    expect(() => projectScenario({ horizon: 'constructor' })).toThrow(/horizon inconnu/)
    const pMut = resolveParams()
    pMut['ref.derive.a_retraites'][2025] = 99
    expect(PARAM_BY_ID['ref.derive.a_retraites'].value[2025]).toBe(14.12)
    expect(() => interpolateSeries(PARAM_BY_ID['ref.derive.a_retraites'].value, Number.NaN)).toThrow(/invalide/)
  })
})



