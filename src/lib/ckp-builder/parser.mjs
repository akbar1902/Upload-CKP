/**
 * Nama file bukti dukung → tanggal + kegiatan mentah.
 * Port dari CKP-App/src/parser.js (perilaku dan test sama).
 * JavaScript murni agar bisa diuji langsung dengan `node --test`.
 *
 * Pola utama (ekstensi diabaikan):
 *   "21 September_melakukan pelayanan PST"  -> tgl 21-21 September
 *   "20-27 September_Klasikal Latsar"       -> tgl 20-27 September
 *   "27 November-2 Desember_Rapat"          -> tgl 27 Nov - 2 Des (lintas bulan)
 * Varian: "1. Oktober_Apel", "1 Oktober 2026_Apel", "1 Okt 2026 - Apel",
 *   "01-10-2026_Apel", "2026-10-01", "27-11-2026 - 02-12-2026_Rapat",
 *   "Dokumentasi 5 Oktober_kegiatan", "IMG_20261021_103000_kegiatan",
 *   "WhatsApp Image 2026-10-21 at 10.30.00 - kegiatan".
 */

/** @typedef {{ index: number, nama: string }} Bulan */

/** @type {Record<string, Bulan>} */
export const BULAN = {
  januari: { index: 1, nama: 'Januari' },
  februari: { index: 2, nama: 'Februari' },
  maret: { index: 3, nama: 'Maret' },
  april: { index: 4, nama: 'April' },
  mei: { index: 5, nama: 'Mei' },
  juni: { index: 6, nama: 'Juni' },
  juli: { index: 7, nama: 'Juli' },
  agustus: { index: 8, nama: 'Agustus' },
  september: { index: 9, nama: 'September' },
  oktober: { index: 10, nama: 'Oktober' },
  november: { index: 11, nama: 'November' },
  desember: { index: 12, nama: 'Desember' },
};

/** @type {Record<string, string>} */
const ALIAS_BULAN = {
  jan: 'januari', january: 'januari',
  feb: 'februari', pebruari: 'februari', february: 'februari',
  mar: 'maret', march: 'maret',
  apr: 'april',
  may: 'mei',
  jun: 'juni', june: 'juni',
  jul: 'juli', july: 'juli',
  agu: 'agustus', agt: 'agustus', agust: 'agustus', aug: 'agustus', august: 'agustus',
  sep: 'september', sept: 'september', septem: 'september',
  okt: 'oktober', oct: 'oktober', october: 'oktober',
  nov: 'november', nop: 'november', nopember: 'november',
  des: 'desember', dec: 'desember', december: 'desember',
};

const MAKS_HARI = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** @param {string} s */
export function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** @param {unknown} token @returns {Bulan | null} */
export function cariBulan(token) {
  const t = String(token || '').toLowerCase().replace(/\./g, '').trim();
  if (!t) return null;
  const kunci = BULAN[t] ? t : ALIAS_BULAN[t];
  return kunci ? BULAN[kunci] : null;
}

/** @param {number} index */
function bulanDariIndex(index) {
  return Object.values(BULAN).find((b) => b.index === index) ?? null;
}

/** @param {unknown} namaFile */
function tanpaEkstensi(namaFile) {
  return String(namaFile || '')
    .replace(/\.[A-Za-z0-9]{1,5}$/, '')
    .replace(/[‒–—―]/g, '-')
    .replace(/ /g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[•·*]+\s*/, '');
}

/** Buang pemisah di awal sisa teks + keterangan jam kamera/WhatsApp. @param {unknown} sisa */
function bersihkanKegiatan(sisa) {
  return String(sisa || '')
    .replace(/^[\s_\-–—|.,:;()[\]]+/, '')
    .replace(/^(?:at|jam|pukul)\s+\d{1,2}[.:]\d{2}(?:[.:]\d{2})?\s*[-_ ]*/i, '')
    .replace(/^\d{6}\s*[-_ ]+/, '')
    .replace(/^[\s_\-–—|.,:;()[\]]+/, '')
    .replace(/_/g, ' ')
    .replace(/\s*\((?:copy\s*)?\d+\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s_|.,:;()[\]]+$/, '');
}

