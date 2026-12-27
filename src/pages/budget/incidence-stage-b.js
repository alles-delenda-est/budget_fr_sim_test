// Analyse d'incidence microsimulée (Stage B, policyengine-fr, 10 500 ménages calés sur Insee, DGFiP, CCSS et DREES, + BDF).
// Fonctions pures lues depuis `microsim-snapshot.json` et `microsim-snapshot.source.json`.

import { LVT_MODULE } from '../../engine/lvt-module.js'
import { LEVERS, LEVER_BY_ID, isReplaced, lvtActifs, staticYield } from '../../engine/levers.js'
import {
  MICROSIM_COVERED_LEVERS,
  MICROSIM_SNAPSHOT,
  MICROSIM_SOURCE,
  interpolateLeverKnot,
} from '../../engine/microsim-snapshot.js'
import { NEUTRAL_SCENARIOS } from './presets.js'

const LVT_CODE_TO_KEY = Object.freeze({ 1: 'S1', 2: 'S2', 3: 'S2_IFI', 4: 'S3', 5: 'S3_IFI' })

function normalizeDistRows(rows) {
  const safe = Array.isArray(rows) ? rows : []
  const maxAbs = Math.max(0.01, ...safe.map((r) => Math.abs(r.pct_ndv ?? 0)))
  return safe.map((r) => {
    const pct = r.pct_ndv ?? 0
    const eurYr = r.eur_yr ?? 0
    const eurMo = r.eur_mo ?? eurYr / 12
    const barPct = Math.min(100, (Math.abs(pct) / maxAbs) * 100)
    const sign = pct > 0.005 ? 'gain' : pct < -0.005 ? 'loss' : 'zero'
    return {
      id: r.id,
      eur_yr: eurYr,
      eur_mo: eurMo,
      pct_ndv: pct,
      households: r.households ?? 0,
      total_meur: r.total_meur ?? 0,
      barPct,
      sign,
    }
  })
}

function lvtSnapshotKey(lvtScenario, snapshot = MICROSIM_SNAPSHOT) {
  if (!lvtScenario) return null
  const lvtMap = snapshot.lvt_scenarios ?? {}
  const wantIfi = Boolean(lvtScenario.ifi ?? lvtScenario.includeIfi)
  const baseKey =
    typeof lvtScenario.id === 'string' && lvtScenario.id
      ? lvtScenario.id
      : Object.hasOwn(LVT_CODE_TO_KEY, lvtScenario.code)
        ? LVT_CODE_TO_KEY[lvtScenario.code]
        : null
  if (!baseKey) return null
  const targetKey = wantIfi && !baseKey.endsWith('_IFI') ? `${baseKey}_IFI` : baseKey
  return Object.hasOwn(lvtMap, targetKey) ? targetKey : null
}

function matchExactPreset(values, lvtScenario, snapshot) {
  if (lvtScenario) return null
  for (const sc of NEUTRAL_SCENARIOS) {
    if (!Object.hasOwn(snapshot.presets_exact ?? {}, sc.id)) continue
    let same = true
    for (const l of LEVERS) {
      const a = Number(values?.[l.id] ?? 0)
      const b = Number(sc.levers?.[l.id] ?? 0)
      if (Math.abs(a - b) > 1e-6) {
        same = false
        break
      }
    }
    if (same) return sc.id
  }
  return null
}

function zeroEvalTemplate(snapshot) {
  const sample = snapshot.levers.ir.knots[0]
  const mapZero = (rows) => rows.map((r) => ({ id: r.id, eur_yr: 0, eur_mo: 0, pct_ndv: 0, households: r.households, total_meur: 0 }))
  return {
    deciles: mapZero(sample.deciles),
    pareto_tail: mapZero(sample.pareto_tail),
  }
}

function addDistRows(acc, src) {
  return acc.map((r, i) => {
    const s = src?.[i]
    if (!s) return r
    return {
      ...r,
      eur_yr: r.eur_yr + (s.eur_yr ?? 0),
      eur_mo: r.eur_mo + (s.eur_mo ?? 0),
      pct_ndv: r.pct_ndv + (s.pct_ndv ?? 0),
      total_meur: r.total_meur + (s.total_meur ?? 0),
    }
  })
}

/**
 * Calcule l'incidence distributionnelle Stage B (`policyengine-fr`), la part d'ajustement couverte,
 * les indicateurs d'inégalités (si évaluation exacte) et le résumé comportemental associé.
 */
