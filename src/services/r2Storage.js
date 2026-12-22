/**
 * Cloudflare R2 Storage Helper (10 GB Free Tier)
 *
 * Uses a Cloudflare Worker / Presigned Upload Endpoint configured via .env:
 *   VITE_R2_UPLOAD_ENDPOINT=https://your-r2-worker.your-subdomain.workers.dev/upload
 *   VITE_R2_PUBLIC_URL=https://files.yourdomain.com
 *
 * Stores ONLY the returned public URL in Supabase tables (keeps Supabase DB tiny & fast).
 * When R2 env vars are not configured yet (local demo mode), falls back safely to a
 * compressed local data URL so uploads and previews work immediately without errors.
 */

const R2_UPLOAD_ENDPOINT = import.meta.env.VITE_R2_UPLOAD_ENDPOINT || '';
const R2_PUBLIC_URL = import.meta.env.VITE_R2_PUBLIC_URL || '';

export const isR2Configured = Boolean(
  R2_UPLOAD_ENDPOINT && R2_UPLOAD_ENDPOINT.startsWith('https://')
);

const readFileAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

/**
 * Upload an image or PDF receipt/document to Cloudflare R2 (or local fallback).
 * @param {File} file
 * @param {string} folder e.g. 'vehicles/rc', 'vehicles/insurance', 'lr-receipts'
 * @returns {Promise<{ url: string, key: string, provider: 'r2' | 'local', name: string, size: number }>}
 */
export async function uploadDocumentToR2(file, folder = 'documents') {
  if (!file) throw new Error('No file selected.');

  const safeName = `${Date.now()}-${String(file.name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const key = `${folder}/${safeName}`;

  if (isR2Configured) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('key', key);
    formData.append('folder', folder);

    const res = await fetch(R2_UPLOAD_ENDPOINT, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Cloudflare R2 upload failed: ${errText || res.status}`);
    }

    const data = await res.json().catch(() => ({}));
    const finalUrl =
      data.url ||
      (R2_PUBLIC_URL ? `${R2_PUBLIC_URL.replace(/\/$/, '')}/${key}` : '');

    if (!finalUrl) {
      throw new Error('R2 upload succeeded but no public URL was returned.');
    }

    return {
      url: finalUrl,
      key: data.key || key,
      provider: 'r2',
      name: file.name,
      size: file.size,
    };
  }

  // Local fallback until Cloudflare R2 Worker URL is added to .env
  if (file.size > 2 * 1024 * 1024) {
    throw new Error(
      'In local demo mode (before connecting Cloudflare R2), please keep files under 2 MB.'
    );
  }
  const dataUrl = await readFileAsDataUrl(file);
  return {
    url: dataUrl,
    key,
    provider: 'local',
    name: file.name,
    size: file.size,
  };
}
