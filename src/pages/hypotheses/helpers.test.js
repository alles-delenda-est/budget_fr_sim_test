import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { PARAMS, PARAM_BY_ID, resolveParams } from '../../engine/params.js'
import { projectScenario, RATE_MAX, SPREAD_MAX } from '../../engine/project.js'
import { sigmaFiscalCase } from '../../engine/supply.js'
import { LEVERS } from '../../engine/levers.js'
import { MICROSIM_SNAPSHOT } from '../../engine/microsim-snapshot.js'
import { isFlagged, fmt } from '../budget/helpers.js'
import {
  buildApu2025Accounts,
  buildCofogRows,
  buildEquations,
  buildLeverCatalog,
  lvtSupplyInfo,
  formatParamValue,
  groupParams,
  paramStatusCounts,
  buildReviewerQuestions,
  buildInternalDerivations,
  buildPlainAssumptionsGuide,
  irPrimaryGap30,
  irBreakEvenEL, irPrimaryGap10,
  macroGrowthSourceLabel,
} from './helpers.js'

const P = resolveParams()

describe('Hypothèses : comptes 2025, COFOG et équations', () => {
  it('reconstitue les 3 blocs APU 2025 et les transferts inter-blocs de 105,7 Md€', () => {
    const apu = buildApu2025Accounts(P)
    expect(apu.rows.map((r) => r.id)).toEqual(['centrales', 'locales', 'secu', 'apu'])
    expect(apu.interBlockTransfers).toBeCloseTo(105.7, 1) // 1 819,8 − 1 714,1 (APU consolidé, Insee août 2026)
    apu.rows.forEach((r) => {
      expect(Number.isFinite(r.depenses)).toBe(true)
      expect(Number.isFinite(r.recettes)).toBe(true)
      expect(Number.isFinite(r.solde)).toBe(true)
      expect(Number.isFinite(r.soldeRatio)).toBe(true)
    })
  })

  it('liste les 10 fonctions COFOG 2025 triées par montant décroissant', () => {
    const cofog = buildCofogRows(P)
    expect(cofog.length).toBe(10)
    expect(cofog[0].id).toBe('base.cofog.protection_sociale')
    for (let i = 1; i < cofog.length; i++) {
      expect(cofog[i - 1].value).toBeGreaterThanOrEqual(cofog[i].value)
    }
  })

  it('couvre exactement E1 à E12 (valeurs dérivées de P) et les 4 questions aux relecteurs', () => {
    const eqs = buildEquations(P)
    expect(eqs.map((e) => e.id)).toEqual([
      'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10', 'E11', 'E12',
    ])
    eqs.forEach((e) => expect(e.detail).not.toMatch(/NaN|undefined/))
    const alt = buildEquations(resolveParams({ 'dette.beta': 5, 'dem.lambda': 0.8 }))
    expect(alt.find((e) => e.id === 'E9').detail).toContain('β = 5 pb/pt')
    expect(alt.find((e) => e.id === 'E4').detail).toContain('λ = 0,8')
    const qs = buildReviewerQuestions()
    expect(qs.length).toBe(4)
    qs.forEach((q) => expect(`${q.titre} ${q.resume}`).not.toMatch(/NaN|undefined/))
    expect(qs[3].resume).toContain('≈ 0,23') // ETI uniforme équivalente à θ_IR (0,35 / 1,496)
    expect(qs[3].resume).toContain('θ_réel ≈ 0,22') // pondéré par offre.ir.part_actifs = 68,9 % (DGFiP Stat n° 53)
    expect(qs[3].resume).toContain('reste en deçà') // e_L = 0,25 : θ_réel (0,22) < θ_IR (0,35), décision du 3 déc. 2026
    expect(eqs.find((e) => e.id === 'E9').formule).toContain(`+${fmt(SPREAD_MAX * 10000, 0)} pb`)
    expect(eqs.find((e) => e.id === 'E9').formule).toContain(`${fmt(RATE_MAX * 100, 0)} %)`)
    expect(eqs.find((e) => e.id === 'E1').detail).toContain(macroGrowthSourceLabel())
  })
})

