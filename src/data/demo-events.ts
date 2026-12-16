// Демо-события: показываются, пока в src/config.ts не указан appsScriptUrl.
const d = (days: number, h: number) => {
  const t = new Date();
  t.setDate(t.getDate() + days);
  t.setHours(h, 0, 0, 0);
  return t.toISOString();
};

export const DEMO_EVENTS = [
  {
    id: 'demo-1',
    title: 'TechRabbits Meetup: Backend & Architecture',
    start: d(21, 18),
    end: d(21, 21),
    location: 'Тель-Авив, Rothschild 22',
    description: 'Три доклада про архитектуру, пицца и нетворкинг.\nДоклады на русском.',
    going: 63,
    capacity: 120,
  },
  {
    id: 'demo-2',
    title: 'TechRabbits x Data: ML-вечер',
    start: d(49, 18),
    end: d(49, 21),
    location: 'Хайфа, MATAM',
    description: 'Первый митап на севере. Доклады про ML в продакшене.',
    going: 18,
    capacity: 80,
  },
];
