import { memo } from 'react'
import { PARAM_BY_ID } from '../../engine/params.js'
import { LEVERS } from '../../engine/levers.js'
import { DEFAULT_MICRO_CALIBRATION } from '../../engine/project.js'
import { LVT_SCENARIO_BY_CODE } from '../../engine/lvt-snapshot.js'
import { MACRO_VARIANT_BY_ID } from './presets'
import { STRESS_TEST_BY_ID } from './stressTests'
import { fmt, deltaTone, visibleLines, HIDE_BELOW, debtMovesAgainstBalance, YEAR1_PARADOX_TEXT, shortReaderLabels } from './helpers'
import { betaRegimeText, restructuringText, crisisPhrase } from './warnings'
import { InfoPopover, StatusBadge, ParamInfo } from './InfoPopover'

function Delta({ value, unit, lowerIsBetter, vsLabel = 'réf.', className = '' }) {
  if (!Number.isFinite(value)) return null // pas d'écart après une restructuration forcée
  const tone = deltaTone(value, lowerIsBetter)
  return <span className={`sb-delta sb-delta-${tone}${className ? ` ${className}` : ''}`}>{fmt(value, 1, { signed: true })} {unit} vs {vsLabel}</span>
}

const MICRO_SHORT = { micro: 'sans émigration des hauts patrimoines', off: 'réactions moyennes du catalogue' }

function summarizePinnedScenario(pinned) {
  if (!pinned) return ''
  const parts = []
  if (pinned.stressId && Object.hasOwn(STRESS_TEST_BY_ID, pinned.stressId)) parts.push(STRESS_TEST_BY_ID[pinned.stressId].titre)
  else if (pinned.macroId && Object.hasOwn(MACRO_VARIANT_BY_ID, pinned.macroId)) parts.push(MACRO_VARIANT_BY_ID[pinned.macroId].label)
  for (const l of LEVERS) {
    const v = pinned.values?.[l.id]
    if (typeof v === 'number' && Number.isFinite(v) && v !== 0) parts.push(`${l.titre} ${fmt(v, 1, { signed: true })}`)
  }
  if (pinned.lvt?.scenario > 0 && LVT_SCENARIO_BY_CODE[pinned.lvt.scenario]) {
    parts.push(`Foncier ${LVT_SCENARIO_BY_CODE[pinned.lvt.scenario].id}${pinned.lvt.ocde ? ' (OCDE)' : ''}`)
  }
  if (pinned.ysCase && pinned.ysCase !== 'central') parts.push(`cas ${pinned.ysCase}`)
  if (pinned.phasingYears > 1) parts.push(`rampe ${pinned.phasingYears} ans`)
  if (pinned.demandRegime && pinned.demandRegime !== 'normal') parts.push(`régime ${pinned.demandRegime}`)
  if (pinned.endogenousInflation) parts.push('inflation endogène')
  const micro = pinned.microCalibration ?? DEFAULT_MICRO_CALIBRATION
  if (micro !== DEFAULT_MICRO_CALIBRATION && Object.hasOwn(MICRO_SHORT, micro)) parts.push(MICRO_SHORT[micro])
  parts.push(...shortReaderLabels(pinned))
  return parts.length ? parts.join(' · ') : 'Aucun levier (référence)'
}

