// Résumé du scénario épinglé A : toute option qui change le calcul doit y figurer, même si le lecteur renomme le scénario.
import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { ComparisonBanner } from '../pages/budget/Results.jsx'
import IntroPage from '../pages/IntroPage.jsx'
import { STRESS_TESTS } from '../pages/budget/stressTests.js'

const rendu = (el) => renderToString(el).replace(/<!-- -->/g, '')
const resume = (pinned) => rendu(<ComparisonBanner pinned={{ label: 'Mon scénario', values: {}, ...pinned }} />).match(/sb-compare-summary">([^<]*)</)[1].replace(/&#x27;/g, "'")

describe('résumé du scénario épinglé', () => {
  it.each([
    [{ reactions: 'fortes' }, 'réactions fortes'],
    [{ fossiles: 'objectifs' }, 'objectifs climatiques'],
    [{ ia: 'ambitieux' }, 'IA : gains ambitieux'],
    [{ microCalibration: 'micro' }, 'sans émigration des hauts patrimoines'],
    [{ microCalibration: 'off' }, 'réactions moyennes du catalogue'],
  ])('%o est signalé', (option, texte) => {
    expect(resume(option)).toBe(texte)
  })
  it('options par défaut ou inconnues : rien à signaler', () => {
    expect(resume({})).toBe('Aucun levier (référence)')
    expect(resume({ reactions: 'centrales', fossiles: 'actuelles', ia: 'non', microCalibration: 'micro_emigration' })).toBe('Aucun levier (référence)')
    expect(resume({ microCalibration: 'constructor' })).toBe('Aucun levier (référence)')
  })
})

it("page d'introduction : le nombre de stress-tests suit la liste", () => {
  expect(rendu(<IntroPage />)).toContain(`${STRESS_TESTS.length} stress-tests macroéconomiques`)
})
