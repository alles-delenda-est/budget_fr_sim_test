// Les documents annoncent un nombre de paramètres : il doit être celui du catalogue.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PARAMS } from '../engine/params.js'

const lire = (fichier) => readFileSync(new URL(`../../${fichier}`, import.meta.url), 'utf8')
const decomptes = (texte) => [...texte.matchAll(/(\d{3}) paramètres/g)].map((m) => Number(m[1]))

describe('décomptes de paramètres dans les documents', () => {
  it.each(['README.md', 'ARCHITECTURE.md', 'docs/assumptions-guide.md'])('%s : le nombre total est à jour', (fichier) => {
    const n = decomptes(lire(fichier))
    expect(n.length).toBeGreaterThan(0)
    expect([...new Set(n)]).toEqual([PARAMS.length])
  })

  it('assumptions-guide.md : les estimations internes sont bien comptées', () => {
    const n = PARAMS.filter((p) => p.statut === 'estimé (analyse interne)' || p.status === 'estimé (analyse interne)').length
    expect(lire('docs/assumptions-guide.md')).toContain(`**${n}** « estimé (analyse interne) »`)
  })

  it('CLAUDE.md ne contient que des consignes, sans décompte', () => {
    expect(decomptes(lire('CLAUDE.md'))).toEqual([])
  })
})
