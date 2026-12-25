import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LEVER_BY_ID } from './levers.js'
import { PARAMS } from './params.js'
import { SUPPLY_EFFECTS } from './supply.js'
import { SHARED_YEARS, STANDARD_REFORMS, buildSharedAssumptions, serializeSharedAssumptions } from './shared-export.js'

const FILE = JSON.parse(readFileSync(new URL('../../public/data/economic-assumptions.json', import.meta.url), 'utf8'))
const built = buildSharedAssumptions()

/** Chemins où deux contenus diffèrent (nombres : tolérance 2e-6, soit le dernier chiffre arrondi). */
function differences(a, b, path = '') {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 2e-6 ? [] : [`${path} : ${a} / ${b}`]
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => differences(a[k], b[k], `${path}/${k}`))
  }
  return a === b ? [] : [`${path} : ${a} / ${b}`]
}

describe('fichier partagé des hypothèses économiques', () => {
  it('est à jour (sinon : npm run export:assumptions)', () => {
    expect(differences(FILE, built)).toEqual([])
  })

  it('contient tout le catalogue et chaque mesure ayant un effet d\'offre non nul', () => {
    expect(Object.keys(FILE.parametres)).toEqual(PARAMS.map((p) => p.id))
    for (const { lever } of SUPPLY_EFFECTS) expect(FILE.effets_pib).toHaveProperty(lever)
    for (const [id, e] of Object.entries(FILE.effets_pib)) {
      expect(e.unite).toBe(LEVER_BY_ID[id].unite)
      if (e.signe_incertain) { expect(e.offre.low).toBeLessThan(0); expect(e.offre.high).toBeGreaterThan(0); continue }
      for (const canal of [e.offre, e.emploi].filter(Boolean)) {
        expect(Math.abs(canal.low)).toBeLessThanOrEqual(Math.abs(canal.value))
        expect(Math.abs(canal.value)).toBeLessThanOrEqual(Math.abs(canal.high))
      }
    }
  })

  it('exemple chiffré : +1 point de CSG retire 0,34 % (offre) et 0,16 % (emploi) de PIB, soit 0,49 %', () => {
    const { offre, emploi } = FILE.effets_pib.csg
    expect(offre.value).toBeCloseTo(-0.335, 3)
    expect(emploi.value).toBeCloseTo(-0.157, 3)
    expect(offre.value + emploi.value).toBeCloseTo(-0.493, 3)
  })

  it('les effets publiés redonnent le PIB à long terme calculé par le moteur', () => {
    for (const { id, levers } of STANDARD_REFORMS) {
      const [[lever, x]] = Object.entries(levers)
      const e = FILE.effets_pib[lever]
      const attendu = x * ((e?.offre.value ?? 0) + (e?.emploi?.value ?? 0))
      const calcule = FILE.reformes_types.find((r) => r.id === id).ecarts.at(-1).pib_pct
      expect(Math.abs(calcule - attendu), id).toBeLessThan(0.005) // reste : effet de demande, presque éteint en 2056
    }
  })

  it('donne l\'année d\'entrée en vigueur : 2027, sauf l\'âge légal (2028 pour une hausse, 2029 pour une baisse)', () => {
    for (const [id, e] of Object.entries(FILE.effets_pib)) {
      expect(e.debut, id).toEqual(id === 'age_legal' ? { hausse: 2028, baisse: 2029 } : { hausse: 2027, baisse: 2027 })
    }
  })

  it('pertes de long terme : 10 % de l\'IR (évitement, même part en hausse et en baisse) et 6 % de la CSG (microsimulation)', () => {
    const p = FILE.pertes_long_terme
    expect(p.ir.hausse).toBeCloseTo(0.10, 6)
    expect(p.ir.baisse).toBeCloseTo(0.10, 6)
    expect(p.csg.hausse).toBeCloseTo(0.0575, 4)
    expect(p.is.hausse).toBeGreaterThan(2 * p.is.baisse) // une baisse d'IS fait revenir moins de bénéfices qu'une hausse n'en fait partir
    for (const [id, { hausse, baisse }] of Object.entries(p)) for (const v of [hausse, baisse].filter((x) => x !== null)) {
      expect(v, id).toBeGreaterThanOrEqual(0)
      expect(v, id).toBeLessThan(1)
    }
  })

  it('définit chacune de ses rubriques', () => {
    const rubriques = Object.keys(FILE).filter((k) => typeof FILE[k] === 'object' && k !== 'definitions')
    expect(Object.keys(FILE.definitions)).toEqual(rubriques)
  })

  it('donne les résultats à 1, 5, 10 et 30 ans et une trajectoire de référence annuelle', () => {
    for (const r of FILE.reformes_types) expect(r.ecarts.map((e) => e.annee)).toEqual(SHARED_YEARS)
    expect(FILE.reference.map((r) => r.annee)).toEqual(Array.from({ length: 31 }, (_, t) => 2026 + t))
  })

  it('donne l\'année de restructuration et ne publie plus la dette ensuite', () => {
    expect(FILE.restructuration).toEqual({ calme: 2049, panique: 2043 })
    for (const r of FILE.reference) {
      expect(r.dette_pct === null, r.annee).toBe(r.annee > 2049)
      expect(r.taux_emission_pct === null, r.annee).toBe(r.annee > 2049)
      expect(Number.isFinite(r.pib_md) && Number.isFinite(r.solde_primaire_pct)).toBe(true)
    }
    for (const { id, ecarts, restructuration } of FILE.reformes_types) {
      expect(restructuration.panique, id).toBeLessThan(restructuration.calme ?? 2057)
      for (const e of ecarts) expect(e.dette_pct === null, `${id} ${e.annee}`).toBe(e.annee === 2056)
    }
  })

  it('s\'écrit sur une ligne par entrée et se relit à l\'identique', () => {
    const text = serializeSharedAssumptions(built)
    expect(JSON.parse(text)).toEqual(built)
    expect(text.split('\n').length).toBeGreaterThan(PARAMS.length)
  })
})
