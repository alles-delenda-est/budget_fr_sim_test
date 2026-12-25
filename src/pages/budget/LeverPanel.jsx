import { useId, memo } from 'react'
import { staticYield, effectiveRampFor, STRUCTURAL_LEVERS, QUALITATIVE_NOTES } from '../../engine/levers.js'
import { START_YEAR } from '../../engine/project.js'
import { SUPPLY_BY_LEVER } from '../../engine/supply.js'
import { hasWedgeChannel } from '../../engine/unemployment.js'
import { PARAM_BY_ID, isEstimated } from '../../engine/params.js'
import { fmt, groupedLevers, sliderStep, replacedNote, leverSetting, leverBaseParams, yearlyNote } from './helpers'
import { InfoPopover, StatusBadge, ParamInfo } from './InfoPopover'
import JobsNote from './JobsNote'

const GROUPED_LEVERS = groupedLevers()

const LeverSlider = memo(function LeverSlider({ lever, value, onChange, P, ysCase, phasingYears = 1, replaced = null }) {
  const id = useId()
  const yieldMd = staticYield(lever, value, P)
  const rendIds = lever.rendParams ?? [`rend.${lever.id}`]
  const params = [...rendIds, lever.offsetParam, lever.theta?.id, ...leverBaseParams(lever), lever.categorie && `dem.m.${lever.categorie}`, SUPPLY_BY_LEVER[lever.id]?.emplois].filter((p) => p && PARAM_BY_ID[p])
  const activeRamp = effectiveRampFor(lever, value, phasingYears)
  const startYear = activeRamp ? START_YEAR + activeRamp.start : null
  const fullYear = activeRamp ? startYear + activeRamp.years - 1 : null
  const rampNote = activeRamp ? ` (entrée en vigueur en ${startYear}, plein effet en ${fullYear})` : ''
  const rampShort = activeRamp ? ` (dès ${startYear}, plein effet ${fullYear})` : ''
  const yieldTitle = lever.noteAnnuelle
    ? 'Effet ex ante sur le solde, variable selon l\'année'
    : activeRamp
    ? `Étalon statique en régime permanent : effet ex ante sur le solde dès ${startYear}, plein effet en ${fullYear}`
    : 'Étalon statique : effet ex ante sur le solde'
  const upStart = START_YEAR + (lever.defaultRamp?.start ?? 1)
  const dnStart = START_YEAR + (lever.defaultRampDown?.start ?? lever.defaultRamp?.start ?? 1)
  const offsetPct = lever.offsetParam ? P[lever.offsetParam] * 100 : 0
  const unitLine = lever.noteAnnuelle
    ? `Montant variable selon l'année, avant tout effet sur l'activité : ${yearlyNote(lever, P)} (Md€, à PIB de 2025).`
    : lever.asymmetric
    ? `Étalon par unité (pensions brutes) : ${fmt(staticYield(lever, 1, P), 2, { signed: true })} Md€/an en hausse (dès ${upStart}) / ${fmt(staticYield(lever, -1, P), 2, { signed: true })} Md€/an en baisse (dès ${dnStart}), avant effets de report (${fmt(offsetPct, 0)} %) et effet d'offre.`
    : lever.nonLineaire
      ? `Coût non proportionnel. À ${lever.max} : ${fmt(staticYield(lever, lever.max, P), 1, { signed: true })} Md€ par an sur le solde.`
      : `Étalon par unité : ${fmt(staticYield(lever, 1, P), 2, { signed: true })} Md€ par an sur le solde${rampNote} (avant réaction des contribuables et effets sur l'activité).`
  return (
    <div className="sb-lever">
      <div className="sb-lever-head">
        <label htmlFor={id}>{lever.titre}</label>
        <StatusBadge status={lever.statut} />
        {isEstimated(SUPPLY_BY_LEVER[lever.id]?.statut) && (
          <span className="sb-badge sb-badge-flag">{SUPPLY_BY_LEVER[lever.id].nomCourt} : {SUPPLY_BY_LEVER[lever.id].statut}</span>
        )}
        {hasWedgeChannel(lever.id) && <span className="sb-badge sb-badge-flag">Effet sur l&apos;emploi : estimé (analyse interne)</span>}
        <InfoPopover label={lever.titre}>
          <span className="sb-info-line">{lever.aide}</span>
          <span className="sb-info-line">{unitLine}</span>
          {params.map((pid) => (
            <span key={pid} className="sb-info-sub"><strong>{pid}</strong><ParamInfo param={PARAM_BY_ID[pid]} /></span>
          ))}
        </InfoPopover>
      </div>
      {lever.interrupteur
        ? <input id={id} type="checkbox" className="sb-lever-switch" checked={value > 0} onChange={(e) => onChange(lever.id, e.target.checked ? 1 : 0)} />
        : <input id={id} type="range" className="sb-slider" min={lever.min} max={lever.max} step={sliderStep(lever)}
            value={value} onChange={(e) => onChange(lever.id, parseFloat(e.target.value))} />}
      <div className="sb-lever-foot">
        <span className="sb-lever-value">{leverSetting(lever, value)}</span>
        <span className="sb-lever-yield" title={yieldTitle}>
          {replaced ?? (lever.noteAnnuelle ? `Md€, à PIB de 2025 : ${yearlyNote(lever, P)}` : lever.sansMontant ? 'Aucun montant direct : effet par l\'activité' : <>Étalon statique : <strong>{fmt(yieldMd, 1, { signed: true })} Md€</strong>/an{rampShort}</>)}
        </span>
      </div>
      <JobsNote leverId={lever.id} x={value} P={P} ysCase={ysCase} />
    </div>
  )
})

