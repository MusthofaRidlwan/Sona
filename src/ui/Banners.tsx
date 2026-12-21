import { useState } from 'react'
import { usePlayer } from '../lib/store'
import { storageWarning, useAppStatus } from '../lib/appStatus'
import { applyUpdate } from '../lib/pwa'
import { Button } from './primitives'
import { Icon } from './icons'

/**
 * Banner status: progres impor, hasil impor/error, update aplikasi, dan peringatan storage.
 * Sona offline-first: tidak pernah menampilkan banner "tidak ada koneksi".
 */
export function Banners() {
  const notice = usePlayer((s) => s.notice)
  const importing = usePlayer((s) => s.importing)
  const playing = usePlayer((s) => s.playing)
  const dismissNotice = usePlayer((s) => s.dismissNotice)
  const updateReady = useAppStatus((s) => s.updateReady)
  const storage = useAppStatus((s) => s.storage)
  const [updateHidden, setUpdateHidden] = useState(false)
  const [storageHidden, setStorageHidden] = useState<string | null>(null)

  const warning = storageWarning(storage)
  // Banner global hanya untuk storage hampir penuh. Status persistensi/dukungan API ditampilkan di Settings.
  const showStorage = warning && warning.kind === 'near-full' && warning.kind !== storageHidden
  const showUpdate = updateReady && !updateHidden

  if (!importing && !notice && !showStorage && !showUpdate) return null

  return (
    <div className="banners">
      {importing ? (
        <div className="banner" role="status">
          <span className="spinner" aria-hidden="true" />
          <p>{importing.total ? `Importing ${Math.min(importing.done + 1, importing.total)} of ${importing.total} tracks…` : 'Preparing import…'}</p>
        </div>
      ) : null}
      {showUpdate ? (
        <div className="banner" role="status">
          <p>
            A new version of Sona is ready.
            {playing ? ' Updating will stop the music.' : ' Updating reloads the app.'}
          </p>
          <Button variant="primary" onClick={() => applyUpdate()}>
            {playing ? 'Update and stop' : 'Update now'}
          </Button>
          <Button variant="ghost" onClick={() => setUpdateHidden(true)}>
            Later
          </Button>
        </div>
      ) : null}
      {showStorage ? (
        <div className={`banner${warning.kind === 'near-full' ? ' banner--warning' : ''}`} role="status">
          <p>{warning.message}</p>
          <Button variant="ghost" onClick={() => setStorageHidden(warning.kind)}>
            Dismiss
          </Button>
        </div>
      ) : null}
      {notice ? (
        <div className={`banner${notice.kind === 'error' ? ' banner--danger' : notice.kind === 'warning' ? ' banner--warning' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
          <p>{notice.message}</p>
          <button type="button" className="icon-btn icon-btn--ghost" aria-label="Dismiss message" onClick={dismissNotice}>
            <Icon name="x" size={18} />
          </button>
        </div>
      ) : null}
    </div>
  )
}
