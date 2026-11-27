import { EXTENSION_NOTES, EXTENSION_VERSION, EXTENSION_ZIP_PATH } from '@/lib/extension-release';

/**
 * Info rilis terbaru SIKAP Extension, dibaca panel extension untuk menampilkan
 * kartu "Versi baru tersedia". Publik (tanpa login, tanpa token): isinya hanya
 * nomor versi dan tautan unduh. Berada di /api/integrations/ supaya proxy tidak
 * mengalihkannya ke /login.
 */
export function GET(request: Request) {
  const downloadUrl = new URL(EXTENSION_ZIP_PATH, request.url).toString();
  return Response.json(
    { version: EXTENSION_VERSION, downloadUrl, notes: EXTENSION_NOTES },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
