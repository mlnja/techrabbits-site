# techrabbits.cc

> Как всё развёрнуто и где что лежит: раздел [«Как задеплоено»](#как-задеплоено) в конце.

Сайт событий TechRabbits: лендинг, расписание с регистрацией через Google Календарь, архив митапов, коллабов, посиделок, концертов и пикников, докладчики, команда и фотки.

Статический сайт на [Astro](https://astro.build), хостится бесплатно на GitHub Pages, без бэкенда и базы данных.

## Как добавить прошедшее событие

Митапы, коллабы, посиделки в пивной, концерты и пикники живут в одном фиде.

1. Создай папку `src/content/events/<год-месяц-название>/`, например `2027-01-backend-night`.
2. Положи туда `index.md` (скопируй любой существующий и поправь) и папку `photos/` с фотками.
3. Закоммить. Через пару минут событие на сайте, а его фотки в общей галерее `/photos/`.

Фотки можно кидать как есть, прямо с телефона: при сборке сайт сам их сожмёт и сделает превьюшки. Порядок по имени файла. Обложка задаётся полем `cover` (если не задана, берётся первое фото).

Поля `index.md`:

```yaml
type: meetup                          # meetup | collab | pub | concert | picnic
title: "DevOps Night"
date: 2026-11-19
city: "Тель-Авив"
venue: "Офис партнёра, Rothschild 22" # необязательно
attendees: 140                        # необязательно
cover: ./photos/01.jpg                # необязательно
summary: "Одна строка для карточки"   # необязательно
album: https://photos.app.goo.gl/...  # ссылка на полный альбом, необязательно
talks:                                # необязательно (для концерта тут группы)
  - title: "Название доклада"
    speaker: anna                     # id из people.yaml (или просто имя)
    slides: https://...               # необязательно
    video: https://youtu.be/...       # необязательно
  - title: "Лайтнинг-токи"
    speakers: [katya, igor]           # если докладчиков несколько
```

Ниже `---` пишется текст про событие в Markdown.

## Докладчики и организаторы

Все люди в [`src/content/people/people.yaml`](src/content/people/people.yaml), фотки рядом в `photos/`. Докладчики собираются на странице `/speakers/` сами, по докладам из событий. Организаторы: у кого `org: true`, они на главной в блоке «Организаторы».

Типы событий (названия, цвета бейджей) настраиваются в `src/config.ts` → `EVENT_TYPES`.

## Ближайшие события и регистрация

Будущие события берутся из Google Календаря, регистрации пишутся в Google Таблицу и добавляют человека гостем в событие. Настройка один раз: [apps-script/README.md](apps-script/README.md).

Пока в `src/config.ts` не указан `appsScriptUrl`, сайт показывает демо-события.

## Настройки

Всё в [`src/config.ts`](src/config.ts): ссылки на Telegram и конструктор, URL скрипта, ID календаря, поля формы регистрации.

## Локально

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # готовый сайт в dist/
```

## Деплой на GitHub Pages

1. Settings → Pages → Source: **GitHub Actions**. Дальше каждый пуш в `main` публикует сайт.
2. Settings → Pages → Custom domain: `techrabbits.cc`, включить Enforce HTTPS. (Файл `public/CNAME` уже есть.)
3. DNS для `techrabbits.cc` у регистратора:

| Тип | Имя | Значение |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | `<владелец>.github.io` |
| CNAME | rabbits | `<владелец>.github.io` (конструктор, из своей репы) |

`<владелец>` это владелец репы на GitHub, например `mlnja`.

## Как задеплоено

Состояние на 16 декабря 2026. Секретов тут нет: ID ниже сами по себе доступа не дают, а URL скрипта и так виден в коде сайта.

### Схема

```
techrabbits.cc (GitHub Pages, статика из этой репы)
   │  GET  ?action=events      → ближайшие события
   │  POST {action:'rsvp',...} → регистрация
   ▼
Google Apps Script «TechRabbits RSVP API» (веб-приложение, работает от имени владельца)
   ├── читает календарь «TechRabbits» (Advanced Calendar API v3)
   ├── добавляет гостя в событие (приглашение уходит от Google)
   └── пишет строку в таблицу «TechRabbits RSVP» (вкладка на каждое событие)

rabbits.techrabbits.cc → конструктор кроликов, отдельная репа mlnja/techrabbits-rabbit-builder
```

### Google (личный аккаунт Дмитрия)

| Что | Название | ID / адрес |
|---|---|---|
| Календарь | TechRabbits | `bc3b6c3e839f010100bad2418e91f778c757682faf907ef33c29845e18d75b2f@group.calendar.google.com` |
| Таблица регистраций | TechRabbits RSVP | `1Pv7KpxoyQQYkDn5bX_crdE_cJKpSGoC9d8vPqChptLI` (приватная) |
| Apps Script проект | TechRabbits RSVP API | `1fyY7XqTo3hQ9z3W8h8l601aKK0IIzotlk-uNqojRN_k_fEEWHdD10US-` (отдельный проект, не привязан к таблице) |
| Веб-приложение | развертывание «v1», сейчас версия 2 | `https://script.google.com/macros/s/AKfycbwxBcuhFHqhiR_hbfXi1hKMHeKIS9qg7XrqTser1y5aR89M1wewRWFpJxjUUq5jwQ88/exec` |

- Календарь публичный, «Показывать подробности мероприятий»: сайт и подписка видят события, но не гостей (в публичном ICS нет списка участников).
- Другие админы: в настройках календаря «Предоставить доступ» → человек → «Внесение изменений в мероприятия». Доступ к таблице выдаётся отдельно через «Поделиться».
- Скрипт: [`script.google.com/home/projects/1fyY7Xq…/edit`](https://script.google.com/home/projects/1fyY7XqTo3hQ9z3W8h8l601aKK0IIzotlk-uNqojRN_k_fEEWHdD10US-/edit). Код в нём = [`apps-script/Code.gs`](apps-script/Code.gs) этой репы, но с заполненными `CALENDAR_ID` и `SHEET_ID` (в репе плейсхолдеры). В Services подключён Calendar API v3, манифест = [`apps-script/appsscript.json`](apps-script/appsscript.json).
- Развертывание: «Веб-приложение», запуск от имени «Я» (владелец), доступ «Все». Доступы к календарю и таблице выданы владельцем один раз через OAuth.
- Обновить скрипт: вставить новый `Code.gs` в редактор (не затирая `CALENDAR_ID` и `SHEET_ID`), сохранить, затем «Начать развертывание» → «Управление развертываниями» → карандаш → Версия «Новая версия» → «Начать развертывание». URL не меняется. Без нового развертывания сайт продолжит работать на старом коде.
- Сайт берёт URL скрипта и ID календаря из [`src/config.ts`](src/config.ts) (`appsScriptUrl`, `calendarId`). Если сделать новое развертывание вместо новой версии, URL сменится и его надо поправить там.

### Сайт

- Хостинг: GitHub Pages, сборка и публикация через [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) на каждый пуш в `main`. Домен в [`public/CNAME`](public/CNAME). Настройка Pages и DNS: раздел «Деплой на GitHub Pages» выше.
- Без бэкенда и базы. Прошедшие события, люди и фотки лежат в репе, будущие события и регистрации в Google.

### Конструктор кроликов

- Репа `mlnja/techrabbits-rabbit-builder`, сайт в `public/`. Сейчас на Netlify.
- Переезд на GitHub Pages подготовлен в ветке `pages-custom-domain` (там `public/CNAME` = `rabbits.techrabbits.cc`, `netlify.toml` удалён). Мержить только после того, как в той репе включены Pages (Source: GitHub Actions) и DNS `rabbits` смотрит на `<владелец>.github.io`, иначе Netlify сломается раньше времени.

### Что сделано руками и не видно в коде

- Тестовое событие «Тест RSVP (удалить)» на 30.12.2026 и его вкладка в таблице: удалить.
- Стандартная вкладка «Sheet1» в таблице не используется, можно удалить.
