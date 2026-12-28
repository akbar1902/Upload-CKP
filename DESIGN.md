# SIKAP — Tactile Studio Design Specification

**Tanggal:** 27 Desember 2026  
**Keluarga Portofolio:** Selaras dengan **Otomasi BRS**, **Otomasi Podes**, dan **Otomasi KCDA** (BPS Kabupaten Belitung)  
**Mode & Register:** **Operate · Register R1 Utility** (ruang kerja harian yang cepat, tenang, taktil, minim teks, dan konsisten untuk 4 peran: Pegawai, Ketua Tim, Pimpinan, Admin).

---

## 1. Arah Desain & Voice Card

- **Produk:** Sistem Informasi Rekap Capaian Kinerja Pegawai (CKP) BPS Kabupaten Belitung.
- **Karakter (3 kata sifat + batas):**
  - **Tenang**, *bukan kosong*
  - **Ringkas**, *bukan dingin*
  - **Taktil**, *bukan penuh efek*
- **Bukan kita:** Bukan portal birokrasi penuh banner warna-warni, bukan dashboard SaaS penuh kartu bersarang, bukan tema gelap biru-tinta yang terpisah dari keluarga aplikasi BPS lainnya.
- **Kaidah teks:** Sentence case di seluruh antarmuka (nol label `ALL-CAPS` berjarak lebar, nol eyebrow dekoratif, nol `!`), tombol kata kerja + objek, elipsis tipografis `…` (`U+2026`), pesan galat menyebut apa yang terjadi + aksi perbaikan.
- **Ruang lingkup:** Seluruh ruang kerja dalam aplikasi (31 halaman, kerangka, komponen inti, modal, tabel, formulir) beserta halaman `/login` bergaya *Tactile Studio Editorial Split-Canvas*. **0 perubahan fungsi, API, maupun alur data.**

---

## 2. Sistem Token 3 Lapisan (WCAG 2.2 AA & APCA)

Netral hangat (`#EFEFED` terang / `#121210` gelap) membawa >90% antarmuka — identik dengan BRS, Podes, dan KCDA. Aksen **hijau pinus SIKAP** mengisi <10% layar (CTA utama, cincin fokus, indikator progres aktif).

| Peran Semantik | Mode Terang | Mode Gelap | Kontras & Pemakaian |
|---|---|---|---|
| `--kanvas` | `#EFEFED` | `#121210` | Latar luar aplikasi |
| `--sidebar` | `#F8F8F6` | `#181816` | Sidebar kiri mengambang (`+0.03 L` di gelap) |
| `--permukaan` | `#FFFFFF` | `#20201D` | Panel utama, tabel, kartu, pil aktif mengambang |
| `--permukaan-halus` | `#F4F4F0` | `#272723` | Header tabel, area sekunder datar, sel baca-saja |
| `--kontrol` | `#E9E9E4` | `#2E2E2A` | Wadah segmen cekung & tombol utilitas hover |
| `--tinta` | `#181816` | `#F2F1EC` | Teks utama & ikon solid aktif (`17.7:1` / `14.4:1`) |
| `--sekunder` | `#52504B` | `#AEACA4` | Teks pendukung & label (`8.1:1` / `7.2:1`) |
| `--redup` | `#696760` | `#96948C` | Meta & keterangan (`5.7:1` / `5.4:1`, lolos AA) |
| `--garis` | `rgba(24,24,22,0.08)` | `rgba(242,241,236,0.09)` | Hairline pemisah halus |
| `--garis-kuat` | `rgba(24,24,22,0.18)` | `rgba(242,241,236,0.20)` | Batas kontrol & tombol sekunder |
| `--garis-input` | `rgba(24,24,22,0.28)` | `rgba(242,241,236,0.28)` | Batas input/select (`>=3.2:1` WCAG 1.4.11) |
| `--aksen` | `#126B54` | `#46B38E` | Isi CTA utama (`6.1:1` dg putih / `7.1:1` dg tinta gelap) |
| `--aksen-cerah` | `#198267` | `#46B38E` | Cincin fokus, indikator progres, bar aktif |
| `--aksen-hover` | `#0E5845` | `#5AC4A0` | Hover tombol utama |
| `--aksen-tekan` | `#0A4636` | `#389E7C` | Press `:active` tombol utama |
| `--tinta-di-aksen` | `#FFFFFF` | `#101613` | Teks & ikon di atas isi `--aksen` |
| `--aksen-tinta` | `#0E5E49` | `#66CCA8` | Teks/tautan hijau di atas latar netral maupun tint lembut |
| `--aksen-lembut` | `rgba(18,107,84,0.10)` | `rgba(70,179,142,0.14)` | Latar sorotan & lencana primer |
| `--ok` / `--peringatan` / `--bahaya` | `#1B7D48` / `#9A5F0C` / `#BF3526` | `#4AC282` / `#E3A74A` / `#E86A5D` | Status semantik (selalu berpasangan dengan ikon & teks) |

- **Kedalaman 2 lapis (nol kartu bersarang):** Mode terang memakai hairline + bayangan tipis khusus lapisan mengambang (sidebar, pil aktif, modal); mode gelap mematikan bayangan jatuh dan mengandalkan tangga kecerahan `+0.03 L` + sorotan atas `inset 0 1px 0 rgba(255,255,255,0.07)`.
- **Radius konsentris:** Sidebar `20px` (pad `8px`) → pil aktif `12px`; wadah segmen `14px` (pad `4px`) → pil segmen `10px`; panel kerja `16px` → tombol & input `10px`, chip `8px`, badge status `999px`.

---

## 3. Tipografi, Ikon Solid & Gerak

- **Tipografi:** **DM Sans** (variable `300–700`, `font-optical-sizing: auto`, `font-synthesis: none`) untuk seluruh antarmuka + `tabular-nums` pada semua angka, skor, dan tabel. **IBM Plex Mono** terbatas pada pintasan (`Ctrl K`), kode, dan NIP. Maksimal 3 bobot (`400`, `500`, `600`); mode gelap memakai kompensasi optik `--bobot-isi: 370`. Dilarang mengubah `font-weight` saat hover/aktif.
- **Ikon:** Modul `src/components/ui/sikap-icon.tsx` berisi set ikon SVG solid monokrom kustom bergaya *lunicons* (`24×24`, `fill="currentColor"`, potongan ruang negatif `>=1.8px`), tanpa warna-warni (*icon rainbow*) dan tanpa emoji UI.
- **Kerangka:** Floating Left Sidebar (`256px` / `72px` ciut, sudut `20px`) dengan merek SIKAP + tombol `Cari` (`Ctrl+K`) + `Notifikasi` di kepala, menu terkelompok (`<=4` item/grup), dan kaki sidebar berisi profil ringkas + pengalih tema (`Sistem / Terang / Gelap`) + Ganti Password + Keluar. Header ruang kerja 1 baris ringan (judul/breadcrumb + aksi kontekstual).
- **Gerak (Emil Kowalski):** `Ctrl+K` dan seluruh aksi keyboard = `0ms`; hover & pil = `140–160ms`; press = `120ms scale(0.97)`; modal = `220ms` masuk / `150ms` keluar (`scale(0.96)`). Nol `transition: all`, nol kartu melompat saat hover, patuh `prefers-reduced-motion`.