export const ComparisonBanner = memo(function ComparisonBanner({
  pinned,
  isIdentical,
  onLabelChange,
  onSwap,
  onReplace,
  onClear,
  liveMessage = '',
}) {
  if (!pinned) return null
  return (
    <div className="sb-compare-banner" role="region" aria-label="Comparaison Scénario A et Scénario B">
      <div className="sb-compare-rows">
        <div className="sb-compare-row">
          <span className="sb-compare-swatch sb-compare-swatch-a" aria-hidden="true" />
          <label htmlFor="sb-compare-label" className="visually-hidden">Nom du scénario épinglé A</label>
          <input
            id="sb-compare-label"
            type="text"
            className="sb-compare-label-input"
            maxLength={40}
            value={pinned.label}
            onChange={(e) => onLabelChange(e.target.value)}
            aria-label="Nom du scénario épinglé A"
          />
          {pinned.ysCase && pinned.ysCase !== 'central' && (
            <span className="sb-badge">cas : {pinned.ysCase}</span>
          )}
          <span className="sb-compare-summary">{summarizePinnedScenario(pinned)}</span>
        </div>
        <div className="sb-compare-row">
          <span className="sb-compare-swatch sb-compare-swatch-b" aria-hidden="true" />
          <span>
            <strong>Scénario actif (B)</strong> — piloté par les curseurs
            {isIdentical && <span className="sb-muted"> · Identique à A — modifiez un levier pour comparer</span>}
          </span>
        </div>
      </div>
      <div className="sb-compare-actions">
        <button type="button" className="sb-btn" onClick={onSwap}>Échanger A ↔ B</button>
        <button type="button" className="sb-btn" onClick={onReplace}>Remplacer A par B</button>
        <button type="button" className="sb-btn" onClick={onClear}>Effacer A</button>
      </div>
      <span role="status" aria-live="polite" className="visually-hidden">{liveMessage}</span>
    </div>
  )
})

/** Bandeau au-dessus des résultats : restructuration forcée et dette hors du domaine étudié (> 180 % du PIB). */
export function WarningBanner({ warnings }) {
  if (!warnings?.betaRegime && !warnings?.restructuring) return null
  return (
    <div className="sb-warnings">
      {warnings.restructuring && <p className="sb-warning sb-warning-2" role="alert"><strong>Attention.</strong> {restructuringText(warnings.restructuring)}</p>}
      {warnings.betaRegime && <p className="sb-warning sb-warning-info" role="status">{betaRegimeText(warnings.betaRegime)}</p>}
    </div>
  )
}

/**
 * Année de restructuration forcée d'ici 2056, marchés calmes puis en panique, quel que soit l'horizon affiché.
 * `crisis` : { scenario, reference } (voir crisisYears dans project.js) ; `reference` est omise quand le scénario ne contient aucune mesure.
 */
export function CrisisOutlook({ crisis }) {
  if (!crisis?.scenario) return null
  const debtMax = fmt(PARAM_BY_ID['dette.restructuration.dette'].value, 0)
  const rateMax = fmt(PARAM_BY_ID['dette.restructuration.taux'].value, 1)
  return (
    <p className="sb-crisis">
      <strong>Crise de la dette.</strong>{' '}
      {crisis.reference
        ? <>Votre scénario : {crisisPhrase(crisis.scenario)}. Sans mesure : {crisisPhrase(crisis.reference)}.</>
        : <>Sans mesure nouvelle : {crisisPhrase(crisis.scenario)}.</>}{' '}
      <span className="sb-muted">Seuils supposés : dette au-delà de {debtMax} % du PIB, ou emprunts nouveaux à {rateMax} %.</span>
    </p>
  )
}

/** Notes d'une fiche dont l'année suit une restructuration forcée (scénario, puis référence). */
export function CrisisNotes({ snap }) {
  if (snap.crisisYear) return <p className="sb-snap-note sb-snap-crisis">Restructuration forcée vers {snap.crisisYear} : le simulateur ne donne plus de chiffres ensuite.</p>
  const missing = [
    ...(snap.refCrisisYear ? [`sans mesure, la restructuration serait forcée vers ${snap.refCrisisYear}`] : []),
    ...(snap.aCrisisYear ? [`le scénario A est restructuré vers ${snap.aCrisisYear}`] : []),
  ]
  return missing.length > 0 ? <p className="sb-snap-note">Écart non affiché : {missing.join(' ; ')}.</p> : null
}

