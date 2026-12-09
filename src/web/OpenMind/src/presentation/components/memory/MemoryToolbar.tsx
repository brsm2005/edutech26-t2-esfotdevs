interface MemoryToolbarProps {
  email: string
  onLogout: () => void
}

export default function MemoryToolbar({
  email,
  onLogout,
}: MemoryToolbarProps) {
  return (
    <div className="memory-toolbar">
      <div className="memory-toolbar-row">
        <div className="memory-toolbar-actions">
          <span className="memory-email-subtle" title={email}>{email}</span>

          <button type="button" className="button button-secondary memory-logout" onClick={onLogout}>
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  )
}
