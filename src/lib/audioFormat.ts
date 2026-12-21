// Deteksi format audio dari nama file/MIME yang ikut tersimpan pada Blob (objek File asli dari picker).
// Jika keduanya tidak ada, hasilnya null: UI tidak menebak.

const BY_EXT: Record<string, string> = {
  mp3: 'MP3',
  m4a: 'M4A',
  aac: 'AAC',
  flac: 'FLAC',
  ogg: 'OGG',
  opus: 'OPUS',
  wav: 'WAV',
}

export function getAudioFormat(file: Blob): string | null {
  const name = (file as { name?: unknown }).name
  if (typeof name === 'string') {
    const ext = name.split('.').pop()?.toLowerCase()
    if (ext && BY_EXT[ext]) return BY_EXT[ext]
  }
  const type = (file.type || '').toLowerCase()
  if (type.includes('flac')) return 'FLAC'
  if (type.includes('mpeg') || type.includes('mp3')) return 'MP3'
  if (type.includes('mp4') || type.includes('m4a') || type.includes('x-m4a')) return 'M4A'
  if (type.includes('wav')) return 'WAV'
  if (type.includes('ogg')) return 'OGG'
  if (type.includes('opus')) return 'OPUS'
  if (type.includes('aac')) return 'AAC'
  return null
}
