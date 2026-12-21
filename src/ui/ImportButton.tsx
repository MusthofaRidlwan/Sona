import { useRef } from 'react'
import { usePlayer } from '../lib/store'
import { Button } from './primitives'

/** Tombol impor memakai mekanisme impor yang sudah ada (usePlayer.add). */
export function ImportButton({ variant = 'secondary', label = 'Import' }: { variant?: 'primary' | 'secondary'; label?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const importing = usePlayer((s) => s.importing)
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav"
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={async (e) => {
          const files = e.target.files
          if (files?.length) await usePlayer.getState().add(files)
          e.target.value = '' // file yang sama boleh dipilih lagi
        }}
      />
      <Button variant={variant} icon="plus" loading={!!importing} onClick={() => inputRef.current?.click()}>
        {label}
      </Button>
    </>
  )
}

/** Membuka pemilih file dari komponen lain (mis. baris "Import Local Files" di Settings). */
export function useImportPicker() {
  const inputRef = useRef<HTMLInputElement>(null)
  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav"
      multiple
      hidden
      aria-hidden="true"
      tabIndex={-1}
      onChange={async (e) => {
        const files = e.target.files
        if (files?.length) await usePlayer.getState().add(files)
        e.target.value = ''
      }}
    />
  )
  return { input, open: () => inputRef.current?.click() }
}
