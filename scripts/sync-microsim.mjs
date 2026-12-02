// Import épinglé de `policyengine_fr/data/microsim-snapshot.json` (policyengine-fr) dans le simulateur :
// src/engine/data/microsim-snapshot.json (copie verbatim) et src/engine/data/microsim-snapshot.source.json (provenance SHA-256).
// Aucun accès réseau au build ni à l'exécution : le moteur lit uniquement le fichier vendu.
//
// Usage :
//   npm run sync:microsim
//   npm run sync:microsim -- <commit|branche> [--clone <dossier>]
//   npm run sync:microsim -- [ref] --check [--clone <dossier>]

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateMicrosimSnapshot } from '../src/engine/microsim-schema.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DATA = join(ROOT, 'src/engine/data/microsim-snapshot.json')
const SOURCE = join(ROOT, 'src/engine/data/microsim-snapshot.source.json')

const fail = (msg) => { console.error(`sync:microsim : ${msg}`); process.exit(2) }

const args = process.argv.slice(2)
let ref = null
let clone = null
let check = false
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--check') check = true
  else if (a === '--clone') { clone = args[++i]; if (!clone) fail('--clone demande un dossier') }
  else if (a.startsWith('-')) fail(`option inconnue « ${a} »`)
  else if (ref === null) ref = a
  else fail(`argument en trop « ${a} »`)
}

const source = JSON.parse(readFileSync(SOURCE, 'utf8'))
for (const k of ['repo', 'path', 'commit']) if (typeof source[k] !== 'string' || !source[k]) fail(`${SOURCE} : champ « ${k} » manquant`)
if (!/^[\w.-]+\/[\w.-]+$/.test(source.repo) || source.repo.includes('..')) fail(`dépôt invalide « ${source.repo} »`)
if (!/^[\w./-]+$/.test(source.path) || source.path.startsWith('/') || source.path.startsWith('-') || source.path.includes('..')) fail(`chemin invalide « ${source.path} »`)
ref = ref ?? source.commit
if (!/^[\w./-]+$/.test(ref) || ref.startsWith('-') || ref.includes('..')) fail(`référence invalide « ${ref} »`)
const repoUrl = `https://github.com/${source.repo}.git`

const git = (cwd, gitArgs, opts = {}) => execFileSync('git', ['-C', cwd, ...gitArgs], { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024, ...opts })
let workdir = clone ? resolve(clone) : null
let temp = null
let bytes, commit, commitDate
try {
  if (!workdir) {
    temp = mkdtempSync(join(tmpdir(), 'pefr-sync-'))
    workdir = temp
    git(workdir, ['init', '-q'])
  } else if (!existsSync(workdir)) fail(`clone introuvable : ${workdir}`)
  const isSha = /^[0-9a-f]{4,40}$/i.test(ref)
  let local = null
  if (clone && isSha) {
    try { local = git(workdir, ['rev-parse', '--verify', '-q', `${ref}^{commit}`]).toString().trim() } catch { local = null }
  }
  if (local) commit = local
  else {
    try {
      git(workdir, ['fetch', '-q', '--depth', '1', '--', repoUrl, ref])
    } catch (err) {
      const short = isSha && ref.length < 40
      fail(`git fetch ${repoUrl} ${ref} a échoué${short ? ' (SHA abrégé : donnez le SHA complet de 40 caractères, ou --clone)' : ''}\n${err.stderr?.toString() ?? err.message}`)
    }
    commit = git(workdir, ['rev-parse', 'FETCH_HEAD^{commit}']).toString().trim()
  }
  commitDate = git(workdir, ['show', '-s', '--format=%cs', commit]).toString().trim()
  try {
    bytes = git(workdir, ['show', `${commit}:${source.path}`], { encoding: 'buffer' })
  } catch (err) {
    fail(`${source.path} introuvable au commit ${commit}\n${err.stderr?.toString() ?? err.message}`)
  }
} finally {
  if (temp) rmSync(temp, { recursive: true, force: true })
}

let parsed
try { parsed = JSON.parse(bytes.toString('utf8')) } catch (err) { fail(`JSON illisible au commit ${commit} : ${err.message}`) }
const errors = validateMicrosimSnapshot(parsed)
if (errors.length) fail(`structure inattendue de ${source.path} au commit ${commit} (${errors.length} erreur(s)) :\n  - ${errors.slice(0, 12).join('\n  - ')}`)

const sha256 = createHash('sha256').update(bytes).digest('hex')
const current = existsSync(DATA) ? readFileSync(DATA) : null
const same = current !== null && Buffer.compare(current, bytes) === 0

if (check) {
  console.log(`policyengine-fr ${ref} = ${commit} (${commitDate}), as_of ${parsed.as_of}, sha256 ${sha256}`)
  console.log(`Fichier vendu : commit ${source.commit} (${source.commitDate ?? '?'}), sha256 ${source.sha256 || '?'}`)
  if (same) { console.log('Identique : rien à importer.'); process.exit(0) }
  console.log(`Différent : lancer « npm run sync:microsim -- ${commit} ».`)
  process.exit(1)
}

writeFileSync(DATA, bytes)
const today = new Date().toISOString().slice(0, 10)
const next = {
  ...source,
  commit,
  commitDate,
  fetchedAt: same && source.commit === commit && source.fetchedAt ? source.fetchedAt : today,
  sha256,
}
writeFileSync(SOURCE, `${JSON.stringify(next, null, 2)}\n`)
console.log(`${same ? 'Inchangé' : 'Importé'} : ${source.repo}@${commit} (${commitDate}), ${source.path}, as_of ${parsed.as_of}, sha256 ${sha256}`)
