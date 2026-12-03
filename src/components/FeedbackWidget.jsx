import { useCallback, useEffect, useRef, useState } from 'react'
import { buildFeedbackPageTag } from '../lib/shareLinks.js'
import './FeedbackWidget.css'

// Endpoint & clé publique INSERT-only Supabase (partagés avec le digest CapiModel).
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://sqsqkspbwlvplbrypgpe.supabase.co'
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_5YWOmdPqypr5KtxeNZffgQ_chgjlFVT'

export default function FeedbackWidget({ appName = 'budget-fr', currentPage = 'intro' }) {
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [includeScenario, setIncludeScenario] = useState(true)
  const [honeypot, setHoneypot] = useState('')
  const [status, setStatus] = useState('idle') // idle | loading | success | error

  const triggerRef = useRef(null)
  const textareaRef = useRef(null)
  const closeTimerRef = useRef(null)
  const focusTimerRef = useRef(null)

  const reset = useCallback(() => {
    setMessage('')
    setName('')
    setEmail('')
    setHoneypot('')
    setIncludeScenario(true)
    setStatus('idle')
  }, [])

  const close = useCallback(() => {
    setOpen(false)
    clearTimeout(closeTimerRef.current)
    closeTimerRef.current = setTimeout(() => {
      reset()
      triggerRef.current?.focus()
    }, 150)
  }, [reset])

  useEffect(() => () => {
    clearTimeout(closeTimerRef.current)
    clearTimeout(focusTimerRef.current)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    clearTimeout(closeTimerRef.current)
    focusTimerRef.current = setTimeout(() => textareaRef.current?.focus(), 0)
    const onKeyDown = (e) => {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      clearTimeout(focusTimerRef.current)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  const submit = useCallback(
    async (e) => {
      e.preventDefault()
      if (!message.trim()) return
      if (honeypot.trim()) {
        setStatus('success')
        return
      }
      setStatus('loading')
      const hash = typeof window !== 'undefined' ? window.location.hash : ''
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 10_000)
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/feedback`, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            message: message.trim(),
            name: name.trim() || null,
            email: email.trim() || null,
            page: buildFeedbackPageTag(appName, { includeScenario, page: currentPage, hash }),
          }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        setStatus('success')
      } catch {
        setStatus('error')
      } finally {
        clearTimeout(timeoutId)
      }
    },
    [message, name, email, honeypot, includeScenario, appName, currentPage],
  )

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="fbw-trigger sb-screen-only"
        onClick={() => setOpen(true)}
        aria-label="Laisser un commentaire ou signaler une anomalie"
        title="Votre avis / Feedback"
      >
        <span aria-hidden="true">✉</span>
        <span>Feedback</span>
      </button>

      {open && (
        <div className="fbw-overlay sb-screen-only" onClick={close}>
          <div
            className="fbw-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fbw-dialog-title"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="fbw-close" onClick={close} aria-label="Fermer">
              ×
            </button>

            {status === 'success' ? (
              <div className="fbw-success">
                <div className="fbw-success-icon" aria-hidden="true">
                  ✓
                </div>
                <h3 id="fbw-dialog-title">Merci !</h3>
                <p>Votre commentaire a bien été enregistré.</p>
                <button type="button" className="fbw-btn fbw-btn-primary" onClick={close}>
                  Fermer
                </button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate>
                <h3 id="fbw-dialog-title">Votre avis</h3>
                <p className="fbw-sub">Commentaires, questions, anomalies — tout est utile.</p>

                <label className="fbw-field">
                  <span>
                    Message <em className="fbw-required">*</em>
                  </span>
                  <textarea
                    ref={textareaRef}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Votre commentaire…"
                    maxLength={2000}
                    rows={4}
                    required
                    disabled={status === 'loading'}
                  />
                </label>

                <div className="fbw-row2">
                  <label className="fbw-field">
                    <span>
                      Nom <em className="fbw-optional">optionnel</em>
                    </span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Votre nom"
                      maxLength={100}
                      disabled={status === 'loading'}
                    />
                  </label>

                  <label className="fbw-field">
                    <span>
                      Email <em className="fbw-optional">optionnel</em>
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="votre@email.fr"
                      maxLength={254}
                      disabled={status === 'loading'}
                    />
                  </label>
                </div>

                <label className="fbw-check">
                  <input
                    type="checkbox"
                    checked={includeScenario}
                    onChange={(e) => setIncludeScenario(e.target.checked)}
                    disabled={status === 'loading'}
                  />
                  <span>Joindre l&apos;adresse du scénario actif (sans données personnelles)</span>
                </label>

                <input
                  type="text"
                  className="fbw-hp"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />

                {status === 'error' && (
                  <p className="fbw-error" role="alert">
                    Une erreur s&apos;est produite. Réessayez dans un instant.
                  </p>
                )}

                <button
                  type="submit"
                  className="fbw-btn fbw-btn-primary"
                  disabled={!message.trim() || status === 'loading'}
                >
                  {status === 'loading' ? 'Envoi…' : 'Envoyer'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}
