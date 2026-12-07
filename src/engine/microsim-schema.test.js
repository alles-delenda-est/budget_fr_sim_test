import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, it, expect } from 'vitest'
import { MICROSIM_SNAPSHOT, MICROSIM_SOURCE } from './microsim-snapshot.js'
import { validateMicrosimSnapshot } from './microsim-schema.js'

const HERE = dirname(fileURLToPath(import.meta.url))

describe('microsim-snapshot schéma et provenance SHA-256', () => {
  it('valide la structure complète de microsim-snapshot.json sans erreur', () => {
    expect(validateMicrosimSnapshot(MICROSIM_SNAPSHOT)).toEqual([])
  })

  it('correspond octet pour octet à l’empreinte SHA-256 déclarée dans microsim-snapshot.source.json', () => {
    const raw = readFileSync(resolve(HERE, 'data/microsim-snapshot.json'))
    const sha = createHash('sha256').update(raw).digest('hex')
    expect(sha).toBe(MICROSIM_SOURCE.sha256)
    expect(MICROSIM_SOURCE.commit).toMatch(/^[0-9a-f]{40}$/)
  })

  it('rejette une racine invalide ou un elapsed_ms non déterministe', () => {
    expect(validateMicrosimSnapshot(null).length).toBeGreaterThan(0)
    const bad = structuredClone(MICROSIM_SNAPSHOT)
    bad.calibration_audit.elapsed_ms = 123.4
    expect(validateMicrosimSnapshot(bad)).toContain('calibration_audit.elapsed_ms ne doit pas figurer dans l\'instantané déterministe')
  })

  it('rejette les bandes non ordonnées et theta_eti_micro > theta_total_with_emigration', () => {
    const badBand = structuredClone(MICROSIM_SNAPSHOT)
    badBand.behavioral_summary.ir.theta_real_micro.low = 0.8
    expect(validateMicrosimSnapshot(badBand).some((e) => e.includes('non monotone'))).toBe(true)

    const badTheta = structuredClone(MICROSIM_SNAPSHOT)
    badTheta.behavioral_summary.ir.theta_eti_micro.high = Math.min(1, badTheta.behavioral_summary.ir.theta_total_with_emigration.high + 0.02)
    expect(validateMicrosimSnapshot(badTheta).some((e) => e.includes('> theta_total_with_emigration'))).toBe(true)
  })
})
