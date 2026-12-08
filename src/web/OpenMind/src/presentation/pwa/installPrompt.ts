// Guarda el evento beforeinstallprompt de Chrome/Android para lanzar la instalacion desde un boton.
// Se importa en main.tsx antes de montar React, porque el evento puede llegar antes que la interfaz.

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState = {
  canPrompt: boolean
  installed: boolean
}

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
let snapshot: InstallState = { canPrompt: false, installed: false }

function update() {
  snapshot = { canPrompt: deferred !== null, installed }
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  installed =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  snapshot = { canPrompt: false, installed }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferred = e as BeforeInstallPromptEvent
    update()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    update()
  })
}

export function subscribeInstall(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getInstallState = () => snapshot

/** Abre el dialogo nativo de instalacion. Devuelve false si el navegador no lo ofrece. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  const evento = deferred
  deferred = null
  update()
  await evento.prompt()
  const { outcome } = await evento.userChoice
  return outcome === 'accepted'
}

export type BrowserKind = 'ios' | 'in-app' | 'samsung' | 'other'

export function detectBrowser(): BrowserKind {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  if (/WhatsApp|Instagram|FBAN|FBAV|Telegram|; wv\)/.test(ua)) return 'in-app'
  if (/SamsungBrowser/.test(ua)) return 'samsung'
  return 'other'
}