function SnapshotCard({ titre, snap, explainParadox = false }) {
  const hasA = snap.debtDeltaVsA !== undefined
  return (
    <div className="sb-snap">
      <h3>{titre} <span className="sb-muted">({snap.year})</span></h3>
      <CrisisNotes snap={snap} />
      {!snap.crisisYear && <dl>
        <div>
          <dt>Dette</dt>
          <dd>
            <strong>{fmt(snap.debtRatio, 1)} % du PIB</strong>
            <Delta value={snap.debtDelta} unit="pt" lowerIsBetter />
            {hasA && <Delta value={snap.debtDeltaVsA} unit="pt" lowerIsBetter vsLabel="A" className="sb-delta-vs-a" />}
          </dd>
        </div>
        <div>
          <dt>Solde</dt>
          <dd>
            <strong>{fmt(snap.balanceRatio, 2)} % du PIB</strong>
            <Delta value={snap.balanceDelta} unit="pt" lowerIsBetter={false} />
            {hasA && <Delta value={snap.balanceDeltaVsA} unit="pt" lowerIsBetter={false} vsLabel="A" className="sb-delta-vs-a" />}
          </dd>
        </div>
        <div>
          <dt>Intérêts</dt>
          <dd>
            <strong>{fmt(snap.interest, 1)} Md€</strong> <span className="sb-muted">({fmt(snap.interestRatio, 2)} % du PIB)</span>
            <Delta value={snap.interestDelta} unit="Md€" lowerIsBetter />
            {hasA && <Delta value={snap.interestDeltaVsA} unit="Md€" lowerIsBetter vsLabel="A" className="sb-delta-vs-a" />}
          </dd>
        </div>
      </dl>}
      {explainParadox && debtMovesAgainstBalance(snap) && <p className="sb-snap-note">{YEAR1_PARADOX_TEXT}</p>}
    </div>
  )
}

function milestoneTone(status) {
  if (status === 'sustained') return 'sb-target-ok'
  if (status === 'transient') return 'sb-target-warn'
  return 'sb-target-unmet'
}

