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
const HIDE_TAG = '#скрыть';         // событие с этим словом в описании не показывается на сайте
// Служебные строки в описании события (на сайте не показываются):
//   «Мест: 120»   — лимит регистраций
//   «Тип: пикник» — тип события (митап, коллаб, пивная, концерт, пикник). Без неё тип угадывается по названию.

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
    .filter((ev) => ev.status !== 'cancelled' && ev.visibility !== 'private' && !(ev.description || '').includes(HIDE_TAG))
    .map((ev) => {
      const d = parseDescription_(ev.description);
      return {
        id: ev.id,
        type: d.type,
        title: ev.summary || 'TechRabbits',
        start: ev.start.dateTime || ev.start.date,
        end: ev.end.dateTime || ev.end.date,
        location: ev.location || '',
        description: d.text,
        capacity: d.capacity,
        going: countGoing_(ev),
      };
    });

  cache.put('events', JSON.stringify(events), 60);
  return events;
}

function parseDescription_(html) {
  let text = String(html || '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  let capacity = null;
  let type = '';
  text = text.split('\n').filter((line) => {
    const m = line.match(/^\s*(мест|capacity)\s*:\s*(\d+)/i);
    if (m) { capacity = Number(m[2]); return false; }
    const t = line.match(/^\s*(тип|type)\s*:\s*(.+)$/i);
    if (t) { type = t[2].trim().toLowerCase(); return false; }
    return !line.includes(HIDE_TAG);
  }).join('\n').trim();
  return { text, capacity, type };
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
  if (new Date(ev.end.dateTime || ev.end.date) < new Date()) return { ok: false, error: 'Это событие уже прошло' };

  const attendees = ev.attendees || [];
  if (attendees.some((a) => String(a.email).toLowerCase() === email)) return { ok: true, status: 'already' };

  const { capacity } = parseDescription_(ev.description);
  if (capacity && countGoing_(ev) >= capacity) return { ok: false, error: 'Все места уже заняты 😔 Следи за анонсами в Telegram.' };

  attendees.push({ email: email, displayName: name, responseStatus: 'accepted' });
  Calendar.Events.patch(
    { attendees: attendees, guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false },
    CALENDAR_ID, eventId,
    { sendUpdates: SEND_INVITES ? 'all' : 'none' }
  );

  // колонки в таблице называются как поля формы на сайте («Имя и фамилия», «Email»…)
  const clean = {};
  Object.keys(fields).forEach((k) => {
    const col = clean_(labels[k], 100) || k;
    clean[col] = k === 'email' ? email : clean_(fields[k], 1000);
  });
  appendRow_(ev, clean);

  CacheService.getScriptCache().remove('events');
  return { ok: true, status: 'added' };
}

function appendRow_(ev, fields) {
  const ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  // отдельная вкладка на каждое событие: «2027-01-06 Backend Night»
  const date = String(ev.start.dateTime || ev.start.date).slice(0, 10);
  const name = (date + ' ' + (ev.summary || 'Событие')).replace(/[\[\]*?\/\\:]/g, ' ').slice(0, 90);
  const sh = findEventSheet_(ss, ev.id) || ss.insertSheet(uniqueName_(ss, name), 0);
  sh.getRange('A1').setNote('event:' + ev.id);
  const base = ['Время', 'Событие', 'Дата события', 'ID события'];
  let header = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String) : [];
  if (!header.length) header = base.slice();
  // новые поля формы автоматически становятся новыми колонками
  Object.keys(fields).forEach((k) => { if (header.indexOf(k) === -1) header.push(k); });
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  sh.setFrozenRows(1);

  const row = header.map((h) => {
    if (h === 'Время') return new Date();
    if (h === 'Событие') return ev.summary || '';
    if (h === 'Дата события') return ev.start.dateTime || ev.start.date;
    if (h === 'ID события') return ev.id;
    const v = fields[h] || '';
    return /^[=+\-@]/.test(v) ? "'" + v : v; // защита от формул в таблице
  });
  sh.appendRow(row);
}

function findEventSheet_(ss, eventId) {
  return ss.getSheets().find((sh) => sh.getRange('A1').getNote() === 'event:' + eventId) || null;
}

function uniqueName_(ss, name) {
  let n = name, i = 2;
  while (ss.getSheetByName(n)) n = name + ' (' + i++ + ')';
  return n;
}

// ===== Утилиты =====
function clean_(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
function json_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }

// Запусти вручную один раз из редактора, чтобы выдать доступы и проверить, что календарь читается.
function test() { console.log(JSON.stringify(listEvents_(), null, 2)); }
