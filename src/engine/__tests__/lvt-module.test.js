import { describe, it, expect } from 'vitest'
import { LVT_MODULE, LVT_SCENARIO_CODES, LVT_START_T, LVT_START_YEAR, LVT_PARAM_IDS, lvtComponents } from '../lvt-module.js'
import { LVT_SCENARIOS, LVT_SCENARIO_BY_CODE, LVT_PRELEVEMENTS_SOCIAUX, LVT_LIGNES, LVT_SNAPSHOT_META, LVT_IMPOTS_FONCIERS_BATIS } from '../lvt-snapshot.js'
import { validateModuleDefinition, runModule } from '../modules.js'
import { resolveParams, PARAM_BY_ID } from '../params.js'
import { projectScenario, HORIZONS, START_YEAR } from '../project.js'
import { BLOCKS } from '../levers.js'

const P = resolveParams()
const PIB = P['base.pib.2025']

function makeContext(params = P, nYears = 30) {
  const years = Array.from({ length: nYears + 1 }, (_, t) => START_YEAR + t)
  return { startYear: START_YEAR, endYear: START_YEAR + nYears, nYears, years, gdpBase2025: params['base.pib.2025'], params }
}
const run = (scenario, offre_ocde = 0, params = P, nYears = 30) => runModule(LVT_MODULE, { scenario, offre_ocde }, makeContext(params, nYears))
const consolidated = (inst, t) => BLOCKS.reduce((s, b) => s + inst.aBlocks[b][t], 0)
const ACTIVE = [1, 2, 3, 4, 5]
/** Plein effet dès 2027 (D12, décision du 24 nov. 2026) : 0 en 2026, 1 ensuite. */
const on = (t) => (t >= LVT_START_T ? 1 : 0)

