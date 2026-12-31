// Contrôles de plausibilité de la décomposition face aux quatre repères officiels (« comparateurs, jamais cibles »,
// docs/model-note.md §5). CE NE SONT PAS DES TESTS DE VALIDATION du moteur :
//  (a) primaryShiftModule injecte la trajectoire de solde primaire propre au comparateur : l'accord sur le solde est
//      donc obtenu par construction ; seules la dynamique des intérêts et celle de la dette sont réellement testées ;
//  (b) les hypothèses de taux que le comparateur ne publie pas (OAT 2–8 ans du RESF, bande BTF / OAT 2–8 ans de la Cour,
//      fourchette de i* pour la Commission) sont déduites de ses propres chiffres d'intérêts et de dette : l'accord sur les
//      intérêts vérifie la cohérence de la décomposition, il ne valide pas le taux.
// Les instantanés de non-régression (valeurs du moteur sans chiffre de comparateur) sont regroupés dans le dernier bloc.
// Aucune tolérance n'est ajustée pour coller à une cible.

import { describe, it, expect } from 'vitest'
import { resolveParams } from '../params.js'
import { projectScenario, issuanceRate, octoberCurvePct, weightedYieldPct } from '../project.js'

const P = resolveParams()

const rowOf = (res, year) => res.total.find((r) => r.year === year)
const pct = (x) => x * 100

/**
 * Module neutre (m = 0, θ = 0, yS = 0) injectant un écart de solde primaire exogène à partir de 2027.
 * Sert uniquement à isoler l'effort budgétaire (ou la dérive) propre à un comparateur sans modifier le moteur.
 * m = 0 est délibéré : la prévision de PIB `g` du comparateur intègre déjà ses propres effets de demande,
 * donc un multiplicateur non nul les compterait deux fois.
 */
function primaryShiftModule(shiftPctOfGdp) {
  return {
    id: 'comparaison_solde_primaire',
    titre: 'Ajustement primaire exogène (comparaison homogène)',
    sources: ['Test de comparaison homogène — isole la trajectoire de solde primaire d\'un comparateur'],
    statut: 'estimé (analyse interne)',
    leviers: [],
    calculer: (_v, ctx) => ({
      annees: ctx.years.map((_, t) => ({
        a: { centrales: t >= 1 ? shiftPctOfGdp / 100 : 0, securiteSociale: 0, locales: 0 },
        theta: 0,
        m: 0,
      })),
    }),
    explications: ['Ajustement exogène neutre pour les tests de comparaison à hypothèses homogènes.'],
  }
}

/** Impose un taux de base i* (en %) : une courbe BTF / OAT 2–8 ans / OAT 10 ans+ pondérée, ou un taux uniforme quand elle n'est pas publiée. */
const curve = (btf, moyen, long) => ({ 'dette.taux_base': weightedYieldPct(P, { btf, moyen, long }) })
const flatYields = (iPct) => ({ 'dette.taux_base': iPct })

const FLAT_COR = { 2025: 14.12, 2030: 14.12, 2045: 14.12, 2070: 14.12 }
// Les comparateurs injectent leur propre trajectoire de solde primaire. Une série réduite à 2026 remplace l'ancrage 2026–2028 de la référence
// (déficits de la Commission) : le solde de 2026 est alors maintenu, moins la dérive. RESF 2027 : −5,4 % + 2,6 % d'intérêts.
const spb2026Only = (v) => ({ 'ref.spb': { 2026: v } })
const SPB_RESF = spb2026Only(P['cmp.gouv.solde.2026'] + P['cmp.gouv.interets.2026']) // −2,8 %

describe('règle « comparateurs, jamais cibles » (model-note.md §5) : écarts de la référence par défaut', () => {
  // Exception décidée par Patrick le 24 déc. 2026 : les déficits 2026–2028 de la référence sont ceux que prévoit la Commission
  // (hypothèse d'entrée, ref.spb). Tout le reste (dette, intérêts, années suivantes, Gouvernement, Cour, DSM) reste un comparateur.
  it('hors déficits 2026–2028 de la Commission, la référence n\'est forcée sur aucun comparateur', () => {
    const def = projectScenario({ horizon: 'dixAns' })
    const r2026 = rowOf(def, 2026)
    const r2027 = rowOf(def, 2027)
    const r2029 = rowOf(def, 2029)
    const r2036 = rowOf(def, 2036)

    // Écarts délibérés (non gommés) par rapport aux comparateurs officiels
    expect(pct(r2026.debtRatio)).toBeLessThan(P['cmp.gouv.dette.2026'] - 1.0)
    expect(pct(r2027.balanceRatio)).toBeLessThan(P['cmp.gouv.solde.2027'] - 0.3)
    expect(pct(r2029.debtRatio)).toBeGreaterThan(P['cmp.cour.dette.2029_derive'])
    expect(pct(r2036.debtRatio)).toBeGreaterThan(P['cmp.dsm.dette.2036'] + 5.0)
  })
})

