import { useState, useMemo, useEffect, useCallback, useDeferredValue } from 'react'
import { projectScenario, crisisYears, activeModules, HORIZONS, START_YEAR, DEFAULT_MICRO_CALIBRATION } from '../engine/project.js'
import { resolveParams, PARAM_BY_ID } from '../engine/params.js'
import LeverPanel from './budget/LeverPanel'
import Charts from './budget/Charts'
import { Snapshots, DecompositionTable, BlocksTable, WarningBanner, ComparisonBanner } from './budget/Results'
import IncidencePanel from './budget/IncidencePanel'
import { computeIncidenceAtYear } from './budget/incidence'
import { computeStageBIncidence } from './budget/incidence-stage-b'
import { evaluateWarnings, crisisPhrase } from './budget/warnings'
import ShareButton from './budget/ShareButton'
import { buildCsv, buildExportRows, downloadCsv, COLUMNS_VS_A } from './budget/exportCsv'
import { buildBriefData, formatBriefMarkdown, downloadMarkdown } from './budget/exportBrief'
import { PolicyBriefPrint, CopyBriefButton } from './budget/PolicyBriefPrint'
import { STRESS_TESTS, resolveStressConfig } from './budget/stressTests'
import { versionStamp } from '../version'
import { decodeScenario, queryFromHash, scenarioHash, scenarioUrl, DEFAULT_LVT, DEFAULT_REGIME, DEFAULT_PHASING } from './budget/share'
import { LvtModuleControl, LvtModuleResults } from './budget/LvtModule'
import { LVT_MODULE, LVT_PARAM_IDS } from '../engine/lvt-module.js'
import { LVT_SCENARIO_BY_CODE } from '../engine/lvt-snapshot.js'
import { InfoPopover, ParamInfo, StatusBadge } from './budget/InfoPopover'
import {
  buildSeries, snapshotAt, overviewRows, lastValidIdx, decomposeAtYear, hasSupplyEffect, mayHaveSupplySpread, blocksAt, paramIdsFor,
  extremeChoice, fmt, evaluateFiscalTargets, defaultScenarioLabel, scenariosEqual,
  SUPPLY_CASES, DEMAND_REGIME_OPTIONS, MICRO_CALIBRATION_OPTIONS, PHASING_OPTIONS, REACTION_OPTIONS, FOSSIL_OPTIONS, IA_OPTIONS, readerLabels, overrideText, FLAGGED_STATUSES,
} from './budget/helpers'
import { NEUTRAL_SCENARIOS, MACRO_VARIANT_BY_ID, overridesForMacro, matchesScenario, readerOverrides, mergeOverrides, DEFAULT_REACTIONS, DEFAULT_FOSSILES, DEFAULT_IA } from './budget/presets'
import './SimulateurBudgetPage.css'

const P = resolveParams()
const EPS = P['fisc.eps']
const EPS_OFFRE = P['fisc.eps_offre']
const DEFAULT_YEAR_IDX = 5
/** La crise de la dette se juge toujours jusqu'en 2056, quel que soit l'horizon affiché. */
const CRISIS_YEARS = HORIZONS.trenteAns.endYear - START_YEAR
const BRIEF_DATE_ISO = new Date().toISOString().slice(0, 10)

function StressBanner({ stressTest, result, reference, unshockedResult, centralReference, crisis, onClear }) {
  if (!stressTest || !result || !reference || !unshockedResult || !centralReference) return null
  const N = lastValidIdx(result, reference, unshockedResult, centralReference) // avant toute restructuration forcée
  const endYear = result.years[N]
  const r = result.total[N]
  const refS = reference.total[N]
  const u = unshockedResult.total[N]
  const c = centralReference.total[N]
  const hasLevers = result.total.some((row) => Object.keys(row.byInstrument ?? {}).length > 0)
  const costDebtPp = (r.debtRatio - u.debtRatio) * 100
  const refRisePp = (refS.debtRatio - c.debtRatio) * 100
  const protectPp = (r.debtRatio - refS.debtRatio) * 100
  const intDeltaMd = refS.interest - c.interest
  // La panique n'agit qu'au-delà d'un seuil de dette, atteint après 2036 : à 10 ans, dire pourquoi l'écart est nul.
  const panicNotYet = stressTest.id === 'panique' && Math.abs(costDebtPp) < 0.05 && Math.abs(refRisePp) < 0.05

  return (
    <div className="sb-stress-banner sb-screen-only" role="status">
      <div className="sb-macro-banner-text">
        <strong>Choc macroéconomique actif : {stressTest.titre}</strong>
        {panicNotYet ? (
          <p>
            Aucun effet d&apos;ici {endYear} : la prime de panique, comptée au-delà de {fmt(P['dette.panique.seuil'], 0)} % du PIB de dette, ne dépasse pas encore
            la prime ordinaire, et le taux ne réagit qu&apos;un an après la dette. Ensuite, {hasLevers ? 'avec vos mesures' : 'sans mesure nouvelle'} : {crisisPhrase(crisis.scenario)}.
          </p>
        ) : hasLevers ? (
          <p>
            En {endYear}, ce choc porte la dette de votre plan de <strong>{fmt(u.debtRatio * 100, 1)} %</strong> à{' '}
            <strong>{fmt(r.debtRatio * 100, 1)} %</strong> ({fmt(costDebtPp, 1, { signed: true })} pt de dette ; solde{' '}
            <strong>{fmt(r.balanceRatio * 100, 2)} %</strong> contre <strong>{fmt(u.balanceRatio * 100, 2)} %</strong> hors choc).{' '}
            Sans mesure nouvelle sous ce même choc, la référence passe de <strong>{fmt(c.debtRatio * 100, 1)} %</strong> à{' '}
            <strong>{fmt(refS.debtRatio * 100, 1)} %</strong> ({fmt(refRisePp, 1, { signed: true })} pt) : votre plan contient la trajectoire de{' '}
            <strong>{fmt(protectPp, 1, { signed: true })} pt</strong>.
          </p>
        ) : (
          <p>
            Choc actif sans mesure budgétaire : en {endYear}, ce choc porte la dette sans mesure nouvelle de{' '}
            <strong>{fmt(c.debtRatio * 100, 1)} %</strong> à <strong>{fmt(refS.debtRatio * 100, 1)} %</strong> ({fmt(refRisePp, 1, { signed: true })} pt) et modifie la charge d&apos;intérêts de{' '}
            <strong>{fmt(intDeltaMd, 1, { signed: true })} Md€/an</strong>. Activez un scénario type ou des leviers pour tester la résistance d&apos;un plan.
          </p>
        )}
      </div>
      <button type="button" className="sb-btn" onClick={onClear}>Désactiver le choc</button>
    </div>
  )
}

