/** Ubah kode MediaError (HTMLMediaElement.error.code) jadi pesan yang bisa dipahami pengguna. */
export function describeMediaError(code: number | undefined, title: string) {
  switch (code) {
    case 2:
      return `"${title}" gagal dibaca (masalah jaringan atau penyimpanan).`
    case 3:
      return `"${title}" tidak bisa didekode. File mungkin rusak.`
    case 4:
      return `Format "${title}" tidak didukung oleh browser ini.`
    default:
      return `"${title}" tidak bisa diputar.`
  }
}
