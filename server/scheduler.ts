import crypto from 'node:crypto';
import { db } from './db.ts';
import { encryptField } from './crypto.ts';

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  weekday: number; // 0 (Sun) - 6 (Sat)
  hhmm: string;
  dateStr: string;
}

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedParts(date: Date, timeZone: string): ZonedParts {
  let tz = timeZone || 'America/Los_Angeles';
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    tz = 'America/Los_Angeles';
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const hourRaw = get('hour') === '24' ? '00' : get('hour');
  const minute = get('minute');
  const weekday = WEEKDAY_MAP[get('weekday')] ?? 0;

  return {
    year,
    month,
    day,
    weekday,
    hhmm: `${hourRaw}:${minute}`,
    dateStr: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function doesScheduleMatchDate(
  scheduleType: 'WEEKLY' | 'MONTHLY',
  daysOfWeek: number[],
  daysOfMonth: Array<number | 'LAST'>,
  zoned: ZonedParts
): boolean {
  if (scheduleType === 'WEEKLY') {
    return daysOfWeek.includes(zoned.weekday);
  }
  const daysInMonth = new Date(Date.UTC(zoned.year, zoned.month, 0)).getUTCDate();
  for (const entry of daysOfMonth) {
    if (entry === 'LAST') {
      if (zoned.day === daysInMonth) return true;
    } else if (typeof entry === 'number' && entry >= 1 && entry <= 31) {
      const clamped = Math.min(entry, daysInMonth);
      if (zoned.day === clamped) return true;
    }
  }
  return false;
}

export function runScheduledJobsForFamily(familyId?: string): number {
  const now = new Date();
  const nowIso = now.toISOString();

  const families = familyId
    ? (db.prepare('SELECT id, timezone FROM families WHERE id = ?').all(familyId) as Array<{
        id: string;
        timezone: string;
      }>)
    : (db.prepare('SELECT id, timezone FROM families').all() as Array<{
        id: string;
        timezone: string;
      }>);

  let spawnedCount = 0;

  const selectRecurring = db.prepare(
    'SELECT * FROM recurring_tasks WHERE family_id = ? AND active = 1'
  );
  const insertTask = db.prepare(`
    INSERT OR IGNORE INTO chore_tasks (
      id, family_id, created_by_user_id, assigned_to_user_id, assigned_date,
      recurring_task_id, scheduled_for_date, title, encrypted_notes, priority,
      status, points, due_date, is_bounty, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'TODO', ?, ?, ?, ?, ?)
  `);
  const markGenerated = db.prepare(
    'UPDATE recurring_tasks SET last_generated_for_date = ?, updated_at = ? WHERE id = ?'
  );

  const selectOpenTasks = db.prepare(`
    SELECT id, family_id, assigned_to_user_id, title, due_date, status
    FROM chore_tasks
    WHERE family_id = ? AND status IN ('TODO', 'IN_PROGRESS')
  `);
  const insertNotification = db.prepare(`
    INSERT OR IGNORE INTO notifications (id, family_id, user_id, type, dedupe_key, encrypted_message, read, created_at)
    VALUES (?, ?, ?, 'DEADLINE_REMINDER', ?, ?, 0, ?)
  `);

  for (const fam of families) {
    const zoned = getZonedParts(now, fam.timezone);
    const templates = selectRecurring.all(fam.id) as Array<{
      id: string;
      family_id: string;
      created_by_user_id: string;
      default_assignee_user_id: string | null;
      title: string;
      encrypted_notes: string;
      priority: string;
      points: number;
      schedule_type: 'WEEKLY' | 'MONTHLY';
      days_of_week_json: string;
      days_of_month_json: string;
      assign_time: string;
      due_offset_hours: number;
      is_bounty: number;
      last_generated_for_date: string | null;
    }>;

    const tx = db.transaction(() => {
      for (const tpl of templates) {
        if (tpl.last_generated_for_date === zoned.dateStr) continue;
        if (zoned.hhmm < (tpl.assign_time || '00:00')) continue;

        let daysOfWeek: number[] = [];
        let daysOfMonth: Array<number | 'LAST'> = [];
        try {
          daysOfWeek = JSON.parse(tpl.days_of_week_json || '[]');
          daysOfMonth = JSON.parse(tpl.days_of_month_json || '[]');
        } catch {
          continue;
        }

        if (!doesScheduleMatchDate(tpl.schedule_type, daysOfWeek, daysOfMonth, zoned)) {
          continue;
        }

        const isBounty = tpl.is_bounty === 1 || !tpl.default_assignee_user_id;
        const assignedDate = isBounty ? null : nowIso;
        const dueDate = new Date(now.getTime() + (tpl.due_offset_hours || 12) * 3600 * 1000).toISOString();

        const res = insertTask.run(
          crypto.randomUUID(),
          tpl.family_id,
          tpl.created_by_user_id,
          isBounty ? null : tpl.default_assignee_user_id,
          assignedDate,
          tpl.id,
          zoned.dateStr,
          tpl.title,
          tpl.encrypted_notes,
          tpl.priority,
          tpl.points,
          dueDate,
          isBounty ? 1 : 0,
          nowIso,
          nowIso
        );

        if (res.changes > 0) {
          spawnedCount++;
        }
        markGenerated.run(zoned.dateStr, nowIso, tpl.id);
      }

      // Deadline reminders (upcoming within 4 hours or overdue)
      const openTasks = selectOpenTasks.all(fam.id) as Array<{
        id: string;
        family_id: string;
        assigned_to_user_id: string | null;
        title: string;
        due_date: string;
        status: string;
      }>;

      for (const t of openTasks) {
        if (!t.assigned_to_user_id) continue;
        const dueMs = Date.parse(t.due_date);
        if (Number.isNaN(dueMs)) continue;
        const diffHours = (dueMs - now.getTime()) / (1000 * 3600);

        if (diffHours < 0) {
          insertNotification.run(
            crypto.randomUUID(),
            fam.id,
            t.assigned_to_user_id,
            `overdue:${t.id}:${zoned.dateStr}`,
            encryptField(`Overdue quest: "${t.title}" needs your attention!`),
            nowIso
          );
        } else if (diffHours <= 4) {
          insertNotification.run(
            crypto.randomUUID(),
            fam.id,
            t.assigned_to_user_id,
            `soon:${t.id}:${zoned.dateStr}`,
            encryptField(`Deadline approaching: "${t.title}" is due soon.`),
            nowIso
          );
        }
      }
    });

    tx();
  }

  return spawnedCount;
}

let cronHandle: NodeJS.Timeout | null = null;

export function startCronEngine(): void {
  if (cronHandle) return;
  try {
    runScheduledJobsForFamily();
  } catch (err) {
    console.error('[cron] Initial schedule pass failed:', err);
  }
  cronHandle = setInterval(() => {
    try {
      runScheduledJobsForFamily();
    } catch (err) {
      console.error('[cron] Recurring check error:', err);
    }
  }, 60_000);
}
