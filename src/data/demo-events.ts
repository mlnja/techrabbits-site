// Демо-события: показываются, пока в src/config.ts не указан appsScriptUrl.
export type DemoEvent = { id: string; type?: string; poster?: string; title: string; start: string; end: string; location?: string; description?: string; going?: number; capacity?: number };
const d = (days: number, h: number) => {
  const t = new Date();
  t.setDate(t.getDate() + days);
  t.setHours(h, 0, 0, 0);
  return t.toISOString();
};

const LIST: DemoEvent[] = [
  {
    id: 'demo-1',
    type: 'meetup',
    title: 'TechRabbits Meetup: Backend & Architecture',
    start: d(21, 18),
    end: d(21, 21),
    location: 'Tel Aviv, Rothschild 22',
    description: 'Three talks on architecture, pizza and networking.\nTalks in Russian.',
    going: 63,
    capacity: 120,
  },
  {
    id: 'demo-3',
    type: 'pub',
    title: 'Friday beers',
    start: d(10, 16),
    end: d(10, 20),
    location: 'Tel Aviv, a pub in Florentin',
    description: 'No talks. Just come.',
    going: 31,
  },
  {
    id: 'demo-2',
    type: 'collab',
    title: 'TechRabbits x Data: ML Night',
    start: d(49, 18),
    end: d(49, 21),
    location: 'Haifa, MATAM',
    description: 'Our first meetup up north. Talks on ML in production.',
    going: 18,
    capacity: 80,
  },
];

export const DEMO_EVENTS = LIST.sort((a, b) => a.start.localeCompare(b.start));
