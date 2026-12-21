import { useEffect, useState } from 'react'
import { useSeen } from './hooks'

/** Artwork 1:1. Memuat gambar hanya saat mendekati layar; tanpa cover tampil monogram serif "S". */
export function Cover({ blob, className = '', label }: { blob?: Blob; className?: string; label?: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>()
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    if (!blob || !seen) return
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => {
      URL.revokeObjectURL(u)
      setUrl(undefined)
    }
  }, [blob, seen])

  return (
    <div ref={ref} className={`cover ${className}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {url ? <img src={url} alt="" decoding="async" draggable={false} /> : <span className="cover__mono">S</span>}
    </div>
  )
}

/** Kolase 2x2 jika ada >= 4 cover berbeda; satu cover jika hanya ada sebagian; monogram jika tidak ada. */
export function CoverCollage({ covers, className = '' }: { covers: Blob[]; className?: string }) {
  if (covers.length >= 4) {
    return (
      <div className={`cover cover--collage ${className}`} aria-hidden="true">
        {covers.slice(0, 4).map((c, i) => (
          <Cover key={i} blob={c} />
        ))}
      </div>
    )
  }
  return <Cover blob={covers[0]} className={className} />
}
