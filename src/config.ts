// Все настройки сайта в одном месте.
export const SITE = {
  name: 'TechRabbits',
  // Заголовок и описание сайта по языкам: в src/i18n.ts

  // Ссылка на Telegram-сообщество
  telegram: 'https://t.me/techrabbits',
  // Группа сообщества в LinkedIn
  linkedin: 'https://www.linkedin.com/groups/42845507/',
  // Куда писать, если хочешь выступить или дать площадку
  contact: 'https://t.me/techrabbits',
  // Конструктор кролика
  builder: 'https://rabbits.techrabbits.cc',

  // URL веб-приложения Google Apps Script (см. apps-script/README.md).
  // Пока пусто, сайт показывает демо-митапы и RSVP работает понарошку.
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbwxBcuhFHqhiR_hbfXi1hKMHeKIS9qg7XrqTser1y5aR89M1wewRWFpJxjUUq5jwQ88/exec',

  // ID публичного Google Календаря с митапами (для кнопки «Подписаться»).
  // Выглядит как abc123@group.calendar.google.com
  calendarId: 'bc3b6c3e839f010100bad2418e91f778c757682faf907ef33c29845e18d75b2f@group.calendar.google.com',

  // Цифры для лендинга. Число митапов и докладов считается само по архиву.
  members: '12 000+',
};

// Типы событий. key пишется в index.md (type: picnic) и в шапке описания события календаря (type: picnic).
// match — слова, по которым тип узнаётся в календаре. Первый тип используется по умолчанию.
export const EVENT_TYPES = [
  { key: 'meetup', label: { en: 'Meetup', ru: 'Митап' }, plural: { en: 'Meetups', ru: 'Митапы' }, match: ['митап', 'meetup'], color: 'hsl(318 78% 78%)', image: '/rabbits/speaker.jpg',
    text: { en: 'Talks from practitioners: architecture, DevOps, data, product and career. Then networking and pizza.', ru: 'Доклады от практиков: архитектура, DevOps, данные, продукт и карьера. Потом нетворкинг и пицца.' } },
  { key: 'collab', label: { en: 'Collab', ru: 'Коллаб' }, plural: { en: 'Collabs', ru: 'Коллабы' }, match: ['коллаб', 'collab'], color: 'hsl(200 70% 72%)', image: '/rabbits/collab.jpg',
    text: { en: 'Joint events with other communities and companies. New people, new topics.', ru: 'Совместные события с другими сообществами и компаниями. Новые люди, новые темы.' } },
  { key: 'pub', label: { en: 'Pub', ru: 'Пивная' }, plural: { en: 'Pub nights', ru: 'Посиделки' }, match: ['пив', 'паб', 'бар', 'pub', 'beer'], color: 'hsl(32 85% 65%)', image: '/rabbits/pub.jpg',
    text: { en: 'No slides, no agenda: beer, our people and talking about everything.', ru: 'Без слайдов и повестки: пиво, свои люди и разговоры обо всём.' } },
  { key: 'concert', label: { en: 'Concert', ru: 'Концерт' }, plural: { en: 'Concerts', ru: 'Концерты' }, match: ['концерт', 'concert', 'gig'], color: 'hsl(275 65% 78%)', image: '/rabbits/concert.jpg',
    text: { en: 'Bands with our people in them. Turns out they can do more than code.', ru: 'Играют группы, в которых играют наши. Оказалось, умеют не только в код.' } },
  { key: 'picnic', label: { en: 'Picnic', ru: 'Пикник' }, plural: { en: 'Picnics', ru: 'Пикники' }, match: ['пикник', 'picnic', 'мангал'], color: 'hsl(85 55% 62%)', image: '/rabbits/picnic.jpg',
    text: { en: 'Blankets, a grill, frisbee and kids. The best way to meet your colleagues’ families.', ru: 'Пледы, мангал, фрисби и дети. Лучший способ познакомиться с семьями коллег.' } },
] as const;

export type EventTypeKey = (typeof EVENT_TYPES)[number]['key'];
export const typeOf = (key?: string) => EVENT_TYPES.find((t) => t.key === key) ?? EVENT_TYPES[0];

// Поля формы регистрации. Порядок = порядок на сайте и колонок в таблице.
// type: text | email | tel | select | checkbox | textarea
// Имя и email нужны всегда: на email уходит приглашение из Google Календаря.
type T = { en: string; ru: string };
export type RsvpField = {
  key: string;
  label: T; // подпись на сайте, по языкам
  sheet: string; // название колонки в таблице регистраций (на английском)
  type: 'text' | 'email' | 'tel' | 'select' | 'checkbox' | 'textarea';
  required?: boolean;
  placeholder?: T;
  options?: { value: string; ru?: string }[]; // value (английский) уходит в таблицу, ru = подпись на русской версии
};

export const RSVP_FIELDS: RsvpField[] = [
  { key: 'name', label: { en: 'Full name', ru: 'Имя и фамилия' }, sheet: 'Full name', type: 'text', required: true, placeholder: { en: 'What should we call you', ru: 'Как к тебе обращаться' } },
  { key: 'email', label: { en: 'Email', ru: 'Email' }, sheet: 'Email', type: 'email', required: true, placeholder: { en: 'The calendar invite will come here', ru: 'Сюда придёт приглашение в календарь' } },
  { key: 'telegram', label: { en: 'Telegram', ru: 'Telegram' }, sheet: 'Telegram', type: 'text', placeholder: { en: '@username', ru: '@username' } },
  { key: 'company', label: { en: 'Company', ru: 'Компания' }, sheet: 'Company', type: 'text' },
  {
    key: 'role',
    label: { en: 'What do you do', ru: 'Чем занимаешься' },
    sheet: 'Role',
    type: 'select',
    options: [
      { value: 'Backend' }, { value: 'Frontend' }, { value: 'Fullstack' }, { value: 'DevOps / SRE' }, { value: 'Data / ML' }, { value: 'QA' },
      { value: 'Product' }, { value: 'Design' }, { value: 'Management', ru: 'Менеджмент' }, { value: 'HR / Recruiting', ru: 'HR / Рекрутинг' },
      { value: 'Looking for a job', ru: 'Ищу работу' }, { value: 'Other', ru: 'Другое' },
    ],
  },
  { key: 'first', label: { en: 'This is my first TechRabbits event', ru: 'Иду на событие TechRabbits впервые' }, sheet: 'First TechRabbits event', type: 'checkbox' },
  { key: 'comment', label: { en: 'Comment or question for the organizers', ru: 'Комментарий или вопрос организаторам' }, sheet: 'Comment', type: 'textarea' },
];