export default function LeverPanel({ values, onChange, onReset, onExtreme, P, ysCase = 'central', phasingYears = 1, modulesActifs = null, children }) {
  const phasingDesc = phasingYears > 1
    ? `progressivement sur ${phasingYears} ans (2027–${START_YEAR + phasingYears})`
    : 'dès 2027'
  return (
    <section className="sb-section" aria-labelledby="sb-leviers">
      <h2 id="sb-leviers">Leviers</h2>
      <p className="sb-help">Chaque curseur change une mesure {phasingDesc} (sauf l&apos;âge légal de retraite : dès janvier 2028 en hausse ou 2029 en baisse selon le calendrier LFSS 2026 ; les économies sur l&apos;État s&apos;étalent sur 6 ans, Équinoxe 2025 sur 10 ans, les mesures sur les successions sur 2 ans, et la capitalisation s&apos;applique entière dès 2027). L&apos;étalon statique est l&apos;effet brut en régime permanent sur le solde, avant reports et réaction comportementale : signe positif = solde amélioré.</p>
      <div className="sb-toolbar">
        <button type="button" className="sb-btn" onClick={onReset}>Tout remettre à zéro</button>
        <button type="button" className="sb-btn" title="Sauf la capitalisation des retraites, qui garde votre réglage" onClick={() => onExtreme('min')}>Tout au minimum</button>
        <button type="button" className="sb-btn" title="Sauf la capitalisation des retraites, qui garde votre réglage" onClick={() => onExtreme('max')}>Tout au maximum</button>
      </div>
      {GROUPED_LEVERS.map((g) => (
        <fieldset key={g.id} className="sb-group">
          <legend>{g.titre}</legend>
          <p className="sb-help">{g.aide}</p>
          {g.leviers.map((l) => <LeverSlider key={l.id} lever={l} value={values[l.id] ?? 0} onChange={onChange} P={P} ysCase={ysCase} phasingYears={phasingYears} replaced={replacedNote(l, modulesActifs, values)} />)}
        </fieldset>
      ))}
      <fieldset className="sb-group sb-group-disabled">
        <legend>Réformes structurelles</legend>
        <p className="sb-help">À valider. Ces leviers n'ont encore aucun effet budgétaire (σ = 0 en attendant la décision sur les estimations).</p>
        {STRUCTURAL_LEVERS.map((l) => (
          <div key={l.id} className="sb-lever sb-lever-disabled">
            <div className="sb-lever-head">
              <span>{l.titre}</span>
              <StatusBadge status={l.statut} />
              <InfoPopover label={l.titre}><span className="sb-info-line">{l.aide}</span></InfoPopover>
            </div>
            <input type="range" className="sb-slider" min={l.min} max={l.max} step={0.1} value={l.defaut} disabled aria-label={l.titre} readOnly />
          </div>
        ))}
        {QUALITATIVE_NOTES.map((n) => (
          <p key={n.id} className="sb-help"><strong>{n.titre} :</strong> {n.detail}</p>
        ))}
      </fieldset>
      {children}
    </section>
  )
}
