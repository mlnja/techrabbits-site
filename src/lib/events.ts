import type { ImageMetadata } from 'astro';
import { getCollection } from 'astro:content';

// Все фотки из src/content/events/<slug>/photos/
const all = import.meta.glob<{ default: ImageMetadata }>(
  '/src/content/events/*/photos/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG}',
  { eager: true },
);

export function photosFor(slug: string): ImageMetadata[] {
  return Object.entries(all)
    .filter(([p]) => p.split('/')[4] === slug)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, m]) => m.default);
}

// Все события из репы, включая заведённые заранее будущие (их страницы и докладчики видны сразу)
export async function allEvents() {
  const list = await getCollection('events');
  return list.sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

// Архив «Уже было»: только прошедшие. Сайт пересобирается каждую ночь (см. .github/workflows/deploy.yml)
export async function eventsSorted() {
  const now = Date.now();
  return (await allEvents()).filter((e) => e.data.date.getTime() <= now);
}

const fmts = new Map<string, Intl.DateTimeFormat>();
export const fmtDate = (d: Date, lang: 'en' | 'ru' = 'en') => {
  const loc = lang === 'ru' ? 'ru-RU' : 'en-GB';
  if (!fmts.has(loc)) fmts.set(loc, new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' }));
  return fmts.get(loc)!.format(d).replace(' г.', '');
};

export type Person = {
  id: string;
  name: string;
  role?: string;
  company?: string;
  photo?: ImageMetadata;
  org: boolean;
  speaker?: boolean;
  telegram?: string;
  linkedin?: string;
};

export async function peopleById(): Promise<Map<string, Person>> {
  const list = await getCollection('people');
  return new Map(list.map((p) => [p.id, { id: p.id, ...p.data }]));
}

export const talkSpeakerIds = (t: { speaker?: string; speakers?: string[] }) => t.speakers ?? (t.speaker ? [t.speaker] : []);

// Все докладчики со всех событий (по их докладам), свежие сверху
export async function allSpeakers() {
  const [events, people] = await Promise.all([allEvents(), peopleById()]);
  const map = new Map<string, { person: Person; talks: { title: string; eventId: string; eventTitle: string; date: Date }[] }>();
  for (const e of events)
    for (const t of e.data.talks)
      for (const id of talkSpeakerIds(t)) {
        const person = people.get(id) ?? { id, name: id, org: false };
        if (!map.has(id)) map.set(id, { person, talks: [] });
        map.get(id)!.talks.push({ title: t.title, eventId: e.id, eventTitle: e.data.title, date: e.data.date });
      }
  for (const p of people.values()) if (p.speaker && !map.has(p.id)) map.set(p.id, { person: p, talks: [] });
  return [...map.values()];
}

export async function organizers() {
  return [...(await peopleById()).values()].filter((p) => p.org)
    .sort((a, b) => a.name.split(" ").at(-1)!.localeCompare(b.name.split(" ").at(-1)!));
}

// Все фотки всех событий, свежие события первыми
export async function allPhotos() {
  const events = await eventsSorted();
  return events.flatMap((e) => photosFor(e.id).map((p) => ({ src: p, eventId: e.id, eventTitle: e.data.title, date: e.data.date })));
}

// Пути страниц событий для getStaticPaths (src/pages/events/[slug].astro и src/pages/ru/events/[slug].astro)
export const eventPaths = async () => (await allEvents()).map((m) => ({ params: { slug: m.id }, props: { m } }));
