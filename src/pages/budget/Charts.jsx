import { memo } from 'react'
import { ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, ReferenceArea } from 'recharts'
import { PARAM_BY_ID } from '../../engine/params.js'
import { fmt, niceAxis, FISCAL_BENCHMARKS } from './helpers'

const CRISIS_DEBT_PCT = PARAM_BY_ID['dette.restructuration.dette'].value
/** Le repère de restructuration n'est tracé que si une courbe s'en approche : sinon il écraserait l'échelle. */
const CRISIS_LINE_FROM_PCT = 0.8 * CRISIS_DEBT_PCT

const CHARTS = [
  { id: 'debt', titre: 'Dette publique', unite: '% du PIB', key: 'debt', ref: 'debtRef', centralRef: 'debtCentralRef', pin: 'debtPin', dec: 1, higherIsBetter: false },
  { id: 'balance', titre: 'Solde public', unite: '% du PIB', key: 'balance', ref: 'balanceRef', centralRef: 'balanceCentralRef', pin: 'balancePin', dec: 2, higherIsBetter: true },
  { id: 'interest', titre: 'Charge d\'intérêts', unite: '% du PIB', key: 'interest', ref: 'interestRef', centralRef: 'interestCentralRef', pin: 'interestPin', dec: 2, higherIsBetter: false },
  { id: 'gdp', titre: 'Écart de PIB à la référence', unite: '%', key: 'gdpGap', ref: 'gdpGapRef', centralRef: 'gdpGapCentralRef', pin: 'gdpGapPin', dec: 2, higherIsBetter: true },
  { id: 'unemployment', titre: 'Chômage', unite: '% de la population active', key: 'unemployment', ref: 'unemploymentRef', centralRef: 'unemploymentCentralRef', pin: 'unemploymentPin', dec: 1, tickDec: 1, higherIsBetter: false },
]

/** Unité affichée dans l'infobulle : « % du PIB » tel quel, « % » pour les autres séries en pourcentage. */
const tooltipUnit = (spec) => (spec.unite.startsWith('% du PIB') ? spec.unite : '%')

/** Minimum et maximum à représenter : toutes les valeurs finies (avec inclusion du repère UE −3 % sur le solde public). */
function extent(data, spec, showBand = false, hasPin = false, hasStressTest = false) {
  const vals = data.flatMap((r) => {
    const list = [r[spec.key], r[spec.ref]]
    if (hasStressTest && spec.centralRef) list.push(r[spec.centralRef])
    if (hasPin && spec.pin) list.push(r[spec.pin])
    if (showBand && Array.isArray(r[`${spec.key}Band`])) list.push(...r[`${spec.key}Band`])
    return list
  }).filter(Number.isFinite)
  if (vals.length === 0) return [NaN, NaN]
  const [lo, hi] = [Math.min(...vals), Math.max(...vals)]
  return spec.id === 'balance' ? [lo, Math.max(hi, FISCAL_BENCHMARKS.maastrichtDeficitPct + 0.5)] : [lo, hi]
}

function formatTooltipEntry(v, name, item, spec) {
  const u = tooltipUnit(spec)
  if (Array.isArray(v)) {
    const [lo, hi] = v
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || Math.abs(hi - lo) < 0.005) return null
    const row = item?.payload
    const vBas = row?.[`${spec.key}Bas`]
    const vHaut = row?.[`${spec.key}Haut`]
    let loTag = ''
    let hiTag = ''
    if (Number.isFinite(vBas) && Number.isFinite(vHaut)) {
      if (vHaut >= vBas) {
        loTag = ' (bas)'
        hiTag = ' (haut)'
      } else {
        loTag = ' (haut)'
        hiTag = ' (bas)'
      }
    }
    return [`${fmt(lo, spec.dec)}${loTag} à ${fmt(hi, spec.dec)} ${u}${hiTag}`.trim(), name]
  }
  if (!Number.isFinite(v)) return null
  return [`${fmt(v, spec.dec)} ${u}`.trim(), name]
}