export default function SimulateurBudgetPage() {
  // Scénario lu une seule fois dans l'adresse (#/budget?h=…&cas=…&m=…&choc=…&levier=…), validé par decodeScenario.
  const [initial] = useState(() => decodeScenario(queryFromHash(window.location.hash)))
  const [values, setValues] = useState(initial.values)
  const [horizon, setHorizon] = useState(initial.horizon)
  const [ysCase, setYsCase] = useState(initial.ysCase)
  const [phasingYears, setPhasingYears] = useState(initial.phasingYears ?? DEFAULT_PHASING)
  const [macroId, setMacroId] = useState(initial.stressId ? null : initial.macroId)
  const [stressId, setStressId] = useState(initial.stressId ?? null)
  const [lvt, setLvt] = useState(initial.lvt ?? DEFAULT_LVT)
  const [demandRegime, setDemandRegime] = useState(initial.demandRegime ?? DEFAULT_REGIME)
  const [endogenousInflation, setEndogenousInflation] = useState(Boolean(initial.endogenousInflation))
  const [microCalibration, setMicroCalibration] = useState(initial.microCalibration ?? DEFAULT_MICRO_CALIBRATION)
  const [reactions, setReactions] = useState(initial.reactions ?? DEFAULT_REACTIONS)
  const [fossiles, setFossiles] = useState(initial.fossiles ?? DEFAULT_FOSSILES)
  const [ia, setIa] = useState(initial.ia ?? DEFAULT_IA)
  const [advOpen, setAdvOpen] = useState(() => (initial.demandRegime ?? DEFAULT_REGIME) !== DEFAULT_REGIME || Boolean(initial.endogenousInflation) || (initial.microCalibration ?? DEFAULT_MICRO_CALIBRATION) !== DEFAULT_MICRO_CALIBRATION)
  const [showBand, setShowBand] = useState(true)
  const [pinnedScenario, setPinnedScenario] = useState(() => initial.pinned ?? null)
  const [decompBase, setDecompBase] = useState('ref')
  const [compareLiveMsg, setCompareLiveMsg] = useState('')
  const [yearIdxRaw, setYearIdx] = useState(DEFAULT_YEAR_IDX)

  const horizonYears = HORIZONS[horizon].endYear - START_YEAR
  const stressConfig = useMemo(() => resolveStressConfig(stressId, horizonYears, P), [stressId, horizonYears])
  const activeStress = stressConfig?.stress ?? null
  const effectiveRegime = stressConfig?.demandRegime ?? demandRegime
  const macroVariant = !activeStress && macroId && Object.hasOwn(MACRO_VARIANT_BY_ID, macroId) ? MACRO_VARIANT_BY_ID[macroId] : null
  const macroOverrides = useMemo(() => (activeStress ? undefined : overridesForMacro(macroId)), [activeStress, macroId])
  const overrides = useMemo(() => mergeOverrides(stressConfig ? stressConfig.overrides : macroOverrides, readerOverrides({ reactions, fossiles, ia })), [stressConfig, macroOverrides, reactions, fossiles, ia])
  // Gains de l'IA et sortie des énergies fossiles : ils comptent aussi sans mesure, donc dans toutes les références.
  const refOverrides = useMemo(() => readerOverrides({ ia, fossiles }), [ia, fossiles])
  const activeP = useMemo(() => resolveParams(overrides), [overrides])
  // Module « taxe sur la valeur du sol » : inactif par défaut (scénario 0) ; la borne OCDE n'a de sens qu'en S2 et S3.
  const lvtScenario = LVT_SCENARIO_BY_CODE[lvt.scenario] ?? null
  const lvtSetting = useMemo(() => (lvtScenario ? { scenario: lvtScenario.code, ocde: lvtScenario.code >= 2 && lvt.ocde === 1 ? 1 : 0 } : null), [lvtScenario, lvt.ocde])
  const modules = useMemo(() => (lvtSetting ? [{ module: LVT_MODULE, levers: { scenario: lvtSetting.scenario, offre_ocde: lvtSetting.ocde } }] : []), [lvtSetting])
  const modulesActifs = useMemo(() => activeModules(modules), [modules])

  // Curseurs fluides à 60 fps : les valeurs de calcul des graphiques/tableaux sont différées pendant le glissement.
  const deferredValues = useDeferredValue(values)

  // Référence (Mode 1 : soumise au même choc si stress-test actif, sinon prévisionnistes indépendants) et scénario actif.
  const reference = useMemo(
    () => projectScenario({
      levers: {},
      overrides: mergeOverrides(stressConfig?.overrides, refOverrides),
      horizon,
      ysCase,
      demandRegime: effectiveRegime,
      endogenousInflation,
      microCalibration,
      yDExog: stressConfig?.yDExog,
      panic: stressConfig?.panic,
    }),
    [stressConfig, refOverrides, horizon, ysCase, effectiveRegime, endogenousInflation, microCalibration],
  )
  const result = useMemo(
    () => projectScenario({
      levers: deferredValues,
      overrides,
      horizon,
      ysCase,
      phasingYears,
      modules,
      demandRegime: effectiveRegime,
      endogenousInflation,
      microCalibration,
      yDExog: stressConfig?.yDExog,
      panic: stressConfig?.panic,
    }),
    [deferredValues, overrides, horizon, ysCase, phasingYears, modules, effectiveRegime, endogenousInflation, microCalibration, stressConfig],
  )
  const centralReference = useMemo(
    () => (stressConfig ? projectScenario({ levers: {}, overrides: refOverrides, horizon, ysCase, demandRegime, endogenousInflation, microCalibration }) : null),
    [stressConfig, refOverrides, horizon, ysCase, demandRegime, endogenousInflation, microCalibration],
  )
  const unshockedResult = useMemo(
    () => (stressConfig
      ? projectScenario({ levers: deferredValues, overrides: readerOverrides({ reactions, fossiles, ia }), horizon, ysCase, phasingYears, modules, demandRegime, endogenousInflation, microCalibration })
      : null),
    [stressConfig, deferredValues, reactions, fossiles, ia, horizon, ysCase, phasingYears, modules, demandRegime, endogenousInflation, microCalibration],
  )

  // Éventail paramétrique des effets d'offre (bas / central / haut) : réutilise `result` pour le cas actif (au plus 2 appels différés).
  const potentialSpread = useMemo(() => mayHaveSupplySpread(deferredValues, lvtSetting), [deferredValues, lvtSetting])
  const supplyEnvelope = useMemo(() => {
    if (!potentialSpread) return null
    const runCase = (c) => (c === ysCase
      ? result
      : projectScenario({
          levers: deferredValues, overrides, horizon, ysCase: c, phasingYears, modules,
          demandRegime: effectiveRegime, endogenousInflation, microCalibration, yDExog: stressConfig?.yDExog, panic: stressConfig?.panic,
        }))
    const bas = runCase('bas')
    const central = runCase('central')
    const haut = runCase('haut')
    const spreadExists = bas.total.some((r, t) => Math.abs(haut.total[t].gdpEffect - r.gdpEffect) > 1e-6)
    return spreadExists ? { bas, central, haut } : null
  }, [potentialSpread, ysCase, result, deferredValues, overrides, horizon, phasingYears, modules, effectiveRegime, endogenousInflation, microCalibration, stressConfig])

  // Scénario épinglé A (calculé à l'horizon courant ; invariant pendant le glissement des curseurs de B).
  const resultA = useMemo(() => {
    if (!pinnedScenario) return null
    const stressCfgA = pinnedScenario.stressId ? resolveStressConfig(pinnedScenario.stressId, horizonYears, P) : null
    const ovA = mergeOverrides(stressCfgA ? stressCfgA.overrides : overridesForMacro(pinnedScenario.macroId), readerOverrides(pinnedScenario))
    const regA = stressCfgA?.demandRegime ?? pinnedScenario.demandRegime ?? DEFAULT_REGIME
    const lvtScA = LVT_SCENARIO_BY_CODE[pinnedScenario.lvt?.scenario] ?? null
    const modA = lvtScA
      ? [{ module: LVT_MODULE, levers: { scenario: lvtScA.code, offre_ocde: lvtScA.code >= 2 && pinnedScenario.lvt.ocde === 1 ? 1 : 0 } }]
      : []
    return projectScenario({
      levers: pinnedScenario.values ?? {},
      overrides: ovA,
      horizon,
      ysCase: pinnedScenario.ysCase ?? 'central',
      phasingYears: pinnedScenario.phasingYears ?? DEFAULT_PHASING,
      modules: modA,
      demandRegime: regA,
      endogenousInflation: Boolean(pinnedScenario.endogenousInflation),
      microCalibration: pinnedScenario.microCalibration ?? DEFAULT_MICRO_CALIBRATION,
      yDExog: stressCfgA?.yDExog,
      panic: stressCfgA?.panic,
    })
  }, [pinnedScenario, horizon, horizonYears])

  // Année de restructuration forcée d'ici 2056, avec et sans panique des marchés : scénario, puis absence de mesures.
  const crisis = useMemo(() => {
    const stress = resolveStressConfig(stressId, CRISIS_YEARS, P)
    const common = { ysCase, demandRegime: effectiveRegime, endogenousInflation, microCalibration, yDExog: stress?.yDExog }
    const longTerm = { ...common, horizon: 'trenteAns', panic: stress?.panic }
    const hasMeasures = modules.length > 0 || Object.values(deferredValues).some(Boolean) || Boolean(macroOverrides)
    return {
      // Tableau à 1, 5, 10 et 30 ans : mêmes réglages que les graphiques, toujours jusqu'en 2056.
      overview: overviewRows(
        projectScenario({ ...longTerm, levers: deferredValues, overrides, phasingYears, modules }),
        projectScenario({ ...longTerm, levers: {}, overrides: mergeOverrides(stress?.overrides, refOverrides) }),
      ),
      scenario: crisisYears({ ...common, levers: deferredValues, overrides, phasingYears, modules }),
      reference: hasMeasures ? crisisYears({ ...common, levers: {}, overrides: mergeOverrides(stress?.overrides, refOverrides) }) : null,
    }
  }, [stressId, ysCase, effectiveRegime, endogenousInflation, microCalibration, modules, deferredValues, macroOverrides, overrides, refOverrides, phasingYears])

  const N = result.years.length - 1
  // Décomposition, incidence et blocs : pas d'année postérieure à une restructuration forcée du scénario, de la référence ou de A.
  const lastIdx = lastValidIdx(result, reference, resultA)
  const pickableYears = useMemo(() => result.years.slice(0, lastIdx + 1), [result, lastIdx])
  const yearIdx = Math.min(Math.max(yearIdxRaw, 1), lastIdx)

  const warnings = useMemo(() => evaluateWarnings(result), [result])
  const activeShowBand = Boolean(showBand && supplyEnvelope)

  const targets = useMemo(() => evaluateFiscalTargets(result, activeP), [result, activeP])
  const series = useMemo(
    () => buildSeries(result, reference, { envelope: activeShowBand ? supplyEnvelope : null, resultA, centralReference }),
    [result, reference, activeShowBand, supplyEnvelope, resultA, centralReference],
  )
  const snaps = useMemo(() => [
    { titre: 'Année 1', snap: snapshotAt(result, reference, 1, resultA) },
    { titre: 'Année 5', snap: snapshotAt(result, reference, Math.min(5, N), resultA) },
    ...(N > 10 ? [{ titre: 'Année 10', snap: snapshotAt(result, reference, 10, resultA) }] : []),
    { titre: 'Fin d\'horizon', snap: snapshotAt(result, reference, N, resultA) },
  ], [result, reference, N, resultA])

  const effectiveDecompBase = resultA && decompBase === 'pinned' ? 'pinned' : 'ref'
  const decompBaseline = effectiveDecompBase === 'pinned' ? resultA : reference
  const decomposition = useMemo(() => decomposeAtYear(result, decompBaseline, yearIdx, EPS, EPS_OFFRE), [result, decompBaseline, yearIdx])
  const stageB = useMemo(
    () => computeStageBIncidence({ values: deferredValues, lvtScenario, P: activeP }),
    [deferredValues, lvtScenario, activeP],
  )
  const incidence = useMemo(
    () => computeIncidenceAtYear(result, yearIdx, activeP, { lvtScenario, lvtCompanyShiftMd: lvtScenario?.companyLandMd ?? 0, microsimSnapshot: stageB }),
    [result, yearIdx, activeP, lvtScenario, stageB],
  )
  const blocks = useMemo(() => blocksAt(result, reference, yearIdx, resultA), [result, reference, yearIdx, resultA])
  const paramIds = useMemo(() => {
    const idsB = paramIdsFor(deferredValues, result, macroVariant ? macroId : null, stressId)
    const idsA = pinnedScenario && resultA ? paramIdsFor(pinnedScenario.values, resultA, pinnedScenario.macroId, pinnedScenario.stressId) : []
    const lvtB = lvtSetting ? LVT_PARAM_IDS : []
    const lvtA = pinnedScenario?.lvt?.scenario > 0 ? LVT_PARAM_IDS : []
    return [...new Set([...idsB, ...idsA, ...lvtB, ...lvtA])].filter((id) => PARAM_BY_ID[id])
  }, [deferredValues, result, macroVariant, macroId, stressId, lvtSetting, pinnedScenario, resultA])

  // Aucune ligne d'offre non nulle dans le résultat du moteur : le choix bas / central / haut ne change rien.
  const noSupplyEffect = !hasSupplyEffect(result)

  const effectivePinnedLabel = pinnedScenario ? (pinnedScenario.label?.trim() || 'Scénario A') : null

  const isIdenticalToA = useMemo(() => {
    if (!pinnedScenario) return false
    const pinnedStressCfg = pinnedScenario.stressId ? resolveStressConfig(pinnedScenario.stressId, horizonYears, P) : null
    const pinnedEffectiveRegime = pinnedStressCfg?.demandRegime ?? pinnedScenario.demandRegime ?? DEFAULT_REGIME
    return scenariosEqual(
      { values: deferredValues, ysCase, macroId: activeStress ? null : macroId, stressId, lvt: lvtSetting, demandRegime: effectiveRegime, endogenousInflation, microCalibration, phasingYears, reactions, fossiles, ia },
      { ...pinnedScenario, demandRegime: pinnedEffectiveRegime },
    )
  }, [pinnedScenario, horizonYears, deferredValues, ysCase, activeStress, macroId, stressId, lvtSetting, effectiveRegime, endogenousInflation, microCalibration, phasingYears, reactions, fossiles, ia])

  // Adresse du scénario mise à jour sans entrée d'historique, avec un délai pour ne pas écrire à chaque cran de curseur.
  useEffect(() => {
    const timer = setTimeout(() => {
      window.history.replaceState(
        window.history.state,
        '',
        scenarioHash({ values, horizon, ysCase, phasingYears, macroId, stressId, lvt: lvtSetting, demandRegime, endogenousInflation, microCalibration, reactions, fossiles, ia, pinned: pinnedScenario }),
      )
    }, 300)
    return () => clearTimeout(timer)
  }, [values, horizon, ysCase, phasingYears, macroId, stressId, lvtSetting, demandRegime, endogenousInflation, microCalibration, reactions, fossiles, ia, pinnedScenario])

  const dynamicsLabel = useMemo(() => {
    const parts = []
    if (effectiveRegime !== DEFAULT_REGIME) {
      parts.push(`Régime E4 : ${DEMAND_REGIME_OPTIONS.find((o) => o.id === effectiveRegime)?.label ?? effectiveRegime}${stressConfig?.demandRegime ? ' (imposé par le choc)' : ''}`)
    }
    parts.push(...readerLabels({ reactions, fossiles, ia }))
    if (endogenousInflation) parts.push('Inflation endogène et répercussion TVA actives')
    if (microCalibration !== DEFAULT_MICRO_CALIBRATION) {
      parts.push(`Calibrage microsimulé : ${MICRO_CALIBRATION_OPTIONS.find((o) => o.id === microCalibration)?.label ?? microCalibration}`)
    }
    return parts.length ? parts.join(' · ') : null
  }, [effectiveRegime, endogenousInflation, microCalibration, reactions, fossiles, ia, stressConfig])

  const shareScenarioState = useMemo(() => ({
    values, horizon, ysCase, phasingYears, macroId, stressId, lvt: lvtSetting, demandRegime, endogenousInflation, microCalibration, reactions, fossiles, ia, pinned: pinnedScenario,
  }), [values, horizon, ysCase, phasingYears, macroId, stressId, lvtSetting, demandRegime, endogenousInflation, microCalibration, reactions, fossiles, ia, pinnedScenario])

  const briefData = useMemo(() => buildBriefData({
    result,
    reference,
    unshockedResult,
    centralReference,
    resultA,
    pinnedScenario,
    values: deferredValues,
    horizon,
    ysCase,
    phasingYears,
    macroVariant,
    stressTest: activeStress,
    lvtSetting,
    lvtScenario,
    demandRegime: effectiveRegime,
    endogenousInflation,
    reactions,
    fossiles,
    ia,
    targets,
    incidence,
    warnings,
    crisis,
    paramIds,
    overrides,
    P: activeP,
    eps: EPS,
    epsOffre: EPS_OFFRE,
    url: typeof window !== 'undefined' ? scenarioUrl(window.location, shareScenarioState) : '',
    stamp: versionStamp(),
    dateIso: BRIEF_DATE_ISO,
  }), [
    result, reference, unshockedResult, centralReference, resultA, pinnedScenario, deferredValues,
    horizon, ysCase, phasingYears, macroVariant, activeStress, lvtSetting, lvtScenario,
    effectiveRegime, endogenousInflation, reactions, fossiles, ia, targets, incidence, warnings, crisis, paramIds, overrides, activeP, shareScenarioState,
  ])

  const crisisLabel = `${crisis.reference ? 'Scénario : ' : ''}${crisisPhrase(crisis.scenario)}${crisis.reference ? ` ; sans mesure : ${crisisPhrase(crisis.reference)}` : ''}${result.restructuring || reference.restructuring ? ' ; cellules vides après la restructuration' : ''}`
  const exportCsv = () => {
    const csv = buildCsv({
      stamp: versionStamp(), url: scenarioUrl(window.location, shareScenarioState),
      horizonLabel: HORIZONS[horizon].label, ysCase, phasingYears,
      macroLabel: macroVariant?.label ?? null,
      stressLabel: activeStress?.titre ?? null,
      dynamicsLabel,
      crisisLabel,
      pinnedMeta: pinnedScenario ? { label: pinnedScenario.label } : null,
      values, rows: buildExportRows(result, reference, EPS, EPS_OFFRE),
      modulesActifs, modules: lvtScenario ? [[`Module ${LVT_MODULE.titre}`, `${lvtScenario.libelle}${lvtSetting.ocde ? ' ; borne haute OCDE incluse dans le cas « haut »' : ''}`]] : [],
    })
    downloadCsv(csv, `simulateur-budget-${horizon}-${ysCase}${phasingYears > 1 ? `-rampe${phasingYears}a` : ''}${macroVariant ? `-${macroId}` : ''}${activeStress ? `-${activeStress.id}` : ''}${lvtScenario ? `-lvt-${lvtScenario.id}` : ''}.csv`)
  }

  const exportCsvVsA = () => {
    if (!resultA || !pinnedScenario) return
    const csv = buildCsv({
      stamp: versionStamp(), url: scenarioUrl(window.location, shareScenarioState),
      horizonLabel: HORIZONS[horizon].label, ysCase, phasingYears,
      macroLabel: macroVariant?.label ?? null,
      stressLabel: activeStress?.titre ?? null,
      dynamicsLabel,
      crisisLabel,
      pinnedMeta: { label: [pinnedScenario.label, ...readerLabels(pinnedScenario)].join(' ; ') },
      values, rows: buildExportRows(result, resultA, EPS, EPS_OFFRE), columns: COLUMNS_VS_A,
      modulesActifs, modules: lvtScenario ? [[`Module ${LVT_MODULE.titre}`, `${lvtScenario.libelle}${lvtSetting.ocde ? ' ; borne haute OCDE incluse dans le cas « haut »' : ''}`]] : [],
    })
    downloadCsv(csv, `simulateur-budget-comparaison-${horizon}.csv`)
  }

  const exportBriefMd = () => {
    const md = formatBriefMarkdown(briefData)
    downloadMarkdown(md, `note-synthese-budget-${horizon}${activeStress ? `-${activeStress.id}` : ''}.md`)
  }

  const setLever = useCallback((id, x) => setValues((v) => ({ ...v, [id]: x })), [])
  const handleReset = useCallback(() => { setValues({}); setLvt(DEFAULT_LVT) }, [])
  const handleExtreme = useCallback((w) => setValues((v) => extremeChoice(w, v)), [])
  const toggleStress = useCallback((id) => {
    const next = stressId === id ? null : id
    setStressId(next)
    if (next) setMacroId(null)
  }, [stressId])
  const applyScenario = (scenario) => {
    if (scenario.id === 'reference') {
      setValues({})
      setMacroId(null)
      setStressId(null)
      setLvt(DEFAULT_LVT)
      return
    }
    setValues({ ...scenario.levers })
    setMacroId(scenario.macroId ?? null)
    if (scenario.macroId) setStressId(null)
    setLvt(DEFAULT_LVT)
  }

  const captureCurrentAsPin = useCallback((labelOverride = null) => ({
    label: labelOverride || defaultScenarioLabel({ values, macroId: activeStress ? null : macroId, stressId, lvt: lvtSetting, phasingYears, reactions, fossiles, ia }),
    values: { ...values },
    ysCase,
    macroId: activeStress ? null : macroId,
    stressId,
    lvt: lvtSetting ? { ...lvtSetting } : DEFAULT_LVT,
    demandRegime,
    endogenousInflation,
    microCalibration,
    phasingYears,
    reactions,
    fossiles,
    ia,
  }), [values, activeStress, macroId, stressId, lvtSetting, phasingYears, ysCase, demandRegime, endogenousInflation, microCalibration, reactions, fossiles, ia])

  const handlePinCurrent = () => {
    const nextPin = captureCurrentAsPin()
    setPinnedScenario(nextPin)
    setCompareLiveMsg(`Scénario « ${nextPin.label} » épinglé en A.`)
  }

  const handleSwapPin = () => {
    if (!pinnedScenario) return
    const prevB = captureCurrentAsPin('Ancien scénario B')
    setValues({ ...(pinnedScenario.values ?? {}) })
    setYsCase(pinnedScenario.ysCase ?? 'central')
    setStressId(pinnedScenario.stressId ?? null)
    setMacroId(pinnedScenario.stressId ? null : (pinnedScenario.macroId ?? null))
    setLvt(pinnedScenario.lvt ? { ...pinnedScenario.lvt } : DEFAULT_LVT)
    setDemandRegime(pinnedScenario.demandRegime ?? DEFAULT_REGIME)
    setEndogenousInflation(Boolean(pinnedScenario.endogenousInflation))
    setMicroCalibration(pinnedScenario.microCalibration ?? DEFAULT_MICRO_CALIBRATION)
    setPhasingYears(pinnedScenario.phasingYears ?? DEFAULT_PHASING)
    setReactions(pinnedScenario.reactions ?? DEFAULT_REACTIONS)
    setFossiles(pinnedScenario.fossiles ?? DEFAULT_FOSSILES)
    setIa(pinnedScenario.ia ?? DEFAULT_IA)
    setPinnedScenario(prevB)
    setCompareLiveMsg('Scénarios A et B échangés.')
  }

  const handleReplacePin = () => {
    const nextPin = captureCurrentAsPin(pinnedScenario?.label)
    setPinnedScenario(nextPin)
    setCompareLiveMsg('Scénario A remplacé par les réglages courants.')
  }

  const handleClearPin = () => {
    setPinnedScenario(null)
    setDecompBase('ref')
    setCompareLiveMsg('Comparaison avec le scénario A effacée.')
  }

  return (
    <div className="sb-page">
      <header className="sb-screen-only">
        <h1 className="sb-title">Simulateur budgétaire</h1>
        <p className="sb-help">Administrations publiques consolidées (État et ODAC, sécurité sociale, collectivités), effets d&apos;offre explicites et référence sans mesure nouvelle. Les paramètres portant un statut à vérifier ({FLAGGED_STATUSES.map((s) => `« ${s} »`).join(', ')}) sont signalés par une pastille dédiée.</p>
      </header>

      <section className="sb-section sb-screen-only" aria-labelledby="sb-options">
        <h2 id="sb-options">Horizon et effets d'offre</h2>
        <div className="sb-options">
          <div>
            <label htmlFor="sb-horizon">Horizon</label>
            <select id="sb-horizon" value={horizon} onChange={(e) => setHorizon(e.target.value)}>
              {Object.values(HORIZONS).map((h) => <option key={h.id} value={h.id}>{h.label} (jusqu'en {h.endYear})</option>)}
            </select>
          </div>
            <div>
              <label htmlFor="sb-case">Cas des effets d&apos;offre</label>
              <select id="sb-case" aria-describedby={noSupplyEffect ? 'sb-case-hint' : undefined} value={ysCase} onChange={(e) => setYsCase(e.target.value)}>
                {SUPPLY_CASES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              {noSupplyEffect && !supplyEnvelope && <p className="sb-hint" id="sb-case-hint">Sans effet pour les leviers choisis</p>}
              {noSupplyEffect && supplyEnvelope && <p className="sb-hint" id="sb-case-hint">Nul au cas central, mais non nul en bas/haut (voir faisceau)</p>}
            </div>
            <div>
              <label htmlFor="sb-phasing">Montée en charge des mesures</label>
              <select id="sb-phasing" value={phasingYears} onChange={(e) => setPhasingYears(Number(e.target.value))}>
                {PHASING_OPTIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sb-reactions">Réactions des contribuables (hors CSG)</label>
              <select id="sb-reactions" value={reactions} onChange={(e) => setReactions(e.target.value)}>
                {REACTION_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sb-fossiles">Consommation d&apos;énergies fossiles</label>
              <select id="sb-fossiles" value={fossiles} onChange={(e) => setFossiles(e.target.value)}>
                {FOSSIL_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="sb-ia">Gains de l&apos;intelligence artificielle</label>
              <select id="sb-ia" value={ia} onChange={(e) => setIa(e.target.value)}>
                {IA_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          </div>
          <div className="sb-module-check">
            <input id="sb-band" type="checkbox" checked={showBand} disabled={!supplyEnvelope} onChange={(e) => setShowBand(e.target.checked)} />
            <label htmlFor="sb-band">
              Afficher la fourchette paramétrique des effets d&apos;offre (bas–haut) sur les graphiques
              {!supplyEnvelope && ' — aucun écart d\'offre actif'}
            </label>
          </div>
          <p className="sb-help">Bas et haut désignent les résultats les moins et les plus favorables pour le PIB, et non l&apos;ordre statistique des valeurs (σ). Au-delà de dix ans, lisez les trois cas ensemble : le modèle reste déterministe. L&apos;étalement sur 3 ou 5 ans lisse le choc de demande initial (E4) et la trajectoire de dépense nette sans modifier les calendriers légaux par génération (âge légal).</p>
        <details className="sb-module-details" open={advOpen} onToggle={(e) => setAdvOpen(e.currentTarget.open)}>
          <summary>
            Dynamiques avancées (Day 2b actif par défaut{dynamicsLabel ? ` — options modifiées : ${dynamicsLabel}` : ''})
          </summary>
          <div className="sb-options">
            <div>
              <label htmlFor="sb-regime">Régime des multiplicateurs (E4)</label>
              <select id="sb-regime" value={effectiveRegime} disabled={Boolean(stressConfig?.demandRegime)} onChange={(e) => setDemandRegime(e.target.value)}>
                {DEMAND_REGIME_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
              {stressConfig?.demandRegime && <p className="sb-hint">Imposé par le stress-test Récession 2027.</p>}
            </div>
            <div>
              <label htmlFor="sb-micro-cal">Calibrage comportemental microsimulé (<code>policyengine-fr</code>)</label>
              <select id="sb-micro-cal" value={microCalibration} onChange={(e) => setMicroCalibration(e.target.value)}>
                {MICRO_CALIBRATION_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div className="sb-module-check">
              <input id="sb-infl" type="checkbox" checked={endogenousInflation} onChange={(e) => setEndogenousInflation(e.target.checked)} />
              <label htmlFor="sb-infl">Inflation endogène et répercussion TVA (courbe de Phillips, indexation pensions t−1, OATi) ; remplace le reversement forfaitaire d&apos;une part de la TVA aux prestations</label>
            </div>
          </div>
          <p className="sb-help">Le calibrage microsimulé Day 2b (<code>policyengine-fr</code> avec émigration fiscale, ASPA et APL inclus) est actif par défaut pour éviter le double compte de m et θ par tranche (repli Day 1 accessible via « Désactivé (Day 1) »). Le régime de récession ou ELB (Gechert &amp; Rannenberg 2018 ; BdF WP 883) et l&apos;inflation endogène (répercussion TVA ~80 %, courbe de Phillips bornée à ±3 pts, OATi et décalage d&apos;un an CSS L. 161-25) restent désactivés par défaut.</p>
        </details>
      </section>

      <section className="sb-section sb-screen-only" aria-labelledby="sb-partage">
        <h2 id="sb-partage">Partager et exporter</h2>
        <p className="sb-help">Le lien reprend les leviers, l&apos;horizon, le cas des effets d&apos;offre, l&apos;éventuel comparateur ou stress-test, les dynamiques avancées et le module « taxe sur la valeur du sol » s&apos;il est actif ; il rouvre exactement ce scénario. Vous pouvez exporter les séries en CSV, ou produire une note de synthèse d&apos;une page en Markdown ou en PDF.</p>
        <div className="sb-toolbar">
          <ShareButton getUrl={() => scenarioUrl(window.location, shareScenarioState)} />
          <button type="button" className="sb-btn" onClick={exportCsv}>Exporter (CSV)</button>
          {resultA && <button type="button" className="sb-btn" onClick={exportCsvVsA}>Exporter B vs A (CSV)</button>}
          <button type="button" className="sb-btn" onClick={exportBriefMd}>Télécharger la note (.md)</button>
          <CopyBriefButton getMarkdown={() => formatBriefMarkdown(briefData)} />
          <button type="button" className="sb-btn" onClick={() => window.print()}>Imprimer / PDF</button>
          <button type="button" className="sb-btn" onClick={pinnedScenario ? handleReplacePin : handlePinCurrent}>
            {pinnedScenario ? 'Mettre à jour A avec B' : 'Épingler ce scénario pour comparer (A)'}
          </button>
        </div>
      </section>

      <section className="sb-section sb-screen-only" aria-labelledby="sb-scenarios">
        <h2 id="sb-scenarios">Scénarios types (neutres)</h2>
        <p className="sb-help">Points de départ illustratifs, sans programme partisan. Cliquer un scénario règle les curseurs correspondants (ou active un comparateur macroéconomique) ; vous pouvez ensuite ajuster librement chaque levier.</p>
        <div className="sb-presets" role="group" aria-label="Scénarios types neutres">
          {NEUTRAL_SCENARIOS.map((sc) => {
            const active = !activeStress && matchesScenario(sc, values, macroId, Boolean(lvtSetting))
            return (
              <button key={sc.id} type="button" className={`sb-preset${active ? ' sb-preset-active' : ''}`}
                aria-pressed={active} onClick={() => applyScenario(sc)}>
                <span className="sb-preset-title">{sc.titre}</span>
                <span className="sb-preset-meta">{sc.resume}</span>
                <span className="sb-preset-desc">{sc.description}</span>
              </button>
            )
          })}
        </div>

        <div className="sb-stress-wrap">
          <div className="sb-stress-head">
            <h3 id="sb-stress">Tester la résistance à un choc adverse (optionnel)</h3>
            {activeStress && (
              <button type="button" className="sb-btn" onClick={() => setStressId(null)}>Aucun choc</button>
            )}
          </div>
          <p className="sb-help">Les stress-tests se superposent à vos curseurs sans les effacer : la référence est soumise au même choc pour isoler l&apos;effet propre de vos mesures dans cet environnement dégradé.</p>
          <div className="sb-stress-grid" role="group" aria-labelledby="sb-stress">
            {STRESS_TESTS.map((st) => {
              const active = stressId === st.id
              return (
                <button
                  key={st.id}
                  type="button"
                  className={`sb-preset sb-stress-btn${active ? ' sb-stress-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => toggleStress(st.id)}
                >
                  <span className="sb-preset-title">{st.titre}</span>
                  <span className="sb-preset-meta">{st.badge}</span>
                  <span className="sb-preset-desc">{st.description}</span>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <PolicyBriefPrint data={briefData} />

      <div className="sb-layout">
        <div className="sb-screen-only">
          <LeverPanel values={values} onChange={setLever} onReset={handleReset} onExtreme={handleExtreme} P={P} ysCase={ysCase} phasingYears={phasingYears} modulesActifs={modulesActifs}>
            <LvtModuleControl lvt={lvt} onChange={setLvt} />
          </LeverPanel>
        </div>
        <div className="sb-results">
          {macroVariant && (
            <div className="sb-macro-banner sb-screen-only" role="status">
              <div className="sb-macro-banner-text">
                <strong>Comparateur macroéconomique actif : {macroVariant.label}</strong>
                <p>{macroVariant.description} Vous pouvez combiner des leviers budgétaires sur cette trajectoire ou revenir à la référence indépendante.</p>
              </div>
              <button type="button" className="sb-btn" onClick={() => setMacroId(null)}>Revenir à la référence indépendante</button>
            </div>
          )}
          <StressBanner
            stressTest={activeStress}
            result={result}
            reference={reference}
            unshockedResult={unshockedResult}
            centralReference={centralReference}
            crisis={crisis}
            onClear={() => setStressId(null)}
          />
          <div className="sb-screen-only">
            <ComparisonBanner
              pinned={pinnedScenario}
              isIdentical={isIdenticalToA}
              onLabelChange={(label) => setPinnedScenario((prev) => (prev ? { ...prev, label: label.slice(0, 40) } : null))}
              onSwap={handleSwapPin}
              onReplace={handleReplacePin}
              onClear={handleClearPin}
              liveMessage={compareLiveMsg}
            />
            <WarningBanner warnings={warnings} />
            <Snapshots snaps={snaps} targets={targets} crisis={crisis} overview={crisis.overview} hasMeasures={Boolean(crisis.reference)} macroLabel={macroVariant?.label ?? null} />
          </div>
          <div className="sb-print-charts">
            <Charts
              data={series}
              crisisYear={warnings.restructuring?.year ?? null}
              hasMacroOverride={Boolean(macroVariant)}
              hasStressTest={Boolean(activeStress)}
              showBand={activeShowBand}
              pinnedLabel={effectivePinnedLabel}
            />
          </div>
          <div className="sb-screen-only">
            <DecompositionTable
              decomposition={decomposition}
              years={pickableYears}
              yearIdx={yearIdx}
              onYear={setYearIdx}
              hasComparison={Boolean(resultA)}
              decompBase={effectiveDecompBase}
              onDecompBase={setDecompBase}
              pinnedLabel={effectivePinnedLabel}
            />
            <IncidencePanel incidence={incidence} year={result.years[yearIdx]} />
            <BlocksTable blocks={blocks} year={result.years[yearIdx]} />
            <LvtModuleResults result={result} yearIdx={yearIdx} />
            <section className="sb-section" aria-labelledby="sb-params">
              <h2 id="sb-params">Hypothèses utilisées</h2>
              <p className="sb-help">Paramètres qui pèsent sur le scénario affiché, avec leur source et leur statut.</p>
              <ul className="sb-params">
                {paramIds.map((id) => {
                  const param = PARAM_BY_ID[id]
                  const overridden = overrides && Object.hasOwn(overrides, id) ? overrides[id] : null
                  const choisi = Object.hasOwn(readerOverrides({ reactions, fossiles, ia }) ?? {}, id)
                  const ovLabel = choisi ? 'votre choix' : activeStress ? 'stress-test' : 'comparateur'
                  const ovVal = overridden !== null ? overrideText(overridden, param.unit) : null
                  return (
                    <li key={id}>
                      <code>{id}</code> <StatusBadge status={param.status} />
                      {overridden !== null && (
                        <> <span className="sb-badge sb-badge-override">{ovLabel} : {ovVal}</span></>
                      )}
                      <InfoPopover label={id}>
                        {overridden !== null && (
                          <span className="sb-info-line"><strong>Valeur {choisi ? 'que vous avez choisie' : activeStress ? 'du stress-test actif' : 'du comparateur actif'} :</strong> {ovVal} (remplace la valeur de référence ci-dessous).</span>
                        )}
                        <ParamInfo param={param} />
                      </InfoPopover>
                    </li>
                  )
                })}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