describe('Hypothèses : questions aux relecteurs construites depuis PARAMS et le moteur', () => {
  const [q1, q2, q3, q4] = buildReviewerQuestions()
  const q = (id) => PARAM_BY_ID[id]
  const pctTxt = (v) => `${fmt(v * 100, 1)} %`
  const irMs = MICROSIM_SNAPSHOT.behavioral_summary.ir
  const csgMs = MICROSIM_SNAPSHOT.behavioral_summary.csg

  it('question 1 : e_L, taux marginal de l\'IR, σ calculé, ε_offre, seuil de rentabilité et résolution Day 2b', () => {
    const eL = q('offre.e_L')
    const tau = q('comp.tau0.ir')
    expect(q1.resume).toContain(`e_L = ${fmt(eL.value, 2)}`)
    expect(q1.resume).toContain(`${fmt(tau.value, 0)} % (fourchette ${fmt(tau.low, 0)}–${fmt(tau.high, 0)} %)`)
    expect(q1.resume).toContain('tranche par tranche')
    expect(q1.resume).toContain('taux marginal moyen implicite 20,6 %')
    const sigma = sigmaFiscalCase('ir', P, 'value')
    expect(q1.resume).toContain(`σ = ${fmt(sigma, 3).replace('-', '−')} % du PIB`)
    expect(q1.resume).toContain(`ε_offre = ${pctTxt(q('fisc.eps_offre').value)}`)
    expect(q1.resume).toContain('au bas de leur fourchette, la hausse reste rentable ; au haut, elle coûte')
    const be = irBreakEvenEL()
    expect(Math.abs(irPrimaryGap30(be))).toBeLessThan(1e-3)
    expect(q1.resume).toContain(`élasticité réelle uniforme ≈ ${fmt(be, 2)}`)
    // θ_réel de l'IR pondéré par offre.ir.part_actifs = 68,9 % (DGFiP Stat n° 53) : seuil de rentabilité ≈ 0,33 depuis le 23 déc. 2026
    // (emplois liés au coût du travail et σ sur salaire net ; 0,364 avant), au-dessus du centre e_L = 0,25
    expect(be).toBeGreaterThan(q('offre.e_L').value)
    expect(be).toBeCloseTo(0.33, 2) // 0,27 avant la révision de σ (salaire net)
    expect(irPrimaryGap30('value')).toBeGreaterThan(0)
    expect(irPrimaryGap30('low')).toBeGreaterThan(0)
    expect(irPrimaryGap30('high')).toBeLessThan(0)
    expect(q1.resume).toContain('reste inférieur à')
    expect(q1.resume).toContain(`θ_réel = ${fmt(irMs.theta_real_micro.central, 2)}`)
    expect(q1.resume).toContain(`θ_ETI = ${fmt(irMs.theta_eti_micro.central, 2)}`)
    expect(q1.resume).toContain(`θ_total = ${fmt(irMs.theta_total_with_emigration.central, 2)}`)
    // 23 déc. 2026, σ révisé : à dix ans, +10 % d'IR améliore un peu le solde primaire au cas central (mode par défaut)
    expect(irPrimaryGap10().gap).toBeCloseTo(0.98, 1)
    expect(q1.resume).toContain(`améliore le solde primaire de ${fmt(irPrimaryGap10().gap, 2)} Md€ en 2036`)
    expect(q1.resume).toContain('son signe change dans la fourchette')
    expect(q1.statut).toContain('incertain')
  })

  it('question 2 : ε_offre (central, bas et haut), ε lus dans PARAMS et recommandations de littérature', () => {
    const e = q('fisc.eps_offre')
    expect(q2.titre).toContain(`ε_offre = ${pctTxt(e.value)}`)
    expect(q2.resume).toContain(`fourchette ${pctTxt(e.low)}–${pctTxt(e.high)}`)
    expect(q2.resume).toContain(`ε = ${fmt(q('fisc.eps').value, 1)}`)
    expect(q2.resume).toContain('Mourre')
    expect(q2.resume).toContain('Girouard')
    expect(q2.statut).toContain('Fourchette révisée')
  })

  it('question 3 : β, dette à 30 ans recalculée par le moteur, plafonnement SPREAD_MAX et alerte > 180 %', () => {
    const b = q('dette.beta')
    expect(q3.titre).toContain(`β = ${fmt(b.value, 0)} pb/pt (fourchette ${fmt(b.low, 0)}–${fmt(b.high, 0)})`)
    for (const beta of [b.low, b.value, b.high, 0]) {
      const r = projectScenario({ horizon: 'trenteAns', overrides: { 'dette.beta': beta } })
      const d = r.total[r.total.length - 1].debtRatio * 100
      expect(q3.resume).toContain(`${fmt(d, 0)} % à β = ${fmt(beta, 0)}`)
    }
    expect(q3.resume).toContain(`+${fmt(SPREAD_MAX * 10000, 0)} pb`)
    expect(q3.resume).toContain('180 %')
    expect(q3.statut).toContain('Prime plafonnée')
    expect(q3.statut).toContain(b.status)
  })

  it('question 4 : cohérence e_L ≤ ETI et invariant θ_réel ≤ θ_ETI ≤ θ_total en mode Day 2b (IR et CSG)', () => {
    expect(q4.resume).toContain(
      `IR (+${fmt(irMs.reference_param, 0)} %) : ${fmt(irMs.theta_real_micro.central, 3)} ≤ ${fmt(irMs.theta_eti_micro.central, 3)} ≤ ${fmt(irMs.theta_total_with_emigration.central, 3)}`,
    )
    expect(q4.resume).toContain(
      `CSG (+${fmt(csgMs.reference_param, 0)} pt) : ${fmt(csgMs.theta_real_micro.central, 3)} ≤ ${fmt(csgMs.theta_eti_micro.central, 3)} ≤ ${fmt(csgMs.theta_total_with_emigration.central, 3)}`,
    )
    expect(q4.statut).toContain('Day 2b')
    expect(q4.statut).toContain('actif par défaut')
    expect(q4.statut).toContain('policyengine-fr')
  })

  it('aucun NaN ni « undefined » dans les textes', () => {
    for (const x of [q1, q2, q3, q4]) expect(`${x.titre} ${x.resume} ${x.statut}`).not.toMatch(/NaN|undefined|= —|— %/)
  })
})

