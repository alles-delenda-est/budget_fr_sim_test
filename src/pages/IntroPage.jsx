import { useMemo } from 'react'
import { projectScenario, crisisYears, issuanceRate, HORIZONS, START_YEAR } from '../engine/project.js'
import { resolveParams, PARAM_BY_ID, macroGrowthSourceLabel } from '../engine/params.js'
import { LEVERS, STRUCTURAL_LEVERS, LEVER_BY_ID, LEGAL_AGE_BASE } from '../engine/levers.js'
import { fmt, FLAGGED_STATUSES } from './budget/helpers'
import { crisisPhrase } from './budget/warnings'
import { STRESS_TESTS } from './budget/stressTests'
import './IntroPage.css'

const AGE_LEVER = LEVER_BY_ID['age_legal']
/** Dette publique brute du Japon en 2020 (FMI, World Economic Outlook, série FRED GGGDTAJPA188N : 258,4 %), record des économies avancées. */
const JAPAN_DEBT_PCT = 258
/** Statuts distincts d'une liste de paramètres, joints par « / » (lus dans PARAM_BY_ID). */
const statusOf = (...ids) => [...new Set(ids.map((id) => PARAM_BY_ID[id].status))].join(' / ')

export default function IntroPage({ navigateTo }) {
  const data = useMemo(() => {
    const P = resolveParams()
    const ref10 = projectScenario({ horizon: 'dixAns' })
    const { low: betaLow, high: betaHigh } = PARAM_BY_ID['dette.beta']
    const { low: rateLow, high: rateHigh } = PARAM_BY_ID['dette.taux_base']
    const crisisWith = (id, value) => crisisYears({ overrides: { [id]: value } }).calm
    return {
      P,
      iStarPct: issuanceRate(P) * 100,
      end10: ref10.total[ref10.total.length - 1],
      crisis: crisisYears(),
      betaLow,
      betaHigh,
      rateLow,
      rateHigh,
      crisisBeta0: crisisWith('dette.beta', 0),
      crisisBetaLow: crisisWith('dette.beta', betaLow),
      crisisBetaHigh: crisisWith('dette.beta', betaHigh),
      crisisRateLow: crisisWith('dette.taux_base', rateLow),
      crisisRateHigh: crisisWith('dette.taux_base', rateHigh),
    }
  }, [])

  const { P, iStarPct, end10, crisis, betaLow, betaHigh, crisisBeta0, crisisBetaLow, crisisBetaHigh, rateLow, rateHigh, crisisRateLow, crisisRateHigh } = data
  const crisisDebtPct = P['dette.restructuration.dette']
  const crisisRatePct = P['dette.restructuration.taux']
  const LAST_YEAR = HORIZONS.trenteAns.endYear
  const when = (year) => (year === null ? `après ${LAST_YEAR}` : `vers ${year}`)
  const debt2025 = P['base.dette.2025']
  const debtRatio2025 = P['base.dette.ratio_2025']
  const solde2025 = P['base.solde.apu']
  const pib2025 = P['base.pib.2025']
  const soldeRatio2025 = (solde2025 / pib2025) * 100
  const interets2025 = P['base.interets.apu']
  const debt10Pct = end10.debtRatio * 100
  const bal10Pct = end10.balanceRatio * 100
  const int10Pct = end10.interestRatio * 100
  const rate10Pct = end10.avgRate * 100

  const handleCardKey = (page) => (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      navigateTo?.(page)
    }
  }

  return (
    <div className="intro-page">
      <section className="intro-section">
        <h2>Pourquoi ce simulateur ?</h2>
        <p>
          Les finances publiques françaises abordent la période 2026–2056 avec une dette brute (Maastricht) de{' '}
          <strong>{fmt(debt2025, 1)} Md€</strong> (<strong>{fmt(debtRatio2025, 1)} % du PIB</strong>), un solde public de{' '}
          <strong>{fmt(solde2025, 1)} Md€</strong> ({fmt(soldeRatio2025, 1)} % du PIB) et un PIB observé de{' '}
          <strong>{fmt(pib2025, 0)} Md€</strong> en 2025 (Insee, RESF 2027). Le débat public réduit souvent la question à
          des affirmations rapides : &laquo; il suffit de couper les dépenses &raquo; ou &laquo; il suffit d'augmenter les impôts &raquo;.
        </p>
        <p>
          Le modèle couvre les <strong>administrations publiques consolidées (APU)</strong> en comptabilité nationale,
          réparties en <strong>trois blocs</strong> : administrations centrales (État et ODAC), sécurité sociale (ASSO) et
          collectivités locales (APUL). Les transferts entre blocs sont consolidés pour éviter tout double compte.
        </p>
        <p>
          L'objectif est pédagogique et transparent : montrer comment chaque mesure agit sur le solde après réaction des
          contribuables, effets de demande, effets d'offre et charge d'intérêts. Chaque paramètre est documenté avec sa
          source et son statut de validation dans l'onglet <em>Hypothèses &amp; Paramètres</em>.
        </p>
        <div className="intro-cta-row">
          <button type="button" className="intro-cta-primary" onClick={() => navigateTo?.('budget')}>
            Ouvrir le simulateur budgétaire
          </button>
          <button type="button" className="sb-btn" onClick={() => navigateTo?.('hypotheses')}>
            Comprendre les hypothèses clés
          </button>
        </div>
      </section>

      <section className="intro-section">
        <h2>Comment fonctionne le modèle (équations E1–E12) ?</h2>
        <div className="mechanism-cards">
          <div className="mechanism-card">
            <h3>1. Trois blocs APU et dérive de référence (E1, E2, E8)</h3>
            <p>
              Les comptes sont ancrés sur 2025 (dernière année observée), avec 2026 en estimation et les leviers actifs dès
              2027 (janvier 2028 pour l'âge légal de retraite, fin du gel LFSS 2026). Sans réforme, le déficit suit jusqu'en 2028 la
              prévision de la Commission européenne ({fmt(-P['cmp.ce.solde.2026'], 1)}, {fmt(-P['cmp.ce.solde.2027'], 1)} puis{' '}
              {fmt(-P['cmp.ce.solde.2028'], 1)} % du PIB). Le chiffre de 2027 compte déjà les mesures du projet de budget 2027, environ 0,8 % du PIB ; 2028 suppose qu'aucune mesure ne s'ajoute. Ensuite, le solde hors intérêts de 2028 est maintenu, moins la dérive. La croissance de référence 2026–2027 est
              la {macroGrowthSourceLabel()}, et la dérive spontanée intègre le vieillissement projeté par le COR
              (retraites) et la Commission européenne (santé).
            </p>
          </div>
          <div className="mechanism-card">
            <h3>2. Demande, réaction comportementale et effets d'offre (E3–E7, D13)</h3>
            <p>
              Les effets de demande jouent en niveau et s'estompent (persistance <code>λ = {fmt(P['dem.lambda'], 1)}</code>).
              La réaction comportementale <code>θ</code> est symétrique en paramètres, évaluée au taux après réforme, et
              réduite à sa seule part non réelle quand un effet d'offre <code>σ ≠ 0</code> existe. Pour l'impôt sur le
              revenu, <code>θ = {fmt(P['comp.theta.ir'] * 100, 0)} %</code> est une part fixe d'évitement. Les effets d'offre
              explicites (impôts sur le travail via <code>e_L = {fmt(P['offre.e_L'], 2)}</code>, IS d'après la
              littérature, âge légal, assurance chômage, enseignement) passent au solde par le taux de prélèvements obligatoires{' '}
              <code>ε_offre = {fmt(P['fisc.eps_offre'] * 100, 1)} %</code>, distinct des stabilisateurs de demande{' '}
              <code>ε = {fmt(P['fisc.eps'], 1)}</code>.
            </p>
          </div>
          <div className="mechanism-card">
            <h3>3. Taux de marché, prime β et inertie du stock (E9–E11)</h3>
            <p>
              Une dette nouvelle coûte <code>i* = {fmt(iStarPct, 2)} %</code> avant la prime de risque. Au-delà de {fmt(P['dette.seuil_prime'], 0)} % du PIB de dette, une prime de{' '}
              <code>β = {fmt(P['dette.beta'], 0)} pb/pt</code> (fourchette {fmt(betaLow, 0)}–{fmt(betaHigh, 0)}) s'ajoute, ou de{' '}
              {fmt(P['dette.beta_credible'], 0)} pb/pt pour une réforme jugée crédible, tant que la dette
              ne monte plus ; le taux total est plafonné à {fmt(P['dette.taux_max'], 0)} %.
              Le stock de dette se renouvelle progressivement selon sa maturité moyenne (
              <code>M = {fmt(P['dette.M'], 2)} ans</code>) augmentée de la dette nouvelle.
            </p>
          </div>
          <div className="mechanism-card">
            <h3>4. Trois horizons et une limite : la restructuration forcée</h3>
            <p>
              Les projections se lisent à 10 ans ({HORIZONS.dixAns.endYear}), en {HORIZONS.jusqua2040.endYear} et à 30 ans
              ({LAST_YEAR}). Personne ne prêterait sans fin : quand la dette dépasse{' '}
              <strong>{fmt(crisisDebtPct, 0)} % du PIB</strong>, ou quand un emprunt nouveau coûte{' '}
              <strong>{fmt(crisisRatePct, 1)} %</strong>, le simulateur suppose une <strong>restructuration forcée</strong>
              {' '}(l'État ne rembourse plus tout ce qu'il doit) et arrête les courbes. Ces seuils sont des choix, les mêmes que
              dans CapiModel. Le Japon a dépassé ce niveau sans restructuration ({fmt(JAPAN_DEBT_PCT, 0)} % en 2020, FMI), mais il a sa propre
              banque centrale, qui a acheté une grande partie de cette dette, et emprunte surtout à ses propres épargnants.
            </p>
          </div>
        </div>
      </section>

      <section className="intro-section">
        <h2>Trajectoire de référence (hypothèses centrales)</h2>
        <p>
          Sans levier activé et avec les hypothèses centrales du simulateur, la trajectoire de référence projette à{' '}
          <strong>10 ans ({end10.year})</strong> :
        </p>
        <div className="baseline-summary">
          <div className="baseline-metric">
            <span className="baseline-label">Dette / PIB ({end10.year})</span>
            <span className="baseline-value">{fmt(debt10Pct, 1)} %</span>
            <span className="baseline-delta">{fmt(debt10Pct - debtRatio2025, 1, { signed: true })} pt vs 2025</span>
          </div>
          <div className="baseline-metric">
            <span className="baseline-label">Solde public ({end10.year})</span>
            <span className="baseline-value">{fmt(bal10Pct, 2)} % du PIB</span>
            <span className="baseline-delta">{fmt(end10.balance, 0)} Md€</span>
          </div>
          <div className="baseline-metric">
            <span className="baseline-label">Charge d'intérêts ({end10.year})</span>
            <span className="baseline-value">{fmt(end10.interest, 1)} Md€</span>
            <span className="baseline-delta">{fmt(int10Pct, 2)} % du PIB ({fmt(end10.interest - interets2025, 0, { signed: true })} Md€ vs 2025)</span>
          </div>
          <div className="baseline-metric">
            <span className="baseline-label">Taux moyen du stock ({end10.year})</span>
            <span className="baseline-value">{fmt(rate10Pct, 2)} %</span>
            <span className="baseline-delta">contre {fmt(P['dette.i_moy_2025'], 1)} % en 2025 (i* = {fmt(iStarPct, 2)} %)</span>
          </div>
        </div>

        <div className="intro-callout" role="note">
          <h3>Au-delà de 10 ans : une crise de la dette, dont l'année dépend des hypothèses</h3>
          <p>
            Si rien ne change : <strong>{crisisPhrase(crisis)}</strong>. En panique, les prêteurs demandent beaucoup plus dès que la
            dette dépasse {fmt(P['dette.panique.seuil'], 0)} % du PIB, et le taux de {fmt(crisisRatePct, 1)} % est atteint avant la dette de {fmt(crisisDebtPct, 0)} %.
          </p>
          <p>
            Ce n'est pas une prévision. L'année dépend surtout de deux hypothèses. La première est la hausse des taux quand la dette
            augmente ({fmt(P['dette.beta'], 0)} centièmes de point par point de dette au centre) : la restructuration viendrait{' '}
            <strong>{when(crisisBetaLow)}</strong> avec {fmt(betaLow, 0)}, <strong>{when(crisisBetaHigh)}</strong> avec {fmt(betaHigh, 0)}, et{' '}
            <strong>{when(crisisBeta0)}</strong> si les taux ne réagissaient pas du tout. La seconde est le taux de départ :{' '}
            <strong>{when(crisisRateLow)}</strong> avec {fmt(rateLow, 2)} % au lieu de {fmt(iStarPct, 1)} %,{' '}
            <strong>{when(crisisRateHigh)}</strong> avec {fmt(rateHigh, 1)} %.
          </p>
        </div>
      </section>

      <section className="intro-section">
        <h2>Deux simulateurs, un seul moteur</h2>
        <p>
          Les deux onglets s'appuient sur le même moteur de projection (équations E1–E12) et les mêmes paramètres :
        </p>
        <div className="simulator-cards">
          <div
            className="simulator-card"
            role="button"
            tabIndex={0}
            aria-label="Ouvrir le simulateur budgétaire"
            onClick={() => navigateTo?.('budget')}
            onKeyDown={handleCardKey('budget')}
          >
            <h3>Simulateur Budget</h3>
            <p>
              <strong>{LEVERS.length} leviers actifs</strong> répartis en six groupes (recettes, énergie, successions et
              fortune, niches fiscales, dépenses par fonction, prestations sociales), montée en charge sur 1, 3 ou 5 ans, repères européens (solde primaire
              stabilisant, seuil −3 % et règle UE de dépense nette 2026–2029), comparateur A vs B, faisceau d&apos;offre,
              répartition « Qui paie ? », {STRESS_TESTS.length} stress-tests macroéconomiques, export CSV et note de synthèse Markdown / PDF.
            </p>
          </div>
          <div
            className="simulator-card"
            role="button"
            tabIndex={0}
            aria-label="Ouvrir le simulateur retraites"
            onClick={() => navigateTo?.('retraites')}
            onKeyDown={handleCardKey('retraites')}
          >
            <h3>Simulateur Retraites</h3>
            <p>
              Exploration des trajectoires du <strong>COR (juin 2026)</strong> selon la productivité (centrale, haute 1,0 %,
              basse 0,4 %) et la dérive santé / dépendance (Commission européenne 2024). Leviers retenus pour la version
              0.9 : <strong>âge légal de départ</strong> ({LEGAL_AGE_BASE + AGE_LEVER.min} à{' '}
              {LEGAL_AGE_BASE + AGE_LEVER.max} ans dès janvier {START_YEAR + AGE_LEVER.defaultRamp.start} avec effet d'offre emploi seniors ; statut
              « {statusOf('rend.age_legal.hausse', 'rend.age_legal.baisse', 'offre.sigma.age_legal')} ») et <strong>indexation des pensions</strong> (statut
              « {statusOf('ref.derive.a_retraites')} »), ainsi que le préréglage <strong>Comptes notionnels</strong> (forme
              réduite, estimé (analyse interne)) et le plafonnement (désactivé, à valider).
            </p>
          </div>
        </div>
      </section>

      <section className="intro-section">
        <h2>Limites assumées et statuts des paramètres</h2>
        <p>
          Ce simulateur est un outil <strong>pédagogique et de revue</strong>, non un outil de prévision. Ses limites
          principales sont documentées et assumées :
        </p>
        <ul className="limitations-list">
          <li>
            <strong>Modèle déterministe :</strong> pas de bandes de confiance probabilistes ; l'incertitude s'explore via
            les trois cas d'effets d'offre (bas / central / haut) et les fourchettes des paramètres.
          </li>
          <li>
            <strong>Inflation exogène par défaut :</strong> trajectoire tirée de quatre prévisions institutionnelles pour
            2026–2027 (statut « {statusOf('macro.pi.2026', 'macro.pi.2027')} ») ; une boucle optionnelle d'inflation
            endogène (répercussion TVA, courbe de Phillips bornée, OATi, décalage pensions) est activable dans{' '}
            <em>Dynamiques avancées</em> sur l'onglet Budget.
          </li>
          <li>
            <strong>Hypothèses de référence estimées :</strong> la référence intègre une dérive des autres
            dépenses <code>ref.derive.b_autres</code> de {fmt(P['ref.derive.b_autres'], 2)} point de PIB par an (fourchette{' '}
            {fmt(PARAM_BY_ID['ref.derive.b_autres'].low, 2)} à {fmt(PARAM_BY_ID['ref.derive.b_autres'].high, 2)}, statut «{' '}
            {statusOf('ref.derive.b_autres')} », estimation interne Eurostat 1995–2024 documentée dans la vue avancée de
            l'onglet Hypothèses), et la baisse des taxes sur les carburants et le gaz à mesure que la consommation d'énergies fossiles
            recule (<code>ref.accises_fossiles</code>, environ un demi-point de PIB de recettes en moins en 2050). Elle compte
            aussi la hausse des recettes due aux seuils des impôts, qui suivent les prix et non les salaires
            (<code>ref.derive.recettes</code>, {fmt(P['ref.derive.recettes'], 2)} point de PIB par an, fourchette{' '}
            {fmt(PARAM_BY_ID['ref.derive.recettes'].low, 2)} à {fmt(PARAM_BY_ID['ref.derive.recettes'].high, 2)}) ; la croissance et l'inflation 2026–2027 ont le statut «{' '}
            {statusOf('macro.g.2026', 'macro.g.2027', 'macro.pi.2026', 'macro.pi.2027')} ».
          </li>
          <li>
            <strong>Multiplicateurs d'expansion par défaut :</strong> régimes optionnels de récession, de taux plancher
            (ELB) ou de transition endogène activables dans <em>Dynamiques avancées</em> sur l'onglet Budget.
          </li>
          <li>
            <strong>Pas de contagion financière :</strong> la crise de la dette est réduite à une règle simple (prime de risque, puis restructuration
            forcée au-delà d'un seuil) ; ni les banques, ni la zone euro, ni l'aide de la BCE ne sont modélisées.
          </li>
          <li>
            <strong>Transparence des statuts :</strong> chaque paramètre portant un statut à vérifier (
            {FLAGGED_STATUSES.map((s) => `« ${s} »`).join(', ')}) est signalé par une pastille dédiée dans toute l'interface.
          </li>
        </ul>
        <p className="intro-links-row">
          Consultez l'onglet{' '}
          <button type="button" className="intro-inline-link" onClick={() => navigateTo?.('hypotheses')}>
            Hypothèses &amp; Paramètres
          </button>{' '}
          pour le détail des comptes 2025, des équations E1–E12, de la table complète des paramètres et des quatre questions
          ouvertes aux relecteurs.
        </p>
      </section>
    </div>
  )
}
