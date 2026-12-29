/**
 * TechRabbits: бэкенд событий на Google Apps Script.
 *
 * GET  ?action=events  -> ближайшие события из Google Календаря (JSON)
 * POST {action:'rsvp', eventId, fields:{...}} -> запись в таблицу + гость в событии календаря
 *
 * Скрипт работает от имени владельца (из таблицы через Расширения → Apps Script или отдельным проектом с SHEET_ID),
 * поэтому никакие ключи на сайт не попадают. Инструкция: apps-script/README.md
 */

// ===== Настройки =====
const CALENDAR_ID = 'PASTE_CALENDAR_ID@group.calendar.google.com';
const SHEET_ID = '';                // ID Google Таблицы (из её адреса). Пусто — если скрипт создан из самой таблицы
const DAYS_AHEAD = 180;             // насколько вперёд показывать события
const SEND_INVITES = true;          // слать гостю приглашение из календаря на email
// Настройки события: шапка в начале описания в календаре, как в YAML, отделяется строкой ---
//
//   type: collab              meetup | collab | pub | concert | picnic (без неё тип угадывается по названию)
//   capacity: 120             лимит регистраций
//   registration: waitlist    open (по умолчанию) | closed | waitlist
//   hidden: yes               не показывать событие на сайте
//   ---
//   Описание события (Markdown).
//
// Шапка необязательна. После начала события запись закрывается сама.
// waitlist: человек попадает в таблицу со Status = Waitlist, в гости календаря не добавляется.

// ===== HTTP =====
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'events';
  if (action === 'events') return json_({ events: listEvents_() });
  return json_({ ok: false, error: 'unknown action' });
}

function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'Некорректный запрос' }); }
  if (data.website) return json_({ ok: true, status: 'added' }); // бот заполнил скрытое поле
  if (data.action !== 'rsvp') return json_({ ok: false, error: 'unknown action' });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return json_({ ok: false, error: 'Сервер занят, попробуй ещё раз через минуту' });
  try {
    return json_(rsvp_(String(data.eventId || ''), data.fields || {}, data.labels || {}));
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Не получилось зарегистрировать. Попробуй ещё раз или напиши нам в Telegram.' });
  } finally {
    lock.releaseLock();
  }
}

// ===== События =====
function listEvents_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('events');
  if (hit) return JSON.parse(hit);

  const now = new Date();
  const res = Calendar.Events.list(CALENDAR_ID, {
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + DAYS_AHEAD * 864e5).toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: 20,
  });

  const events = (res.items || [])
    .map((ev) => ({ ev, d: parseDescription_(ev.description) }))
    .filter(({ ev, d }) => ev.status !== 'cancelled' && ev.visibility !== 'private' && !d.hidden)
    .map(({ ev, d }) => {
      const img = images_(ev);
      return {
        id: ev.id,
        type: d.type,
        title: ev.summary || 'TechRabbits',
        start: ev.start.dateTime || ev.start.date,
        end: ev.end.dateTime || ev.end.date,
        location: ev.location || '',
        description: d.text,
        cover: img.cover,   // обложка (banner.*)
        poster: img.poster, // полная афиша (poster.*)
        capacity: d.capacity,
        going: countGoing_(ev),
        rsvp: rsvpMode_(ev, d), // open | closed | waitlist | started
      };
    });

  cache.put('events', JSON.stringify(events), 60);
  return events;
}

function rsvpMode_(ev, d) {
  if (new Date(ev.start.dateTime || ev.start.date) <= new Date()) return 'started';
  if (d.closed) return 'closed';
  if (d.waitlist) return 'waitlist';
  return 'open';
}

