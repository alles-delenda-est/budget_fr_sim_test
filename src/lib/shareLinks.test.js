import { describe, expect, it } from 'vitest'
import { buildFeedbackPageTag, buildShareLinks, sanitizeHttpUrl } from './shareLinks.js'

describe('shareLinks helpers', () => {
  it('valide les URLs http/https et rejette javascript:/data:', () => {
    expect(sanitizeHttpUrl('https://budget-fr-sim-test.vercel.app/#/budget?ir=10')).toBe(
      'https://budget-fr-sim-test.vercel.app/#/budget?ir=10',
    )
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBe('')
    expect(sanitizeHttpUrl('data:text/html,x')).toBe('')
  })

  it('génère les liens encodés E-mail, LinkedIn et X', () => {
    const links = buildShareLinks({
      url: 'https://budget-fr-sim-test.vercel.app/#/budget?h=dixAns&ir=10',
      title: 'Simulateur Budget France',
      text: 'Trajectoire budgétaire APU 2026–2056',
    })
    expect(links.mailtoUrl).toContain('mailto:?subject=Simulateur%20Budget%20France&body=')
    expect(links.linkedinUrl).toContain('https://www.linkedin.com/sharing/share-offsite/?url=')
    expect(links.xUrl).toContain('https://twitter.com/intent/tweet?text=')
  })

  it('construit le marqueur app/page/scénario avec option et troncature <= 240 caractères', () => {
    expect(buildFeedbackPageTag('budget-fr', { includeScenario: true, page: 'budget', hash: '#/budget?ir=10' })).toBe(
      'budget-fr | budget | #/budget?ir=10',
    )
    expect(buildFeedbackPageTag('budget-fr', { includeScenario: false, page: 'budget', hash: '#/budget?ir=10' })).toBe(
      'budget-fr | budget',
    )
    const big = buildFeedbackPageTag('budget-fr', { includeScenario: true, page: 'budget', hash: `#${'a'.repeat(300)}` })
    expect(big.length).toBe(240)
    expect(big.endsWith('...')).toBe(true)
  })
})