describe('rendements LVTShift (yields.json importé, commit de85827, 25 nov. 2026) : gardes de non-régression', () => {
  it('métadonnées datées', () => {
    expect(LVT_SNAPSHOT_META.commit).toBe('de85827')
    expect(LVT_SNAPSHOT_META.date).toBe('2026-11-25')
    expect(LVT_SNAPSHOT_META.anneeReference).toBe(2025)
  })
  const EXPECTED = {
    S1: [67.152, 50.507, 14.866, 1.779, 1.10],
    S2: [71.139, 50.507, 14.866, 5.766, 1.16],
    S2_IFI: [73.471, 50.507, 14.866, 8.098, 1.20],
    S3: [79.443, 50.507, 14.866, 14.07, 1.30],
    S3_IFI: [81.775, 50.507, 14.866, 16.402, 1.34],
  }
  for (const s of LVT_SCENARIOS) {
    it(`${s.id} : total, local, départemental, national, taux indicatif`, () => {
      const [total, local, dep, nat, taux] = EXPECTED[s.id]
      expect(s.total).toBe(total)
      expect(s.local).toBe(local)
      expect(s.departemental).toBe(dep)
      expect(s.national).toBe(nat)
      expect(s.tauxIndicatif).toBe(taux)
      // Niveaux au M€ près (8 déc. 2026) : leur somme égale le total publié par LVTShift.
      expect(Math.abs(s.local + s.departemental + s.national - s.total)).toBeLessThanOrEqual(1e-9)
    })
  }
  it('codes 1 à 5 dans l\'ordre du levier', () => {
    expect(LVT_SCENARIOS.map((s) => [s.code, s.id])).toEqual([[1, 'S1'], [2, 'S2'], [3, 'S2_IFI'], [4, 'S3'], [5, 'S3_IFI']])
    expect(LVT_SCENARIO_CODES).toEqual([0, 1, 2, 3, 4, 5])
  })
  it('prélèvements sociaux remplacés (D11) et lignes d\'impôts avec source et statut', () => {
    expect(LVT_PRELEVEMENTS_SOCIAUX.plusValues.montant).toBe(1.92)
    expect(LVT_PRELEVEMENTS_SOCIAUX.plusValues.annee).toBe(2024)
    expect(LVT_PRELEVEMENTS_SOCIAUX.revenusLocatifs.montant).toBe(3.5)
    expect(LVT_PRELEVEMENTS_SOCIAUX.revenusLocatifs.annee).toBe(2022)
    // Montants lus dans yields.json (reference_meur ou values_meur du millésime cité par la revue), en Md€, sans arrondi.
    const byId = Object.fromEntries(LVT_LIGNES.map((l) => [l.id, l.montant]))
    const attendu = { tfpb: 42.776, tfpnb: 0.266, annexes_tf: 0.9, thrs: 2.974, dmto_dep: 13.484, dmto_com: 3.155, frais_gestion: 1.779, pv_ir_ps: 2.8321, ifi: 2.332, loyers_ir_ps: 7.69 }
    expect(Object.keys(byId)).toEqual(Object.keys(attendu))
    for (const [id, v] of Object.entries(attendu)) expect(byId[id]).toBeCloseTo(v, 9)
    for (const l of LVT_LIGNES) {
      expect(l.url).toMatch(/^https:\/\//)
      expect(['relu', 'relu (secondaire)', 'LVTShift']).toContain(l.statut)
      expect(l.statutLVTShift.split(', ').every((x) => ['verified', 'derived', 'reported'].includes(x))).toBe(true)
      expect(BLOCKS).toContain(l.bloc)
    }
    expect(LVT_LIGNES.find((l) => l.id === 'ifi').scenarios).toEqual([3, 5])
    expect(LVT_LIGNES.find((l) => l.id === 'loyers_ir_ps').scenarios).toEqual([4, 5])
    expect(LVT_LIGNES.find((l) => l.id === 'tfpb').scenarios).toEqual([1, 2, 3, 4, 5])
  })
  it('impôts fonciers assis sur le sol et le bâti (D12) : taxe foncière bâtie, annexes, THRS et frais de gestion, sans TFPNB ni DMTO', () => {
    expect(LVT_IMPOTS_FONCIERS_BATIS.cles).toEqual(['tfpb', 'tf_annexes', 'tf_etat', 'thrs', 'thrs_etat'])
    expect(LVT_IMPOTS_FONCIERS_BATIS.montant).toBeCloseTo(48.08, 1)
    // Supprimés dans tous les scénarios.
    for (const s of LVT_SCENARIOS) for (const k of LVT_IMPOTS_FONCIERS_BATIS.cles) expect(s.lignes).toContain(k)
  })
})

describe('paramètres du module : gardes de non-régression', () => {
  it('valeurs, fourchettes et statuts', () => {
    const q = (id) => PARAM_BY_ID[id]
    expect(q('lvt.base_fonciere.2025').value).toBe(6122)
    expect([q('lvt.capi.part').value, q('lvt.capi.part').low, q('lvt.capi.part').high]).toEqual([0.80, 0.60, 1.00])
    expect(q('lvt.capi.part').status).toBe('sourcé (fourchette), centre choisi')
    expect(q('lvt.capi.part').source).toMatch(/retenu par Patrick le 24 nov. 2026/)
    expect(q('lvt.capi.part').explanation).toMatch(/retenu par Patrick/)
    expect([q('lvt.capi.taux_actualisation').value, q('lvt.capi.taux_actualisation').low, q('lvt.capi.taux_actualisation').high]).toEqual([3.5, 3, 4])
    expect(q('lvt.capi.taux_actualisation').source).toMatch(/calcul, non relu/)
    expect(q('lvt.ps.cle_etat').value).toBeCloseTo(7.5 / 17.2, 6)
    expect(q('lvt.ps.cle_etat').status).toBe('sourcé')
    expect(q('lvt.base_fonciere.2025').status).toBe('sourcé (calcul)')
    expect([q('lvt.ys.ocde_par_point').value, q('lvt.ys.ocde_par_point').low, q('lvt.ys.ocde_par_point').high]).toEqual([1.0, 0.25, 1.0])
    expect(q('lvt.ys.ocde_par_point').status).toBe('estimé (littérature)')
    expect(LVT_START_T).toBe(1)
    expect(LVT_START_YEAR).toBe(2027)
  })
  it('part du sol dans la valeur des biens : valeurs, fourchette, statut, source', () => {
    const q = PARAM_BY_ID['lvt.capi.part_sol']
    expect(q.value).toBe(4190 / (4190 + 4812 + 235))
    expect(q.low).toBe(3829 / (3829 + 4847 + 233))
    expect(q.high).toBe(0.60)
    expect(q.value).toBeCloseTo(0.454, 3)
    expect(q.low).toBeCloseTo(0.430, 3)
    expect(q.unit).toBe('part')
    expect(q.status).toBe('sourcé (calcul)')
    expect(q.source).toMatch(/Insee Première n° 2135/)
    expect(q.source).toMatch(/Insee Première n° 2028/)
    expect(q.source).toMatch(/15 et 85 %/)
    expect(q.source).toMatch(/choix de l'implémentation/)
    expect(P['lvt.capi.part_sol']).toBe(q.value)
    expect(LVT_PARAM_IDS).toContain('lvt.capi.part_sol')
    expect(PARAM_BY_ID['lvt.capi.part'].source).toMatch(/symétrie, décision du 24 nov. 2026/)
  })
})

describe('LVT_MODULE : contrat de module', () => {
  it('valide validateModuleDefinition, statut « estimé (analyse interne) », inactif par défaut', () => {
    expect(validateModuleDefinition(LVT_MODULE)).toEqual([])
    expect(LVT_MODULE.statut).toBe('estimé (analyse interne)')
    expect(LVT_MODULE.leviers.map((l) => [l.id, l.defaut])).toEqual([['scenario', 0], ['offre_ocde', 0]])
    const text = LVT_MODULE.explications.join(' ')
    expect(text).toMatch(/répartition/)
    expect(text).toMatch(/Aucune estimation de l'effet sur le PIB français/)
    expect(text).toMatch(/D11/)
    expect(text).toMatch(/D12/)
  })
  it('code 0 (et valeurs non valides) : aucun effet, aucun flux', () => {
    for (const v of [0, NaN, -3, 0.4, undefined]) {
      const inst = runModule(LVT_MODULE, { scenario: v }, makeContext())
      for (const b of BLOCKS) expect(inst.aBlocks[b].every((x) => x === 0)).toBe(true)
      expect(inst.flux).toEqual([])
      expect(inst.mByYear.every((m) => m === 0)).toBe(true)
    }
    // Hors bornes : ramené dans [0, 5] par moduleLeverValues (99 -> 5 = S3 avec IFI) ; non entier : arrondi.
    expect(run(99).flux).toEqual(run(5).flux)
    expect(run(3.6).flux).toEqual(run(4).flux)
  })
  it('theta nul, rien en 2026, effet dès 2027', () => {
    for (const c of ACTIVE) {
      const inst = run(c)
      expect(inst.theta.every((x) => x === 0)).toBe(true)
      for (const b of BLOCKS) expect(inst.aBlocks[b][0]).toBe(0)
    }
    expect(run(4).aBlocks.securiteSociale[1]).toBeLessThan(0)
  })
})

describe('D11 et rendement égal : a par bloc', () => {
  const P0 = resolveParams({ 'lvt.capi.part': 0 }) // capitalisation neutralisée
  for (const c of ACTIVE) {
    it(`${LVT_SCENARIO_BY_CODE[c].id} : somme consolidée des a hors capitalisation nulle chaque année ; a(locales) = 0`, () => {
      const inst = run(c, 0, P0)
      inst.aBlocks.centrales.forEach((_, t) => expect(Math.abs(consolidated(inst, t))).toBeLessThan(1e-15))
      expect(inst.aBlocks.locales.every((x) => x === 0)).toBe(true)
      // Avec la capitalisation centrale : l'écart au consolidé est exactement la capitalisation.
      const full = run(c)
      const k = lvtComponents(c, P)
      full.aBlocks.centrales.forEach((_, t) => expect(consolidated(full, t)).toBeCloseTo(k.capitalisation / PIB * on(t), 12))
      // Capitalisation par niveau, au prorata du produit : locales = (local + départemental) / total, centrales = national / total.
      const s = LVT_SCENARIO_BY_CODE[c]
      const tot = s.local + s.departemental + s.national
      full.aBlocks.locales.forEach((v, t) => expect(v).toBeCloseTo(k.capitalisation * (s.local + s.departemental) / tot / PIB * on(t), 12))
      expect(k.capiLocales + k.capiCentrales).toBeCloseTo(k.capitalisation, 12)
      expect(full.aBlocks.locales[5]).toBeLessThan(0)
    })
  }
  it('signe et ampleur du transfert sécurité sociale → État', () => {
    expect(run(1).aBlocks.securiteSociale.every((x) => x === 0)).toBe(true)
    const secu = (c) => -run(c, 0, P0).aBlocks.securiteSociale[5] * PIB
    const cle = 1 - 7.5 / 17.2
    expect(secu(2)).toBeCloseTo(1.92 * cle, 6) // ≈ 1,1 Md€
    expect(secu(3)).toBeCloseTo(1.92 * cle, 6)
    expect(secu(4)).toBeCloseTo((1.92 + 3.5) * cle, 6) // ≈ 3,1 Md€
    expect(secu(5)).toBeCloseTo((1.92 + 3.5) * cle, 6)
    expect(secu(4)).toBeGreaterThan(3.0)
    expect(secu(4)).toBeLessThan(3.2)
    expect(secu(2)).toBeGreaterThan(1.0)
    expect(secu(2)).toBeLessThan(1.2)
    // Dans la fourchette 1,1–3,4 Md€ de la revue (§2.4)
    for (const c of [2, 3, 4, 5]) {
      expect(secu(c)).toBeGreaterThanOrEqual(1.0)
      expect(secu(c)).toBeLessThanOrEqual(3.4)
      expect(run(c, 0, P0).aBlocks.centrales[5]).toBeCloseTo(-run(c, 0, P0).aBlocks.securiteSociale[5], 15)
    }
  })
})

describe('flux bruts (affichage seulement)', () => {
  for (const c of ACTIVE) {
    it(`${LVT_SCENARIO_BY_CODE[c].id} : la taxe créée égale les impôts supprimés et le total du scénario`, () => {
      const s = LVT_SCENARIO_BY_CODE[c]
      const { flux } = run(c)
      const cree = flux.filter((f) => f.montant > 0).reduce((a, f) => a + f.montant, 0)
      const supprime = flux.filter((f) => f.montant < 0).reduce((a, f) => a + f.montant, 0)
      expect(cree * PIB).toBeCloseTo(s.local + s.departemental + s.national, 9)
      expect(Math.abs(cree * PIB - s.total)).toBeLessThanOrEqual(0.1 + 1e-9) // total publié (arrondi au dixième)
      expect(cree + supprime).toBeCloseTo(0, 12)
      // Somme nette des flux par bloc = a hors capitalisation du bloc (D11)
      const inst = run(c, 0, resolveParams({ 'lvt.capi.part': 0 }))
      for (const b of BLOCKS) {
        const net = flux.filter((f) => f.bloc === b).reduce((a, f) => a + f.montant, 0)
        expect(net).toBeCloseTo(inst.aBlocks[b][5], 12)
      }
      // Le bloc local reçoit des flux (D9)
      expect(flux.filter((f) => f.bloc === 'locales').length).toBe(4)
    })
  }
})

describe('D12 : tous les impôts supprimés reviennent dans les prix (décision du 30 déc. 2026)', () => {
  it('part du bâti qui reste dans son prix : valeur, fourchette, statut, source', () => {
    const q = PARAM_BY_ID['lvt.capi.part_bati_retenue']
    expect([q.value, q.low, q.high, q.status]).toEqual([0.5, 0, 1, 'estimé (analyse interne)'])
    expect(q.source).toMatch(/Aucune source trouvée/)
    expect(LVT_PARAM_IDS).toContain('lvt.capi.part_bati_retenue')
  })
  for (const c of ACTIVE) {
    it(`${LVT_SCENARIO_BY_CODE[c].id} : le nouveau prix du sol vérifie l'équation d'équilibre, à taux de taxe fixé`, () => {
      const base = P['lvt.base_fonciere.2025']
      const r = P['lvt.capi.taux_actualisation'] / 100
      for (const part of [0.60, 0.80, 1.00]) {
        const k = lvtComponents(c, P, { capiPart: part })
        // Prix = prix initial + part × (impôts supprimés qui reviennent au sol − taxe payée au nouveau prix) / r
        const prix = base * (1 - k.partSolPerdue)
        const taxe = k.totalNouvelle * prix / base
        expect(prix).toBeCloseTo(base + part * (k.totalNouvelle - k.resteBati - taxe) / r, 6)
        expect(k.capitalisation).toBeCloseTo(taxe - k.totalNouvelle, 9)
        expect(k.capitalisation).toBeCloseTo(k.capiBrute + k.capiInverse, 9)
        expect(k.capitalisation).toBeLessThan(0)
        expect(k.capiInverse).toBeGreaterThan(0)
        // Sol et bâti ensemble : la valeur totale ne change que de la baisse de taxe due à la baisse du prix du sol.
        expect(base * -k.partSolPerdue + k.valeurBati).toBeCloseTo(part * -k.capitalisation / r, 6)
        expect(k.capiLocales + k.capiCentrales).toBeCloseTo(k.capitalisation, 12)
        expect(k.capiLocales).toBeCloseTo(k.capitalisation * (k.local + k.departemental) / k.totalNouvelle, 12)
      }
    })
  }
  it('valeurs centrales : baisse du prix du sol et perte de produit en % du PIB', () => {
    const attendu = { 1: [3.92, -0.088], 2: [3.87, -0.092], 3: [3.85, -0.095], 4: [3.78, -0.100], 5: [3.76, -0.103] }
    for (const c of ACTIVE) {
      const k = lvtComponents(c, P)
      expect(k.resteBati).toBeCloseTo(0.5 * (1 - P['lvt.capi.part_sol']) * LVT_IMPOTS_FONCIERS_BATIS.montant, 12)
      expect(k.partSolPerdue * 100).toBeCloseTo(attendu[c][0], 2)
      expect(k.capitalisation / PIB * 100).toBeCloseTo(attendu[c][1], 3)
    }
  })
  it('la perte croît avec la part du bâti retenue ; nulle si tout revient au sol, si la part du sol vaut 1 ou sans capitalisation', () => {
    for (const c of ACTIVE) {
      const perte = (o) => -lvtComponents(c, P, o).capitalisation
      expect(perte({ batiRetenue: 1 })).toBeGreaterThan(perte({}))
      expect(perte({ batiRetenue: 1 }) / PIB * 100).toBeLessThan(0.21)
      for (const o of [{ batiRetenue: 0 }, { partSol: 1 }, { capiPart: 0 }, { tauxPct: 0 }]) expect(perte(o)).toBeCloseTo(0, 15)
      // Hors bornes : ramenés dans [0, 1].
      expect(perte({ batiRetenue: 5 })).toBe(perte({ batiRetenue: 1 }))
      expect(perte({ partSol: 5 })).toBeCloseTo(0, 15)
      expect(perte({ partSol: -1 })).toBe(perte({ partSol: 0 }))
    }
    const inst = run(3, 0, resolveParams({ 'lvt.capi.part_bati_retenue': 0 }))
    expect(inst.aBlocks.locales.every((v) => v === 0)).toBe(true)
    expect(inst.explications.join(' ')).toMatch(/aucun effet sur le prix du sol/)
  })
  it('plein effet dès 2027, sans montée en charge ; rien en 2026', () => {
    for (const c of ACTIVE) {
      const inst = run(c, 0, P)
      const k = lvtComponents(c, P)
      expect(consolidated(inst, 0)).toBe(0)
      for (const t of [1, 2, 3, 10, 30]) expect(consolidated(inst, t) * PIB).toBeCloseTo(k.capitalisation, 9)
      expect(inst.aBlocks.locales[1]).toBeCloseTo(inst.aBlocks.locales[5], 15)
      expect(inst.aBlocks.centrales[1]).toBeCloseTo(inst.aBlocks.centrales[5], 15)
    }
    const text = run(4).explications.join(' ')
    expect(text).toMatch(new RegExp(`dès ${LVT_START_YEAR}`))
    expect(LVT_MODULE.explications.join(' ')).toMatch(/anticipent/)
    expect(LVT_MODULE.explications.join(' ')).toMatch(/Høj et al\. 2018/)
    expect(LVT_MODULE.explications.join(' ')).toMatch(/Palmon et Smith 1998/)
    expect(LVT_MODULE.explications.join(' ')).not.toMatch(/montée en charge sur/)
  })
  it('explications : tous les impôts supprimés, symétrie, part du sol et du bâti, hypothèse sans source', () => {
    const text = LVT_MODULE.explications.join(' ')
    expect(text).toMatch(/tous les impôts supprimés, locaux et nationaux/)
    expect(text).toMatch(/même part dans les deux sens/)
    expect(text).toMatch(/milieu retenu faute de source/)
    expect(text).not.toMatch(/n'est pas modélisée, pas plus/)
    expect(run(1).explications.join(' ')).toMatch(/Le sol, qui porte toute la nouvelle taxe, perd 3,9 %/)
  })
  it('aucun multiplicateur de demande, même avec capitalisation (effet de richesse non modélisé)', () => {
    for (const c of ACTIVE) expect(run(c).mByYear.every((m) => m === 0)).toBe(true)
    expect(LVT_MODULE.explications.join(' ')).toMatch(/effet de richesse/)
  })
})

describe('yS : bas ≤ central ≤ haut, central nul (D2), haut désactivé par défaut', () => {
  it('sans l\'option : yS nul partout ; avec : haut = borne OCDE pour S2 et S3, 0 pour S1', () => {
    for (const c of ACTIVE) {
      const off = run(c, 0)
      for (const k of ['bas', 'central', 'haut']) expect(off.yS[k].every((v) => v === 0)).toBe(true)
      const on = run(c, 1)
      on.yS.bas.forEach((b, t) => {
        expect(b).toBe(0)
        expect(on.yS.central[t]).toBe(0)
        expect(b).toBeLessThanOrEqual(on.yS.central[t])
        expect(on.yS.central[t]).toBeLessThanOrEqual(on.yS.haut[t])
      })
    }
    expect(run(1, 1).yS.haut.every((v) => v === 0)).toBe(true)
    // Revue §4.3 : S2 sans IFI +0,31 %, S3 avec IFI +1,1 % (prélèvements ≈ 1 290 Md€ ; ici fisc.eps_offre × PIB ≈ 1 304 Md€)
    expect(run(2, 1).yS.haut.at(-1) * 100).toBeCloseTo(0.31, 1)
    expect(run(5, 1).yS.haut.at(-1) * 100).toBeCloseTo(1.12, 2)
    // Montée en charge offre.lag.lvt (12 ans) / offre.t0.lvt (1 an) : rien avant 2028
    expect(run(5, 1).yS.haut[1]).toBe(0)
    expect(run(5, 1).yS.haut[2]).toBe(0)
    expect(run(5, 1).yS.haut[3]).toBeGreaterThan(0)
  })
})

describe('intégration au moteur : projectScenario', () => {
  it('chaque scénario, chaque horizon, chaque cas, avec et sans option OCDE : aucune valeur non finie', () => {
    for (const horizon of Object.keys(HORIZONS)) {
      for (const scenario of LVT_SCENARIO_CODES) {
        for (const ysCase of ['bas', 'central', 'haut']) {
          for (const offre_ocde of [0, 1]) {
            const r = projectScenario({ horizon, ysCase, modules: [{ module: LVT_MODULE, levers: { scenario, offre_ocde } }] })
            for (const row of r.total) {
              for (const k of ['gdp', 'balance', 'debt', 'debtRatio', 'interest', 'unemployment', 'primaryBalance']) expect(Number.isFinite(row[k])).toBe(true)
            }
            for (const b of BLOCKS) for (const row of r.blocks[b]) {
              expect(Number.isFinite(row.balance)).toBe(true)
              for (const f of row.moduleFlux) expect(Number.isFinite(f.montant)).toBe(true)
            }
          }
        }
      }
    }
  })
  it('inactif par défaut : la référence est inchangée', () => {
    for (const horizon of Object.keys(HORIZONS)) {
      const ref = projectScenario({ horizon })
      const off = projectScenario({ horizon, modules: [{ module: LVT_MODULE, levers: {} }] })
      expect(off.total.map((r) => r.balance)).toEqual(ref.total.map((r) => r.balance))
      expect(off.total.map((r) => r.debt)).toEqual(ref.total.map((r) => r.debt))
      for (const b of BLOCKS) expect(off.blocks[b].map((r) => r.balance)).toEqual(ref.blocks[b].map((r) => r.balance))
    }
  })
  it('S3 : solde de la sécurité sociale dégradé, État amélioré du même montant hors capitalisation ; flux locaux affichés', () => {
    const overrides = { 'lvt.capi.part': 0 }
    const ref = projectScenario({ overrides })
    const r = projectScenario({ overrides, modules: [{ module: LVT_MODULE, levers: { scenario: 4 } }] })
    const t = 5
    const dSecu = r.blocks.securiteSociale[t].leversExAnte - ref.blocks.securiteSociale[t].leversExAnte
    const dEtat = r.blocks.centrales[t].leversExAnte - ref.blocks.centrales[t].leversExAnte
    expect(dSecu).toBeLessThan(0)
    expect(dEtat).toBeCloseTo(-dSecu, 9)
    expect(r.total[t].balance).toBeCloseTo(ref.total[t].balance, 6)
    expect(r.blocks.locales[t].moduleFlux.length).toBe(4)
    expect(r.blocks.locales[0].moduleFlux.length).toBe(0)
  })
  it('fisc.eps_offre = 0 : ysHaut retombe à 0 sans Infinity ni NaN', () => {
    const k = lvtComponents(5, resolveParams({ 'fisc.eps_offre': 0 }))
    expect(k.ysHaut).toBe(0)
    expect(Number.isFinite(k.ysHaut)).toBe(true)
  })
})