describe('Hypothèses : catalogue des leviers et σ', () => {
  it('couvre 100 % des leviers actifs et distingue σ calculé et σ décidé', () => {
    const catalog = buildLeverCatalog(P)
    expect(catalog.length).toBe(LEVERS.length)
    const byId = Object.fromEntries(catalog.map((c) => [c.id, c]))
    expect(byId.tva_normal.supply.mode).toBe('calculé')
    expect(byId.ir.supply.mode).toBe('calculé')
    expect(byId.ir.supply.statut).toBe('estimé (analyse interne)')
    expect(byId.is.supply.mode).toBe('décidé')
    expect(byId.is.supply.central).toBe(-0.10)
    // « bas » désigne le petit effet pour toutes les mesures, impôts compris
    for (const { supply: s } of catalog.filter((c) => c.supply)) expect(Math.abs(s.low)).toBeLessThanOrEqual(Math.abs(s.high))
    expect(byId.age_legal.supply.mode).toBe('décidé')
    expect(byId.age_legal.supply.central).toBeCloseTo(0.50, 6)
    expect(byId.age_legal.unitYield).toBeCloseTo(4.95, 6)
    expect(byId.age_legal.unitYieldDown).toBeCloseTo(-3.90, 6)
    expect(byId.age_legal.rampText).toContain('2028')
    expect(byId.age_legal.rampText).toContain('2029')
    expect(byId.travail_assurance_chomage.supply.mode).toBe('calculé')
    expect(byId.dep_enseignement.supply.mode).toBe('décidé')
    expect(byId.dep_defense.supply).toBeNull()

    const lvt = lvtSupplyInfo(P)
    expect(lvt.central).toBeCloseTo(0.20, 6)
  })
})

describe('Hypothèses : regroupement complet et filtrage des paramètres (PARAMS)', () => {
  it('assigne 100 % de PARAMS à exactement un groupe sans omission ni doublon', () => {
    const groups = groupParams(PARAMS)
    const ids = groups.flatMap((g) => g.items.map((q) => q.id))
    expect(ids.length).toBe(PARAMS.length)
    expect(new Set(ids).size).toBe(PARAMS.length)
    expect(groups.some((g) => g.id === 'autres')).toBe(false)
  })

  it('filtre correctement les statuts à vérifier (FLAGGED_STATUSES)', () => {
    const counts = paramStatusCounts(PARAMS)
    expect(counts.total).toBe(PARAMS.length)
    expect(counts.flagged).toBeGreaterThan(0)
    expect(counts.sourced + counts.flagged).toBe(counts.total)

    const flaggedGroups = groupParams(PARAMS, { flaggedOnly: true })
    const flaggedItems = flaggedGroups.flatMap((g) => g.items)
    expect(flaggedItems.length).toBe(counts.flagged)
    flaggedItems.forEach((q) => expect(isFlagged(q.status)).toBe(true))
  })

  it('formate chaque paramètre (nombre ou série COR) sans jamais produire NaN ni chaîne vide', () => {
    for (const q of PARAMS) {
      const formatted = formatParamValue(q)
      expect(formatted).toBeTruthy()
      expect(formatted).not.toMatch(/NaN|Infinity|undefined/)
    }
  })
})

