'use client'

export function ThemeToggle() {
  return (
    <button
      type="button"
      className="grid size-11 place-items-center rounded-md hover:bg-tint"
      aria-label="Alternar entre modo claro e escuro"
      onClick={() => {
        const dark = document.documentElement.classList.toggle('dark')
        try { localStorage.setItem('tema', dark ? 'escuro' : 'claro') } catch { /* armazenamento bloqueado: vale só nesta página */ }
        window.dispatchEvent(new Event('tema'))
      }}
    >
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
      </svg>
    </button>
  )
}
