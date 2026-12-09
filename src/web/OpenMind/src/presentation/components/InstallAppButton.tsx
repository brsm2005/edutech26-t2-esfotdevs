import { useRef, useSyncExternalStore } from 'react'
import { detectBrowser, getInstallState, promptInstall, subscribeInstall } from '@presentation/pwa/installPrompt'

const PASOS: Record<ReturnType<typeof detectBrowser>, { titulo: string; pasos: string[] }> = {
  'in-app': {
    titulo: 'Ábrelo en Chrome',
    pasos: [
      'Estás en el navegador de otra app (WhatsApp, Instagram…), que no permite instalar.',
      'Toca ⋮ arriba a la derecha y elige «Abrir en Chrome».',
      'Allí toca otra vez «Instalar app».',
    ],
  },
  ios: {
    titulo: 'Instalar en iPhone',
    pasos: [
      'Abre esta página en Safari.',
      'Toca el botón Compartir (el cuadrado con la flecha).',
      'Elige «Agregar a inicio» y confirma.',
    ],
  },
  samsung: {
    titulo: 'Instalar en Samsung Internet',
    pasos: [
      'Toca ☰ abajo a la derecha.',
      'Elige «Agregar página a» → «Pantalla de inicio».',
    ],
  },
  other: {
    titulo: 'Instalar OpenMind',
    pasos: [
      'Toca ⋮ (los tres puntos) en Chrome.',
      'Elige «Instalar app» o «Agregar a la pantalla principal».',
      'Si no aparece, recarga la página y espera unos segundos.',
    ],
  },
}

export default function InstallAppButton() {
  const { canPrompt, installed } = useSyncExternalStore(subscribeInstall, getInstallState, getInstallState)
  const dialogRef = useRef<HTMLDialogElement>(null)

  if (installed) return null

  const instrucciones = PASOS[detectBrowser()]

  const instalar = async () => {
    if (canPrompt && (await promptInstall())) return
    if (!canPrompt) dialogRef.current?.showModal()
  }

  return (
    <>
      <button type="button" className="install-app" onClick={() => void instalar()} title="Instalar OpenMind en tu dispositivo">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
        </svg>
        <span>Instalar<span className="install-app-extra"> app</span></span>
      </button>
      <dialog ref={dialogRef} className="install-dialog" aria-labelledby="install-dialog-title">
        <h2 id="install-dialog-title">{instrucciones.titulo}</h2>
        <ol>
          {instrucciones.pasos.map((p) => <li key={p}>{p}</li>)}
        </ol>
        <form method="dialog">
          <button type="submit" className="button button-primary">Entendido</button>
        </form>
      </dialog>
    </>
  )
}