export const TargetsSummary = memo(function TargetsSummary({ targets, showEuNetExp = true }) {
  if (!targets?.endYearTarget) return null
  const { endYear, endYearTarget: sp, debtStabilization: stab, deficit3Pct: def3, euNetExpenditure: dpn } = targets
  const gapMd = sp.effortGapMd
  const gapPct = sp.effortGapPct
  const gapTone = Number.isFinite(gapMd) && gapMd <= 0.05 ? 'sb-target-ok' : 'sb-target-unmet'
  const gapHeadline = !Number.isFinite(gapMd)
    ? '—'
    : gapMd > 0.05
      ? `Manque ${fmt(gapMd, 1)} Md€ (${fmt(gapPct, 2, { signed: true })} pt PIB)`
      : gapMd < -0.05
        ? `Marge de ${fmt(Math.abs(gapMd), 1)} Md€ (${fmt(gapPct, 2, { signed: true })} pt PIB)`
        : 'À l\'équilibre stabilisant (0,0 Md€)'

  const stabHeadline = stab.status === 'sustained'
    ? `Stabilisée dès ${stab.year}`
    : stab.status === 'transient'
      ? `Temporaire (${stab.firstYear}${stab.lastYear > stab.firstYear ? `–${stab.lastYear}` : ''})`
      : `Non atteinte d'ici ${endYear}`
  const stabSub = stab.status === 'transient'
    ? `Repart à la hausse ensuite (${fmt(stab.endDeltaPp, 2, { signed: true })} pt en ${endYear})`
    : `Variation en ${endYear} : ${fmt(stab.endDeltaPp, 2, { signed: true })} pt de PIB`

  const def3Headline = def3.status === 'sustained'
    ? `≤ 3 % de déficit dès ${def3.year}`
    : def3.status === 'transient'
      ? `Temporaire (${def3.firstYear}${def3.lastYear > def3.firstYear ? `–${def3.lastYear}` : ''})`
      : `Non atteint d'ici ${endYear}`
  const nearThreshold = def3.status !== 'sustained' && Number.isFinite(def3.endBalancePct) && def3.endBalancePct > -3.005 && def3.endBalancePct < -3
  const def3Sub = nearThreshold
    ? `Légèrement sous −3,0 % en ${endYear} (${fmt(def3.endBalancePct, 3)} %)`
    : def3.status === 'transient'
      ? `Repasse sous −3 % ensuite (${fmt(def3.endBalancePct, 2)} % en ${endYear})`
      : `Solde APU en ${endYear} : ${fmt(def3.endBalancePct, 2)} % du PIB`

  return (
    <div className="sb-targets" role="region" aria-label="Repères budgétaires français et européens">
      <div className="sb-target">
        <div className="sb-target-head">
          <span className="sb-target-title">Solde primaire stabilisant ({endYear})</span>
          <InfoPopover label={`Solde primaire stabilisant en ${endYear}`}>
            <span className="sb-info-line">
              Solde primaire stabilisant le ratio dette/PIB l&apos;année {endYear} (équation E11 en temps discret exact) :{' '}
              <code>sp*(t) = [INT(t) − g_nom(t) × D(t−1)] / Y(t)</code>. Par identité comptable, la variation annuelle du ratio dette/PIB vaut exactement{' '}
              <code>sp*(t) − sp(t)</code>.
            </span>
            <span className="sb-info-line">
              Cible tendancielle hors variation ponctuelle de l&apos;écart de PIB : <strong>{fmt(sp.spStarStructPct, 2, { signed: true })} % du PIB</strong> ({fmt(sp.spStarStructMd, 1, { signed: true })} Md€).
            </span>
            <span className="sb-info-line">
              Attention : cet écart est mesuré <em>ex post</em> (après réaction comportementale θ, stabilisateurs et charge d&apos;intérêts), non en rendement statique <em>ex ante</em> des curseurs.
            </span>
          </InfoPopover>
        </div>
        <div className={`sb-target-val ${gapTone}`}>{gapHeadline}</div>
        <div className="sb-target-sub">
          Requis : {fmt(sp.spStarPct, 2, { signed: true })} % PIB · effectif : {fmt(sp.spActualPct, 2, { signed: true })} %
        </div>
      </div>

      <div className="sb-target">
        <div className="sb-target-head">
          <span className="sb-target-title">Stabilisation dette / PIB</span>
          <InfoPopover label="Année de stabilisation du ratio dette/PIB">
            <span className="sb-info-line">
              Première année à partir de laquelle le ratio dette/PIB cesse de croître (<code>Δ(D/Y) ≤ 0</code>) continûment jusqu&apos;à la fin de l&apos;horizon ({endYear}).
            </span>
            <span className="sb-info-line">
              Un recul isolé en 2027 causé uniquement par le gonflement transitoire du PIB lors d&apos;une relance (paradoxe du dénominateur) est exclu ; une stabilisation suivie d&apos;une rechute liée au refinancement du stock ancien ou au vieillissement est signalée comme « Temporaire ».
            </span>
          </InfoPopover>
        </div>
        <div className={`sb-target-val ${milestoneTone(stab.status)}`}>{stabHeadline}</div>
        <div className="sb-target-sub">{stabSub}</div>
      </div>

      <div className="sb-target">
        <div className="sb-target-head">
          <span className="sb-target-title">Seuil UE déficit ≤ 3 % PIB</span>
          <InfoPopover label="Seuil européen de déficit public de 3 % du PIB">
            <span className="sb-info-line">
              Repère juridique européen : besoin de financement de l&apos;ensemble des administrations publiques consolidées (S.13) au plus égal à 3,0 % du PIB, soit solde ≥ −3,0 % (art. 126 TFUE et Protocole n° 12 ; valeur de référence de dette : {fmt(PARAM_BY_ID['cmp.ue.dette_seuil'].value, 0)} % du PIB).
            </span>
            <span className="sb-info-sub">
              <strong>cmp.ue.solde_seuil</strong>
              <ParamInfo param={PARAM_BY_ID['cmp.ue.solde_seuil']} />
            </span>
          </InfoPopover>
        </div>
        <div className={`sb-target-val ${milestoneTone(def3.status)}`}>{def3Headline}</div>
        <div className="sb-target-sub">{def3Sub}</div>
      </div>

      {showEuNetExp && dpn && (
        <div className="sb-target">
          <div className="sb-target-head">
            <span className="sb-target-title">Règle UE dépense nette 2026–29</span>
            <InfoPopover label="Règle européenne de dépense primaire nette 2026–2029 (proxy)">
              <span className="sb-info-line">
                Proxy reconstitué de l&apos;indicateur opérationnel unique du cadre budgétaire européen réformé (Règlement (UE) 2024/1263, art. 2 pt 2 et art. 22 ; Recommandations du Conseil du 21 janv. 2025 sur le PSMT 2025–2029 : plafonds nominaux de +{fmt(PARAM_BY_ID['cmp.ue.dpn_plafond.2026_2028'].value, 1)} % en 2027–2028 et +{fmt(PARAM_BY_ID['cmp.ue.dpn_plafond.2029'].value, 1)} % en 2029, soit {fmt(dpn.avgCeilingPct, 2, { signed: true })} %/an ou {fmt(dpn.cumCeilingPct, 2, { signed: true })} % cumulés sur 2026–2029).
              </span>
              <span className="sb-info-line">
                Reconstitué sur la dépense primaire tendancielle hors intérêts et hors cycle (55,0 % du PIB en 2026 + dérives dA + dB), nette des économies de dépenses (après reports sociaux pour l&apos;âge légal) et des mesures nouvelles en recettes ex ante (DRM). Une hausse de TVA y ajoute les pensions et prestations relevées avec les prix. Profil annuel : {fmt(dpn.annualGrowthPct[2027], 2, { signed: true })} % (2027), {fmt(dpn.annualGrowthPct[2028], 2, { signed: true })} % (2028), {fmt(dpn.annualGrowthPct[2029], 2, { signed: true })} % (2029). Limites : fonds UE, cofinancements et mesures ponctuelles non modélisés.
              </span>
              <span className="sb-info-sub">
                <strong>cmp.ue.dpn_plafond.2026_2028</strong>
                <ParamInfo param={PARAM_BY_ID['cmp.ue.dpn_plafond.2026_2028']} />
              </span>
            </InfoPopover>
          </div>
          <div className={`sb-target-val ${dpn.withinCeiling ? 'sb-target-ok' : 'sb-target-unmet'}`}>
            {fmt(dpn.avgGrowthPct, 2, { signed: true })} %/an · plafond {fmt(dpn.avgCeilingPct, 2, { signed: true })} %/an
          </div>
          <div className="sb-target-sub">
            <StatusBadge status={dpn.status} /> Cumul 26–29 : {fmt(dpn.cumGrowthPct, 1, { signed: true })} % (max {fmt(dpn.cumCeilingPct, 1, { signed: true })} %)
          </div>
        </div>
      )}
    </div>
  )
})