function parseDescription_(html) {
  // форматирование из редактора Google Календаря превращаем в Markdown, который понимает сайт
  let text = String(html || '')
    .replace(/<a\s[^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, (m, href, t) => {
      const u = (href.match(/[?&]q=([^&]+)/) && href.includes('google.com/url')) ? decodeURIComponent(href.match(/[?&]q=([^&]+)/)[1]) : href;
      const label = t.replace(/<[^>]+>/g, '');
      return label === u ? u : '[' + label + '](' + u + ')';
    })
    .replace(/<\/?(b|strong)>/gi, '**').replace(/<\/?(i|em)>/gi, '_')
    .replace(/<li[^>]*>/gi, '\n- ').replace(/<\/(li|ul|ol)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  // шапка key: value до строки ---
  const meta = {};
  const lines = text.replace(/^\s+/, '').split('\n');
  const sep = lines.findIndex((l) => /^\s*-{3,}\s*$/.test(l));
  if (sep > 0 && lines.slice(0, sep).every((l) => !l.trim() || /^\s*\w+\s*:/.test(l))) {
    lines.slice(0, sep).forEach((l) => {
      const m = l.match(/^\s*(\w+)\s*:\s*(.*?)\s*$/);
      if (m) meta[m[1].toLowerCase()] = m[2].toLowerCase();
    });
    text = lines.slice(sep + 1).join('\n');
  }
  text = text.trim();
  const capacity = Number(meta.capacity) || null;
  const type = meta.type || '';
  const closed = meta.registration === 'closed';
  const waitlist = meta.registration === 'waitlist';
  const hidden = /^(yes|true|1)$/.test(meta.hidden || '');
  return { text, capacity, type, closed, waitlist, hidden };
}

function countGoing_(ev) {
  return (ev.attendees || []).filter((a) => !a.organizer && !a.resource && !a.self && a.responseStatus !== 'declined').length;
}

// ===== Регистрация =====
function rsvp_(eventId, fields, labels) {
  const name = clean_(fields.name, 200);
  const email = clean_(fields.email, 200).toLowerCase();
  if (!eventId) return { ok: false, error: 'Не выбрано событие' };
  if (!name) return { ok: false, error: 'Укажи имя' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Проверь email' };

  let ev;
  try { ev = Calendar.Events.get(CALENDAR_ID, eventId); } catch (err) { return { ok: false, error: 'Событие не найдено' }; }
  if (ev.status === 'cancelled') return { ok: false, error: 'Это событие отменено' };
  const d = parseDescription_(ev.description);
  const mode = rsvpMode_(ev, d);
  if (mode === 'started') return { ok: false, error: 'closed', status: 'started' };
  if (mode === 'closed') return { ok: false, error: 'closed', status: 'closed' };

  const attendees = ev.attendees || [];
  if (attendees.some((a) => String(a.email).toLowerCase() === email)) return { ok: true, status: 'already' };

  // колонки в таблице на английском: sheet-названия полей из src/config.ts («Full name», «Email»…)
  const clean = {};
  Object.keys(fields).forEach((k) => {
    const col = clean_(labels[k], 100) || k;
    clean[col] = k === 'email' ? email : clean_(fields[k], 1000);
  });

  if (mode === 'waitlist') {
    const emailCol = clean_(labels.email, 100) || 'email';
    if (inWaitlist_(ev, emailCol, email)) return { ok: true, status: 'already_waitlist' };
    clean.Status = 'Waitlist';
    appendRow_(ev, clean);
    return { ok: true, status: 'waitlist' };
  }

  if (d.capacity && countGoing_(ev) >= d.capacity) return { ok: false, error: 'full', status: 'full' };

  attendees.push({ email: email, displayName: name, responseStatus: 'accepted' });
  Calendar.Events.patch(
    { attendees: attendees, guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false },
    CALENDAR_ID, eventId,
    { sendUpdates: SEND_INVITES ? 'all' : 'none' }
  );

  clean.Status = 'Registered';
  appendRow_(ev, clean);

  CacheService.getScriptCache().remove('events');
  return { ok: true, status: 'added' };
}

function appendRow_(ev, fields) {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  // отдельная вкладка на каждое событие: «2027-01-06 Backend Night»
  const date = String(ev.start.dateTime || ev.start.date).slice(0, 10);
  const name = (date + ' ' + (ev.summary || 'Event')).replace(/[\[\]*?\/\\:]/g, ' ').slice(0, 90);
  const sh = findEventSheet_(ss, ev.id) || ss.insertSheet(uniqueName_(ss, name), 0);
  sh.getRange('A1').setNote('event:' + ev.id);
  const base = ['Registered at', 'Event', 'Event date', 'Event ID'];
  let header = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  if (!header.length) header = base.slice();
  // новые поля формы автоматически становятся новыми колонками
  Object.keys(fields).forEach((k) => { if (header.indexOf(k) === -1) header.push(k); });
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sh.setFrozenRows(1);

  // первые 4 колонки всегда служебные, по позиции (даже если их переименовать в таблице)
  const row = header.map((h, i) => {
    if (i === 0) return new Date();
    if (i === 1) return ev.summary || '';
    if (i === 2) return ev.start.dateTime || ev.start.date;
    if (i === 3) return ev.id;
    const v = fields[h] || '';
    return /^[=+\-@]/.test(v) ? "'" + v : v; // защита от формул в таблице
  });
  sh.appendRow(row);
}

function inWaitlist_(ev, emailCol, email) {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  const sh = findEventSheet_(ss, ev.id);
  if (!sh || sh.getLastRow() < 2) return false;
  const rows = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  const e = rows[0].map(String).indexOf(emailCol), st = rows[0].map(String).indexOf('Status');
  if (e < 0 || st < 0) return false;
  return rows.slice(1).some((r) => String(r[e]).toLowerCase() === email && String(r[st]) === 'Waitlist');
}

function findEventSheet_(ss, eventId) {
  return ss.getSheets().find((sh) => sh.getRange('A1').getNote() === 'event:' + eventId) || null;
}

function uniqueName_(ss, name) {
  let n = name, i = 2;
  while (ss.getSheetByName(n)) n = name + ' (' + i++ + ')';
  return n;
}

// ===== Картинки =====
// Вложения события в календаре, по имени файла (расширение любое: banner.jpg, poster.png, poster.pdf):
//   banner — обложка: полоса сверху карточки на сайте и в окне регистрации (лучше широкая, ~2.5:1);
//   poster — полная афиша: открывается по клику на обложку.
// Есть только одно из двух — оно и обложка, и афиша. Остальные вложения сайт не трогает.
// Файлы автоматически открываются «по ссылке на просмотр».
function images_(ev) {
  const idOf = (a) => a.fileId || (String(a.fileUrl || '').match(/\/d\/([\w-]+)/) || [])[1] || '';
  const byName = (name) => (ev.attachments || []).find((a) => idOf(a) && String(a.title || '').toLowerCase().replace(/\.[^.]*$/, '') === name);
  const url = (att) => {
    if (!att) return '';
    const id = idOf(att);
    try {
      const f = DriveApp.getFileById(id);
      if (f.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK && f.getSharingAccess() !== DriveApp.Access.ANYONE) {
        f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      }
    } catch (err) { console.warn('image ' + id + ': ' + err); return ''; }
    return 'https://lh3.googleusercontent.com/d/' + id;
  };
  const banner = url(byName('banner')), poster = url(byName('poster'));
  const cover = banner || poster, full = poster || banner;
  return { cover: cover ? cover + '=w1200' : '', poster: full ? full + '=w2000' : '' };
}

// ===== Утилиты =====
function clean_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// Запусти вручную один раз из редактора, чтобы выдать доступы и проверить, что календарь читается.
function test() { console.log(JSON.stringify(listEvents_(), null, 2)); }
