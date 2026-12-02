import { useCallback, useEffect, useRef, useState } from 'react'
import { buildShareLinks } from '../../lib/shareLinks.js'

/**
 * Bouton « Partager » amélioré : partage natif sur mobile (navigator.share), menu déroulant
 * (Copier le lien, E-mail, LinkedIn, X) sur ordinateur, retour aria-live et champ manuel de secours.
 */
export default function ShareButton({
  getUrl,
  title = 'Simulateur Budget France (APU 2026–2056)',
  text = 'Simulation budgétaire et macroéconomique de la France',
  variant = 'default',
  label = 'Partager le scénario',
}) {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState({ kind: 'idle', url: '' })
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const inputRef = useRef(null)

  const closeMenu = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) closeMenu()
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeMenu()
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, closeMenu])

  const onTriggerClick = async () => {
    const url = getUrl()
    setStatus((prev) => ({ ...prev, url }))
    if (!open && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    setOpen((prev) => !prev)
  }

  const copy = async () => {
    const url = getUrl()
    try {
      if (!navigator.clipboard?.writeText) throw new Error('presse-papiers indisponible')
      await navigator.clipboard.writeText(url)
      setStatus({ kind: 'ok', url })
      setTimeout(() => setStatus((s) => (s.kind === 'ok' ? { kind: 'idle', url: s.url } : s)), 2400)
    } catch {
      setStatus({ kind: 'manual', url })
      setTimeout(() => inputRef.current?.select(), 0)
    }
  }

  const activeUrl = status.url || (open ? getUrl() : '')
  const links = buildShareLinks({ url: activeUrl, title, text })

  return (
    <div ref={wrapRef} className={`sb-share${variant === 'header' ? ' sb-share-header sb-screen-only' : ''}`}>
      <button
        ref={triggerRef}
        type="button"
        className={variant === 'header' ? 'sb-btn sb-btn-header-share' : 'sb-btn'}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onTriggerClick}
      >
        <span aria-hidden="true">↗</span>{' '}
        {status.kind === 'ok' ? '✓ Lien copié' : label}
      </button>

      {open && (
        <div className="sb-share-menu" role="menu" aria-label="Options de partage">
          <button type="button" role="menuitem" className="sb-share-item" onClick={copy}>
            {status.kind === 'ok' ? '✓ Lien copié' : 'Copier le lien du scénario'}
          </button>
          {links.mailtoUrl && (
            <a role="menuitem" className="sb-share-item" href={links.mailtoUrl} onClick={closeMenu}>
              Partager par e-mail
            </a>
          )}
          {links.linkedinUrl && (
            <a role="menuitem" className="sb-share-item" href={links.linkedinUrl} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>
              Partager sur LinkedIn
            </a>
          )}
          {links.xUrl && (
            <a role="menuitem" className="sb-share-item" href={links.xUrl} target="_blank" rel="noopener noreferrer" onClick={closeMenu}>
              Partager sur X
            </a>
          )}
          {status.kind === 'manual' && (
            <input ref={inputRef} className="sb-share-url" readOnly value={activeUrl} aria-label="Lien du scénario" onFocus={(e) => e.target.select()} />
          )}
        </div>
      )}

      <span role="status" aria-live="polite" className="visually-hidden">
        {status.kind === 'ok' && 'Lien copié.'}
        {status.kind === 'manual' && 'Copie automatique impossible : sélectionnez le lien affiché.'}
      </span>
    </div>
  )
}