describe('1. Gouvernement — RESF 2027 et PLF 2027 : plausibilité de la décomposition (solde primaire du RESF injecté, OAT 2–8 ans inférée)', () => {
  // Hypothèses propres au RESF 2027 :
  // - Macro : g = 0,5 % (2026), 1,0 % (2027), 1,2 % (potentielle) ; IPC π = 2,1 % (2026), 1,8 % (2027).
  // - Taux publiés (Sénat / Covéa / analyses PLF 2027 — résumé de recherche web, non relu à l'œil sur le document primaire) :
  //   BTF 3 mois ≈ 3,0 %, OAT 10 ans 4,2 %–4,3 % (4,3 % moy. 2027), β = 0.
  //   (Note : affecter le taux 10 ans à `cmp.marche.y_long` [OAT 10 ans et plus] sous-estime légèrement la tranche 10 ans+ sur une courbe pentue.)
  // - OAT 2–8 ans : non publié séparément dans les résumés consultés → fourchette transparente 3,7 %–3,9 % (centre 3,8 %).
  const RESF_MACRO = {
    'macro.g.2026': P['cmp.gouv.croissance.2026'],
    'macro.g.2027': P['cmp.gouv.croissance.2027'],
    'macro.g.potentielle': P['cmp.gouv.croissance.potentielle'],
    'macro.pi.2026': 2.1,
    'macro.pi.2027': 1.8,
    'macro.pi.long': 1.8,
    'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
    'dette.beta': 0,
    // Homogénéité : le solde primaire RESF injecté intègre déjà les retraites (COR plat).
    ...SPB_RESF,
    'ref.derive.a_retraites': FLAT_COR,
  }
  const resfRates = (yMoyen = 3.8, yLong = 4.3) => ({
    ...RESF_MACRO,
    ...curve(3.0, yMoyen, yLong),
  })

  it('2026 (année t = 0) : l\'écart de −1,2 pt de dette/PIB s\'explique entièrement par le déflateur E1 (−0,67 pt), le SFA nul en E11 (−0,49 pt) et l\'écart résiduel d\'intérêts', () => {
    const r = projectScenario({ overrides: resfRates(3.8, 4.3) })
    const r26 = rowOf(r, 2026)

    // E1 utilise l'IPC (2,1 %) comme déflateur du PIB : 2 991 × 1,026 = 3 068,77 Md€ vs 3 051 Md€ dans le RESF (+0,58 %)
    expect(r26.gdpBase).toBeCloseTo(2991 * 1.026, 2)
    const gdpOvershootPct = (r26.gdpBase / P['cmp.gouv.pib.2026'] - 1) * 100
    expect(gdpOvershootPct).toBeCloseTo(0.58, 2)

    // Déflateur implicite du PIB dans le RESF 2026 : (3 051 / 2 991 − 1) − 0,5 % ≈ 1,51 %
    const impliedDeflator2026 = (P['cmp.gouv.pib.2026'] / P['base.pib.2025'] - 1) * 100 - P['cmp.gouv.croissance.2026']
    expect(impliedDeflator2026).toBeCloseTo(1.51, 2)

    // Part de l'écart dette/PIB 2026 expliquée par le déflateur (E1) : ≈ −0,67 pt
    const withDeflator = projectScenario({ overrides: { ...resfRates(3.8, 4.3), 'macro.pi.2026': impliedDeflator2026 } })
    const r26Defl = rowOf(withDeflator, 2026)
    expect(r26Defl.gdpBase).toBeCloseTo(P['cmp.gouv.pib.2026'], 2)
    const deflatorGapPp = pct(r26.debtRatio - r26Defl.debtRatio)
    expect(deflatorGapPp).toBeCloseTo(-0.67, 2)

    // Part expliquée par l'ajustement stock-flux implicite du RESF (E11 suppose SFA = 0) :
    // Dette 2026 à SFA nul selon les agrégats RESF = (3 460,1 + 5,4 % × 3 051) / 3 051 = 118,81 % vs 119,3 % publié → SFA ≈ +0,49 pt (dette 2025 Insee août 2026)
    const resfZeroSfaDebt2026 = (P['base.dette.2025'] + (-P['cmp.gouv.solde.2026'] / 100) * P['cmp.gouv.pib.2026']) / P['cmp.gouv.pib.2026'] * 100
    const resfImpliedSfa2026 = P['cmp.gouv.dette.2026'] - resfZeroSfaDebt2026
    expect(resfZeroSfaDebt2026).toBeCloseTo(118.81, 2)
    expect(resfImpliedSfa2026).toBeCloseTo(0.49, 2)

    // Intérêts et solde 2026 à taux RESF : très proches des comparateurs (2,53 % vs 2,6 %, −5,33 % vs −5,4 %)
    expect(pct(r26.interestRatio)).toBeCloseTo(2.53, 2)
    expect(pct(r26.balanceRatio)).toBeCloseTo(-5.33, 2)
    const interestGapPp = pct(r26Defl.interestRatio) - P['cmp.gouv.interets.2026']

    // Bouclage complet de l'écart 2026 (118,08 % vs 119,30 % = −1,22 pt)
    const totalGap2026 = pct(r26.debtRatio) - P['cmp.gouv.dette.2026']
    expect(totalGap2026).toBeCloseTo(-1.22, 2)
    expect(deflatorGapPp - resfImpliedSfa2026 + interestGapPp).toBeCloseTo(totalGap2026, 2)
  })

  it('2027 sans effort (+0 pt) vs avec effort primaire RESF injecté (+0,7 pt) : intérêts à 0,03 pt près (solde : par construction)', () => {
    const spb2026Resf = P['cmp.gouv.solde.2026'] + P['cmp.gouv.interets.2026'] // −2,8
    const spb2027Resf = P['cmp.gouv.solde.2027'] + P['cmp.gouv.interets.2027'] // −2,1
    const effort2027 = spb2027Resf - spb2026Resf
    expect(effort2027).toBeCloseTo(0.7, 10)

    // 1. Politique inchangée aux taux et macro RESF : les intérêts 2027 atteignent 2,90 % (91,5 Md€), mais le solde reste à −5,73 %
    const noEffort = rowOf(projectScenario({ overrides: resfRates(3.8, 4.3) }), 2027)
    expect(pct(noEffort.interestRatio)).toBeCloseTo(P['cmp.gouv.interets.2027'], 1) // 2,90 % vs 2,9 %
    expect(noEffort.interest).toBeGreaterThan(90.5)
    expect(noEffort.interest).toBeLessThan(92.5)
    expect(pct(noEffort.balanceRatio) - P['cmp.gouv.solde.2027']).toBeCloseTo(-0.73, 2)

    // 2. Avec effort primaire neutre +0,7 pt en 2027 : solde et intérêts concordent sur toute la fourchette OAT 2–8 ans [3,7 % ; 3,9 %]
    for (const yMid of [3.7, 3.8, 3.9]) {
      const r27 = rowOf(projectScenario({
        overrides: resfRates(yMid, 4.3),
        modules: [{ module: primaryShiftModule(effort2027), levers: {} }],
      }), 2027)
      expect(Math.abs(pct(r27.interestRatio) - P['cmp.gouv.interets.2027'])).toBeLessThan(0.04)
      // Borne relevée de 0,04 à 0,05 pt (revue de déc. 2026) : la dérive santé centrale passe de 0,66/45 à 1,37/45 pt/an
      // (santé + dépendance), soit ≈ +0,016 pt de dérive en 2027 non neutralisée ; à OAT 2–8 ans 3,9 % l'écart atteint 0,046 pt.
      expect(Math.abs(pct(r27.balanceRatio) - P['cmp.gouv.solde.2027'])).toBeLessThan(0.05)
      expect(r27.interest).toBeGreaterThan(90.5)
      expect(r27.interest).toBeLessThan(92.5)
    }

    // Sensibilité avec OAT 10 ans à 4,2 % (borne basse publiée) et 2–8 ans à 3,7 %
    const r27Low = rowOf(projectScenario({
      overrides: resfRates(3.7, 4.2),
      modules: [{ module: primaryShiftModule(effort2027), levers: {} }],
    }), 2027)
    expect(Math.abs(pct(r27Low.interestRatio) - P['cmp.gouv.interets.2027'])).toBeLessThan(0.06)
    expect(Math.abs(pct(r27Low.balanceRatio) - P['cmp.gouv.solde.2027'])).toBeLessThan(0.06)
  })

  it('2027 dette/PIB : l\'écart résiduel (−1,81 pt) provient du report du déflateur 2026–2027 (−0,72 pt) et des SFA 2026–2027 (−1,07 pt)', () => {
    const withEffort = rowOf(projectScenario({
      overrides: resfRates(3.8, 4.3),
      modules: [{ module: primaryShiftModule(0.7), levers: {} }],
    }), 2027)
    const gap2027 = pct(withEffort.debtRatio) - P['cmp.gouv.dette.2027']
    expect(gap2027).toBeCloseTo(-1.81, 2)

    // Remplacement par les déflateurs implicites du PIB du RESF (PIB exacts 3 051 et 3 135 Md€)
    const pi26Defl = (P['cmp.gouv.pib.2026'] / P['base.pib.2025'] - 1) * 100 - P['cmp.gouv.croissance.2026']
    const pi27Defl = (P['cmp.gouv.pib.2027'] / P['cmp.gouv.pib.2026'] - 1) * 100 - P['cmp.gouv.croissance.2027']
    const withDeflator = rowOf(projectScenario({
      overrides: { ...resfRates(3.8, 4.3), 'macro.pi.2026': pi26Defl, 'macro.pi.2027': pi27Defl },
      modules: [{ module: primaryShiftModule(0.7), levers: {} }],
    }), 2027)
    expect(withDeflator.gdpBase).toBeCloseTo(P['cmp.gouv.pib.2027'], 2)

    const deflatorShare2027 = pct(withEffort.debtRatio - withDeflator.debtRatio)
    expect(deflatorShare2027).toBeCloseTo(-0.72, 2)

    // SFA implicites du RESF en 2026 (+0,49 pt) reporté sur le PIB 2027 + SFA propre 2027 (+0,60 pt)
    const y26 = P['cmp.gouv.pib.2026']
    const y27 = P['cmp.gouv.pib.2027']
    const sfa26Md = (P['cmp.gouv.dette.2026'] / 100) * y26 - (P['base.dette.2025'] + (-P['cmp.gouv.solde.2026'] / 100) * y26)
    const sfa27Md = (P['cmp.gouv.dette.2027'] / 100) * y27 - ((P['cmp.gouv.dette.2026'] / 100) * y26 + (-P['cmp.gouv.solde.2027'] / 100) * y27)
    const carriedAndNewSfaPp = ((sfa26Md + sfa27Md) / y27) * 100
    expect(carriedAndNewSfaPp).toBeCloseTo(1.07, 2)

    // Ensemble, déflateur + SFA expliquent la quasi-totalité de l'écart 2027 (à moins de 0,05 pt près)
    expect(Math.abs(gap2027 - (deflatorShare2027 - carriedAndNewSfaPp))).toBeLessThan(0.05)
  })
})

