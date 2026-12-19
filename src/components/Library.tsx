import { usePlayer } from '../lib/store'
import { formatTime } from '../lib/format'
import { Cover } from './Cover'
import { AddSongs } from './AddSongs'

export function Library() {
  const tracks = usePlayer((s) => s.tracks)
  const currentId = usePlayer((s) => s.currentId)
  const play = usePlayer((s) => s.play)
  const remove = usePlayer((s) => s.remove)

  if (!tracks.length) {
    return (
      <section className="empty">
        <h2>Belum ada lagu</h2>
        <p>Pilih file musik dari HP-mu. Lagu disalin ke aplikasi ini, jadi tetap ada setelah ditutup.</p>
        <AddSongs prominent />
      </section>
    )
  }

  return (
    <ul className="library">
      {tracks.map((t) => (
        <li key={t.id} className={t.id === currentId ? 'row row-active' : 'row'}>
          <button className="row-main" onClick={() => play(t.id)}>
            <Cover blob={t.cover} />
            <span className="row-text">
              <span className="row-title">{t.title}</span>
              <span className="row-sub">{t.artist}</span>
            </span>
            <span className="row-time">{formatTime(t.duration)}</span>
          </button>
          <button
            className="row-remove"
            aria-label={`Hapus ${t.title}`}
            onClick={() => confirm(`Hapus "${t.title}" dari library?`) && remove(t.id)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  )
}
