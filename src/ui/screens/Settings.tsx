import { useEffect, useState } from 'react'
import { usePlayer } from '../../lib/store'
import { useSettings, type ThemePreference } from '../../lib/settings'
import { useAppStatus } from '../../lib/appStatus'
import { useUi } from '../../lib/ui'
import { formatBytes } from '../../lib/format'
import { ACCENT_PRESETS, presetSwatch } from '../../lib/accent'
import { APP_VERSION } from '../../lib/appInfo'
import { Icon } from '../icons'
import { Segmented, Toggle } from '../primitives'
import { useImportPicker } from '../ImportButton'

function useOfflineReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    let alive = true
    navigator.serviceWorker.ready.then(() => alive && setReady(true)).catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return ready
}

export function Settings() {
  const settings = useSettings((s) => s.settings)
  const update = useSettings((s) => s.update)
  const storage = useAppStatus((s) => s.storage)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const audioBadge = useUi((s) => s.audioBadge)
  const offlineReady = useOfflineReady()
  const picker = useImportPicker()
  const [error, setError] = useState<string | null>(null)

  const save = (patch: Parameters<typeof update>[0]) => {
    setError(null)
    update(patch).catch((e) => setError(`Couldn't save this setting: ${e instanceof Error ? e.message : String(e)}`))
  }

  const usedPct = storage?.usage != null && storage.quota ? Math.min(100, (storage.usage / storage.quota) * 100) : null

  return (
    <section className="settings">
      <header className="page-head">
        <h1 className="page-title">Settings</h1>
      </header>
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="panel" aria-labelledby="s-appearance">
        <h2 id="s-appearance">Appearance</h2>
        <div className="setting-row">
          <span className="setting-row__text">Theme</span>
          <Segmented<ThemePreference>
            label="Theme"
            value={settings.theme}
            onChange={(theme) => save({ theme })}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>
        <div className="setting-row">
          <span className="setting-row__text" id="accent-label">
            Accent Color
          </span>
          <div className="swatches" role="radiogroup" aria-labelledby="accent-label">
            {ACCENT_PRESETS.map((p) => {
              const selected = (settings.accentColor ?? null) === p.hex
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={p.name}
                  title={p.name}
                  className={`swatch${selected ? ' is-selected' : ''}`}
                  style={{ background: presetSwatch(p) }}
                  onClick={() => save({ accentColor: p.hex })}
                >
                  {selected ? <Icon name="check" size={16} /> : null}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="s-library">
        <h2 id="s-library">Library &amp; Storage</h2>
        {picker.input}
        <button type="button" className="setting-row setting-row--action" onClick={picker.open}>
          <span className="setting-row__text">
            <Icon name="download" size={20} /> Import Local Files
          </span>
          <Icon name="right" size={18} />
        </button>
        {usedPct != null && storage?.usage != null && storage.quota ? (
          <div className="storage">
            <div className="storage__bar" role="meter" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(usedPct)}>
              <span style={{ width: `${Math.max(2, usedPct)}%` }} />
            </div>
            <p className="muted">
              Storage: {formatBytes(storage.usage)} of {formatBytes(storage.quota)} available to Sona
            </p>
          </div>
        ) : storage && !storage.supported ? (
          <p className="muted setting-note">Storage usage isn’t available in this browser.</p>
        ) : null}
        {storage?.persisted != null ? (
          <div className="setting-row">
            <span className="setting-row__text">
              Persistent storage
              <span className="setting-row__hint">{storage.persisted ? 'Your library is protected from automatic cleanup.' : 'The browser may clear your library if the device runs low on space.'}</span>
            </span>
            <span className={`badge badge--status${storage.persisted ? ' is-ok' : ''}`}>{storage.persisted ? 'On' : 'Not guaranteed'}</span>
          </div>
        ) : null}
      </section>

      <section className="panel" aria-labelledby="s-playback">
        <h2 id="s-playback">Playback</h2>
        <Toggle label="Shuffle" checked={shuffle} onChange={() => usePlayer.getState().toggleShuffle()} />
        <div className="setting-row">
          <span className="setting-row__text">Repeat</span>
          <Segmented<'off' | 'all' | 'one'>
            label="Repeat"
            value={repeat}
            onChange={(v) => {
              // cycleRepeat memutar off -> all -> one -> off; ulangi sampai mencapai nilai yang dipilih.
              for (let i = 0; i < 3 && usePlayer.getState().repeat !== v; i++) usePlayer.getState().cycleRepeat()
            }}
            options={[
              { value: 'off', label: 'Off' },
              { value: 'all', label: 'All' },
              { value: 'one', label: 'One' },
            ]}
          />
        </div>
        <Toggle label="Audio Format Badge" hint="Show MP3, FLAC, and other formats next to track details." checked={audioBadge} onChange={(v) => useUi.setState({ audioBadge: v })} />
        <Toggle label="Gapless Playback" hint="Not available yet." checked={false} disabled onChange={() => {}} />
        <Toggle label="Resume Last Track" hint="Not available yet." checked={false} disabled onChange={() => {}} />
      </section>

      <section className="panel" aria-labelledby="s-about">
        <h2 id="s-about">About Sona</h2>
        <div className="setting-row">
          <span className="setting-row__text">
            Sona v{APP_VERSION}
            <span className="setting-row__hint">Every Song, Your Story.</span>
          </span>
          {offlineReady ? (
            <span className="badge badge--status is-ok">
              <Icon name="check" size={14} /> Offline Ready
            </span>
          ) : null}
        </div>
      </section>
    </section>
  )
}