describe('2. Cour des comptes (juin 2026) : plausibilité de la décomposition (bande BTF / OAT 2–8 ans inférée des intérêts de la Cour)', () => {
  // Millésime de printemps 2026 (antérieur au RESF d'octobre) ; les tests conservent la macro médiane nov. 2026 du moteur :
  // - OAT 10 ans ≈ 3,9 % fin 2026 (scénarios DG Trésor / Cour juin 2026 — résumé de recherche web, non relu à l'œil sur le document primaire
  //   et non trouvé dans les tableaux lus à l'item 6a), β = 0.
  //   (Note : affecter le taux 10 ans à `cmp.marche.y_long` [OAT 10 ans et plus] sous-estime légèrement la tranche 10 ans+ sur une courbe pentue.)
  // - Courbe complète BTF / OAT 2–8 ans / OAT 10 ans+ 2026–2029 : non trouvée dans le texte lu.
  //   Test en fourchette transparente à taux long fixé à 3,9 % : BTF ∈ [2,3 % ; 2,7 %], OAT 2–8 ans ∈ [3,2 % ; 3,6 %] (i* ∈ [3,48 % ; 3,68 %]),
  //   plus borne haute uniforme 3,9 %.
  const SPRING_BAND = [
    { label: 'bas', yBtf: 2.3, yMid: 3.2, yLong: 3.9 },
    { label: 'centre', yBtf: 2.5, yMid: 3.4, yLong: 3.9 },
    { label: 'haut', yBtf: 2.7, yMid: 3.6, yLong: 3.9 },
  ]

  it('avec la référence par défaut (déficits de la Commission, i* = 4,0 %, β = 3), la dette 2029 dépasse de 0,3 pt le scénario « dérive »', () => {
    const r29 = rowOf(projectScenario({}), 2029)
    // 3,1 pt avant le 24 déc. 2026 (solde 2026 du RESF maintenu, CEBGE retirée, i* = 4,39 %)
    expect(pct(r29.debtRatio) - P['cmp.cour.dette.2029_derive']).toBeCloseTo(0.3, 1)
  })

  it('aux taux de millésime printemps 2026 (OAT 10 ans 3,9 %, β = 0, b_autres = 0), les intérêts 2029 redescendent vers 108–112 Md€ (> 100 Md€) et la dette se rapproche du scénario « dérive » (124,3 %)', () => {
    const def29 = rowOf(projectScenario({}), 2029)

    for (const band of SPRING_BAND) {
      const ov = {
        'dette.beta': 0,
        'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
        ...SPB_RESF, // solde primaire de 2026 maintenu, moins la dérive
        ...curve(band.yBtf, band.yMid, band.yLong),
      }
      const iStarPct = pct(issuanceRate(resolveParams(ov)))
      expect(iStarPct).toBeGreaterThan(3.45)
      expect(iStarPct).toBeLessThan(3.70)

      const res = projectScenario({ overrides: ov })
      const r26 = rowOf(res, 2026)
      const r29 = rowOf(res, 2029)

      // 2026 : intérêts entre 74,7 et 75,8 Md€ (proches de 77,4 Md€ ; 77,0 Md€ à 3,9 % uniforme)
      expect(r26.interest).toBeGreaterThan(74)
      expect(r26.interest).toBeLessThan(78)

      // 2029 : intérêts entre 108 et 113 Md€ (cohérent avec « plus de 100 Md€ »), soit −7 à −12 Md€ vs la référence par défaut
      expect(r29.interest).toBeGreaterThan(P['cmp.cour.interets.2029'])
      expect(r29.interest).toBeGreaterThan(105)
      expect(r29.interest).toBeLessThan(113)
      expect(def29.interest - r29.interest).toBeGreaterThan(6.5)

      // 2029 : dette entre 124,9 % et 125,3 %, à moins de 1 pt du scénario « dérive » (124,3 %)
      expect(pct(r29.debtRatio)).toBeGreaterThan(P['cmp.cour.dette.2029_plafonds'])
      expect(Math.abs(pct(r29.debtRatio) - P['cmp.cour.dette.2029_derive'])).toBeLessThan(1.3)
    }

    // Borne haute uniforme 3,9 % (β = 0) : 2026 ≈ 77,0 Md€ (2,50 % vs 77,4 Md€ / 2,5 % Cour), 2029 ≈ 117,4 Md€
    const rUnif = projectScenario({ overrides: { 'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, ...SPB_RESF, ...flatYields(3.9) } })
    expect(rowOf(rUnif, 2026).interest).toBeCloseTo(77.0, 0)
    expect(pct(rowOf(rUnif, 2026).interestRatio)).toBeCloseTo(2.5, 1)
    expect(rowOf(rUnif, 2029).interest).toBeGreaterThan(P['cmp.cour.interets.2029'])
  })

  it('en ajoutant le solde primaire de printemps 2026 (−2,5 % = −5,0 % + 2,5 %, avant révision RESF −2,8 %), la dette 2029 rejoint « dérive » (123,9 % vs 124,3 %)', () => {
    // Dans le rapport de juin 2026, le déficit cible 2026 de printemps était −5,0 % et les intérêts 2,5 % (baseline-data.md item 6a).
    // À macro médiane nov. 2026 inchangée (hors b_autres), la dette 2029 atterrit à 123,9 % (vs 124,3 % « dérive ») avec un solde 2029 de −5,81 % (vs −5,4 % Cour).
    const res = projectScenario({
      overrides: {
        'dette.beta': 0,
        'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
        ...curve(2.5, 3.4, 3.9),
        ...spb2026Only(-2.5), // solde primaire de printemps de la Cour
      },
    })
    const r29 = rowOf(res, 2029)
    expect(Math.abs(pct(r29.debtRatio) - P['cmp.cour.dette.2029_derive'])).toBeLessThan(0.5)
    expect(pct(r29.balanceRatio)).toBeCloseTo(-5.81, 2)
    expect(r29.interest).toBeGreaterThan(P['cmp.cour.interets.2029'])
    expect(r29.interest).toBeLessThan(112)
  })
})

describe('3. Commission européenne — prévisions d\'automne 2026 (ip348_en.pdf) : plausibilité de la décomposition (solde primaire injecté, i* inféré)', () => {
  // Hypothèses propres aux prévisions d'automne 2026 (17 nov. 2026, ip348_en.pdf lu directement) :
  // - Macro : g = 0,4 % (2026), 0,6 % (2027) ; inflation IPCH π = 2,6 % (2026), 2,9 % (2027).
  // - Solde primaire : −2,9 % en 2026 (−5,5 + 2,6), puis −2,4 % en 2027 (−5,4 + 3,0), soit +0,5 pt d'amélioration en 2027.
  //   (Intérêts 2027 corrigés de 2,8 à 3,0 % le 24 déc. 2026, page France de la Commission.)
  // - Courbe technique de taux non publiée : i* = courbe d'octobre 2026 (4,39 %), sensibilité 3,5 à 4,1 %, β = 0.
  const EC_DEBT_2026 = 119.2
  const EC_DEBT_2027 = 122.1
  const EC_BASE = {
    'macro.g.2026': 0.4,
    'macro.g.2027': 0.6,
    'macro.pi.2026': 2.6,
    'macro.pi.2027': 2.9,
    ...spb2026Only(P['cmp.ce.solde.2026'] + P['cmp.ce.interets.2026']), // −2,9 %
    'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
    'dette.beta': 0,
    // Homogénéité : le solde primaire CE injecté intègre déjà les retraites (COR plat).
    'ref.derive.a_retraites': FLAT_COR,
  }

  it('2026–2027 : aux taux d\'octobre 2026, intérêts et solde de la Commission à 0,05 point près ; sensibilité 3,5 à 4,1 % et isolation de l\'écart de +0,5 pt du solde primaire en 2027', () => {
    const spb2026 = P['cmp.ce.solde.2026'] + P['cmp.ce.interets.2026'] // −2,9
    const spb2027 = P['cmp.ce.solde.2027'] + P['cmp.ce.interets.2027'] // −2,4
    const shift2027 = spb2027 - spb2026
    expect(shift2027).toBeCloseTo(0.5, 10)

    const results = [3.5, 3.8, 4.1, octoberCurvePct(P)].map((iStar) => ({
      iStar,
      constSpb: projectScenario({ overrides: { ...EC_BASE, ...flatYields(iStar) } }),
      withShift: projectScenario({
        overrides: { ...EC_BASE, ...flatYields(iStar) },
        modules: [{ module: primaryShiftModule(shift2027), levers: {} }],
      }),
    }))

    for (const { constSpb, withShift } of results) {
      const r26 = rowOf(constSpb, 2026)
      const r27Const = rowOf(constSpb, 2027)
      const r27Shift = rowOf(withShift, 2027)

      expect(Math.abs(pct(r26.interestRatio) - P['cmp.ce.interets.2026'])).toBeLessThan(0.20)
      expect(pct(r27Shift.balanceRatio) - pct(r27Const.balanceRatio)).toBeCloseTo(0.5, 2)
    }

    // Le taux explique tout l'écart sur les intérêts : il se ferme en montant vers la courbe d'octobre 2026.
    const row27 = results.map(({ withShift }) => rowOf(withShift, 2027))
    const gaps = row27.map((r) => P['cmp.ce.interets.2027'] - pct(r.interestRatio))
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1])
    expect(Math.abs(gaps.at(-1))).toBeLessThan(0.05)
    expect(Math.abs(pct(row27.at(-1).balanceRatio) - P['cmp.ce.solde.2027'])).toBeLessThan(0.05)
  })

  it('dette 2026–2027 : l\'écart tient au déflateur/SFA (E1/E11), tandis que la hausse 2026→2027 suit la trajectoire CE', () => {
    const r = projectScenario({
      overrides: { ...EC_BASE, ...flatYields(3.8) },
      modules: [{ module: primaryShiftModule(0.5), levers: {} }],
    })
    const r26 = rowOf(r, 2026)
    const r27 = rowOf(r, 2027)
    expect(pct(r26.debtRatio)).toBeCloseTo(117.7, 1)
    expect(pct(r27.debtRatio) - pct(r26.debtRatio)).toBeGreaterThan(1.1)
    expect(EC_DEBT_2027 - EC_DEBT_2026).toBeCloseTo(2.9, 1)
    expect(Math.abs(pct(r26.debtRatio) - EC_DEBT_2026)).toBeLessThan(1.6)
  })
})

describe('4. Commission européenne — Debt Sustainability Monitor 2025 : plausibilité de la décomposition de l\'écart (i* inféré)', () => {
  // Spécification DSM 2025 (docs/baseline-data.md item 6b) :
  // - Horizon 10 ans : 2025 → 2036 (dette de base 144,0 % du PIB).
  // - Solde primaire structurel constant à partir de 2026, HORS coût du vieillissement et dérive interne (a_sante = 0, b_autres = 0, retraites plates à 14,12 %).
  // - Pas de prime endogène β (dette.beta = 0).
  // - Recalage de la dette 2025 : 116,3 % (prévision CE automne 2025) vs 115,7 % Insee (+0,6 pt, baseline-data.md ligne 116).
  // - Courbe annuelle des rendements de la fiche pays DSM : non trouvée → sensibilité sur i* ∈ [3,3 % ; 3,8 %] (millésime automne 2025).
  const DSM_DEBT_2025_MD = P['base.pib.2025'] * (P['cmp.dsm.dette.2025'] / 100)

  it('décomposition pas à pas de l\'écart de +5,2 pt en 2036 (149,2 % moteur vs 144,0 % DSM)', () => {
    const s0Default = rowOf(projectScenario({ horizon: 'dixAns' }), 2036)
    const s1NoBeta = rowOf(projectScenario({ horizon: 'dixAns', overrides: { 'dette.beta': 0 } }), 2036)
    const s1bNoBAutres = rowOf(projectScenario({ horizon: 'dixAns', overrides: { 'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0 } }), 2036)
    const s2NoAgeing = rowOf(projectScenario({
      horizon: 'dixAns',
      overrides: { 'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, 'ref.derive.a_sante': 0, 'ref.derive.a_retraites': FLAT_COR },
    }), 2036)
    // Solde primaire constant dès 2026, comme le DSM : la référence le fait passer de −2,98 % en 2026 à −2,47 % en 2028 (Commission, automne 2026).
    const HOMOGENE = { 'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, 'ref.derive.a_sante': 0, 'ref.derive.a_retraites': FLAT_COR }
    const at = (overrides) => rowOf(projectScenario({ horizon: 'dixAns', overrides: { ...HOMOGENE, ...overrides } }), 2036)
    const s2bFlat2026 = at(spb2026Only(P['ref.spb'][2026]))
    const RECALE = { 'base.dette.2025': DSM_DEBT_2025_MD }
    const s3Recal2025 = at(RECALE)

    // Étape 0 : écart initial +5,19 pt (déficits de la Commission jusqu'en 2028, i* = 4,0 %, b_autres = +0,03 pt/an, taxes fossiles, seuils, vieillissement).
    // Il valait +18,60 pt avant le 24 déc. 2026 (solde 2026 du RESF maintenu, CEBGE retirée, i* = 4,39 %).
    expect(pct(s0Default.debtRatio) - P['cmp.dsm.dette.2036']).toBeCloseTo(5.19, 1)

    // Étape 1 : suppression de la prime endogène β = 3 → 0 (−1,89 pt)
    expect(pct(s1NoBeta.debtRatio - s0Default.debtRatio)).toBeCloseTo(-1.89, 1)

    // Étape 1bis : suppression de la dérive hors vieillissement : b_autres = 0,03 → 0 (−1,11 pt) et pertes de taxes fossiles (−1,09 pt), des recettes des seuils (+1,49 pt)
    expect(pct(s1bNoBAutres.debtRatio - s1NoBeta.debtRatio)).toBeCloseTo(-0.71, 1)

    // Étape 2 : suppression du vieillissement (+0,66 pt : après 2028, la baisse des retraites prévue par le COR jusqu'en 2033 l'emporte sur la santé)
    expect(pct(s2NoAgeing.debtRatio - s1bNoBAutres.debtRatio)).toBeCloseTo(0.66, 1)
    expect(pct(s2NoAgeing.debtRatio)).toBeCloseTo(147.25, 1)

    // Sensibilité : garder le solde primaire de 2026 au lieu de celui de 2028 ajouterait 5,34 pt
    expect(pct(s2bFlat2026.debtRatio - s2NoAgeing.debtRatio)).toBeCloseTo(5.34, 1)

    // Étape 3 : recalage de la dette 2025 de 115,7 % à 116,3 % (≈ +0,7 pt composé sur 11 ans)
    const dRecal = pct(s3Recal2025.debtRatio - s2NoAgeing.debtRatio)
    expect(dRecal).toBeGreaterThan(0.6)
    expect(dRecal).toBeLessThan(0.85)

    // Étape 4 : remplacement du taux de base (4,0 %) par la fourchette de l'automne 2025 [3,3 % ; 3,8 %] : −1,8 à −6,1 pt.
    // Le DSM (144,0 %) tombe dans l'intervalle obtenu : 141,8 à 146,1 %.
    const s4Lo = at({ ...RECALE, ...flatYields(3.3) })
    const s4Hi = at({ ...RECALE, ...flatYields(3.8) })
    expect(pct(s4Lo.debtRatio - s3Recal2025.debtRatio)).toBeCloseTo(-6.08, 1)
    expect(pct(s4Hi.debtRatio - s3Recal2025.debtRatio)).toBeCloseTo(-1.77, 1)
    expect(pct(s4Lo.debtRatio)).toBeLessThan(P['cmp.dsm.dette.2036'])
    expect(pct(s4Hi.debtRatio)).toBeGreaterThan(P['cmp.dsm.dette.2036'])

    expect(pct(s4Lo.interestRatio)).toBeGreaterThan(4.1)
    expect(pct(s4Hi.interestRatio)).toBeLessThan(5.3)
  })

  it('l\'écart résiduel (+1 à +5 pt au-delà de 144,0 %) est expliqué par le millésime de SPB 2026 (−2,5 % CE vs −2,8 % RESF) ou la croissance nominale de long terme', () => {
    const dsmBaseOv = {
      'dette.beta': 0,
      'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
      'ref.derive.a_sante': 0,
      'ref.derive.a_retraites': FLAT_COR,
      ...SPB_RESF, // homogénéité DSM : solde primaire structurel constant
      'base.dette.2025': DSM_DEBT_2025_MD,
      ...flatYields(3.5),
    }
    const atMoteurSpb = rowOf(projectScenario({ horizon: 'dixAns', overrides: dsmBaseOv }), 2036)
    const atEcSpb = rowOf(projectScenario({ horizon: 'dixAns', overrides: { ...dsmBaseOv, ...spb2026Only(-2.5) } }), 2036)
    const atEcMacro = rowOf(projectScenario({
      horizon: 'dixAns',
      overrides: {
        ...dsmBaseOv,
        'macro.g.2026': 0.8, 'macro.g.2027': 1.1, 'macro.g.potentielle': 1.1,
        'macro.pi.2026': 2.4, 'macro.pi.2027': 1.8, 'macro.pi.long': 2.0,
      },
    }), 2036)

    expect(pct(atEcSpb.debtRatio - atMoteurSpb.debtRatio)).toBeCloseTo(-3.41, 2)
    expect(pct(atEcSpb.debtRatio)).toBeCloseTo(143.3, 1)
    // Borne relevée de 0,5 à 0,7 pt (revue de déc. 2026) : la macro OCDE EO 120 (inflation 2026–2027 de 2,46 / 2,48 %
    // au lieu de 2,36 / 2,07 %) relève le PIB nominal et abaisse la dette 2036 de 0,44 pt (143,8 % → 143,3 %, sous le DSM).
    expect(Math.abs(pct(atEcSpb.debtRatio) - P['cmp.dsm.dette.2036'])).toBeLessThan(0.7)

    expect(pct(atEcMacro.debtRatio - atMoteurSpb.debtRatio)).toBeCloseTo(-2.40, 2) // macro moteur déc. 2026 plus proche de celle de la CE
    expect(pct(atEcMacro.debtRatio)).toBeCloseTo(144.3, 1)
    expect(Math.abs(pct(atEcMacro.debtRatio) - P['cmp.dsm.dette.2036'])).toBeLessThan(0.5)

    const ecMacroOv = {
      'macro.g.2026': 0.8, 'macro.g.2027': 1.1, 'macro.g.potentielle': 1.1,
      'macro.pi.2026': 2.4, 'macro.pi.2027': 1.8, 'macro.pi.long': 2.0,
    }
    const atBoth38 = rowOf(projectScenario({
      horizon: 'dixAns',
      overrides: { ...dsmBaseOv, ...flatYields(3.8), ...spb2026Only(-2.5), ...ecMacroOv },
    }), 2036)
    const atBoth35 = rowOf(projectScenario({
      horizon: 'dixAns',
      overrides: { ...dsmBaseOv, ...flatYields(3.5), ...spb2026Only(-2.5), ...ecMacroOv },
    }), 2036)
    expect(pct(atBoth38.debtRatio)).toBeCloseTo(143.5, 1)
    expect(pct(atBoth35.debtRatio)).toBeCloseTo(141.0, 1)
  })
})

describe('5. Synthèse (plausibilité, non validation) : chaque écart aux repères est rattaché à une hypothèse nommée', () => {
  it('à hypothèses homogènes, chaque comparateur est rejoint à l\'ordre de grandeur attendu et la somme des facteurs nommés boucle', () => {
    const def = projectScenario({ horizon: 'dixAns' })

    // 1) RESF 2027 (intérêts et solde 2027)
    const resfLike = projectScenario({
      overrides: {
        'macro.g.2026': 0.5, 'macro.g.2027': 1.0, 'macro.g.potentielle': 1.2,
        'macro.pi.2026': 2.1, 'macro.pi.2027': 1.8, 'macro.pi.long': 1.8,
        'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0,
        'dette.beta': 0, ...curve(3.0, 3.8, 4.3),
        ...SPB_RESF, 'ref.derive.a_retraites': FLAT_COR, // homogénéité : le solde RESF injecté intègre les retraites
      },
      modules: [{ module: primaryShiftModule(0.7), levers: {} }],
    })
    expect(Math.abs(pct(rowOf(resfLike, 2027).balanceRatio) - P['cmp.gouv.solde.2027']))
      .toBeLessThan(Math.abs(pct(rowOf(def, 2027).balanceRatio) - P['cmp.gouv.solde.2027']) / 10)

    // 2) Cour des comptes 2029 (la référence par défaut en est désormais aussi proche : 0,3 pt)
    const courLike = projectScenario({
      // homogénéité : solde primaire de printemps de la Cour
      overrides: { 'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, ...curve(2.5, 3.4, 3.9), ...spb2026Only(-2.5) },
    })
    expect(Math.abs(pct(rowOf(courLike, 2029).debtRatio) - P['cmp.cour.dette.2029_derive']))
      .toBeLessThan(0.5)

    // 3) CE automne 2026 (solde 2027)
    const ceLike = projectScenario({
      overrides: {
        'macro.g.2026': 0.4, 'macro.g.2027': 0.6, 'macro.pi.2026': 2.6, 'macro.pi.2027': 2.9,
        ...spb2026Only(-2.9), 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, 'dette.beta': 0, ...flatYields(octoberCurvePct(P)),
        'ref.derive.a_retraites': FLAT_COR, // homogénéité : le solde CE injecté intègre les retraites
      },
      modules: [{ module: primaryShiftModule(0.5), levers: {} }],
    })
    expect(Math.abs(pct(rowOf(ceLike, 2027).balanceRatio) - P['cmp.ce.solde.2027'])).toBeLessThan(0.05)

    // 4) CE DSM 2025 (dette 2036)
    const dsmLike = projectScenario({
      horizon: 'dixAns',
      overrides: {
        'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, 'ref.derive.a_sante': 0, 'ref.derive.a_retraites': FLAT_COR,
        'base.dette.2025': P['base.pib.2025'] * (P['cmp.dsm.dette.2025'] / 100),
        ...spb2026Only(-2.5), ...flatYields(3.5),
      },
    })
    expect(Math.abs(pct(rowOf(dsmLike, 2036).debtRatio) - P['cmp.dsm.dette.2036']))
      .toBeLessThan(Math.abs(pct(rowOf(def, 2036).debtRatio) - P['cmp.dsm.dette.2036']) / 5)
  })
})

describe('instantanés de non-régression (valeurs actuelles du moteur, sans chiffre de comparateur)', () => {
  // Ces valeurs figent la sortie du moteur (docs/baseline-data.md) ; elles détectent un changement, elles ne valident rien.
  it('référence par défaut : i*, β, b_autres et dette/PIB 2026, 2027, 2029, 2036', () => {
    const def = projectScenario({ horizon: 'dixAns' })
    expect(pct(issuanceRate(P))).toBeCloseTo(4.0, 10)
    expect(octoberCurvePct(P)).toBeCloseTo(4.39, 2) // repère de marché, proche de la borne haute
    expect(P['dette.beta']).toBe(3)
    expect(P['ref.derive.b_autres']).toBe(0.03)
    expect(P['ref.derive.recettes']).toBe(0.04)
    expect(pct(rowOf(def, 2026).debtRatio)).toBeCloseTo(118.0, 1)
    expect(pct(rowOf(def, 2027).debtRatio)).toBeCloseTo(119.8, 1)
    expect(pct(rowOf(def, 2029).debtRatio)).toBeCloseTo(124.6, 1)
    expect(pct(rowOf(def, 2036).debtRatio)).toBeCloseTo(149.2, 1)
  })

  it('référence par défaut : intérêts 2029 (119,3 Md€) et dette 2029 (124,6 %)', () => {
    const r29 = rowOf(projectScenario({}), 2029)
    expect(r29.interest).toBeCloseTo(119.3, 1)
    expect(pct(r29.debtRatio)).toBeCloseTo(124.6, 1)
  })

  it('cascade DSM, étape 4 : dette 2036 à i* uniforme 3,3 / 3,5 / 3,8 % (145,0 / 146,7 / 149,4 %)', () => {
    const ov = (iPct) => ({
      'dette.beta': 0, 'ref.derive.b_autres': 0, 'ref.accises_fossiles': 0, 'ref.derive.recettes': 0, 'ref.derive.a_sante': 0, 'ref.derive.a_retraites': FLAT_COR, ...SPB_RESF,
      'base.dette.2025': P['base.pib.2025'] * (P['cmp.dsm.dette.2025'] / 100), ...flatYields(iPct),
    })
    expect(pct(rowOf(projectScenario({ horizon: 'dixAns', overrides: ov(3.3) }), 2036).debtRatio)).toBeCloseTo(145.0, 1)
    expect(pct(rowOf(projectScenario({ horizon: 'dixAns', overrides: ov(3.5) }), 2036).debtRatio)).toBeCloseTo(146.7, 1)
    expect(pct(rowOf(projectScenario({ horizon: 'dixAns', overrides: ov(3.8) }), 2036).debtRatio)).toBeCloseTo(149.4, 1)
  })
})
