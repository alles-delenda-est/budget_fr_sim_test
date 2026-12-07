// Validation stricte du schéma de `microsim-snapshot.json` (version 1.0.0) vendu depuis `policyengine-fr`.
// Pure fonction JS, zéro dépendance externe.

const EXPECTED_LEVERS = [
  'ir',
  'csg',
  'tva_normal',
  'tva_tous_taux',
  'indexation_pensions',
  'travail_assurance_chomage',
]
const EXPECTED_LVT = ['S1', 'S2', 'S2_IFI', 'S3', 'S3_IFI']
const EXPECTED_DIAG = ['pfu_plus_5pp', 'cehr_plus_2pp', 'ifi_x2', 'broad_wealth_1pct', 'broad_wealth_2pct']
const EXPECTED_PRESETS = ['reference', 'previsions_gouv', 'equilibre', 'depenses', 'recettes', 'tva_sociale']
const BANDS = ['low', 'central', 'high']

const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const isFin = (v) => typeof v === 'number' && Number.isFinite(v)

function checkBandObj(obj, label, errors, { lo = -1e9, hi = 1e9, ordered = false } = {}) {
  if (!isObj(obj)) {
    errors.push(`${label} doit être un objet {low, central, high}`)
    return
  }
  for (const b of BANDS) {
    if (!isFin(obj[b]) || obj[b] < lo || obj[b] > hi) {
      errors.push(`${label}.${b} invalide (${obj[b]})`)
    }
  }
  if (ordered && isFin(obj.low) && isFin(obj.central) && isFin(obj.high)) {
    if (obj.low > obj.central + 1e-6 || obj.central > obj.high + 1e-6) {
      errors.push(`${label} non monotone (low=${obj.low}, central=${obj.central}, high=${obj.high})`)
    }
  }
}

function checkDistRows(rows, expectedLen, label, errors) {
  if (!Array.isArray(rows) || rows.length !== expectedLen) {
    errors.push(`${label} doit contenir ${expectedLen} lignes`)
    return
  }
  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i]
    if (!isObj(r) || typeof r.id !== 'string' || !isFin(r.eur_yr) || !isFin(r.eur_mo) || !isFin(r.pct_ndv)) {
      errors.push(`${label}[${i}] invalide`)
    }
  }
}

function checkBehavioralBands(obj, label, errors) {
  checkBandObj(obj.m_effective, `${label}.m_effective`, errors, { lo: 0, hi: 1, ordered: true })
  checkBandObj(obj.theta_real_micro, `${label}.theta_real_micro`, errors, { lo: 0, hi: 1, ordered: true })
  checkBandObj(obj.theta_eti_micro, `${label}.theta_eti_micro`, errors, { lo: 0, hi: 1, ordered: true })
  checkBandObj(obj.theta_emigration, `${label}.theta_emigration`, errors, { lo: 0, hi: 1, ordered: true })
  checkBandObj(obj.theta_total_with_emigration, `${label}.theta_total_with_emigration`, errors, { lo: 0, hi: 1, ordered: true })
  for (const b of BANDS) {
    if (
      isFin(obj.theta_real_micro?.[b]) &&
      isFin(obj.theta_eti_micro?.[b]) &&
      obj.theta_real_micro[b] > obj.theta_eti_micro[b] + 1e-6
    ) {
      errors.push(`${label}.theta_real_micro.${b} > theta_eti_micro.${b}`)
    }
    if (
      isFin(obj.theta_eti_micro?.[b]) &&
      isFin(obj.theta_total_with_emigration?.[b]) &&
      obj.theta_eti_micro[b] > obj.theta_total_with_emigration[b] + 1e-6
    ) {
      errors.push(`${label}.theta_eti_micro.${b} > theta_total_with_emigration.${b}`)
    }
  }
}

function checkEvalEntry(entry, label, errors) {
  if (!isObj(entry)) {
    errors.push(`${label} manquant`)
    return
  }
  if (!isFin(entry.r_stat_meur)) errors.push(`${label}.r_stat_meur non fini`)
  checkBehavioralBands(entry, label, errors)
  checkBandObj(entry.r_beh_meur, `${label}.r_beh_meur`, errors)
  checkBandObj(entry.emigration_exits_foyers, `${label}.emigration_exits_foyers`, errors, { lo: 0, ordered: true })
  checkDistRows(entry.deciles, 10, `${label}.deciles`, errors)
  checkDistRows(entry.pareto_tail, 4, `${label}.pareto_tail`, errors)
}

