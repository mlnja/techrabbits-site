import type { ImageMetadata } from 'astro';
import { getCollection } from 'astro:content';

// Все фотки из src/content/meetups/<slug>/photos/
const all = import.meta.glob<{ default: ImageMetadata }>(
  '/src/content/meetups/*/photos/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG}',
  { eager: true },
);

export function photosFor(slug: string): ImageMetadata[] {
  return Object.entries(all)
    .filter(([p]) => p.split('/')[4] === slug)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, m]) => m.default);
}

export async function meetupsSorted() {
  const list = await getCollection('meetups');
  return list.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

const fmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' });
export const fmtDate = (d: Date) => fmt.format(d).replace(' г.', '');
