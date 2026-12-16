// Все настройки сайта в одном месте.
export const SITE = {
  name: 'TechRabbits',
  title: 'TechRabbits: митапы русскоязычного хай-тека Израиля',
  description:
    'Митапы крупнейшего русскоязычного хай-тек сообщества Израиля: доклады, нетворкинг, пицца. Расписание, регистрация и фотки со всех встреч.',

  // Ссылка на Telegram-сообщество
  telegram: 'https://t.me/techrabbits',
  // Куда писать, если хочешь выступить или дать площадку
  contact: 'https://t.me/techrabbits',
  // Конструктор кролика
  builder: 'https://rabbits.techrabbits.cc',

  // URL веб-приложения Google Apps Script (см. apps-script/README.md).
  // Пока пусто, сайт показывает демо-митапы и RSVP работает понарошку.
  appsScriptUrl: '',

  // ID публичного Google Календаря с митапами (для кнопки «Подписаться»).
  // Выглядит как abc123@group.calendar.google.com
  calendarId: '',

  // Цифры для лендинга. Число митапов и докладов считается само по архиву.
  members: '12 000+',
};

// Поля формы регистрации. Порядок = порядок на сайте и колонок в таблице.
// type: text | email | tel | select | checkbox | textarea
// Имя и email нужны всегда: на email уходит приглашение из Google Календаря.
export type RsvpField = {
  key: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'select' | 'checkbox' | 'textarea';
  required?: boolean;
  placeholder?: string;
  options?: string[];
};

export const RSVP_FIELDS: RsvpField[] = [
  { key: 'name', label: 'Имя и фамилия', type: 'text', required: true, placeholder: 'Как к тебе обращаться' },
  { key: 'email', label: 'Email', type: 'email', required: true, placeholder: 'Сюда придёт приглашение в календарь' },
  { key: 'telegram', label: 'Telegram', type: 'text', placeholder: '@username' },
  { key: 'company', label: 'Компания', type: 'text' },
  {
    key: 'role',
    label: 'Чем занимаешься',
    type: 'select',
    options: ['Backend', 'Frontend', 'Fullstack', 'DevOps / SRE', 'Data / ML', 'QA', 'Product', 'Design', 'Менеджмент', 'HR / Рекрутинг', 'Ищу работу', 'Другое'],
  },
  { key: 'first', label: 'Иду на митап TechRabbits впервые', type: 'checkbox' },
  { key: 'comment', label: 'Вопрос спикерам или комментарий', type: 'textarea' },
];
