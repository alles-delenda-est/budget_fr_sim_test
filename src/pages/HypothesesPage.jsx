import { useState, useMemo } from 'react'
import { PARAMS, PARAM_BY_ID, resolveParams, isEstimated } from '../engine/params.js'
import { STRUCTURAL_LEVERS, QUALITATIVE_NOTES } from '../engine/levers.js'
import { issuanceRate, octoberCurvePct, HORIZONS } from '../engine/project.js'
import { MICROSIM_SNAPSHOT, MICROSIM_SOURCE } from '../engine/microsim-snapshot.js'
import { WARNING_THRESHOLDS as W } from '../config.js'
import { fmt, FLAGGED_STATUSES } from './budget/helpers'
import { StatusBadge } from './budget/InfoPopover'
import {
  buildApu2025Accounts,
  buildCofogRows,
  buildEquations,
  buildLeverCatalog,
  lvtSupplyInfo,
  formatParamValue,
  groupParams,
  paramStatusCounts,
  buildReviewerQuestions,
  buildInternalDerivations,
  buildPlainAssumptionsGuide,
} from './hypotheses/helpers'
import './SimulateurBudgetPage.css'
import './HypothesesPage.css'

/** Indice mesuré comme le fait l'Insee, dans le contrôle de l'instantané ; `target` : valeur publiée (Insee, 2024). */
const mesureInsee = (metric) => MICROSIM_SNAPSHOT.calibration_audit.distributional_checks.find((c) => c.metric === metric)

const SECTIONS = [
  { id: 'hyp-essentiel', label: 'L\'essentiel' },
  { id: 'hyp-comptes', label: 'Comptes 2025' },
  { id: 'hyp-equations', label: 'Équations E1–E12' },
  { id: 'hyp-leviers', label: 'Leviers & σ' },
  { id: 'hyp-parametres', label: 'Paramètres' },
  { id: 'hyp-methodo-avancee', label: 'Méthodologie avancée' },
  { id: 'hyp-microsim', label: 'Microsimulation (Day 2)' },
  { id: 'hyp-questions', label: 'Questions aux relecteurs' },
]

