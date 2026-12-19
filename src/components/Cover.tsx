import { useEffect, useState } from 'react'

export function Cover({ blob, className }: { blob?: Blob; className?: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return setUrl(undefined)
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])

  return url ? (
    <img className={`cover ${className ?? ''}`} src={url} alt="" />
  ) : (
    <div className={`cover cover-empty ${className ?? ''}`} aria-hidden="true">
      <span />
    </div>
  )
}