const cell = (value, crisisYear, digits, signed) => (crisisYear ? `crise vers ${crisisYear}` : fmt(value, digits, { signed }))

/** Solde, dette et PIB dans 1, 5, 10 et 30 ans, quel que soit l'horizon des graphiques ; la référence entre parenthèses. */
export function OverviewTable({ rows, hasMeasures, macroLabel = null }) {
  if (!rows?.length) return null
  const base = macroLabel ? 'sans mesure, prévisions indépendantes' : 'sans mesure'
  return (
    <div className="sb-table-wrap sb-overview">
      <table className="sb-table">
        <caption>Dans 1, 5, 10 et 30 ans, solde et dette en % du PIB{hasMeasures && ` (entre parenthèses : ${base})`}</caption>
        <thead>
          <tr>
            <th scope="col">Horizon</th>
            <th scope="col">Solde public</th>
            <th scope="col">Dette publique</th>
            {hasMeasures && <th scope="col">Effet des mesures sur le PIB, en volume</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <th scope="row">{r.n} an{r.n > 1 ? 's' : ''} ({r.year})</th>
              <td>{cell(r.balanceRatio, r.crisisYear, 1, true)}{hasMeasures && ` (${cell(r.balanceRatioRef, r.refCrisisYear, 1, true)})`}</td>
              <td>{cell(r.debtRatio, r.crisisYear, 0, false)}{hasMeasures && ` (${cell(r.debtRatioRef, r.refCrisisYear, 0, false)})`}</td>
              {hasMeasures && <td>{r.gdpDelta === null ? 'non calculé' : `${fmt(r.gdpDelta, 1, { signed: true })} %`}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sb-help">Un an après et à long terme, les effets peuvent différer beaucoup : le choc sur la demande est immédiat puis s&apos;estompe, les effets sur l&apos;offre mettent des années à venir. À 30 ans, c&apos;est un ordre de grandeur, pas une prévision.{rows.some((r) => r.crisisYear || r.refCrisisYear) && ' « Crise » : restructuration forcée de la dette, après laquelle le simulateur ne donne plus de chiffres.'}</p>
    </div>
  )
}

export const Snapshots = memo(function Snapshots({ snaps, targets = null, crisis = null, overview = null, hasMeasures = false, macroLabel = null }) {
  return (
    <section className="sb-section" aria-labelledby="sb-fiches">
      <h2 id="sb-fiches">Résultats clés</h2>
      <p className="sb-help">Vert : mieux que la référence ; rouge : moins bien (dette et intérêts plus bas, solde plus haut = mieux). Repères budgétaires ci-dessous à titre de comparaison (jamais des cibles internes du moteur).</p>
      <CrisisOutlook crisis={crisis} />
      <OverviewTable rows={overview} hasMeasures={hasMeasures} macroLabel={macroLabel} />
      <div className="sb-snaps">
        {snaps.map((s, i) => <SnapshotCard key={s.titre} titre={s.titre} snap={s.snap} explainParadox={i === 0} />)}
      </div>
      {targets && <TargetsSummary targets={targets} showEuNetExp />}
    </section>
  )
})

const KIND_ORDER = ['macro', 'statique', 'comportement', 'demande', 'offre', 'inflation', 'interets']
const KIND_TITLES = {
  macro: 'Hypothèses macroéconomiques et énergies fossiles',
  statique: 'Mesures : effet statique', comportement: 'Réaction comportementale et reports', demande: 'Demande',
  offre: 'Effets d\'offre', inflation: 'Inflation endogène (Phase 3)', interets: 'Intérêts',
}

export const DecompositionTable = memo(function DecompositionTable({
  decomposition,
  years,
  yearIdx,
  onYear,
  hasComparison = false,
  decompBase = 'ref',
  onDecompBase,
  pinnedLabel = null,
}) {
  const lines = visibleLines(decomposition.lines)
  const hidden = decomposition.lines.length - lines.length
  const vsPinned = hasComparison && decompBase === 'pinned'
  return (
    <section className="sb-section" aria-labelledby="sb-decomposition">
      <h2 id="sb-decomposition">Décomposition par cause</h2>
      <p className="sb-help">
        Écart de solde public entre {vsPinned ? `votre scénario actif (B) et le scénario épinglé A (${pinnedLabel ?? 'A'})` : 'votre scénario et la référence'}, en Md€, pour l&apos;année choisie. Les lignes nulles dans le cas retenu sont masquées.
      </p>
      {hasComparison && onDecompBase && (
        <div className="sb-seg-toggle" role="group" aria-label="Base de comparaison de la décomposition">
          <button
            type="button"
            className={`sb-seg-btn${!vsPinned ? ' sb-seg-btn-active' : ''}`}
            aria-pressed={!vsPinned}
            onClick={() => onDecompBase('ref')}
          >
            vs Référence
          </button>
          <button
            type="button"
            className={`sb-seg-btn${vsPinned ? ' sb-seg-btn-active' : ''}`}
            aria-pressed={vsPinned}
            onClick={() => onDecompBase('pinned')}
          >
            vs Scénario A ({pinnedLabel || 'A'})
          </button>
        </div>
      )}
      <div className="sb-yearpick">
        <label htmlFor="sb-year">Année : <strong>{decomposition.year}</strong></label>
        <input id="sb-year" type="range" className="sb-slider" min={1} max={years.length - 1} step={1} value={yearIdx} aria-valuetext={`Année ${decomposition.year}`} onChange={(e) => onYear(parseInt(e.target.value, 10))} />
      </div>
      {lines.length === 0 ? (
        <p className="sb-empty">
          {vsPinned
            ? 'Aucune différence cette année entre B et A (scénarios identiques ou mesures pas encore entrées en vigueur).'
            : 'Aucun effet sur le solde cette année (aucun levier actif, ou mesure pas encore entrée en vigueur).'}
        </p>
      ) : (
        <table className="sb-table">
          <caption className="visually-hidden">Décomposition de l&apos;écart de solde en {decomposition.year}</caption>
          <thead><tr><th scope="col">Cause</th><th scope="col" className="sb-num">Md€</th></tr></thead>
          <tbody>
            {KIND_ORDER.map((kind) => lines.filter((l) => l.kind === kind).map((l, i) => (
              <tr key={l.key} className={`sb-kind-${kind}`}>
                <th scope="row">
                  {i === 0 && <span className="sb-kind-title">{KIND_TITLES[kind]}</span>}
                  {l.label}
                  {l.gdpPct !== undefined && Math.abs(l.gdpPct) >= 0.0005 && <span className="sb-muted"> · PIB {fmt(l.gdpPct, 3, { signed: true })} %</span>}
                  {l.detail && <>{' '}<InfoPopover label={l.label}><span className="sb-info-line">{l.detail}</span></InfoPopover></>}
                </th>
                <td className="sb-num">{fmt(l.montant, 1, { signed: true })}</td>
              </tr>
            )))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">{vsPinned ? 'Écart de solde total (B − A)' : 'Écart de solde total'}</th>
              <td className="sb-num">{fmt(decomposition.ecart, 1, { signed: true })}</td>
            </tr>
          </tfoot>
        </table>
      )}
      {hidden > 0 && <p className="sb-help">{hidden} ligne(s) inférieure(s) à {fmt(HIDE_BELOW, 2)} Md€ masquée(s) ; le total les inclut.</p>}
    </section>
  )
})

export const BlocksTable = memo(function BlocksTable({ blocks, year }) {
  const hasA = blocks?.[0]?.deltaVsA !== undefined
  return (
    <section className="sb-section" aria-labelledby="sb-blocs">
      <h2 id="sb-blocs">Trois blocs en {year}</h2>
      <p className="sb-help">Solde de chaque bloc après charge d&apos;intérêts. Le bloc local n&apos;a pas de levier propre : il reçoit sa part des fonctions de dépense partagées avec l&apos;État (clé de répartition provisoire) et les sorties des modules actifs, détaillées sur une ligne distincte.</p>
      <table className={`sb-table${hasA ? ' sb-table-compare' : ''}`}>
        <thead>
          <tr>
            <th scope="col">Bloc</th>
            <th scope="col" className="sb-num">Solde (Md€)</th>
            <th scope="col" className="sb-num">% PIB</th>
            <th scope="col" className="sb-num">vs réf. (Md€)</th>
            {hasA && <th scope="col" className="sb-num">vs A (Md€)</th>}
          </tr>
        </thead>
        <tbody>
          {blocks.map((b) => (
            <tr key={b.id}>
              <th scope="row">{b.label}</th>
              <td className="sb-num">{fmt(b.balance, 1)}</td>
              <td className="sb-num">{fmt(b.balanceRatio, 2)}</td>
              <td className="sb-num">{fmt(b.delta, 1, { signed: true })}</td>
              {hasA && <td className="sb-num">{fmt(b.deltaVsA, 1, { signed: true })}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
})