/**
 * @typedef {{
 *   ok: boolean,
 *   tglAwal?: number | null,
 *   tglAkhir?: number | null,
 *   bulan?: string,
 *   bulanIndex?: number,
 *   bulanAkhir?: string,
 *   bulanAkhirIndex?: number,
 *   tahun?: number | null,
 *   tahunAkhir?: number | null,
 *   kegiatanRaw: string,
 *   alasan: string,
 * }} HasilParse
 */

/**
 * @param {{
 *   tglAwal: number,
 *   tglAkhir: number | null,
 *   bulan: Bulan,
 *   bulanAkhir?: Bulan | null,
 *   tahun: number | null,
 *   tahunAkhir?: number | null,
 *   sisa: string,
 * }} p
 * @returns {HasilParse}
 */
function tanggalHasil({ tglAwal, tglAkhir, bulan, bulanAkhir = null, tahun, tahunAkhir = null, sisa }) {
  const bAkhir = bulanAkhir || bulan;
  const akhir = tglAkhir ?? tglAwal;
  const maksAwal = MAKS_HARI[bulan.index - 1];
  const maksAkhir = MAKS_HARI[bAkhir.index - 1];
  if (tglAwal < 1 || tglAwal > maksAwal || akhir < 1 || akhir > maksAkhir) {
    return { ok: false, alasan: 'Tanggal di luar rentang valid', kegiatanRaw: bersihkanKegiatan(sisa) };
  }
  const lintasTahun = bulan.index === 12 && bAkhir.index === 1;
  let thAwal = tahun ?? null;
  let thAkhir = tahunAkhir ?? null;
  if (thAwal !== null && thAkhir === null) {
    thAkhir = lintasTahun ? thAwal + 1 : thAwal;
  } else if (thAwal === null && thAkhir !== null) {
    thAwal = lintasTahun ? thAkhir - 1 : thAkhir;
  }
  const y1 = thAwal ?? 2000;
  const y2 = thAkhir ?? (lintasTahun ? y1 + 1 : y1);
  const awalUrut = y1 * 10000 + bulan.index * 100 + tglAwal;
  const akhirUrut = y2 * 10000 + bAkhir.index * 100 + akhir;
  if (akhirUrut < awalUrut) {
    return { ok: false, alasan: 'Tanggal selesai lebih awal dari tanggal mulai', kegiatanRaw: bersihkanKegiatan(sisa) };
  }
  const kegiatanRaw = bersihkanKegiatan(sisa);
  return {
    ok: !!kegiatanRaw,
    tglAwal,
    tglAkhir: akhir,
    bulan: bulan.nama,
    bulanIndex: bulan.index,
    bulanAkhir: bAkhir.nama,
    bulanAkhirIndex: bAkhir.index,
    tahun: thAwal,
    tahunAkhir: thAkhir,
    kegiatanRaw,
    alasan: kegiatanRaw ? '' : 'Kegiatan kosong setelah tanggal — tulis kegiatan manual',
  };
}