export default function HypothesesPage() {
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const model = useMemo(() => {
    const P = resolveParams()
    return {
      P,
      plainGuide: buildPlainAssumptionsGuide(P),
      apu: buildApu2025Accounts(P),
      cofog: buildCofogRows(P),
      equations: buildEquations(P),
      levers: buildLeverCatalog(P),
      lvt: lvtSupplyInfo(P),
      iStarPct: issuanceRate(P) * 100,
      octoberPct: octoberCurvePct(P),
      counts: paramStatusCounts(PARAMS),
      questions: buildReviewerQuestions(),
    }
  }, [])

  const paramGroups = useMemo(() => groupParams(PARAMS, { flaggedOnly }), [flaggedOnly])
  const { P, plainGuide, apu, cofog, equations, levers, lvt, iStarPct, octoberPct, counts, questions } = model
  const derivations = useMemo(() => (showAdvanced ? buildInternalDerivations(P) : null), [showAdvanced, P])

  const jumpTo = (id) => {
    if (id === 'hyp-methodo-avancee' && !showAdvanced) {
      setShowAdvanced(true)
      requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      })
      return
    }
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="hyp-page">
      <header className="hyp-header">
        <h1>Hypothèses et paramètres du modèle</h1>
        <p className="sb-help">
          Source unique de vérité : tous les chiffres, statuts et fourchettes de cette page sont lus directement dans le
          catalogue du modèle (<code>src/engine/params.js</code>, <code>levers.js</code>, <code>supply.js</code>,{' '}
          <code>config.js</code>). Les statuts à vérifier ({FLAGGED_STATUSES.join(', ')}) sont mis en évidence pour les
          relecteurs.
        </p>
        <nav className="hyp-toc" aria-label="Sections de la page Hypothèses">
          {SECTIONS.map((s) => (
            <button key={s.id} type="button" className="hyp-toc-btn" onClick={() => jumpTo(s.id)}>
              {s.label}
            </button>
          ))}
        </nav>
      </header>

      {/* 0. L'ESSENTIEL EN LANGAGE CLAIR (PRIORISÉ PAR IMPACT) */}
      <section id="hyp-essentiel" className="hyp-section">
        <h2>L&apos;essentiel : les hypothèses qui pèsent le plus</h2>
        <p className="sb-help">
          Parmi les {counts.total} paramètres du modèle, <strong>{counts.sourced}</strong> sont sourcés dans des données
          publiques (Insee, DGFiP, AFT, COR, Commission européenne, Banque de France). Cinq hypothèses expliquent
          l&apos;essentiel de la marge d&apos;incertitude sur la trajectoire de dette à 10 ans :
        </p>

        <h3>Priorité 1 — Les 5 variables qui déplacent le plus la dette (classées par impact en 2036)</h3>
        <div className="hyp-plain-grid">
          {plainGuide.priorite1.map((item, idx) => (
            <article key={item.id} className="hyp-plain-card">
              <div className="hyp-plain-head">
                <span className="hyp-plain-rank">#{idx + 1}</span>
                <strong>{item.titreClair}</strong>
                <StatusBadge status={item.statut} />
              </div>
              <p className="hyp-plain-desc">{item.ceQueCest}</p>
              <p className="hyp-plain-val">
                <span>Valeur retenue :</span> <strong>{item.valeurRetenue}</strong> <code>({item.id})</code>
              </p>
              <p className="hyp-plain-impact">
                Amplitude sur la dette en 2036 : <strong>{fmt(item.impact2036Pp, 1)} pt de PIB</strong> ({fmt(item.lo10Pct, 1)} % à {fmt(item.hi10Pct, 1)} %)
              </p>
            </article>
          ))}
        </div>

        <h3>Priorité 2 — Les 3 choix de jugement qui appellent une validation politique ou académique</h3>
        <div className="hyp-plain-grid">
          {plainGuide.priorite2.map((item) => (
            <article key={item.id} className="hyp-plain-card hyp-plain-card-judgment">
              <div className="hyp-plain-head">
                <strong>{item.titreClair}</strong>
                <StatusBadge status={item.statut} />
              </div>
              <p className="hyp-plain-desc">{item.ceQueCest}</p>
              <p className="hyp-plain-val">
                <span>Choix actuel :</span> {item.valeurRetenue}
              </p>
              <p className="hyp-plain-impact">{item.impactLabel}</p>
            </article>
          ))}
        </div>
      </section>

      {/* 1. COMPTES 2025 DES APU */}
      <section id="hyp-comptes" className="hyp-section">
        <h2>1. Comptes 2025 des administrations publiques (3 blocs consolidés)</h2>
        <p className="sb-help">
          Comptes provisoires 2025 en comptabilité nationale (Insee, solde et dette au sens de Maastricht). La somme des
          dépenses des trois blocs ({fmt(apu.nonConsolDepenses, 1)} Md€) dépasse le total consolidé (
          {fmt(P['base.depenses.apu'], 1)} Md€) de <strong>{fmt(apu.interBlockTransfers, 1)} Md€</strong> : ce sont les
          transferts entre blocs, éliminés par consolidation.
        </p>

        <div className="hyp-anchors">
          <div className="hyp-anchor-card">
            <span className="hyp-anchor-label">PIB 2025</span>
            <strong>{fmt(P['base.pib.2025'], 0)} Md€</strong>
          </div>
          <div className="hyp-anchor-card">
            <span className="hyp-anchor-label">Dette brute 2025</span>
            <strong>{fmt(P['base.dette.2025'], 1)} Md€</strong>
            <span className="hyp-anchor-sub">{fmt(P['base.dette.ratio_2025'], 1)} % du PIB</span>
          </div>
          <div className="hyp-anchor-card">
            <span className="hyp-anchor-label">Chômage (T3 2026)</span>
            <strong>{fmt(P['base.chomage'], 1)} %</strong>
          </div>
          <div className="hyp-anchor-card">
            <span className="hyp-anchor-label">Prélèvements obligatoires</span>
            <strong>{fmt(P['fisc.eps_offre'] * 100, 1)} % du PIB</strong>
          </div>
          <div className="hyp-anchor-card">
            <span className="hyp-anchor-label">Allocations Unédic 2025</span>
            <strong>{fmt(P['base.unedic.allocations'], 1)} Md€</strong>
          </div>
        </div>

        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Bloc (Md€ 2025)</th>
                <th scope="col" className="hyp-num">Recettes</th>
                <th scope="col" className="hyp-num">Dépenses</th>
                <th scope="col" className="hyp-num">Intérêts</th>
                <th scope="col" className="hyp-num">Solde</th>
                <th scope="col" className="hyp-num">Solde (% PIB)</th>
              </tr>
            </thead>
            <tbody>
              {apu.rows.map((r) => (
                <tr key={r.id} className={r.isTotal ? 'hyp-total-row' : ''}>
                  <th scope="row">{r.label}</th>
                  <td className="hyp-num">{fmt(r.recettes, 1)}</td>
                  <td className="hyp-num">{fmt(r.depenses, 1)}</td>
                  <td className="hyp-num">{fmt(r.interets, 1)}</td>
                  <td className="hyp-num">{fmt(r.solde, 1, { signed: true })}</td>
                  <td className="hyp-num">{fmt(r.soldeRatio, 2, { signed: true })} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>Dépenses publiques par fonction (COFOG 2025)</h3>
        <p className="sb-help">
          Source : Insee, tableau 3.301 « Dépenses des administrations publiques ventilées par fonction », 2025 (Insee Première n° 2140, 2 déc. 2026). Ces masses servent d'étalon aux
          leviers de dépense par fonction (1 % de la ligne).
        </p>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Fonction COFOG</th>
                <th scope="col">Identifiant</th>
                <th scope="col" className="hyp-num">Montant (Md€ 2025)</th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {cofog.map((c) => (
                <tr key={c.id}>
                  <th scope="row">{c.label}</th>
                  <td><code>{c.id}</code></td>
                  <td className="hyp-num">{fmt(c.value, 0)}</td>
                  <td><StatusBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. ÉQUATIONS E1-E12 & SEUILS */}
      <section id="hyp-equations" className="hyp-section">
        <h2>2. Équations du moteur (E1–E12) et seuils d'avertissement</h2>
        <p className="sb-help">
          Indices : <code>t = 0</code> pour 2026 (année en cours, estimation), <code>t ≥ 1</code> à partir de 2027. Taux à
          l'émission avant la prime de risque : <strong>i* = {fmt(iStarPct, 2)} %</strong>, montré avec{' '}
          {fmt(PARAM_BY_ID['dette.taux_base'].low, 2)} et {fmt(PARAM_BY_ID['dette.taux_base'].high, 2)} %. Repère : la courbe
          d'octobre 2026, proche du plus haut de l'année, donnait {fmt(octoberPct, 2)} % (BTF{' '}
          {fmt(P['dette.part_btf'] * 100, 1)} % à {fmt(P['cmp.marche.y_btf'], 2)} %, OAT 2–8 ans{' '}
          {fmt(P['dette.part_moyen'] * 100, 1)} % à {fmt(P['cmp.marche.y_moyen'], 2)} %, OAT 10 ans+{' '}
          {fmt(P['dette.part_long'] * 100, 1)} % à {fmt(P['cmp.marche.y_long'], 2)} %).
        </p>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Éq.</th>
                <th scope="col">Mécanisme</th>
                <th scope="col">Formule</th>
                <th scope="col">Rôle dans le modèle</th>
              </tr>
            </thead>
            <tbody>
              {equations.map((eq) => (
                <tr key={eq.id}>
                  <th scope="row"><strong>{eq.id}</strong></th>
                  <td>{eq.titre}</td>
                  <td><code className="hyp-formula">{eq.formule}</code></td>
                  <td>{eq.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="hyp-thresholds">
          <h3>Crise de la dette : prime de risque, panique et restructuration forcée (paramètres <code>dette.*</code>)</h3>
          <ul>
            <li>
              <strong>Prime de risque :</strong> nulle jusqu'à {fmt(P['dette.seuil_prime'], 0)} % du PIB de dette, puis{' '}
              {fmt(P['dette.beta'], 0)} points de base par point de dette. Une réforme jugée crédible ne paie que{' '}
              {fmt(P['dette.beta_credible'], 0)} point de base : elle abaisse la dette moyenne d'ici {HORIZONS.trenteAns.endYear} d'au moins{' '}
              {fmt(P['dette.credit.baisse_min'], 0)} points, la dette n'a pas augmenté l'année précédente et elle reste sous{' '}
              {fmt(P['dette.credit.dette_max'], 0)} %.
            </li>
            <li>
              <strong>Panique des marchés (option) :</strong> au-delà de {fmt(P['dette.panique.seuil'], 0)} %, la prime passe à{' '}
              {fmt(P['dette.panique.beta'], 0)} points de base par point au-delà de ce niveau ({fmt(P['dette.panique.beta_credible'], 0)} pour une réforme crédible).
            </li>
            <li>
              <strong>Restructuration forcée :</strong> dette au-delà de <strong>{fmt(P['dette.restructuration.dette'], 0)} % du PIB</strong>,{' '}
              <em>ou</em> emprunts nouveaux à <strong>{fmt(P['dette.restructuration.taux'], 1)} %</strong> (le taux est plafonné à{' '}
              {fmt(P['dette.taux_max'], 0)} %). Les courbes et les chiffres s'arrêtent cette année-là.
            </li>
            <li>
              <strong>Dette hors du domaine étudié :</strong> un message s'affiche au-delà de {W.betaOutOfSampleDebtPct} % du PIB, plus
              haut niveau couvert par les études sur les taux.
            </li>
          </ul>
          <p>
            Ces seuils sont des <strong>choix de modélisation</strong>, les mêmes que dans CapiModel, et non des
            estimations (statut « estimé (analyse interne) » : valeur choisie par nous). La prime allégée joue peu : il faut que la dette
            ait déjà cessé d'augmenter. Seule la
            pente de {fmt(P['dette.beta'], 0)} points de base vient d'études publiées.
          </p>
        </div>
      </section>

      {/* 3. CATALOGUE DES LEVIERS ET EFFETS D'OFFRE */}
      <section id="hyp-leviers" className="hyp-section">
        <h2>3. Catalogue des leviers et effets d'offre (σ)</h2>
        <p className="sb-help">
          Les effets d'offre <code>σ</code> des impôts sur le travail et de la TVA (cotisations, CSG, IR, TVA) sont <strong>calculés</strong> dans{' '}
          <code>supply.js</code> à partir de <code>offre.e_L</code> ({fmt(P['offre.e_L'], 2)} ; pour l'IR, plafonné par tranche).
          Celui de l'assurance chômage est calculé à partir de son effet sur le chômage structurel (E12). Ceux de
          l'impôt sur les sociétés, de l'âge légal et de l'enseignement sont <strong>décidés</strong> d'après la revue de preuves.
        </p>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Levier</th>
                <th scope="col">Unité (bornes)</th>
                <th scope="col" className="hyp-num">Étalon (+1 u.)</th>
                <th scope="col">Bloc(s) et rampe</th>
                <th scope="col">Effet d'offre <span className="hyp-math">σ</span> (% PIB / u.)</th>
                <th scope="col">Statut</th>
              </tr>
            </thead>
            <tbody>
              {levers.map((l) => (
                <tr key={l.id}>
                  <th scope="row">
                    <div>{l.titre}</div>
                    <code className="hyp-id">{l.id}</code>
                  </th>
                  <td>{l.unite} ({fmt(l.min, 0)} à {fmt(l.max, 0, { signed: true })})</td>
                  <td className="hyp-num">
                    <div>{l.parAnnee ? `À PIB de 2025 : ${l.parAnnee}` : (l.unitYield === null ? `à ${l.max} : ${fmt(l.fullYield, 2, { signed: true })}` : fmt(l.unitYield, 2, { signed: true }))} Md€</div>
                    {l.unitYieldDown !== null && (
                      <div className="hyp-sub">−1 u. : {fmt(l.unitYieldDown, 2, { signed: true })} Md€</div>
                    )}
                  </td>
                  <td>
                    <div>{l.blocsLabel}</div>
                    <div className="hyp-sub">{l.rampText}</div>
                  </td>
                  <td>
                    {l.supply ? (
                      <>
                        <div>
                          <strong>{fmt(l.supply.central, 3, { signed: true })} %</strong>{' '}
                          <span className="hyp-sub">
                            (bas {fmt(l.supply.low, 3, { signed: true })} / haut {fmt(l.supply.high, 3, { signed: true })})
                          </span>
                        </div>
                        <div className="hyp-sub">
                          σ {l.supply.mode} · L = {fmt(l.supply.L, 0)} ans{l.supply.t0 > 0 ? `, t0 = ${fmt(l.supply.t0, 0)} ${l.supply.t0 > 1 ? 'ans' : 'an'}` : ''}
                        </div>
                        {l.emploi && (
                          <div className="hyp-sub">
                            + emplois (E12) : {fmt(l.emploi.value, 3, { signed: true })} % (bas {fmt(l.emploi.low, 3, { signed: true })} / haut {fmt(l.emploi.high, 3, { signed: true })}) · L = {fmt(P['emploi.u.lag.coin'], 0)} ans
                          </div>
                        )}
                        {isEstimated(l.supply.statut) && (
                          <div className="hyp-flag-note"><StatusBadge status={l.supply.statut} /></div>
                        )}
                      </>
                    ) : (
                      <span className="hyp-sub">σ = 0 (aucun effet d'offre)</span>
                    )}
                  </td>
                  <td><StatusBadge status={l.statut} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="hyp-subgrid">
          <div className="hyp-note-card">
            <h3>Module Taxe sur la valeur du sol (LVT) — paramètre σ décidé</h3>
            <p>
              <code>{lvt.id}</code> : <strong>{fmt(lvt.central, 2, { signed: true })} %</strong> du PIB (bas{' '}
              {fmt(lvt.low, 2, { signed: true })} / haut {fmt(lvt.high, 2, { signed: true })}, L = {fmt(lvt.L, 0)} ans, t0 ={' '}
              {fmt(lvt.t0, 0)} an) <StatusBadge status={lvt.status} />. Calibré pour le remplacement intégral de la taxe
              foncière seule, sans les DMTO. Les scénarios S1 à S3 du module remplacent aussi les DMTO : ce σ ne leur
              correspond donc pas, et le module ne le lit pas. Il applique D2 (effet d'offre central nul, borne de l'OCDE en
              cas haut sur option) ; seuls L et t0 sont repris.
            </p>
          </div>
          <div className="hyp-note-card">
            <h3>Réformes structurelles désactivées (σ = 0)</h3>
            <ul>
              {STRUCTURAL_LEVERS.map((s) => (
                <li key={s.id}>
                  <strong>{s.titre}</strong> (<code>{s.id}</code>) — <StatusBadge status={s.statut} /> : aucun
                  effet budgétaire à ce stade.
                </li>
              ))}
            </ul>
            {QUALITATIVE_NOTES.map((n) => (
              <p key={n.id} className="sb-help"><strong>{n.titre} :</strong> {n.detail}</p>
            ))}
          </div>
        </div>
      </section>

      {/* 4. TABLE COMPLÈTE DES PARAMÈTRES */}
      <section id="hyp-parametres" className="hyp-section">
        <h2>4. Table complète des paramètres du moteur ({counts.total})</h2>
        <p className="sb-help">
          <strong>{counts.sourced}</strong> paramètres sourcés (dont fourchettes sourcées et sources secondaires) ;{' '}
          <strong>{counts.flagged}</strong> paramètres portant un statut à vérifier ({FLAGGED_STATUSES.join(', ')}).
        </p>

        <div className="hyp-filter-bar" role="group" aria-label="Filtrer les paramètres par statut">
          <button
            type="button"
            className={`sb-btn ${!flaggedOnly ? 'hyp-btn-active' : ''}`}
            aria-pressed={!flaggedOnly}
            onClick={() => setFlaggedOnly(false)}
          >
            Tous les paramètres ({counts.total})
          </button>
          <button
            type="button"
            className={`sb-btn ${flaggedOnly ? 'hyp-btn-active' : ''}`}
            aria-pressed={flaggedOnly}
            onClick={() => setFlaggedOnly(true)}
          >
            À vérifier uniquement ({counts.flagged})
          </button>
        </div>

        {paramGroups.map((g) => (
          <div key={g.id} className="hyp-param-group">
            <h3>
              {g.titre} <span className="sb-muted">({g.items.length})</span>
            </h3>
            <div className="hyp-table-wrap">
              <table className="hyp-table hyp-param-table">
                <thead>
                  <tr>
                    <th scope="col">Identifiant</th>
                    <th scope="col">Valeur centrale et fourchette</th>
                    <th scope="col">Statut</th>
                    <th scope="col">Source et explication</th>
                  </tr>
                </thead>
                <tbody>
                  {g.items.map((q) => (
                    <tr key={q.id}>
                      <th scope="row"><code className="hyp-id">{q.id}</code></th>
                      <td className="hyp-val-col">{formatParamValue(q)}</td>
                      <td><StatusBadge status={q.status} /></td>
                      <td>
                        <div className="hyp-explain">{q.explanation}</div>
                        <div className="hyp-source"><strong>Source :</strong> {q.source ?? 'non renseignée'}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </section>

      {/* 4bis. VUE AVANCÉE — MÉTHODOLOGIE DES DÉRIVATIONS INTERNES */}
      <section id="hyp-methodo-avancee" className="hyp-section hyp-advanced-section">
        <div className="hyp-advanced-bar">
          <div>
            <h2>Vue avancée — Méthodologie des dérivations internes</h2>
            <p className="sb-help hyp-advanced-lead">
              Repliée par défaut pour alléger la lecture : détail des calculs internes retenus pour{' '}
              <code>ref.derive.b_autres</code>, <code>dem.m.prestations</code>, la provenance LVTShift de{' '}
              <code>lvt.capi.part</code> et, pour mémoire, la dérivation par tranche de l'IR.
            </p>
          </div>
          <button
            type="button"
            className={`sb-btn hyp-advanced-toggle ${showAdvanced ? 'hyp-btn-active' : ''}`}
            aria-expanded={showAdvanced}
            aria-controls={showAdvanced ? 'hyp-advanced-panel' : undefined}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? 'Masquer la méthodologie avancée ' : 'Afficher la méthodologie avancée '}
            <span aria-hidden="true">{showAdvanced ? '▴' : '▾'}</span>
          </button>
        </div>

        {showAdvanced && derivations && (
          <div id="hyp-advanced-panel" className="hyp-advanced-panel">
            {/* A. ref.derive.b_autres */}
            <article className="hyp-method-card">
              <div className="hyp-method-head">
                <h3>
                  A. Dérive primaire hors vieillissement (<code>ref.derive.b_autres</code>) :{' '}
                  <strong>{fmt(derivations.bAutres.param.value, 2, { signed: true })} pt de PIB/an</strong>
                </h3>
                <StatusBadge status={derivations.bAutres.param.status} />
              </div>
              <p>
                <strong>Périmètre (zéro double compte) :</strong> séries officielles Eurostat 1995–2024 (France S13,{' '}
                <code>gov_10a_exp</code>, <code>gov_10a_main</code>, <code>nama_10_gdp</code>), dépense primaire hors
                vieillissement <code>TOTAL − D41PAY − GF07 (santé) − GF1002 (vieillesse)</code> ={' '}
                <strong>{fmt(derivations.bAutres.share2024Pct, 2)} % du PIB</strong> en 2024. Retirer{' '}
                <code>GF07</code> et <code>GF1002</code> exclut déjà la santé et les soins de longue durée liés au grand
                âge : aucun double comptage avec <code>ref.derive.a_sante</code>, même sur sa borne haute.
              </p>
              <p>
                <strong>Règle D7 :</strong> pour chaque fenêtre structurelle (hors points Covid 2020–2021 aux bornes), la
                dérive annuelle implicite face à la croissance potentielle{' '}
                <code>g_pot = {fmt(derivations.bAutres.gPotPct, 1)} %</code> vaut{' '}
                <code className="hyp-formula">
                  b = max(0 ; {fmt(derivations.bAutres.share2024Pct, 2)} % × (g_dép − {fmt(derivations.bAutres.gPotPct, 1)} %))
                </code>
                . La valeur interne retenue est la <strong>médiane des {derivations.bAutres.windows.length} fenêtres</strong> (
                <strong>
                  {fmt(derivations.bAutres.rawMedian, 3, { signed: true })} →{' '}
                  {fmt(derivations.bAutres.rounded, 2, { signed: true })} pt/an
                </strong>
                ), qui coïncide avec la fenêtre post-crise <strong>2007–2024</strong> (seule fenêtre où la croissance réelle
                observée du PIB, {fmt(derivations.bAutres.window2007?.gGdpPct, 2, { signed: true })} %/an, rejoint{' '}
                <code>g_pot</code>) et avec la pente MCO 2000–2024 hors Covid en part de PIB (
                {fmt(derivations.bAutres.ols2000ExCovid, 3, { signed: true })} pt/an).
              </p>
              <div className="hyp-table-wrap">
                <table className="hyp-table">
                  <thead>
                    <tr>
                      <th scope="col">Fenêtre Eurostat</th>
                      <th scope="col" className="hyp-num">Croiss. réelle dép.</th>
                      <th scope="col" className="hyp-num">Croiss. réelle PIB</th>
                      <th scope="col" className="hyp-num">Dérive obs. (% PIB/an)</th>
                      <th scope="col" className="hyp-num">Dérive D7 face à g_pot</th>
                    </tr>
                  </thead>
                  <tbody>
                    {derivations.bAutres.windows.map((w) => (
                      <tr key={w.id} className={w.id === '2007-2024' ? 'hyp-total-row' : ''}>
                        <th scope="row">{w.label}</th>
                        <td className="hyp-num">{fmt(w.gDepPct, 2, { signed: true })} %</td>
                        <td className="hyp-num">{fmt(w.gGdpPct, 2, { signed: true })} %</td>
                        <td className="hyp-num">{fmt(w.obsDriftPp, 3, { signed: true })} pt</td>
                        <td className="hyp-num">
                          <strong>{fmt(w.impliedD7, 3, { signed: true })} pt</strong>
                          {w.impliedRaw < 0 ? ` (brut ${fmt(w.impliedRaw, 3)})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="sb-help">
                <strong>Sensibilité sur la référence {derivations.bAutres.endYear10} (recalculée par le moteur) :</strong>{' '}
                {derivations.bAutres.debt2036Sensitivity
                  .map((s) => `à b = ${fmt(s.b, 2)} pt/an → dette ${fmt(s.debt2036Pct, 1)} % (solde ${fmt(s.balance2036Pct, 2, { signed: true })} %)`)
                  .join(' · ')}
                .
              </p>
            </article>

            {/* B. dem.m.prestations */}
            <article className="hyp-method-card">
              <div className="hyp-method-head">
                <h3>
                  B. Multiplicateur des prestations sociales (<code>dem.m.prestations</code>) :{' '}
                  <strong>{fmt(derivations.mPrestations.param.value, 2)}</strong> (fourchette{' '}
                  {fmt(derivations.mPrestations.param.low, 1)}–{fmt(derivations.mPrestations.param.high, 1)})
                </h3>
                <StatusBadge status={derivations.mPrestations.param.status} />
              </div>
              <p>
                <strong>Pourquoi un calcul interne :</strong> le modèle <em>Mésange</em> (Insee / DG Trésor, G2017/04) ne
                publie aucune variante « prestations seules » (les prestations en espèces forment{' '}
                {fmt((derivations.mPrestations.mesange?.prestWeight ?? Number.NaN) * 100, 0)} % du choc composite de dépense
                §4.1.2). La seule estimation française directe lue est la variante prestations sociales hors chômage de{' '}
                <strong>FR-BDF</strong> (Banque de France, WP 750, Tableau 11 p. 28) :{' '}
                <code>{derivations.mPrestations.profile.map((v) => fmt(v, 2, { signed: true })).join(' / ')} %</code> de PIB
                sur {derivations.mPrestations.profile.length} ans (cumul{' '}
                <strong>{fmt(derivations.mPrestations.cum4, 2)}</strong>).
              </p>
              <p>
                <strong>Méthode retenue (équivalence cumulée dans E4) :</strong> l'équation E4 applique un pic dès l'année 1
                puis décroît géométriquement au rythme <code>λ = {fmt(derivations.mPrestations.lambda, 1)}</code> (facteur
                cumulé sur 4 ans{' '}
                <code className="hyp-formula">
                  1 + λ + λ² + λ³ = {fmt(derivations.mPrestations.e4Factor4, 3)}
                </code>
                ). Retenir la seule année 1 de FR-BDF ({fmt(derivations.mPrestations.profile[0], 2)}) écraserait l'impulsion
                cumulée d'un modèle en cloche. Le multiplicateur équivalent qui reproduit la même impulsion cumulée sur 4 ans
                vaut{' '}
                <code className="hyp-formula">
                  {fmt(derivations.mPrestations.cum4, 2)} / {fmt(derivations.mPrestations.e4Factor4, 3)} ={' '}
                  {fmt(derivations.mPrestations.frBdfEq4, 3)} → {fmt(derivations.mPrestations.rounded, 2)}
                </code>
                .
              </p>
              <div className="hyp-table-wrap">
                <table className="hyp-table">
                  <thead>
                    <tr>
                      <th scope="col">Proxy / recoupement</th>
                      <th scope="col">Mode de lecture &amp; calcul</th>
                      <th scope="col" className="hyp-num">Valeur</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="hyp-total-row">
                      <th scope="row">FR-BDF (WP 750, Tab. 11) — équivalent E4 sur 4 ans (retenu)</th>
                      <td>Lecture directe PDF · cumul 4 ans ({fmt(derivations.mPrestations.cum4, 2)}) ÷ {fmt(derivations.mPrestations.e4Factor4, 3)}</td>
                      <td className="hyp-num"><strong>{fmt(derivations.mPrestations.frBdfEq4, 3)} → {fmt(derivations.mPrestations.rounded, 2)}</strong></td>
                    </tr>
                    <tr>
                      <th scope="row">FR-BDF — équivalent E4 sur 2 ans (contrôle borne basse)</th>
                      <td>Lecture directe PDF · cumul 2 ans ({fmt(derivations.mPrestations.cum2, 2)}) ÷ {fmt(derivations.mPrestations.e4Factor2, 2)}</td>
                      <td className="hyp-num">{fmt(derivations.mPrestations.frBdfEq2, 3)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Mésange G2017/04 — proxy revenu disponible (IR/CSG §§4.1.6–4.1.7)</th>
                      <td>Lecture directe PDF · plancher bas (propension à consommer ≥ contribuables IR/CSG)</td>
                      <td className="hyp-num">{fmt(derivations.mPrestations.mesangeIrCsgY1, 2)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Mésange G2017/04 — résidu algébrique du choc composite (§4.1.2)</th>
                      <td>
                        Lecture directe PDF · {fmt(derivations.mPrestations.mesange?.compositeY1, 2)} ={' '}
                        {fmt((derivations.mPrestations.mesange?.investWeight ?? Number.NaN) * 100, 0)} %×
                        {fmt(derivations.mPrestations.mesange?.investY1, 2)} +{' '}
                        {fmt((derivations.mPrestations.mesange?.remWeight ?? Number.NaN) * 100, 0)} %×m_rém +{' '}
                        {fmt((derivations.mPrestations.mesange?.achatsWeight ?? Number.NaN) * 100, 0)} %×m_achats +{' '}
                        {fmt((derivations.mPrestations.mesange?.prestWeight ?? Number.NaN) * 100, 0)} %×m_prest (m_direct =
                        1,0 vs moteur {fmt(derivations.mPrestations.mRem, 1)}/{fmt(derivations.mPrestations.mAchats, 1)})
                      </td>
                      <td className="hyp-num">{fmt(derivations.mPrestations.mesangeResidualUnit, 2)} à {fmt(derivations.mPrestations.mesangeResidualEngine, 2)}</td>
                    </tr>
                    <tr>
                      <th scope="row">Coenen et al. (2012, AEJ: Macro) — transferts généraux an 1</th>
                      <td>Secondaire (non relu dans le PDF primaire, valeurs en graphiques)</td>
                      <td className="hyp-num">{fmt(derivations.mPrestations.coenenSecondary, 2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </article>

            {/* C. lvt.capi.part */}
            <article className="hyp-method-card">
              <div className="hyp-method-head">
                <h3>
                  C. Capitalisation du module LVT (<code>lvt.capi.part</code>) :{' '}
                  <strong>{fmt(derivations.lvtCapi.param.value, 2)}</strong> (fourchette{' '}
                  {fmt(derivations.lvtCapi.param.low, 2)}–{fmt(derivations.lvtCapi.param.high, 2)})
                </h3>
                <StatusBadge status={derivations.lvtCapi.param.status} />
              </div>
              <p>
                <strong>Vérification d'héritage depuis <code>alles-delenda-est/LVTShift</code> :</strong> l'import épinglé{' '}
                <code>yields.json</code> (commit <code>{derivations.lvtCapi.provenance.commit}</code>, <code>as_of</code>{' '}
                {derivations.lvtCapi.provenance.asOf}) fournit les rendements des impôts remplacés et l'assiette foncière (
                <code>lvt.base_fonciere.2025</code>), mais <strong>n'exporte aucun paramètre de capitalisation</strong>{' '}
                (LVTShift est un modèle statique de répartition à produit constant ; aucun héritage automatique n'est donc
                possible). La note de recherche <code>lvtshift-fr/docs/research/dynamic-effects.md</code> (§5.4, lue
                directement) recommande en prose <strong>100 %</strong> en central et <strong>60 %</strong> en sensibilité
                (Palmon &amp; Smith 1998 : 62 % ; Høj et al. 2018 : capitalisation complète au Danemark).
              </p>
              <p>
                <strong>Valeur retenue dans le module (D12) :</strong> milieu de la fourchette{' '}
                <strong>{fmt(derivations.lvtCapi.param.value, 2)}</strong>, la même part pour la nouvelle taxe, qui baisse le
                prix du sol, et pour tous les impôts supprimés, qui le relèvent (taux réel{' '}
                <code>{fmt(derivations.lvtCapi.tauxParam.value, 1)} %</code>). Exception : une partie de la taxe foncière et de la
                THRS pesait sur le bâti et relève son prix,{' '}
                <code className="hyp-formula">
                  {fmt(derivations.lvtCapi.batiParam.value, 1)} × (1 − {fmt(derivations.lvtCapi.partSolParam.value, 3)}) ≈{' '}
                  {fmt(derivations.lvtCapi.resteBatiPct, 0)} %
                </code>{' '}
                de ces impôts (de 0 à {fmt((1 - derivations.lvtCapi.partSolParam.value) * 100, 0)} % ; milieu retenu, faute de
                source). Le sol perd cette valeur, y compris en S1, et le produit de la taxe baisse à taux fixé.
              </p>
              <div className="hyp-table-wrap">
                <table className="hyp-table">
                  <thead>
                    <tr>
                      <th scope="col">Scénario LVT</th>
                      <th scope="col" className="hyp-num">Produit total (Md€)</th>
                      <th scope="col" className="hyp-num">Prix du sol</th>
                      <th scope="col" className="hyp-num">Nouvelle taxe (% PIB)</th>
                      <th scope="col" className="hyp-num">Impôts supprimés (% PIB)</th>
                      <th scope="col" className="hyp-num">Effet net sur le produit (% PIB)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {derivations.lvtCapi.scenarios.map((s) => (
                      <tr key={s.id}>
                        <th scope="row">{s.id}</th>
                        <td className="hyp-num">{fmt(s.totalMd, 1)}</td>
                        <td className="hyp-num">{fmt(s.solPct, 1, { signed: true })} %</td>
                        <td className="hyp-num">{fmt(s.capiBrutePct, 3, { signed: true })} %</td>
                        <td className="hyp-num">{fmt(s.capiInversePct, 3, { signed: true })} %</td>
                        <td className="hyp-num"><strong>{fmt(s.netPct, 3, { signed: true })} %</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>

            {/* D. Pour mémoire : IR par tranche */}
            <article className="hyp-method-card">
              <div className="hyp-method-head">
                <h3>
                  D. Pour mémoire — Barème de l'IR par tranche (<code>src/engine/ir-tranches.js</code>)
                </h3>
                <StatusBadge status={derivations.irTranches.paramTheta.status} />
              </div>
              <p>
                Les revenus par tranche (total imposable + non imposé :{' '}
                <strong>{fmt(derivations.irTranches.totalRevenu, 1)} Md€</strong>) sont estimés par inversion du barème sur
                les effectifs et impôts nets DGFiP (revenus 2024), avec coin marginal complet (IR ×{' '}
                {fmt(derivations.irTranches.facteurCsg, 3)} + CSG/CRDS {fmt(derivations.irTranches.csgCrdsPct, 1)} % + CEHR
                en tranche {fmt(derivations.irTranches.topTranchePct, 0)} %). Ce socle commun produit{' '}
                une réaction totale <strong>θ proportionnel = {fmt(derivations.irTranches.thetaProp, 3)}</strong> (+1 pt sur chaque taux :{' '}
                {fmt(derivations.irTranches.thetaPoint, 3)}), vraie baisse du travail comprise. C'est un repère : le moteur compte l'évitement seul,{' '}
                <strong>comp.theta.ir = {fmt(derivations.irTranches.paramTheta.value * 100, 0)} %</strong>, et la baisse du travail dans le PIB. L'effet d'offre σ de l'IR utilise les mêmes revenus, mais part du salaire
                brut (cotisations salariales et abattement de 10 % compris) et d'une élasticité réelle plafonnée par tranche ; il est pondéré par la part des
                revenus d'activité au barème{' '}
                <code>offre.ir.part_actifs = {fmt(derivations.irTranches.paramPartActifs.value * 100, 1)} %</code>{' '}
                (1 017 / 1 475 Md€, DGFiP Stat n° 53 Tab. 1). L'effet d'offre de la CSG est calculé par salarié, sans cette pondération ; sa part active{' '}
                <code>offre.csg.part_actifs = {fmt(derivations.irTranches.paramPartActifsCsg.value * 100, 1)} %</code>,
                110 670 / 157 207 M€ CCSS oct. 2026, sert à l'effet sur l'emploi et à la répartition entre payeurs. En mode microsimulé Day 2b (par défaut), les parts réelles viennent du noyau statutaire <code>policyengine-fr</code> (section 4ter ci-dessous) ; voir <code>docs/policyengine-fr-linkage.md</code>.
              </p>
              <div className="hyp-table-wrap">
                <table className="hyp-table">
                  <thead>
                    <tr>
                      <th scope="col">Sensibilité IR (audit DGFiP Stat 53 et élasticités)</th>
                      <th scope="col" className="hyp-num">Assiette totale (Md€)</th>
                      <th scope="col" className="hyp-num"><span className="hyp-math">θ</span> prop.</th>
                      <th scope="col" className="hyp-num"><span className="hyp-math">θ</span>_réel</th>
                      <th scope="col" className="hyp-num"><span className="hyp-math">σ</span> IR (% PIB / %)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {derivations.irTranches.sensitivity.map((s) => (
                      <tr key={s.id} className={s.id === 'central' ? 'hyp-total-row' : ''}>
                        <th scope="row">{s.label}</th>
                        <td className="hyp-num">{fmt(s.totalRevenu, 1)}</td>
                        <td className="hyp-num">{fmt(s.thetaProp, 3)}</td>
                        <td className="hyp-num">{fmt(s.thetaReel, 3)}</td>
                        <td className="hyp-num"><strong>{fmt(s.sigmaPct, 3, { signed: true })} %</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
          </div>
        )}
      </section>

      {/* 4ter. MICROSIMULATION DAY 2 (POLICYENGINE-FR) */}
      <section id="hyp-microsim" className="hyp-section">
        <h2>4ter. Microsimulation ménages et comportements (<code>policyengine-fr</code>, Day 2)</h2>
        <p className="sb-help">
          Instantané déterministe intégré depuis <code>{MICROSIM_SOURCE.repo}</code> (commit{' '}
          <code>{MICROSIM_SOURCE.commit?.slice(0, 7)}</code>, {MICROSIM_SNAPSHOT.as_of}, SHA-256{' '}
          <code>{MICROSIM_SOURCE.sha256?.slice(0, 12)}</code>) sur {fmt(MICROSIM_SNAPSHOT.calibration_audit.n_households, 0)} ménages
          simulés d’après les tableaux de l’Insee, dont 2 500 parmi les 1 % aux plus hauts revenus. Aucun ne décrit un ménage réel.
          {' '}
          {MICROSIM_SNAPSHOT.unmodeled_clawback_programs.length > 0
            ? `Le noyau statutaire n’inclut pas les aides au logement (${MICROSIM_SNAPSHOT.unmodeled_clawback_programs.join(', ').toUpperCase()}).`
            : 'Le noyau statutaire couvre l’ensemble de la chaîne socio-fiscale modélisée, y compris l’ASPA et les aides au logement (APL).'}
        </p>

        <h3>Table 1 — Calibrage macroéconomique et inégalités {MICROSIM_SNAPSHOT.year}</h3>
        <p className="sb-help">
          Indices 2025 : Gini = <strong>{fmt(MICROSIM_SNAPSHOT.baseline.inequality.gini, 4)}</strong> · Pauvreté 60 % ={' '}
          <strong>{fmt(MICROSIM_SNAPSHOT.baseline.inequality.poverty_rate_60pct * 100, 2)} %</strong> · Rapport D9/D1 ={' '}
          <strong>{fmt(MICROSIM_SNAPSHOT.baseline.inequality.d9_d1_ratio, 2)}</strong> (raking :{' '}
          {MICROSIM_SNAPSHOT.calibration_audit.raking_iterations} itérations, erreur max{' '}
          {MICROSIM_SNAPSHOT.calibration_audit.raking_max_rel_error.toExponential(1)}).
          {' '}
          Ces indices sont calculés après impôts sur les biens immobiliers ; mesurés comme le fait l’Insee, ils donnent un Gini
          de {fmt(mesureInsee('gini_ndv').actual, 3)} et un taux de pauvreté de{' '}
          {fmt(mesureInsee('poverty_rate_60pct').actual * 100, 1)} % (Insee, 2024 : {fmt(mesureInsee('gini_ndv').target, 3)} et{' '}
          {fmt(mesureInsee('poverty_rate_60pct').target * 100, 1)} %). La répartition reste inexacte : trop de
          pauvres parmi les personnes seules, trop peu parmi les familles. Le RSA versé reste inférieur d’environ 20 % au montant
          officiel. L’effet des mesures sur la pauvreté n’est donc pas affiché.
        </p>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Agrégat / cible primaire</th>
                <th scope="col" className="hyp-num">Modélisé</th>
                <th scope="col" className="hyp-num">Cible</th>
                <th scope="col" className="hyp-num">Écart (%)</th>
                <th scope="col" className="hyp-num">Tolérance</th>
              </tr>
            </thead>
            <tbody>
              {MICROSIM_SNAPSHOT.calibration_audit.hard_checks.map((hc) => (
                <tr key={hc.metric}>
                  <th scope="row"><code>{hc.metric}</code></th>
                  <td className="hyp-num">{fmt(hc.actual, 1)}</td>
                  <td className="hyp-num">{fmt(hc.target, 1)}</td>
                  <td className="hyp-num">{fmt(hc.rel_err_pct, 2)} %</td>
                  <td className="hyp-num">±{fmt(hc.tol_pct, 1)} %</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>Table 2 — Paramètres comportementaux microsimulés (fourchettes bas / central / haut)</h3>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Levier</th>
                <th scope="col" className="hyp-num">Réf. choc</th>
                <th scope="col" className="hyp-num">m effectif (bas / ctr / haut)</th>
                <th scope="col" className="hyp-num">θ_réel ctr</th>
                <th scope="col" className="hyp-num">θ_ETI (bas / ctr / haut)</th>
                <th scope="col" className="hyp-num">θ_émig ctr</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(MICROSIM_SNAPSHOT.behavioral_summary).map(([lid, bs]) => (
                <tr key={lid}>
                  <th scope="row"><code>{lid}</code></th>
                  <td className="hyp-num">{fmt(bs.reference_param, 1, { signed: true })}</td>
                  <td className="hyp-num">{fmt(bs.m_effective.low, 3)} / <strong>{fmt(bs.m_effective.central, 3)}</strong> / {fmt(bs.m_effective.high, 3)}</td>
                  <td className="hyp-num">{fmt(bs.theta_real_micro.central, 3)}</td>
                  <td className="hyp-num">{fmt(bs.theta_eti_micro.low, 3)} / <strong>{fmt(bs.theta_eti_micro.central, 3)}</strong> / {fmt(bs.theta_eti_micro.high, 3)}</td>
                  <td className="hyp-num">{fmt(bs.theta_emigration.central, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3>Table 3 — Immunité territoriale (situs foncier CGI art. 965 / 164 B) vs capital mobile</h3>
        <div className="hyp-table-wrap">
          <table className="hyp-table">
            <thead>
              <tr>
                <th scope="col">Réforme diagnostique</th>
                <th scope="col" className="hyp-num">Rendement statique (Md€)</th>
                <th scope="col" className="hyp-num">Après comportement (Md€)</th>
                <th scope="col" className="hyp-num">θ_émig (central)</th>
                <th scope="col" className="hyp-num">Exils estimés (foyers)</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['lvt_S1', 'Taxe sur la valeur du sol (LVT S1)', MICROSIM_SNAPSHOT.lvt_scenarios.S1],
                ...Object.entries(MICROSIM_SNAPSHOT.diagnostic_tail_reforms).map(([k, v]) => [k, k, v]),
              ].map(([id, label, ev]) => (
                <tr key={id}>
                  <th scope="row"><code>{label}</code></th>
                  <td className="hyp-num">{fmt(ev.r_stat_meur / 1000, 2, { signed: true })}</td>
                  <td className="hyp-num">{fmt(ev.r_beh_meur.central / 1000, 2, { signed: true })}</td>
                  <td className="hyp-num">{fmt(ev.theta_emigration.central, 4)}</td>
                  <td className="hyp-num">{fmt(ev.emigration_exits_foyers.central, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. QUESTIONS AUX RELECTEURS */}
      <section id="hyp-questions" className="hyp-section">
        <h2>5. Questions aux relecteurs : résolutions Day 2b (par défaut) et cadrage macroéconomique (<code>docs/model-note.md</code> §12)</h2>
        <p className="sb-help">
          Deux des quatre fiches ci-dessous (questions 1 et 4, couvrant les points 1, 4, 5 et 6 de{' '}
          <code>docs/model-note.md</code> §12) sont désormais résolues et actives par défaut via la microsimulation Day 2b (
          <code>policyengine-fr</code>, section 4ter) ; les questions 2 et 3 intègrent les révisions recommandées par la
          littérature primaire (fourchette de <code>fisc.eps_offre</code> à 34–47 %, crise de la dette à seuils, commune à
          CapiModel, et signalement au-delà de 180 % du PIB) :
        </p>
        <div className="hyp-questions">
          {questions.map((q) => (
            <article key={q.numero} className="hyp-question-card">
              <h3>{q.numero}. {q.titre}</h3>
              <p>{q.resume}</p>
              <p className="hyp-question-status">{q.statut}</p>
            </article>
          ))}
        </div>
        <p className="sb-help hyp-footnote">
          Référence complète : <code>docs/model-note.md</code> (note de modèle v0.3) et <code>src/engine/params.js</code>{' '}
          (catalogue des {Object.keys(PARAM_BY_ID).length} paramètres).
        </p>
      </section>
    </div>
  )
}
