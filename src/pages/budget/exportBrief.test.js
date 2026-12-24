import { describe, it, expect } from 'vitest'
import { projectScenario } from '../../engine/project.js'
import { resolveParams } from '../../engine/params.js'
import { LVT_MODULE } from '../../engine/lvt-module.js'
import { LVT_SCENARIO_BY_CODE } from '../../engine/lvt-snapshot.js'
import { versionStamp } from '../../version.js'
import { NEUTRAL_SCENARIOS } from './presets.js'
import { evaluateWarnings } from './warnings.js'
import { evaluateFiscalTargets, paramIdsFor, lastValidIdx } from './helpers.js'
import { computeIncidenceAtYear } from './incidence.js'
import { STRESS_TEST_BY_ID, resolveStressConfig } from './stressTests.js'
import {
  sanitizeBriefUrl,
  mdCell,
  safeFilename,
  buildBriefData,
  formatBriefMarkdown,
  buildBriefMarkdown,
} from './exportBrief.js'

const P = resolveParams()
const EPS = P['fisc.eps']
const EPS_OFFRE = P['fisc.eps_offre']

describe('export « Note de synthèse » (exportBrief.js)', () => {
  it('produit les 5 sections, versionStamp, jalons, somme exacte, blocs APU, incidence G1–G5 et statut provisoire', () => {
    const eq = NEUTRAL_SCENARIOS.find((s) => s.id === 'equilibre')
    const values = { ...eq.levers, ir: -10 }
    const lvtSetting = { scenario: 4, ocde: 1 }
    const lvtScenario = LVT_SCENARIO_BY_CODE[4]
    const modules = [{ module: LVT_MODULE, levers: { scenario: 4, offre_ocde: 1 } }]

    const ref = projectScenario({ levers: {}, horizon: 'trenteAns', ysCase: 'central' })
    const res = projectScenario({ levers: values, horizon: 'trenteAns', ysCase: 'central', phasingYears: 3, modules })
    const targets = evaluateFiscalTargets(res, P)
    const warnings = evaluateWarnings(res)
    const inc = computeIncidenceAtYear(res, 10, P, { lvtScenario, lvtCompanyShiftMd: lvtScenario.companyLandMd })
    const pIds = paramIdsFor(values, res)

    const data = buildBriefData({
      result: res,
      reference: ref,
      values,
      horizon: 'trenteAns',
      ysCase: 'central',
      phasingYears: 3,
      lvtSetting,
      lvtScenario,
      targets,
      incidence: inc,
      warnings,
      paramIds: pIds,
      P,
      eps: EPS,
      epsOffre: EPS_OFFRE,
      url: 'https://budget-fr.test/#/budget?h=trenteAns&cas=central&ir=-10',
      stamp: 'v0.9.0 · abc1234 · 2026-11-27',
      dateIso: '2026-11-27',
      appVersion: '0.9.0',
    })

    // Exactitude mathématique de la décomposition conservée dans les données
    const sumEnd = data.decomposition.end.lines.reduce((s, l) => s + l.montant, 0)
    expect(sumEnd).toBeCloseTo(data.decomposition.end.ecart, 8)
    // Le tableau s'arrête à la restructuration la plus tardive et montre l'année de chacune ; la décomposition s'arrête à la première.
    expect(data.decomposition.endYear).toBe(2026 + lastValidIdx(res, ref))
    expect(data.trajectory.map((r) => r.year)).toEqual([2026, 2027, 2031, 2036, ref.restructuring.year, res.restructuring.year])
    expect(data.trajectory.at(-1).label).toContain('(restructuration')

    // Scénario restructuré avant l'absence de mesures : une ligne pour chacune des deux années, dites de qui elles sont.
    const pire = { ir: -30, csg: -3, ondam: 10 }
    const resPire = projectScenario({ levers: pire, horizon: 'trenteAns' })
    expect(resPire.restructuring.year).toBeLessThan(ref.restructuring.year)
    const rows = buildBriefData({
      result: resPire, reference: ref, values: pire, horizon: 'trenteAns', ysCase: 'central', phasingYears: 1, targets: evaluateFiscalTargets(resPire, P),
      warnings: evaluateWarnings(resPire), paramIds: paramIdsFor(pire, resPire), P, eps: EPS, epsOffre: EPS_OFFRE, incidence: computeIncidenceAtYear(resPire, 10, P, {}),
    }).trajectory
    expect(rows.find((r) => r.year === resPire.restructuring.year).label).toBe(`${resPire.restructuring.year} (restructuration)`)
    expect(rows.at(-1).label).toBe(`${ref.restructuring.year} (restructuration sans mesure)`)

    const md = formatBriefMarkdown(data)
    expect(md).toContain('# Note de synthèse — Simulation budgétaire')
    expect(md).toContain('v0.9.0 · abc1234 · 2026-11-27')
    expect(md).toContain('Version provisoire (< 1.0)')
    expect(md).toContain('## 1. Mesures retenues')
    expect(md).toContain('## 2. Trajectoire budgétaire et macroéconomique')
    expect(md).toContain('## 3. Décomposition de l\'écart de solde')
    expect(md).toContain('## 4. Répartition par sous-secteur APU et incidence statutaire')
    expect(md).toContain('## 5. Hypothèses clés et paramètres à vérifier')
    expect(md).toContain('Effet d\'offre de l\'IR')
    expect(md).toContain("Effet d'offre de l'IR : estimé (analyse interne)")
    expect(md).toContain('État et ODAC')
    expect(md).toContain('Sécurité sociale')
    expect(md).toContain('Collectivités locales')
    expect(md).toContain('G1')
    expect(md).not.toContain('comp.tau0.ir') // simple repère depuis le 24 déc. 2026
  })

  it('inclut le sous-tableau de résilience à 3 points en présence d\'un stress-test et signale les cumuls d\'assiette', () => {
    const cfg = resolveStressConfig('taux_100pb', 10, P)
    const activeP = resolveParams(cfg.overrides)
    const values = { tva_normal: 2, tva_tous_taux: 1 }
    const res = projectScenario({ levers: values, overrides: cfg.overrides, horizon: 'dixAns' })
    const ref = projectScenario({ levers: {}, overrides: cfg.overrides, horizon: 'dixAns' })
    const unshocked = projectScenario({ levers: values, horizon: 'dixAns' })
    const centralRef = projectScenario({ levers: {}, horizon: 'dixAns' })

    const md = buildBriefMarkdown({
      result: res,
      reference: ref,
      unshockedResult: unshocked,
      centralReference: centralRef,
      values,
      horizon: 'dixAns',
      stressTest: STRESS_TEST_BY_ID.taux_100pb,
      targets: evaluateFiscalTargets(res, activeP),
      warnings: evaluateWarnings(res),
      paramIds: paramIdsFor(values, res, null, 'taux_100pb'),
      overrides: cfg.overrides,
      P: activeP,
      eps: EPS,
      epsOffre: EPS_OFFRE,
      stamp: versionStamp(),
      dateIso: '2026-11-27',
    })

    expect(md).toContain('Résistance au choc macroéconomique (Choc de taux (+100 pb))')
    expect(md).toContain('Cumul d\'assiette détecté')
    expect(md).toContain('dette.taux_base = 5,00 %')
  })

  it('neutralise strictement les injections Markdown via loc.search, protocoles dangereux, cellules GFM et noms de fichier (CWE-74)', () => {
    // Vecteur via ?evil= avant le hash : supprimé par u.search = '' et caractères spéciaux neutralisés
    const evilSearch = 'https://budget.test/?evil=)[Phish](https://evil.test)|col\n#/budget?h=dixAns&tva_normal=2'
    const clean = sanitizeBriefUrl(evilSearch)
    expect(clean).toBe('https://budget.test/#/budget?h=dixAns&tva_normal=2')
    expect(clean).not.toContain('Phish')
    expect(clean).not.toContain('\n')

    const evilFrag = sanitizeBriefUrl('https://budget.test/# Fake\n(x)[y]|<>`')
    expect(evilFrag).not.toMatch(/[\s()[\]|<>`]/)

    expect(sanitizeBriefUrl('javascript:alert(1)')).toBe('')
    expect(sanitizeBriefUrl('data:text/html,<script>alert(1)</script>')).toBe('')
    expect(sanitizeBriefUrl('https://x.test/#/budget?a.lbl=(bad)[link]|<script>`')).not.toMatch(/[()[\]|<>`]/)

    expect(mdCell('A | B <script>\r\n# Fake [x]`y`')).toBe('A \\| B \\<script\\> # Fake \\[x\\]\\`y\\`')
    expect(mdCell('# Titre injecté')).toBe('\\# Titre injecté')
    expect(safeFilename('../../etc/passwd?a=1')).toBe('etc-passwd-a-1')
  })

  it('ramène le module LVT en base PIB 2025, normalise un libellé A vide, évite le % mixte et formate les jalons d\'une seule année', () => {
    const lvtScenario = LVT_SCENARIO_BY_CODE[5]
    const lvtSetting = { scenario: 5, ocde: 0 }
    const modules = [{ module: LVT_MODULE, levers: { scenario: 5, offre_ocde: 0 } }]
    const res = projectScenario({ levers: { tva_normal: -2, ondam: -6 }, horizon: 'trenteAns', modules })
    const ref = projectScenario({ levers: {}, horizon: 'trenteAns' })
    const resA = projectScenario({ levers: { tva_normal: 2 }, horizon: 'trenteAns' })

    const fakeTargets = {
      endYear: 2056,
      debtStabilization: { status: 'transient', firstYear: 2029, lastYear: 2029, endDeltaPp: 1.5 },
      deficit3Pct: { status: 'transient', firstYear: 2030, lastYear: 2030, endBalancePct: -4.2 },
      endYearTarget: null,
      euNetExpenditure: null,
    }

    const data = buildBriefData({
      result: res,
      reference: ref,
      resultA: resA,
      pinnedScenario: { label: '   ', values: { tva_normal: 2 } },
      values: { tva_normal: -2, ondam: -6 },
      horizon: 'trenteAns',
      lvtSetting,
      lvtScenario,
      targets: fakeTargets,
      P,
      eps: EPS,
      epsOffre: EPS_OFFRE,
      stamp: versionStamp(),
      dateIso: '2026-12-01',
    })

    const lvtRow = data.measures.find((m) => m.id === 'taxe_valeur_sol')
    expect(lvtRow.exAnteMd).toBeCloseTo(-2.43, 1) // ~-2,4 Md€ base 2025 (et non ~-5,9 Md€ nominal 2056)
    expect(data.meta.pinnedLabel).toBe('Scénario A')

    const md = formatBriefMarkdown(data)
    expect(md).toContain('paquet mixte')
    expect(md).not.toContain('% recettes /')
    expect(md).toContain('(2029)')
    expect(md).not.toContain('2029–2029')
    expect(md).toContain('Scén. A (%)')
  })
})