export function computeStageBIncidence({ values = {}, lvtScenario = null, P, snapshot = MICROSIM_SNAPSHOT, source = MICROSIM_SOURCE } = {}) {
  const coveredActive = []
  const uncoveredActive = []
  let coveredExAnte = 0
  let totalAbsExAnte = 0

  for (const lever of LEVERS) {
    const x = Number(values?.[lever.id] ?? 0)
    if (!Number.isFinite(x) || Math.abs(x) < 1e-9 || isReplaced(lever, lvtActifs(lvtScenario?.code), values) || (lever.exige && !values?.[lever.exige])) continue
    const yMd = P ? Math.abs(staticYield(lever, x, P)) : Math.abs(x)
    totalAbsExAnte += yMd
    if (MICROSIM_COVERED_LEVERS.includes(lever.id)) {
      coveredExAnte += yMd
      coveredActive.push({ id: lever.id, titre: lever.titre, x, exAnteAbsMd: yMd })
    } else {
      uncoveredActive.push({ id: lever.id, titre: lever.titre, x, exAnteAbsMd: yMd })
    }
  }

  const lvtKey = lvtSnapshotKey(lvtScenario, snapshot)
  if (lvtKey && lvtScenario) {
    const lvtEntry = snapshot.lvt_scenarios?.[lvtKey]
    const lvtAbsMd = lvtEntry ? Math.abs(lvtEntry.r_stat_meur) / 1000 : 14
    coveredExAnte += lvtAbsMd
    totalAbsExAnte += lvtAbsMd
  }

  const coveragePct = totalAbsExAnte > 1e-9 ? Math.min(100, (100 * coveredExAnte) / totalAbsExAnte) : 100
  const hasHouseholdMeasures = coveredActive.length > 0 || Boolean(lvtKey)

  const presetId = matchExactPreset(values, lvtScenario, snapshot)
  let mode = 'none'
  let evalObj = null
  let nonAdditivityWarning = null

  if (presetId && presetId !== 'reference' && presetId !== 'previsions_gouv') {
    mode = 'exact_preset'
    evalObj = snapshot.presets_exact[presetId]
  } else if (coveredActive.length === 0 && lvtKey) {
    mode = 'exact_lvt'
    evalObj = snapshot.lvt_scenarios[lvtKey]
  } else if (coveredActive.length === 1 && !lvtKey) {
    mode = 'exact_single_lever'
    evalObj = interpolateLeverKnot(coveredActive[0].id, coveredActive[0].x, snapshot)
  } else if (hasHouseholdMeasures) {
    mode = 'composite_linear'
    const base = zeroEvalTemplate(snapshot)
    let rStat = 0
    for (const c of coveredActive) {
      const ev = interpolateLeverKnot(c.id, c.x, snapshot)
      if (!ev) continue
      base.deciles = addDistRows(base.deciles, ev.deciles)
      base.pareto_tail = addDistRows(base.pareto_tail, ev.pareto_tail)
      rStat += ev.r_stat_meur ?? 0
    }
    if (lvtKey && snapshot.lvt_scenarios?.[lvtKey]) {
      const le = snapshot.lvt_scenarios[lvtKey]
      base.deciles = addDistRows(base.deciles, le.deciles)
      base.pareto_tail = addDistRows(base.pareto_tail, le.pareto_tail)
      rStat += le.r_stat_meur ?? 0
    }
    evalObj = {
      ...base,
      r_stat_meur: rStat,
      inequality_delta: null,
      m_effective: null,
      theta_eti_micro: null,
      theta_emigration: null,
    }
    nonAdditivityWarning =
      'Combinaison de plusieurs mesures ménages : les barèmes par tranche et plafonds sociaux ne sont pas purement additifs ; ' +
      'les barres représentent la somme des chocs unitaires (Δ Gini et D9/D1 agrégés omis pour éviter toute approximation trompeuse).'
  }

  return {
    available: true,
    hasHouseholdMeasures,
    mode,
    presetId,
    lvtKey,
    coveredLevers: coveredActive,
    uncoveredLevers: uncoveredActive.map((u) => LEVER_BY_ID[u.id]?.titre ?? u.id),
    coveragePct,
    nonAdditivityWarning,
    unmodeledClawbacks: Array.isArray(snapshot.unmodeled_clawback_programs) ? snapshot.unmodeled_clawback_programs : [],
    deciles: evalObj ? normalizeDistRows(evalObj.deciles) : [],
    paretoTail: evalObj ? normalizeDistRows(evalObj.pareto_tail) : [],
    inequalityDelta: evalObj?.inequality_delta ?? null,
    behavioral: evalObj?.m_effective
      ? {
          mEffective: evalObj.m_effective.central,
          thetaEti: evalObj.theta_eti_micro?.central ?? 0,
          thetaReal: evalObj.theta_real_micro?.central ?? 0,
          thetaEmig: evalObj.theta_emigration?.central ?? 0,
          rStatMeur: evalObj.r_stat_meur ?? 0,
          rBehMeur: evalObj.r_beh_meur?.central ?? evalObj.r_stat_meur ?? 0,
        }
      : null,
    casTypes: snapshot.cas_types ?? [],
    provenance: {
      repo: source?.repo ?? 'alles-delenda-est/policyengine-fr',
      commitShort: (source?.commit ?? '').slice(0, 7) || 'local',
      asOf: snapshot.as_of,
      households: snapshot.calibration_audit?.n_households ?? null,
      sha256Short: (source?.sha256 ?? '').slice(0, 12),
    },
  }
}
