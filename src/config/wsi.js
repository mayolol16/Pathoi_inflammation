// Base URL for hosted WSI tile pyramids (Cloudflare R2 public bucket / custom domain).
// Set VITE_WSI_BASE in .env.local, e.g. https://wsi.example.com or https://pub-xxxx.r2.dev
// Falls back to local tiles generated into public/wsi-test/ for development.
const envBase = import.meta.env.VITE_WSI_BASE;

export const WSI_BASE = envBase ? envBase.replace(/\/$/, '') : null;

export const WSI_TEST_SLIDES = [
  { id: 'appendicitis', label: 'Appendicitis' },
  { id: 'salad2', label: 'Salad Slide 2' },
];

export function wsiTileSourceUrl(id) {
  if (WSI_BASE) return `${WSI_BASE}/slides/${id}/${id}.dzi`;
  return `${import.meta.env.BASE_URL}wsi-test/${id}.dzi`;
}
