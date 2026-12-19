# Musik-ku

Pemutar musik PWA dari file lokal di perangkat. Stack: Vite + React + TypeScript + vite-plugin-pwa.

## Jalankan lokal

```bash
npm install
npm run dev
```

Untuk mencoba install PWA dan service worker, pakai build produksi:

```bash
npm run build
npm run preview
```

## Deploy ke GitHub Pages

1. Buat repo di GitHub, lalu push proyek ini ke branch `main`.
2. Di repo: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Setiap push ke `main` akan menjalankan `.github/workflows/deploy.yml`.
   `VITE_BASE` otomatis diisi `/<nama-repo>/`, jadi aset dan service worker ketemu.
4. Buka `https://<username>.github.io/<nama-repo>/` di Chrome Android, lalu pilih **Install app**.

## Tes

```bash
npm test
```

Tes memakai Vitest + jsdom. Logika store dan hook audio diuji dengan database in-memory dan elemen audio tiruan (lihat `src/test/memoryDb.ts`), jadi `db.ts` dan perilaku browser sungguhan belum tercakup.

## Update aplikasi (PWA)

Service worker memakai mode `prompt`: versi baru diunduh di latar belakang, lalu muncul banner **Perbarui sekarang**. Aplikasi baru dimuat ulang hanya setelah kamu menekan tombol itu, jadi musik tidak terputus tiba-tiba.

## Database (IndexedDB `musik-ku`, versi 2)

| Store | Isi |
|---|---|
| `tracks` | Lagu: metadata, Blob audio, artwork (struktur V1, tidak berubah) |
| `favorites` | `{ trackId, addedAt }`, hanya rujukan ke `tracks` |
| `playlists` | `{ id, name, description, trackIds[], ... }`, urutan lagu = urutan `trackIds` |
| `queue` | Satu record `main`: `{ trackIds[], index }`, independen dari urutan Library |
| `settings` | Pasangan `key`/`value`: `theme`, `accentColor`, `playback` |

Migrasi (`migrate()` di `src/lib/db.ts`) hanya **menambah** store/index dan idempoten. Nama database `musik-ku` tidak boleh diganti, karena nama itu memegang library pengguna. Upgrade berjalan dalam satu transaksi: jika gagal, database tetap di versi lama dengan datanya utuh.

Data layer: `favorites.ts`, `playlists.ts`, `queue.ts` (+ `queueModel.ts` untuk logika murni), `settings.ts`. `persistence.ts` menyambungkan shuffle/repeat dan pembersihan antrean ke state yang sudah ada.

## Struktur

```
src/
  lib/
    db.ts           IndexedDB: simpan lagu (file + metadata + cover)
    importFiles.ts  baca tag ID3/cover lewat music-metadata, lalu simpan
    store.ts        state player (Zustand): antrean, shuffle, repeat
    useAudio.ts     hubungkan state ke <audio> + Media Session (lock screen)
  components/       Library, NowPlaying, AddSongs, Cover
  styles.css
```

## Catatan v1

- Web tidak bisa scan otomatis folder Music. User memilih file lewat tombol **Tambah lagu**.
- File disalin ke IndexedDB, jadi memakan storage sebesar file aslinya. Hapus lagu dari library untuk melepaskannya.
- Pemutaran di background bergantung pada browser. Di Android Chrome umumnya jalan, di iOS lebih terbatas.

## Ide untuk v2

- Playlist dan pencarian
- Equalizer / gapless (Web Audio API)
- Bungkus dengan Capacitor untuk akses file native dan rilis Play Store