/** @param {string} teks @returns {HasilParse | null} */
function cariTanggal(teks) {
  // 1. Rentang dua tanggal dengan nama bulan (lintas bulan maupun bulan sama):
  //    "27 November-2 Desember_kegiatan", "27 Nov 2026 - 2 Des 2026_kegiatan", "1 Des - 3 Des_kegiatan".
  const polaRentangNamaBulan =
    /(?<!\d)(\d{1,2})(?!\d)\s*[._\-/]?\s*([A-Za-z]+)\.?(?:\s*[._\-/]?\s*((?:19|20)\d{2})(?!\d))?\s*(?:-|s\.?\s*d\.?|s\/d|sampai(?:\s+dengan)?|hingga)\s*(\d{1,2})(?!\d)\s*[._\-/]?\s*([A-Za-z]+)\.?(?:\s*[._\-/]?\s*((?:19|20)\d{2})(?!\d))?/gi;
  for (const m of teks.matchAll(polaRentangNamaBulan)) {
    const bAwal = cariBulan(m[2]);
    const bAkhir = cariBulan(m[5]);
    if (!bAwal || !bAkhir || m.index === undefined) continue;
    return tanggalHasil({
      tglAwal: parseInt(m[1], 10),
      tglAkhir: parseInt(m[4], 10),
      bulan: bAwal,
      bulanAkhir: bAkhir,
      tahun: m[3] ? parseInt(m[3], 10) : null,
      tahunAkhir: m[6] ? parseInt(m[6], 10) : null,
      sisa: teks.slice(m.index + m[0].length),
    });
  }

  // 2. Tanggal dengan nama bulan (boleh rentang dalam bulan yang sama), di mana saja.
  const polaNamaBulan =
    /(?<!\d)(\d{1,2})(?!\d)\s*(?:\.\s*)?(?:(?:-|s\.?\s*d\.?|s\/d|sampai(?:\s+dengan)?|hingga)\s*(\d{1,2})(?!\d))?\s*[._\-/]?\s*([A-Za-z]+)\.?(?:\s*[._\-/]?\s*((?:19|20)\d{2})(?!\d))?/gi;
  for (const m of teks.matchAll(polaNamaBulan)) {
    const bulan = cariBulan(m[3]);
    if (!bulan || m.index === undefined) continue;
    return tanggalHasil({
      tglAwal: parseInt(m[1], 10),
      tglAkhir: m[2] ? parseInt(m[2], 10) : null,
      bulan,
      tahun: m[4] ? parseInt(m[4], 10) : null,
      sisa: teks.slice(m.index + m[0].length),
    });
  }

  // 3a. Rentang tanggal angka lengkap: "27-11-2026 - 02-12-2026" / "2026-11-27 s.d. 2026-12-02".
  const rentangYmd = teks.match(
    /(?<!\d)(\d{4})[._/-](\d{1,2})[._/-](\d{1,2})(?!\d)\s*(?:-|s\.?\s*d\.?|s\/d|sampai(?:\s+dengan)?|hingga)\s*(\d{4})[._/-](\d{1,2})[._/-](\d{1,2})(?!\d)/i,
  );
  if (rentangYmd && rentangYmd.index !== undefined) {
    const bAwal = bulanDariIndex(+rentangYmd[2]);
    const bAkhir = bulanDariIndex(+rentangYmd[5]);
    if (bAwal && bAkhir) {
      return tanggalHasil({
        tglAwal: +rentangYmd[3],
        tglAkhir: +rentangYmd[6],
        bulan: bAwal,
        bulanAkhir: bAkhir,
        tahun: +rentangYmd[1],
        tahunAkhir: +rentangYmd[4],
        sisa: teks.slice(rentangYmd.index + rentangYmd[0].length),
      });
    }
  }
  const rentangDmy = teks.match(
    /(?<!\d)(\d{1,2})[._/-](\d{1,2})[._/-](\d{4})(?!\d)\s*(?:-|s\.?\s*d\.?|s\/d|sampai(?:\s+dengan)?|hingga)\s*(\d{1,2})[._/-](\d{1,2})[._/-](\d{4})(?!\d)/i,
  );
  if (rentangDmy && rentangDmy.index !== undefined) {
    const bAwal = bulanDariIndex(+rentangDmy[2]);
    const bAkhir = bulanDariIndex(+rentangDmy[5]);
    if (bAwal && bAkhir) {
      return tanggalHasil({
        tglAwal: +rentangDmy[1],
        tglAkhir: +rentangDmy[4],
        bulan: bAwal,
        bulanAkhir: bAkhir,
        tahun: +rentangDmy[3],
        tahunAkhir: +rentangDmy[6],
        sisa: teks.slice(rentangDmy.index + rentangDmy[0].length),
      });
    }
  }

  // 3b. Tanggal angka tunggal: 2026-10-21 / 21-10-2026 / 21.10.2026 / 21/10/2026.
  const angka = teks.match(/(?<!\d)(\d{4})[._/-](\d{1,2})[._/-](\d{1,2})(?!\d)/)
    || teks.match(/(?<!\d)(\d{1,2})[._/-](\d{1,2})[._/-](\d{4})(?!\d)/);
  if (angka && angka.index !== undefined) {
    let th; let bl; let tg;
    if (angka[1].length === 4) { th = +angka[1]; bl = +angka[2]; tg = +angka[3]; }
    else { tg = +angka[1]; bl = +angka[2]; th = +angka[3]; }
    const bulan = bulanDariIndex(bl);
    if (bulan) {
      return tanggalHasil({ tglAwal: tg, tglAkhir: null, bulan, tahun: th, sisa: teks.slice(angka.index + angka[0].length) });
    }
  }

  // 4a. Rentang tanggal angka tanpa tahun: "27.11-02.12_kegiatan" / "27-11 s.d. 02-12_kegiatan".
  const rentangPendek = teks.match(
    /(?<!\d)(\d{1,2})[./-](\d{1,2})(?!\d)\s*(?:-|s\.?\s*d\.?|s\/d|sampai(?:\s+dengan)?|hingga)\s*(\d{1,2})[./-](\d{1,2})(?![./-]?\d)(?!\d)/i,
  );
  if (rentangPendek && rentangPendek.index !== undefined) {
    const bAwal = bulanDariIndex(+rentangPendek[2]);
    const bAkhir = bulanDariIndex(+rentangPendek[4]);
    if (bAwal && bAkhir) {
      return tanggalHasil({
        tglAwal: +rentangPendek[1],
        tglAkhir: +rentangPendek[3],
        bulan: bAwal,
        bulanAkhir: bAkhir,
        tahun: null,
        tahunAkhir: null,
        sisa: teks.slice(rentangPendek.index + rentangPendek[0].length),
      });
    }
  }

  // 4b. Tanggal angka tanpa tahun: "01-10_kegiatan" / "1.10 - kegiatan".
  const pendek = teks.match(/(?<!\d)(\d{1,2})[./-](\d{1,2})(?![./-]?\d)(?!\d)/);
  if (pendek && pendek.index !== undefined) {
    const tg = +pendek[1];
    const bulan = bulanDariIndex(+pendek[2]);
    if (bulan && tg >= 1 && tg <= MAKS_HARI[bulan.index - 1]) {
      return tanggalHasil({ tglAwal: tg, tglAkhir: null, bulan, tahun: null, sisa: teks.slice(pendek.index + pendek[0].length) });
    }
  }

  // 5. Nama kamera/WhatsApp: "IMG_20261021_103000_kegiatan".
  const kamera = teks.match(/(?<!\d)(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?!\d)/);
  if (kamera && kamera.index !== undefined) {
    const bulan = bulanDariIndex(+kamera[2]);
    if (bulan) {
      return tanggalHasil({ tglAwal: +kamera[3], tglAkhir: null, bulan, tahun: +kamera[1], sisa: teks.slice(kamera.index + kamera[0].length) });
    }
  }

  return null;
}