describe('Hypothèses : vue avancée — méthodologie des dérivations internes', () => {
  it('construit les 4 blocs (b_autres, dem.m.prestations, lvt.capi.part, ir-tranches) sans NaN depuis PARAMS', () => {
    const d = buildInternalDerivations(P)
    expect(d.bAutres.param.id).toBe('ref.derive.b_autres')
    expect(d.bAutres.rounded).toBe(P['ref.derive.b_autres'])
    expect(d.bAutres.windows.length).toBe(5)
    expect(d.bAutres.debt2036Sensitivity.map((s) => s.b)).toEqual([0, 0.03, 0.09])
    d.bAutres.debt2036Sensitivity.forEach((s) => {
      expect(Number.isFinite(s.debt2036Pct)).toBe(true)
      expect(Number.isFinite(s.balance2036Pct)).toBe(true)
    })
    expect(d.bAutres.debt2036Sensitivity[0].debt2036Pct).toBeLessThan(d.bAutres.debt2036Sensitivity[1].debt2036Pct)
    expect(d.bAutres.debt2036Sensitivity[1].debt2036Pct).toBeLessThan(d.bAutres.debt2036Sensitivity[2].debt2036Pct)

    expect(d.mPrestations.param.id).toBe('dem.m.prestations')
    expect(d.mPrestations.rounded).toBe(P['dem.m.prestations'])
    expect(d.mPrestations.frBdfEq4).toBeCloseTo(1.15 / 2.533, 6)
    expect(d.mPrestations.frBdfEq2).toBeCloseTo(0.35 / 1.7, 6)
    expect(d.mPrestations.mesangeIrCsgY1).toBe(0.41)
    expect(d.mPrestations.mesangeResidualUnit).toBeCloseTo(0.4678, 3)

    expect(d.lvtCapi.param.id).toBe('lvt.capi.part')
    expect(d.lvtCapi.param.value).toBe(0.80)
    expect(d.lvtCapi.scenarios.length).toBe(5)
    expect(d.lvtCapi.scenarios[0].netPct).toBe(0) // S1
    expect(d.lvtCapi.scenarios[4].netPct).toBeLessThan(0) // S3_IFI
    expect(d.lvtCapi.effectiveNetShare).toBeCloseTo(0.80 * (1 - P['lvt.capi.part_sol']), 6)

    expect(d.irTranches.tranches.length).toBe(4)
    expect(d.irTranches.thetaProp).toBeCloseTo(0.3465, 3)
  })

  it('construit le guide en langage clair (priorité 1 triée par impact 2036 et priorité 2) sans NaN', () => {
    const g = buildPlainAssumptionsGuide(P)
    expect(g.priorite1).toHaveLength(5)
    expect(g.priorite2).toHaveLength(3)
    for (let i = 1; i < g.priorite1.length; i++) {
      expect(g.priorite1[i - 1].impact2036Pp).toBeGreaterThanOrEqual(g.priorite1[i].impact2036Pp)
    }
    for (const item of [...g.priorite1, ...g.priorite2]) {
      expect(item.titreClair).toBeTruthy()
      expect(item.ceQueCest).toBeTruthy()
      expect(item.valeurRetenue).toBeTruthy()
      expect(`${item.titreClair} ${item.ceQueCest} ${item.valeurRetenue} ${item.impactLabel ?? ''}`).not.toMatch(/NaN|Infinity|undefined|350,0 %/)
    }
    const modItem = g.priorite2.find((x) => x.id === 'modules_optionnels')
    expect(modItem.impactLabel).toContain('3,5 %')
    const irItem = g.priorite2.find((x) => x.id === 'ir_offre')
    const basIdx = irItem.impactLabel.indexOf('(cas bas')
    const hautIdx = irItem.impactLabel.indexOf('(cas haut')
    expect(basIdx).toBeGreaterThan(-1)
    expect(hautIdx).toBeGreaterThan(basIdx)
  })
})

describe('Audit d\'isolation v2 : aucun import v1.8 dans les pages UI', () => {
  const UI_FILES = [
    '../../App.jsx',
    '../IntroPage.jsx',
    '../HypothesesPage.jsx',
    '../SimulateurRetraitesPage.jsx',
    '../SimulateurBudgetPage.jsx',
  ]
  const LEGACY_RE = /(projection-engine-v1\.8|policy-impact|data\/assumptions)/

  for (const rel of UI_FILES) {
    it(`${rel} n'importe aucun fichier v1.8`, () => {
      const src = readFileSync(new URL(rel, import.meta.url), 'utf8')
      expect(src).not.toMatch(LEGACY_RE)
    })
  }
})
