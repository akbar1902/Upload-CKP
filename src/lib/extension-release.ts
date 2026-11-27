/**
 * Rilis terbaru SIKAP Extension (dulu CKP Companion) yang dibagikan dari
 * /download/CKP-Companion.zip.
 *
 * Setiap merilis versi baru extension:
 *   1. naikkan `version` di manifest.json extension,
 *   2. samakan EXTENSION_VERSION di sini dan perbarui EXTENSION_NOTES,
 *   3. ganti public/download/CKP-Companion.zip (folder `ckp-companion/` di dalamnya),
 *   4. deploy. Extension yang lebih lama akan menampilkan kartu "Versi baru tersedia".
 */
export const EXTENSION_VERSION = '0.6.2';

/** Path ZIP tetap sama sejak 0.5.0 agar tautan lama tidak putus. */
export const EXTENSION_ZIP_PATH = '/download/CKP-Companion.zip';

/** Ringkasan singkat untuk kartu pembaruan di panel extension (maks. 1–2 kalimat). */
export const EXTENSION_NOTES =
  'Tampilan baru, kegiatan bertanggal rentang kini langsung tersimpan, dan pembaruan bisa dicek dari panel.';
