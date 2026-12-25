// La page elle-même : sans mesure, aucun écart à la référence, quelles que soient les options de lecture.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import SimulateurBudgetPage from '../pages/SimulateurBudgetPage.jsx'

const texte = (hash) => {
  vi.stubGlobal('window', { location: { hash, href: `http://x/${hash}`, origin: 'http://x', pathname: '/', search: '' }, addEventListener() {}, removeEventListener() {} })
  return renderToString(<SimulateurBudgetPage />).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
}
afterEach(() => vi.unstubAllGlobals())
/** Écarts « x vs réf. » affichés, en nombres. */
const ecarts = (t) => [...t.matchAll(/([+\-−]?\d+[,.]\d+)\s*(?:pt|pts|Md€|%)?[^\d]{0,12}vs réf/gi)].map((m) => Math.abs(Number(m[1].replace(',', '.').replace('−', '-'))))

describe('référence de la page', () => {
  it.each(['', '&ia=ambitieux', '&ia=centraux&choc=croissance_basse', '&reac=fortes&fossiles=objectifs'])('sans mesure%s : tous les écarts à la référence sont nuls', (options) => {
    const e = ecarts(texte(`#/budget?h=jusqua2040${options}`))
    expect(e.length).toBeGreaterThan(2)
    expect(e.every((v) => v === 0), e.join(' ')).toBe(true)
  })
  it('crise sans mesure : la date tient compte des gains de l\'IA (2052 au centre, 2049 sans eux)', () => {
    const dates = (hash) => [...new Set([...texte(hash).matchAll(/sans mesure\s?[,:] restructuration forcée vers (\d{4})/gi)].map((m) => m[1]))]
    expect(dates('#/budget?h=trenteAns&ia=centraux&dons=10')).toEqual(['2052'])
    expect(dates('#/budget?h=trenteAns&dons=10')).toEqual(['2049'])
  })
  it('objectifs climatiques : la crise sans mesure vient plus tôt (2048), avec et sans mesures', () => {
    const [, annee] = texte('#/budget?h=trenteAns&fossiles=objectifs&dons=10').match(/sans mesure\s?[,:] restructuration forcée vers (\d{4})/i)
    expect(annee).toBe('2048')
  })
  it('tableau à 1, 5, 10 et 30 ans : les gains de l\'IA ne passent pas pour un effet des mesures', () => {
    const effet = (hash) => Number(texte(hash).match(/10 ans \(2036\)[^%]*?([+\-−]?\d+,\d) %/)[1].replace(',', '.').replace('−', '-'))
    expect(Math.abs(effet('#/budget?ia=ambitieux&dons=10') - effet('#/budget?dons=10'))).toBeLessThan(0.11)
  })
})
