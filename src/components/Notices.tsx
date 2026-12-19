import { useState } from 'react'
import { usePlayer } from '../lib/store'
import { storageWarning, useAppStatus } from '../lib/appStatus'
import { applyUpdate } from '../lib/pwa'

/** Pesan status: update aplikasi, peringatan storage, dan hasil import/error audio. */
export function Notices() {
  const notice = usePlayer((s) => s.notice)
  const dismissNotice = usePlayer((s) => s.dismissNotice)
  const playing = usePlayer((s) => s.playing)
  const updateReady = useAppStatus((s) => s.updateReady)
  const storage = useAppStatus((s) => s.storage)
  const [updateHidden, setUpdateHidden] = useState(false)
  const [storageHiddenKind, setStorageHiddenKind] = useState<string | null>(null)

  const warning = storageWarning(storage)
  const showStorage = warning && warning.kind !== storageHiddenKind
  const showUpdate = updateReady && !updateHidden

  if (!notice && !showStorage && !showUpdate) return null

  return (
    <div className="notices">
      {showUpdate && (
        <div className="notice" role="status">
          <p>
            Versi baru tersedia.
            {playing ? ' Musik sedang diputar; memperbarui akan menghentikannya.' : ' Memperbarui akan memuat ulang aplikasi.'}
          </p>
          <button className="btn" onClick={() => applyUpdate()}>
            {playing ? 'Perbarui dan hentikan musik' : 'Perbarui sekarang'}
          </button>
          <button className="btn" onClick={() => setUpdateHidden(true)}>
            Nanti
          </button>
        </div>
      )}
      {showStorage && (
        <div className="notice" role="status">
          <p>{warning.message}</p>
          <button className="btn" onClick={() => setStorageHiddenKind(warning.kind)}>
            Tutup
          </button>
        </div>
      )}
      {notice && (
        <div className="notice" role={notice.kind === 'error' ? 'alert' : 'status'}>
          <p>{notice.message}</p>
          <button className="btn" onClick={dismissNotice}>
            Tutup
          </button>
        </div>
      )}
    </div>
  )
}
