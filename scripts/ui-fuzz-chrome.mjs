#!/usr/bin/env node
/**
 * Harnais de test UI headless Chrome (U1–U6) pour Simulateur Budget France (budget_fr_sim_test).
 * Zéro dépendance npm externe : utilise uniquement Node 22 built-ins (fetch + WebSocket + CDP).
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

function parseArgs(argv) {
  const args = { url: 'http://127.0.0.1:4173', seed: 42, steps: 20 }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--url' && argv[i + 1]) args.url = argv[++i]
    else if (argv[i] === '--seed' && argv[i + 1]) args.seed = Number(argv[++i])
    else if (argv[i] === '--steps' && argv[i + 1]) args.steps = Number(argv[++i])
  }
  return args
}

function mulberry32(seed) {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), t | 1)
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROME_BIN,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean)
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  throw new Error('Headless Chrome binaire introuvable (CHROME_PATH / CHROME_BIN)')
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl)
    this.nextId = 1
    this.pending = new Map()
    this.events = []
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true })
      this.ws.addEventListener('error', reject, { once: true })
    })
    this.ws.addEventListener('message', (msg) => {
      const data = JSON.parse(msg.data)
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id)
        this.pending.delete(data.id)
        if (data.error) reject(new Error(data.error.message || JSON.stringify(data.error)))
        else resolve(data.result)
      } else if (data.method) {
        this.events.push(data)
      }
    })
  }

  async send(method, params = {}) {
    await this.ready
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  async eval(expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    })
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`)
    }
    return res.result?.value
  }

  close() {
    this.ws.close()
  }
}

function countPdfPages(pdfBuffer) {
  const str = pdfBuffer.toString('latin1')
  const matches = str.match(/\/Type\s*\/Page\b(?!s)/g)
  return matches ? matches.length : 0
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const rng = mulberry32(opts.seed)
  const chromeBin = findChromeBinary()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'budget-sim-cdp-'))
  const port = 9400 + Math.floor(rng() * 450)

  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )

  try {
    let wsUrl = null
    for (let i = 0; i < 40; i += 1) {
      try {
        const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())
        const page = list.find((x) => x.type === 'page')
        if (page?.webSocketDebuggerUrl) {
          wsUrl = page.webSocketDebuggerUrl
          break
        }
      } catch {
        // waiting for debugger port
      }
      await new Promise((r) => setTimeout(r, 150))
    }
    if (!wsUrl) throw new Error('Timed out connecting to Chrome CDP')

    const cdp = new CDPClient(wsUrl)
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('Log.enable')
    await cdp.send('Security.enable').catch(() => {})

    const viewports = [
      { width: 1440, height: 900, mobile: false },
      { width: 375, height: 812, mobile: true },
    ]

    const checkView = async (label, vpWidth) => {
      const snap = await cdp.eval(`(() => {
        const text = document.body?.innerText || '';
        return {
          len: text.trim().length,
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          badTokens: (text.match(/\\b(NaN|Infinity|undefined)\\b/g) || []),
        };
      })()`)
      if (snap.len < 200) throw new Error(`Empty view (${label} @ ${vpWidth}px)`)
      if (snap.scrollW > snap.clientW + 1) {
        throw new Error(`U1 overflow (${label} @ ${vpWidth}px): ${snap.scrollW} > ${snap.clientW}`)
      }
      if (snap.badTokens.length > 0) {
        throw new Error(`U2 bad tokens (${label} @ ${vpWidth}px): ${snap.badTokens.join(', ')}`)
      }
    }

    const baseRoot = opts.url.replace(/\/#.*$/, '').replace(/\/$/, '')
    const routes = [
      { name: 'budget', url: `${baseRoot}/#/budget?h=dixAns&cas=central&ir=10&csg=1&tva_normal=2&mc=micro` },
      { name: 'hypotheses', url: `${baseRoot}/#/hypotheses` },
    ]

    let maxPrintPages = 0
    let sliderElapsedMs = 0

    for (const vp of viewports) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile,
      })

      for (const route of routes) {
        await cdp.send('Page.navigate', { url: route.url })
        await new Promise((r) => setTimeout(r, 850))
        await checkView(`${route.name}_initial`, vp.width)

        if (route.name === 'hypotheses') {
          const hasHypMicro = await cdp.eval(`Boolean(document.querySelector('#hyp-microsim table'))`)
          if (!hasHypMicro) throw new Error(`Missing #hyp-microsim table at ${vp.width}px`)
        } else {
          const hasStageB = await cdp.eval(`Boolean(document.querySelector('.sb-stageb-box .sb-stageb-table'))`)
          if (!hasStageB) throw new Error(`Missing Stage B table at ${vp.width}px`)

          // U3: focusability check on preset button & keyboard navigation target
          const focusOk = await cdp.eval(`(() => {
            const el = document.querySelector('.sb-preset');
            if (!el) return false;
            el.focus();
            return document.activeElement === el;
          })()`)
          if (!focusOk) throw new Error(`U3 focus failed at ${vp.width}px`)

          // U6: rapid opt-in microCalibration toggle & slider stress on desktop
          if (!vp.mobile) {
            const t0 = Date.now()
            await cdp.eval(`(() => {
              const det = document.querySelector('#sb-options')?.closest('section')?.querySelector('details.sb-module-details');
              if (det) det.open = true;
              const sel = document.getElementById('sb-micro-cal');
              if (sel) {
                for (const v of ['off', 'micro', 'micro_emigration', 'micro', 'off', 'micro_emigration']) {
                  sel.value = v;
                  sel.dispatchEvent(new Event('change', { bubbles: true }));
                }
              }
              const rng = document.querySelector('input[type="range"]');
              if (rng) {
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                for (let k = 0; k < 10; k += 1) {
                  setter.call(rng, String(k - 5));
                  rng.dispatchEvent(new Event('input', { bubbles: true }));
                  rng.dispatchEvent(new Event('change', { bubbles: true }));
                }
              }
            })()`)
            await new Promise((r) => setTimeout(r, 150))
            sliderElapsedMs = Math.max(sliderElapsedMs, Date.now() - t0)
            await checkView('after_rapid_inputs', vp.width)
            if (sliderElapsedMs > 2500) {
              throw new Error(`U6 rapid slider/select lag exceeded budget: ${sliderElapsedMs}ms`)
            }

            // U5: @media print <= 2 A4 pages on preset equilibre + LVT
            await cdp.send('Page.navigate', { url: `${baseRoot}/#/budget?h=dixAns&cas=central&tva_normal=2&csg=0.5&ir=10&lvt=3&mc=micro_emigration` })
            await new Promise((r) => setTimeout(r, 850))
            await cdp.send('Emulation.setEmulatedMedia', { media: 'print' })
            const pdf = await cdp.send('Page.printToPDF', {
              paperWidth: 8.27,
              paperHeight: 11.69,
              printBackground: true,
              marginTop: 0.35,
              marginBottom: 0.35,
              marginLeft: 0.43,
              marginRight: 0.43,
            })
            await cdp.send('Emulation.setEmulatedMedia', { media: 'screen' })
            const pages = countPdfPages(Buffer.from(pdf.data, 'base64'))
            maxPrintPages = Math.max(maxPrintPages, pages)
            if (pages < 1 || pages > 2) {
              throw new Error(`U5 PDF page budget violated: got ${pages} pages (expected 1..2)`)
            }
          }

          // Randomized button fuzz clicks across budget page
          for (let s = 0; s < Math.min(opts.steps, 12); s += 1) {
            const idxSeed = Math.floor(rng() * 997)
            await cdp.eval(`(() => {
              const btns = [...document.querySelectorAll('.sb-preset, .sb-seg-btn')].filter((b) => !b.disabled && b.offsetParent !== null);
              if (!btns.length) return null;
              const b = btns[${idxSeed} % btns.length];
              b.click();
              return b.innerText.slice(0, 30);
            })()`)
            await new Promise((r) => setTimeout(r, 75))
            await checkView(`step_${s}`, vp.width)
          }
        }
      }
    }

    const pageErrors = []
    const consoleErrors = []
    for (const ev of cdp.events) {
      if (ev.method === 'Runtime.exceptionThrown') {
        const d = ev.params?.exceptionDetails
        pageErrors.push(d?.exception?.description || d?.text || 'exception')
      } else if (ev.method === 'Log.entryAdded' && ev.params?.entry?.level === 'error') {
        consoleErrors.push(ev.params.entry.text)
      }
    }
    if (pageErrors.length || consoleErrors.length) {
      throw new Error(`U4 console/page/CSP errors: page=${pageErrors.join(';')} console=${consoleErrors.join(';')}`)
    }

    cdp.close()
    console.log(JSON.stringify({
      status: 'PASS',
      seed: opts.seed,
      steps: opts.steps,
      printPages: maxPrintPages,
      sliderElapsedMs,
      url: opts.url,
    }))
  } finally {
    chrome.kill('SIGKILL')
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true })
    } catch {
      // cleanup best-effort
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
