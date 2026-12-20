import { useEffect, useState } from 'react'
import type { Track } from '../lib/db'

function useBlobUrl(blob?: Blob) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!blob) {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [blob])
  return url
}

export function TrackCover({
  cover,
  alt,
  small = false,
}: {
  cover?: Blob
  alt: string
  small?: boolean
}) {
  const url = useBlobUrl(cover)
  if (!url) {
    return (
      <div className={`sona-cover-placeholder ${small ? 'sm' : ''}`} aria-hidden="true">
        S
      </div>
    )
  }
  return <img src={url} alt={alt} className="sona-cover" />
}

export function PlaylistCollage({ tracks, name }: { tracks: Track[]; name: string }) {
  const covers = tracks.filter((t) => t.cover).slice(0, 4)
  if (covers.length >= 4) {
    return (
      <div className="sona-collage">
        {covers.map((t) => (
          <TrackCover key={t.id} cover={t.cover} alt={t.title} small />
        ))}
      </div>
    )
  }
  return <TrackCover cover={covers[0]?.cover} alt={name} />
}