/** @param {unknown} namaFile @returns {HasilParse} */
export function parseFileName(namaFile) {
  const teks = tanpaEkstensi(namaFile);
  if (!teks) return { ok: false, alasan: 'Nama file kosong', kegiatanRaw: '' };
  const hasil = cariTanggal(teks);
  if (hasil) return hasil;
  return {
    ok: false,
    alasan: 'Tanggal tidak terbaca dari nama file (contoh benar: "21 September_kegiatan")',
    kegiatanRaw: teks,
  };
}

/** @typedef {{ singkatan: string, ekspansi: string }} EntriKamus */

/**
 * Kembangkan singkatan kata utuh (case-insensitive) memakai kamus.
 * Aturan terpanjang dulu; dilewati bila ekspansinya sudah ada di teks.
 * @param {unknown} teks
 * @param {EntriKamus[] | null | undefined} kamus
 */
export function expandKegiatan(teks, kamus) {
  let hasil = String(teks || '');
  const daftar = [...(kamus || [])]
    .filter((e) => e && e.singkatan && e.ekspansi)
    .sort((a, b) => b.singkatan.length - a.singkatan.length);

  for (const { singkatan, ekspansi } of daftar) {
    if (hasil.toLowerCase().includes(ekspansi.toLowerCase())) continue;
    // "pelayanan PST" -> langsung ekspansi (hindari "pelayanan Pelayanan ...").
    const kataPertama = ekspansi.split(/\s+/)[0].replace(/[^a-zA-Z]/g, '');
    if (kataPertama) {
      const reDobel = new RegExp(`\\b${escapeRegExp(kataPertama)}\\s+${escapeRegExp(singkatan)}\\b`, 'gi');
      hasil = hasil.replace(reDobel, ekspansi);
      if (hasil.toLowerCase().includes(ekspansi.toLowerCase())) continue;
    }
    hasil = hasil.replace(new RegExp(`\\b${escapeRegExp(singkatan)}\\b`, 'gi'), ekspansi);
  }
  return hasil.replace(/\s+/g, ' ').trim();
}
