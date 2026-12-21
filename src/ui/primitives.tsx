import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Icon, type IconName } from './icons'

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

export function Button({
  children,
  variant = 'secondary',
  icon,
  onClick,
  disabled,
  loading,
  danger,
  type = 'button',
  className = '',
}: {
  children: ReactNode
  variant?: ButtonVariant
  icon?: IconName
  onClick?: () => void
  disabled?: boolean
  loading?: boolean
  danger?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  return (
    <button
      type={type}
      className={`btn btn--${variant}${danger ? ' btn--danger' : ''}${loading ? ' is-loading' : ''} ${className}`}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
    >
      {loading ? <span className="spinner" aria-hidden="true" /> : icon ? <Icon name={icon} size={18} /> : null}
      <span>{children}</span>
    </button>
  )
}

export function IconButton({
  icon,
  label,
  onClick,
  variant = 'ghost',
  pressed,
  disabled,
  filled,
  size = 24,
  className = '',
  badge,
}: {
  icon: IconName
  label: string
  onClick?: (e: React.MouseEvent) => void
  variant?: 'ghost' | 'soft' | 'primary'
  pressed?: boolean
  disabled?: boolean
  filled?: boolean
  size?: number
  className?: string
  badge?: string
}) {
  return (
    <button
      type="button"
      className={`icon-btn icon-btn--${variant} ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={size} filled={filled} />
      {badge ? (
        <span className="icon-btn__badge" aria-hidden="true">
          {badge}
        </span>
      ) : null}
    </button>
  )
}

export function Chip({ label, active, onClick, icon }: { label: string; active?: boolean; onClick: () => void; icon?: IconName }) {
  return (
    <button type="button" className={`chip${active ? ' is-active' : ''}`} aria-pressed={active} onClick={onClick}>
      {icon ? <Icon name={icon} size={16} /> : null}
      {label}
    </button>
  )
}

export function Toggle({ checked, onChange, label, disabled, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; hint?: string }) {
  const id = useId()
  return (
    <div className={`setting-row${disabled ? ' is-disabled' : ''}`}>
      <div className="setting-row__text">
        <label htmlFor={id}>{label}</label>
        {hint ? <span className="setting-row__hint">{hint}</span> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className="toggle"
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="toggle__thumb" />
      </button>
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={`segmented__item${o.value === value ? ' is-active' : ''}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function SearchBar({
  value,
  onChange,
  placeholder,
  inputRef,
}: {
  value: string
  onChange: (v: string) => void
  placeholder: string
  inputRef?: React.RefObject<HTMLInputElement | null>
}) {
  return (
    <div className="search">
      <Icon name="search" size={20} />
      <input
        ref={inputRef}
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        enterKeyHint="search"
      />
      {value ? (
        <button type="button" className="search__clear" aria-label="Clear search" onClick={() => onChange('')}>
          <Icon name="x" size={18} />
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({
  title,
  body,
  action,
  icon = 'music',
}: {
  title: string
  body: string
  action?: ReactNode
  icon?: IconName
}) {
  return (
    <div className="empty">
      <div className="empty__mark" aria-hidden="true">
        <Icon name={icon} size={28} />
      </div>
      <h2>{title}</h2>
      <p>{body}</p>
      {action}
    </div>
  )
}

let scrollLocks = 0

/**
 * Lapisan modal: fokus dipindahkan ke dalam dan dikembalikan ke pemicu saat ditutup,
 * Tab terkurung di dalam, Esc menutup, klik latar menutup.
 * variant: 'sheet' (bottom sheet di mobile, dialog di desktop), 'drawer' (panel kanan di tablet/desktop).
 */
export function Sheet({
  label,
  onClose,
  children,
  variant = 'sheet',
  className = '',
}: {
  label: string
  onClose: () => void
  children: ReactNode
  variant?: 'sheet' | 'drawer' | 'full'
  className?: string
}) {
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const el = panel.current
    const focusable = () =>
      Array.from(el?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])
    ;(focusable()[0] ?? el)?.focus()
    scrollLocks++
    document.body.style.overflow = 'hidden'
    return () => {
      scrollLocks = Math.max(0, scrollLocks - 1)
      if (!scrollLocks) document.body.style.overflow = ''
      previous?.focus?.()
    }
  }, [])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea') ?? [])
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }

  return (
    <div className={`sheet-layer sheet-layer--${variant}`} onKeyDown={onKeyDown}>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`sheet sheet--${variant} ${className}`}>
        {variant === 'sheet' ? <div className="sheet__handle" aria-hidden="true" /> : null}
        {children}
      </div>
    </div>
  )
}
