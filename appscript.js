/**
 * הפעלה ראשונית: לא עושה כלום חוץ מלקבוע טריגר ראשון לעוד 2 דקות ולצאת.
 * אם אין התקדמות שמורה, מאפס ל־0.
 */
function startHebrewDateScheduler(days = 3650) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('MY_NUMBER')) props.setProperty('MY_NUMBER', '0');
  props.setProperty('TOTAL_DAYS', String(days));
  _deleteWorkerTriggers();
  ScriptApp.newTrigger('createHebrewDateEventsWorker')
    .timeBased().after(2 * 60 * 1000).create(); // 2 דקות
  console.log('⏳ Scheduler armed. First batch in ~2 minutes.');
}

/**
 * עובד האצוות: רץ ~4 דקות, יוצר טריגר לעוד 2 דקות, שומר התקדמות, ומפסיק.
 * כשמסיים את כל הימים – מנקה טריגרים ומאפס מצב.
 */
function createHebrewDateEventsWorker() {
  const BATCH_LIMIT_MINUTES = 4;
  const SLEEP_MS = 1;
  const startTime = Date.now();

  const props = PropertiesService.getScriptProperties();
  const cal = CalendarApp.getDefaultCalendar();
  if (!cal) throw new Error('Calendar not found');

  const days = parseInt(props.getProperty('TOTAL_DAYS') || '3650', 10);
  let i = parseInt(props.getProperty('MY_NUMBER') || '0', 10);

  const startDate = new Date();
  _normalizeToMidnight(startDate);

  for (; i < days; i++) {
    // עצירה מבוקרת אחרי ~4 דקות
    if ((Date.now() - startTime) / 60000 > BATCH_LIMIT_MINUTES) {
      props.setProperty('MY_NUMBER', String(i));
      _deleteWorkerTriggers();
      ScriptApp.newTrigger('createHebrewDateEventsWorker')
        .timeBased().after(2 * 60 * 1000).create();
      console.log(`⏱️ Paused at index ${i}. Next batch in ~2 minutes.`);
      return;
    }

    const day = new Date(startDate);
    day.setDate(startDate.getDate() + i);
    _normalizeToMidnight(day);

    const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    let hebrewTitle;
    try {
      const resp = UrlFetchApp.fetch(`https://www.hebcal.com/converter?cfg=json&date=${iso}&strict=1&sys=gregorian`, { muteHttpExceptions: true });
      const obj = JSON.parse(resp.getContentText());
      hebrewTitle = obj.hebrew || iso;
      console.log(i)
      console.log(iso)
    } catch (e) {
      console.error('Hebcal failed for', iso, e);
      hebrewTitle = iso;
    }

    const existing = cal.getEventsForDay(day, { search: hebrewTitle });
    if (existing.some(ev => ev.isAllDayEvent() && ev.getTitle() === hebrewTitle)) continue;

    const ev = cal.createAllDayEvent(hebrewTitle, day, { description: 'נוצר אוטומטית על ידי Apps Script' });
    try { ev.removeAllReminders(); } catch (_) { }
    Utilities.sleep(SLEEP_MS);
  }

  // סיים הכול
  console.log('✅ Done creating all events.');
  props.deleteProperty('MY_NUMBER');
  props.deleteProperty('TOTAL_DAYS');
  _deleteWorkerTriggers();
}

/** עזר: ניקוי טריגרים של ה־worker בלבד */
function _deleteWorkerTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'createHebrewDateEventsWorker') ScriptApp.deleteTrigger(t);
  });
}

/** עזר: יישור ל-00:00 */
function _normalizeToMidnight(dt) {
  dt.setHours(0, 0, 0, 0);
}
