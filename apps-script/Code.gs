/**
 * TechRabbits: бэкенд событий на Google Apps Script.
 *
 * GET  ?action=events  -> ближайшие события из Google Календаря (JSON)
 * POST {action:'rsvp', eventId, fields:{...}} -> запись в таблицу + гость в событии календаря
 * Раз в день sendReminders -> письма записавшимся на завтрашние события через Resend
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

// ===== Напоминания за день =====
// Раз в день, около 10 утра, триггер запускает sendReminders. Он проходит по всем событиям календаря:
//   за день — письмо всем записавшимся;
//   за два дня — только если записалось больше DAILY_LIMIT: лишним письмо уходит заранее, остальным за день;
//   в день события — тем, кому не ушло раньше (лимит Resend, ошибка, поздняя регистрация).
// Кому уже отправлено, записано на вкладке «Reminders»: второй раз письмо не придёт. Если событие перенесли на другую дату, напоминание уйдёт заново.
// Получатели — все с вкладки события в таблице, кроме листа ожидания и тех, кто ответил «Нет» на приглашение в календаре.
// Ключ Resend лежит в свойствах скрипта (Project Settings → Script Properties → RESEND_API_KEY), в код его не вставлять.
const REMINDER_FROM = 'TechRabbits <no-reply@techrabbits.cc>';
const REMINDER_HOUR = 10;
const DAILY_LIMIT = 90; // бесплатно Resend отправляет 100 писем в день, 10 оставляем про запас
const SITE_URL = 'https://techrabbits.cc';
const TZ = 'Asia/Jerusalem';

function sendReminders() {
  const lock = LockService.getUserLock(); // не общий с регистрацией, чтобы рассылка её не задерживала
  if (!lock.tryLock(1000)) return;
  try {
    const now = new Date();
    const days = [0, 1, 2].map((n) => day_(new Date(now.getTime() + n * 864e5))); // сегодня, завтра, послезавтра
    const log = remindersSheet_();
    const sent = new Set(log.getDataRange().getValues().slice(1).map((r) => reminderKey_(r[1], r[2], r[3])));
    const errors = [];

    for (const ev of upcoming_(now, 4)) {
      const date = eventDay_(ev);
      const daysLeft = days.indexOf(date);
      if (daysLeft < 0) continue;
      if (ev.start.dateTime && new Date(ev.start.dateTime) <= now) continue;
      let people = recipients_(ev).filter((p) => !sent.has(reminderKey_(ev.id, date, p.email)));
      if (daysLeft === 2) people = people.slice(0, Math.max(0, people.length - DAILY_LIMIT));
      if (!people.length) continue;
      const img = images_(ev);
      const guests = new Set((ev.attendees || []).map((a) => String(a.email).toLowerCase()));
      for (const { email, name } of people) {
        const key = reminderKey_(ev.id, date, email);
        const res = sendMail_(email, reminderMail_(ev, daysLeft, name, guests.has(email), img), key);
        if (res === 'quota') { console.warn('Лимит Resend на сегодня исчерпан, остальным дошлём завтра'); return; }
        if (res !== 'ok') { errors.push(email + ': ' + res); continue; }
        log.appendRow([new Date(), ev.id, "'" + date, email]);
      }
    }
    // упавший запуск Google показывает в Executions и присылает владельцу на почту
    if (errors.length) throw new Error('Не отправлено: ' + errors.length + '\n' + errors.join('\n'));
  } finally {
    lock.releaseLock();
  }
}

function upcoming_(now, days) {
  const res = Calendar.Events.list(CALENDAR_ID, {
    timeMin: now.toISOString(),
    timeMax: new Date(now.getTime() + days * 864e5).toISOString(),
    singleEvents: true,
    orderBy: 'startTime',
  });
  return (res.items || []).filter((ev) => ev.status !== 'cancelled');
}

// [{ email, name }] с вкладки события, по колонкам «Email» и «Full name». Из листа ожидания берём только тех, кого добавили в гости календаря.
function recipients_(ev) {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  const sh = findEventSheet_(ss, ev.id);
  if (!sh) return [];
  const rows = sh.getDataRange().getValues();
  const header = rows[0].map(String);
  const e = header.indexOf('Email'), n = header.indexOf('Full name'), st = header.indexOf('Status');
  if (e < 0) throw new Error('На вкладке «' + sh.getName() + '» нет колонки Email');
  const answer = {}; // ответ на приглашение в календаре
  (ev.attendees || []).forEach((a) => { if (a.email) answer[a.email.toLowerCase()] = a.responseStatus; });
  const found = new Map(); // один адрес — одно письмо
  rows.slice(1).forEach((r) => {
    const email = String(r[e]).trim().toLowerCase();
    const waitlist = st >= 0 && String(r[st]) === 'Waitlist';
    if (!email || found.has(email) || answer[email] === 'declined' || (waitlist && !(email in answer))) return;
    found.set(email, { email, name: n < 0 ? '' : String(r[n]).trim() });
  });
  return [...found.values()];
}

function day_(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
function eventDay_(ev) { return ev.start.date || day_(new Date(ev.start.dateTime)); }
function reminderKey_(eventId, date, email) { return [eventId, date, email].join('/'); }

function remindersSheet_() {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Reminders');
  if (!sh) {
    sh = ss.insertSheet('Reminders', ss.getSheets().length);
    sh.getRange('C:C').setNumberFormat('@'); // дата текстом, иначе таблица превратит её в Date
    sh.appendRow(['Sent at', 'Event ID', 'Event date', 'Email']);
    sh.setFrozenRows(1);
  }
  return sh;
}

// invited: человеку приходило приглашение из календаря. Вписанным в таблицу руками не предлагаем на него ответить.
function reminderMail_(ev, daysLeft, name, invited, img) {
  const title = ev.summary || 'TechRabbits';
  const start = new Date(ev.start.dateTime || ev.start.date + 'T12:00:00Z');
  const date = Utilities.formatDate(start, TZ, 'EEEE, MMMM d');
  const time = ev.start.dateTime ? ', ' + Utilities.formatDate(start, TZ, 'HH:mm') + '–' + Utilities.formatDate(new Date(ev.end.dateTime), TZ, 'HH:mm') : '';
  const place = ev.location || '';
  const map = place && 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(place);
  const cover = img.cover;
  // афиша внизу письма; если у события одна картинка на всё, второй раз её не показываем
  const poster = img.poster && img.poster.split('=')[0] !== cover.split('=')[0] ? img.poster : '';
  const hi = name ? 'Hi, ' + name + '!' : 'Hi!';
  const intro = 'See you ' + ['today', 'tomorrow', 'in two days'][daysLeft] + '! You are registered for this TechRabbits event:';
  const decline = invited ? 'Plans changed? Please answer “No” in your calendar invitation, so we know how many people to expect.' : '';
  const footer = 'You got this email because you registered for this event. Nobody reads replies to this address.';
  const link = (url, text) => '<a href="' + esc_(url) + '" style="color:#3c2a1e">' + esc_(text) + '</a>';

  const text = [hi, '', intro, '', title, 'When: ' + date + time]
    .concat(place ? ['Where: ' + place, 'Map: ' + map] : [])
    .concat(['', 'Schedule and details: ' + SITE_URL, ''].concat(decline ? [decline, ''] : [], ['TechRabbits', '', footer]))
    .join('\n');

  const html =
    '<!doctype html><html lang="en"><body style="margin:0;background:#faf7f5">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf7f5"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;font:16px/1.5 Arial,sans-serif;color:#3c2a1e">' +
    (cover ? '<tr><td><img src="' + esc_(cover) + '" alt="" width="560" style="display:block;width:100%;height:auto"></td></tr>' : '') +
    '<tr><td style="padding:28px">' +
    '<p style="margin:0 0 16px">' + esc_(hi) + '</p><p style="margin:0 0 16px">' + esc_(intro) + '</p>' +
    '<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">' + esc_(title) + '</h1>' +
    '<p style="margin:0 0 24px"><b>When:</b> ' + esc_(date + time) +
    (place ? '<br><b>Where:</b> ' + esc_(place) + ' (' + link(map, 'map') + ')' : '') + '</p>' +
    '<p style="margin:0 0 24px"><a href="' + SITE_URL + '" style="display:inline-block;padding:12px 22px;border-radius:999px;background:#a7d369;color:#3c2a1e;font-weight:bold;text-decoration:none">Schedule and details</a></p>' +
    (decline ? '<p style="margin:0 0 16px">' + esc_(decline) + '</p>' : '') + '<p style="margin:0">TechRabbits</p>' +
    '</td></tr>' +
    (poster ? '<tr><td style="padding:0 28px 28px"><a href="' + esc_(poster) + '"><img src="' + esc_(poster.replace(/=w\d+$/, '=w1200')) + '" alt="Event poster" width="504" style="display:block;width:100%;height:auto;border-radius:12px"></a></td></tr>' : '') +
    '</table>' +
    '<p style="max-width:560px;margin:16px auto 0;font:12px/1.5 Arial,sans-serif;color:#7d6b5d">' + esc_(footer) + '</p>' +
    '</td></tr></table></body></html>';

  return { subject: ['Today', 'Tomorrow', 'In two days'][daysLeft] + ': ' + title, html, text };
}

function esc_(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 'ok' | 'quota' | текст ошибки
function sendMail_(to, mail, key) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('RESEND_API_KEY');
  if (!apiKey) throw new Error('Нет RESEND_API_KEY в свойствах скрипта');
  Utilities.sleep(150); // у Resend не больше 10 запросов в секунду
  let res;
  try {
    res = UrlFetchApp.fetch('https://api.resend.com/emails', {
      method: 'post',
      contentType: 'application/json',
      // повтор с тем же ключом в течение суток не отправит письмо второй раз
      headers: { Authorization: 'Bearer ' + apiKey, 'Idempotency-Key': Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key)) },
      payload: JSON.stringify({ from: REMINDER_FROM, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
      muteHttpExceptions: true,
    });
  } catch (err) { return String(err); }
  if (res.getResponseCode() < 300) return 'ok';
  let name = '';
  try { name = JSON.parse(res.getContentText()).name; } catch (err) { /* не JSON */ }
  if (name === 'invalid_idempotent_request') return 'ok'; // этому адресу письмо уже ушло раньше
  if (name === 'daily_quota_exceeded' || name === 'monthly_quota_exceeded') return 'quota';
  return res.getResponseCode() + ' ' + res.getContentText().slice(0, 300);
}

// Запусти вручную один раз: включает ежедневную рассылку.
function enableReminders() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'sendReminders').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(REMINDER_HOUR).inTimezone(TZ).create();
}

// ===== Утилиты =====
function clean_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// Запусти вручную один раз из редактора, чтобы выдать доступы и проверить, что календарь читается.
function test() { console.log(JSON.stringify(listEvents_(), null, 2)); }
