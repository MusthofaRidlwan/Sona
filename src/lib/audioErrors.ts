/** Ubah kode MediaError (HTMLMediaElement.error.code) jadi pesan yang bisa dipahami pengguna. */
export function describeMediaError(code: number | undefined, title: string) {
  switch (code) {
    case 2:
      return `"${title}" couldn't be read (a storage problem).`
    case 3:
      return `"${title}" can't be decoded. The file may be corrupted.`
    case 4:
      return `The format of "${title}" isn't supported by this browser.`
    default:
      return `"${title}" can't be played.`
  }
}
