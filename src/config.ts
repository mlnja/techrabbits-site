// Все настройки сайта в одном месте.
export const SITE = {
  name: 'TechRabbits',
  title: 'TechRabbits: митапы, коллабы и тусовки русскоязычного хай-тека Израиля',
  description:
    'События крупнейшего русскоязычного хай-тек сообщества Израиля: митапы, коллабы, посиделки в пивной, концерты и пикники. Расписание, регистрация и фотки.',

  // Ссылка на Telegram-сообщество
  telegram: 'https://t.me/techrabbits',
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

// Типы событий. key пишется в index.md (type: picnic) и в описании события календаря (строка «Type: picnic»).
// match — слова, по которым тип узнаётся в календаре. Первый тип используется по умолчанию.
export const EVENT_TYPES = [
  { key: 'meetup', label: 'Митап', plural: 'Митапы', match: ['митап', 'meetup'], color: 'hsl(318 78% 78%)', image: '/rabbits/speaker.jpg', text: 'Доклады от практиков: архитектура, DevOps, данные, продукт и карьера. Потом нетворкинг и пицца.' },
  { key: 'collab', label: 'Коллаб', plural: 'Коллабы', match: ['коллаб', 'collab'], color: 'hsl(200 70% 72%)', image: '/rabbits/collab.jpg', text: 'Совместные события с другими сообществами и компаниями. Новые люди, новые темы.' },
  { key: 'pub', label: 'Пивная', plural: 'Посиделки', match: ['пив', 'паб', 'бар', 'pub', 'beer'], color: 'hsl(32 85% 65%)', image: '/rabbits/pub.jpg', text: 'Без слайдов и повестки: пиво, свои люди и разговоры обо всём.' },
  { key: 'concert', label: 'Концерт', plural: 'Концерты', match: ['концерт', 'concert', 'gig'], color: 'hsl(275 65% 78%)', image: '/rabbits/concert.jpg', text: 'Играют группы, в которых играют наши. Оказалось, умеют не только в код.' },
  { key: 'picnic', label: 'Пикник', plural: 'Пикники', match: ['пикник', 'picnic', 'мангал'], color: 'hsl(85 55% 62%)', image: '/rabbits/picnic.jpg', text: 'Пледы, мангал, фрисби и дети. Лучший способ познакомиться с семьями коллег.' },
] as const;

export type EventTypeKey = (typeof EVENT_TYPES)[number]['key'];
export const typeOf = (key?: string) => EVENT_TYPES.find((t) => t.key === key) ?? EVENT_TYPES[0];

// Поля формы регистрации. Порядок = порядок на сайте и колонок в таблице.
// type: text | email | tel | select | checkbox | textarea
// Имя и email нужны всегда: на email уходит приглашение из Google Календаря.
export type RsvpField = {
  key: string;
  label: string;
  sheet: string; // название колонки в таблице регистраций (на английском)
  type: 'text' | 'email' | 'tel' | 'select' | 'checkbox' | 'textarea';
  required?: boolean;
  placeholder?: string;
  options?: string[];
};

export const RSVP_FIELDS: RsvpField[] = [
  { key: 'name', label: 'Имя и фамилия', sheet: 'Full name', type: 'text', required: true, placeholder: 'Как к тебе обращаться' },
  { key: 'email', label: 'Email', sheet: 'Email', type: 'email', required: true, placeholder: 'Сюда придёт приглашение в календарь' },
  { key: 'telegram', label: 'Telegram', sheet: 'Telegram', type: 'text', placeholder: '@username' },
  { key: 'company', label: 'Компания', sheet: 'Company', type: 'text' },
  {
    key: 'role',
    label: 'Чем занимаешься',
    sheet: 'Role',
    type: 'select',
    options: ['Backend', 'Frontend', 'Fullstack', 'DevOps / SRE', 'Data / ML', 'QA', 'Product', 'Design', 'Менеджмент', 'HR / Рекрутинг', 'Ищу работу', 'Другое'],
  },
  { key: 'first', label: 'Иду на событие TechRabbits впервые', sheet: 'First TechRabbits event', type: 'checkbox' },
  { key: 'comment', label: 'Комментарий или вопрос организаторам', sheet: 'Comment', type: 'textarea' },
];
