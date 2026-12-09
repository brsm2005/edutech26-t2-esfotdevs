import { useEffect, useRef, useState } from 'react'
import type { StudentSessionUseCase } from '@application/use-cases/StudentSessionUseCase'

interface AccountMenuProps {
  studentSessionUseCase: StudentSessionUseCase
  onGoToLogin: () => void
}

export default function AccountMenu({ studentSessionUseCase, onGoToLogin }: AccountMenuProps) {
  const [email, setEmail] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    void studentSessionUseCase.currentEmail().then((current) => {
      if (active) setEmail(current)
    })
    const stopWatching = studentSessionUseCase.watch((nextEmail) => {
      if (active) setEmail(nextEmail)
    })
    return () => {
      active = false
      stopWatching()
    }
  }, [studentSessionUseCase])

  useEffect(() => {
    if (!open) return

    function handleOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', handleOutsideClick)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  async function handleLogout() {
    setOpen(false)
    await studentSessionUseCase.signOut()
  }

  return (
    <div ref={menuRef} className="account-menu">
      <button
        type="button"
        className="account-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={email ? `Cuenta de ${email}` : 'Cuenta'}
        title={email ?? 'Cuenta'}
        onClick={() => setOpen((prev) => !prev)}
      >
        <svg
          aria-hidden="true"
          viewBox="3 2 18 20"
          className="account-menu-icon"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="8" r="4.2" />
          <path d="M4.5 21a7.5 7.5 0 0 1 15 0" />
        </svg>
      </button>

      {open && (
        <div className="account-menu-dropdown" role="menu">
          {email ? (
            <>
              <div className="account-menu-header">
                <span className="account-menu-label">Conectado como</span>
                <span className="account-menu-email" title={email}>{email}</span>
              </div>
              <button
                type="button"
                role="menuitem"
                className="account-menu-action is-danger"
                onClick={() => void handleLogout()}
              >
                Cerrar sesión
              </button>
            </>
          ) : (
            <>
              <div className="account-menu-header">
                <span className="account-menu-label">Sin sesión activa</span>
              </div>
              <button
                type="button"
                role="menuitem"
                className="account-menu-action"
                onClick={() => {
                  setOpen(false)
                  onGoToLogin()
                }}
              >
                Iniciar sesión
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
