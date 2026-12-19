import { useRef } from 'react'
import { usePlayer } from '../lib/store'

export function AddSongs({ prominent = false }: { prominent?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const add = usePlayer((s) => s.add)
  const importing = usePlayer((s) => s.importing)

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav"
        multiple
        hidden
        onChange={async (e) => {
          const files = e.target.files
          if (files?.length) await add(files)
          e.target.value = '' // supaya file yang sama bisa dipilih lagi
        }}
      />
      <button
        className={prominent ? 'btn btn-primary' : 'btn'}
        disabled={!!importing}
        onClick={() => inputRef.current?.click()}
      >
        {importing ? `Menambahkan ${importing.done}/${importing.total || '…'}` : 'Tambah lagu'}
      </button>
    </>
  )
}