const shortPinName = (lbl) => {
  const s = String(lbl ?? 'Scénario A').trim() || 'Scénario A'
  return s.length > 22 ? `${s.slice(0, 21)}…` : s
}

function SimpleChart({ spec, data, crisisYear, showBand, pinnedLabel, hasStressTest }) {
  const tick = { fontSize: 11 }
  const hasPin = Boolean(pinnedLabel)
  // Graduations rondes sur l'axe de la dette et du solde public (repère −3 % toujours visible).
  const nice = (spec.id === 'debt' || spec.id === 'balance')
    ? niceAxis(...extent(data, spec, showBand, hasPin, hasStressTest), { minStep: spec.id === 'debt' ? 10 : 1 })
    : null
  const firstYear = data.length ? data[0].year : null
  const lastYear = data.length ? data[data.length - 1].year : null
  const crisisInside = Number.isFinite(crisisYear) && lastYear > crisisYear
  const showCrisisLabel = crisisInside && (lastYear - crisisYear) / Math.max(1, lastYear - firstYear) >= 0.22
  const maxDebt = spec.id === 'debt' ? Math.max(...data.flatMap((r) => [r[spec.key], r[spec.ref], hasStressTest ? r[spec.centralRef] : NaN, hasPin ? r[spec.pin] : NaN]).filter(Number.isFinite), 0) : 0
  return (
    <figure className="sb-chart" aria-label={`${spec.titre} (${spec.unite})`}>
      <figcaption>{spec.titre} <span className="sb-muted">({spec.unite})</span></figcaption>
      <ResponsiveContainer width="100%" height={230}>
        <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis dataKey="year" tick={tick} minTickGap={24} />
          <YAxis tick={tick} width={44} tickFormatter={(v) => fmt(v, spec.tickDec ?? (spec.dec === 1 ? 0 : 1))} domain={nice?.domain ?? ['auto', 'auto']} ticks={nice?.ticks} allowDataOverflow={nice !== null} />
          <Tooltip
            formatter={(v, name, item) => formatTooltipEntry(v, name, item, spec)}
            labelFormatter={(y) => `Année ${y}`}
            contentStyle={{ whiteSpace: 'normal', maxWidth: 280, fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {crisisInside && <ReferenceArea x1={crisisYear} x2={lastYear} fill="#9e9e9e" fillOpacity={0.12} stroke="none" ifOverflow="hidden" label={showCrisisLabel ? { value: 'Restructuration', position: 'insideTopRight', fontSize: 10, fill: '#6b6b6b' } : undefined} />}
          {spec.id === 'debt' && maxDebt >= CRISIS_LINE_FROM_PCT && <ReferenceLine y={CRISIS_DEBT_PCT} stroke="#bf4000" strokeDasharray="2 4" ifOverflow="hidden" label={{ value: `${fmt(CRISIS_DEBT_PCT, 0)} %`, position: 'insideBottomLeft', fontSize: 10, fill: '#bf4000' }} />}
          {spec.id === 'balance' && (
            <ReferenceLine
              y={FISCAL_BENCHMARKS.maastrichtDeficitPct}
              stroke="#2e7d32"
              strokeOpacity={0.75}
              strokeWidth={1.25}
              strokeDasharray="4 3"
              ifOverflow="hidden"
              label={{ value: `Seuil UE ${fmt(FISCAL_BENCHMARKS.maastrichtDeficitPct, 0)} %`, position: 'insideTopLeft', fontSize: 10, fill: '#2e7d32' }}
            />
          )}
          {Number.isFinite(crisisYear) && <ReferenceLine x={crisisYear} stroke="#b71c1c" strokeWidth={1.5} />}
          {showBand && (
            <Area
              type="monotone"
              dataKey={`${spec.key}Band`}
              name="Fourchette d'offre (bas–haut)"
              fill="#5c6bc0"
              fillOpacity={0.15}
              stroke="#5c6bc0"
              strokeOpacity={0.32}
              strokeWidth={1}
              strokeDasharray="2 2"
              legendType="rect"
              dot={false}
              activeDot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}
          <Line type="monotone" dataKey={spec.key} name={hasPin ? 'Scénario actif (B)' : 'Scénario'} stroke="#5c6bc0" strokeWidth={2.5} legendType="plainline" dot={false} connectNulls={false} isAnimationActive={false} />
          {hasPin && (
            <Line
              type="monotone"
              dataKey={spec.pin}
              name={`Scénario A : ${shortPinName(pinnedLabel)}`}
              stroke="#00796b"
              strokeWidth={2.25}
              strokeDasharray="8 3 2 3"
              legendType="plainline"
              dot={false}
              connectNulls={false}
              isAnimationActive={false}
            />
          )}
          <Line type="monotone" dataKey={spec.ref} name={hasStressTest ? 'Référence sous choc (sans levier)' : 'Référence (sans levier)'} stroke="#6b6b6b" strokeWidth={1.75} strokeDasharray="5 4" legendType="plainline" dot={false} connectNulls={false} isAnimationActive={false} />
          {hasStressTest && (
            <Line type="monotone" dataKey={spec.centralRef} name="Référence centrale (hors choc)" stroke="#a3a3a3" strokeWidth={1.25} strokeDasharray="2 3" legendType="plainline" dot={false} connectNulls={false} isAnimationActive={false} />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </figure>
  )
}

const Charts = memo(function Charts({
  data,
  crisisYear = null,
  hasMacroOverride = false,
  hasStressTest = false,
  showBand = false,
  pinnedLabel = null,
}) {
  const last = data.at(-1)
  const hasCrisis = Boolean(last) && [last.debt, last.debtRef, ...(pinnedLabel ? [last.debtPin] : []), ...(hasStressTest ? [last.debtCentralRef] : [])].some((v) => v === null)
  return (
    <section className="sb-section" aria-labelledby="sb-graphiques">
      <h2 id="sb-graphiques">Trajectoires</h2>
      <p className="sb-help">
        Trait plein : {pinnedLabel ? 'votre scénario actif (B)' : 'votre scénario'}.{' '}
        {pinnedLabel && 'Tiret-point vert foncé : scénario épinglé (A). '}
        {showBand && 'Zone ombrée : fourchette paramétrique déterministe des effets d\'offre (bas à haut, non probabiliste). '}
        Pointillés longs : {hasStressTest ? 'la référence sous le même choc, sans aucun levier.' : 'la référence, sans aucun levier.'}{' '}
        {hasStressTest && 'Pointillés fins gris clair : référence centrale hors choc. '}
        Tirets verts sur le solde public : seuil européen de {fmt(FISCAL_BENCHMARKS.maastrichtDeficitPct, 0)} % du PIB (Maastricht).
        {hasMacroOverride && ' Avec un comparateur macroéconomique actif, le graphique « Écart de PIB à la référence » isole l\'effet des seuls leviers budgétaires (yD + yS, soit 0,00 % sans levier) par rapport au PIB nominal du comparateur.'}
        {hasCrisis && ` Chaque courbe s'arrête l'année où la restructuration de la dette serait forcée (dette au-delà de ${fmt(CRISIS_DEBT_PCT, 0)} % du PIB, ou emprunts trop chers).`}
        {Number.isFinite(crisisYear) && ' Ligne rouge : année de restructuration de votre scénario.'}
      </p>
      <div className="sb-charts">
        {CHARTS.map((c) => (
          <SimpleChart
            key={c.id}
            spec={c}
            data={data}
            crisisYear={crisisYear}
            showBand={showBand}
            pinnedLabel={pinnedLabel}
            hasStressTest={hasStressTest}
          />
        ))}
      </div>
    </section>
  )
})

export default Charts
