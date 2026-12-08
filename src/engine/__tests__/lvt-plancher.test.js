// Plancher de la capitalisation nette (D12), de bout en bout. Aucun jeu de données réel ne le déclenche depuis le 8 déc. 2026
// (à part du sol 1, impôts supprimés = taxe nationale additionnelle au M€ près). On remplace donc l'instantané par une copie où
// l'IFI supprimé vaut 1 Md€ de plus : en S2 avec IFI, impôts supprimés (7,319) > taxe additionnelle (6,319) à part du sol 1.
import { describe, it, expect, vi } from 'vitest'

vi.mock('../lvt-snapshot.js', async (importOriginal) => {
  const orig = await importOriginal()
  const supprimes = orig.LVT_IMPOTS_NATIONAUX_SUPPRIMES.map((l) => (l.id === 'ifi' ? { ...l, montant: l.montant + 1 } : l))
  return { ...orig, LVT_IMPOTS_NATIONAUX_SUPPRIMES: Object.freeze(supprimes) }
})

const { LVT_MODULE, LVT_START_T, lvtComponents } = await import('../lvt-module.js')
const { runModule } = await import('../modules.js')
const { resolveParams } = await import('../params.js')
const { START_YEAR } = await import('../project.js')

const nYears = 10
const ctx = (P) => ({
  startYear: START_YEAR, endYear: START_YEAR + nYears, nYears,
  years: Array.from({ length: nYears + 1 }, (_, t) => START_YEAR + t), gdpBase2025: P['base.pib.2025'], params: P,
})

describe('plancher D12 de bout en bout (instantané modifié : IFI supprimé + 1 Md€)', () => {
  const P = resolveParams({ 'lvt.capi.part_sol': 1 })
  it('lvtComponents : plancher actif, aucune perte ni gain inscrit, par niveau', () => {
    const k = lvtComponents(3, P)
    expect(k.impotsSupprimes).toBeCloseTo(7.319, 9)
    expect(k.nationalAdditionnel).toBeCloseTo(6.319, 9)
    expect(k.capiInverse).toBeGreaterThan(-k.capiBrute)
    expect(k.plancher).toBe(true)
    expect(k.partAssiettePerdue).toBe(0)
    expect(k.capitalisation).toBe(0)
    expect(k.capiLocales).toBe(0)
    expect(k.capiCentrales).toBe(0)
  })
  it('runModule : a(locales) nul, explication signale le plancher', () => {
    const inst = runModule(LVT_MODULE, { scenario: 3, offre_ocde: 0 }, ctx(P))
    expect(inst.aBlocks.locales.every((v) => v === 0)).toBe(true)
    expect(inst.explications.join(' ')).toMatch(/plancher : aucun gain inscrit/)
    // Hors plancher (part du sol centrale), la perte nette reste négative : la modification ne touche que le cas extrême.
    expect(lvtComponents(3, resolveParams({})).capitalisation).toBeLessThan(0)
    expect(LVT_START_T).toBe(1)
  })
})
