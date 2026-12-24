// Génère public/data/economic-assumptions.json (hypothèses partagées avec les autres dépôts, voir src/engine/shared-export.js).
//
// Usage :
//   npm run export:assumptions             # réécrit le fichier
//   npm run export:assumptions -- --check  # échoue s'il n'est plus à jour, sans écrire
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildSharedAssumptions, serializeSharedAssumptions } from '../src/engine/shared-export.js'

const FILE = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'public/data/economic-assumptions.json')
const text = serializeSharedAssumptions(buildSharedAssumptions())

if (process.argv.includes('--check')) {
  let current = ''
  try { current = readFileSync(FILE, 'utf8') } catch { /* fichier absent : traité comme périmé */ }
  if (current !== text) {
    console.error('export:assumptions : public/data/economic-assumptions.json n\'est plus à jour. Lancer « npm run export:assumptions ».')
    process.exit(1)
  }
  console.log('export:assumptions : fichier à jour.')
} else {
  mkdirSync(dirname(FILE), { recursive: true })
  writeFileSync(FILE, text)
  console.log(`export:assumptions : ${FILE} écrit.`)
}