/** Valide la structure complète du fichier `microsim-snapshot.json`. Retourne `[]` si valide. */
export function validateMicrosimSnapshot(data) {
  const errors = []
  if (!isObj(data)) return ['racine JSON non objet']

  if (data.schema_version !== '1.0.0') errors.push(`schema_version attendue « 1.0.0 », reçue « ${data.schema_version} »`)
  if (!Number.isInteger(data.year) || data.year !== 2025) errors.push(`year attendue 2025, reçue ${data.year}`)
  if (typeof data.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(data.as_of)) errors.push('as_of invalide')
  if (!Array.isArray(data.unmodeled_clawback_programs) || data.unmodeled_clawback_programs.some((x) => typeof x !== 'string')) {
    errors.push('unmodeled_clawback_programs doit être un tableau de chaînes')
  }

  if (!isObj(data.calibration_audit) || data.calibration_audit.all_passed !== true) {
    errors.push('calibration_audit.all_passed doit être true')
  }
  if (isObj(data.calibration_audit) && Object.hasOwn(data.calibration_audit, 'elapsed_ms')) {
    errors.push('calibration_audit.elapsed_ms ne doit pas figurer dans l\'instantané déterministe')
  }

  if (!isObj(data.baseline) || !isObj(data.baseline.inequality) || !isObj(data.baseline.aggregates_meur)) {
    errors.push('baseline incomplet')
  } else {
    for (const k of ['gini', 'poverty_rate_60pct', 'd9_d1_ratio']) {
      if (!isFin(data.baseline.inequality[k])) errors.push(`baseline.inequality.${k} non fini`)
    }
    if (!Array.isArray(data.baseline.deciles) || data.baseline.deciles.length !== 10) {
      errors.push('baseline.deciles doit contenir 10 lignes')
    }
    if (!Array.isArray(data.baseline.pareto_tail) || data.baseline.pareto_tail.length !== 4) {
      errors.push('baseline.pareto_tail doit contenir 4 lignes')
    }
  }

  if (!isObj(data.behavioral_summary)) {
    errors.push('behavioral_summary manquant')
  } else {
    for (const l of EXPECTED_LEVERS) {
      if (!isObj(data.behavioral_summary[l])) errors.push(`behavioral_summary.${l} manquant`)
      else checkBehavioralBands(data.behavioral_summary[l], `behavioral_summary.${l}`, errors)
    }
  }

  if (!isObj(data.levers)) {
    errors.push('levers manquant')
  } else {
    for (const l of EXPECTED_LEVERS) {
      const lv = data.levers[l]
      if (!isObj(lv) || !Array.isArray(lv.knots) || lv.knots.length < 3) {
        errors.push(`levers.${l}.knots doit contenir >= 3 nœuds`)
      } else {
        for (let i = 0; i < lv.knots.length; i += 1) {
          if (!isFin(lv.knots[i]?.param)) errors.push(`levers.${l}.knots[${i}].param invalide`)
          checkEvalEntry(lv.knots[i], `levers.${l}.knots[${i}]`, errors)
        }
      }
    }
  }

  if (!isObj(data.lvt_scenarios)) errors.push('lvt_scenarios manquant')
  else for (const s of EXPECTED_LVT) checkEvalEntry(data.lvt_scenarios[s], `lvt_scenarios.${s}`, errors)

  if (!isObj(data.diagnostic_tail_reforms)) errors.push('diagnostic_tail_reforms manquant')
  else for (const d of EXPECTED_DIAG) checkEvalEntry(data.diagnostic_tail_reforms[d], `diagnostic_tail_reforms.${d}`, errors)

  if (!isObj(data.presets_exact)) errors.push('presets_exact manquant')
  else for (const p of EXPECTED_PRESETS) checkEvalEntry(data.presets_exact[p], `presets_exact.${p}`, errors)

  if (!Array.isArray(data.cas_types) || data.cas_types.length !== 8) {
    errors.push('cas_types doit contenir 8 profils')
  } else {
    for (let i = 0; i < data.cas_types.length; i += 1) {
      const c = data.cas_types[i]
      if (!isObj(c) || typeof c.id !== 'string' || !isFin(c.baseline_ndv_eur) || !isObj(c.reform_deltas_eur)) {
        errors.push(`cas_types[${i}] invalide`)
      }
    }
  }

  return errors
}
