import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const dbPath =
  process.env.DB_PATH?.trim() || path.resolve(process.cwd(), '.data/expedition.db');

fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    timezone TEXT NOT NULL DEFAULT 'America/Los_Angeles',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    family_id TEXT REFERENCES families(id) ON DELETE SET NULL,
    role TEXT NOT NULL CHECK(role IN ('PARENT', 'CHILD')),
    google_sub_hash TEXT UNIQUE,
    email_hash TEXT UNIQUE,
    encrypted_email TEXT NOT NULL,
    encrypted_name TEXT NOT NULL,
    passcode_hash TEXT,
    avatar_id TEXT NOT NULL DEFAULT 'compass',
    points_balance INTEGER NOT NULL DEFAULT 0,
    lifetime_points INTEGER NOT NULL DEFAULT 0,
    milestones_json TEXT NOT NULL DEFAULT '[]',
    dino_species TEXT,
    dino_name TEXT NOT NULL DEFAULT '',
    dino_treats INTEGER NOT NULL DEFAULT 1,
    dino_fed_count INTEGER NOT NULL DEFAULT 0,
    dino_last_fed_at TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS recurring_tasks (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    default_assignee_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    encrypted_notes TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL CHECK(priority IN ('URGENT', 'HIGH', 'MEDIUM', 'LOW')),
    points INTEGER NOT NULL,
    schedule_type TEXT NOT NULL CHECK(schedule_type IN ('WEEKLY', 'MONTHLY')),
    days_of_week_json TEXT NOT NULL DEFAULT '[]',
    days_of_month_json TEXT NOT NULL DEFAULT '[]',
    assign_time TEXT NOT NULL DEFAULT '08:00',
    due_offset_hours INTEGER NOT NULL DEFAULT 12,
    is_bounty INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    last_generated_for_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chore_tasks (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    created_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    assigned_to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    assigned_date TEXT,
    recurring_task_id TEXT REFERENCES recurring_tasks(id) ON DELETE SET NULL,
    scheduled_for_date TEXT,
    title TEXT NOT NULL,
    encrypted_notes TEXT NOT NULL DEFAULT '',
    priority TEXT NOT NULL CHECK(priority IN ('URGENT', 'HIGH', 'MEDIUM', 'LOW')),
    status TEXT NOT NULL CHECK(status IN ('TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE')),
    points INTEGER NOT NULL,
    due_date TEXT NOT NULL,
    is_bounty INTEGER NOT NULL DEFAULT 0,
    approved_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    encrypted_feedback TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(recurring_task_id, scheduled_for_date)
  );

  CREATE TABLE IF NOT EXISTS rewards (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    cost_points INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reward_claims (
    id TEXT PRIMARY KEY,
    reward_id TEXT NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
    reward_title TEXT NOT NULL,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    child_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cost_points INTEGER NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('PENDING', 'APPROVED', 'REJECTED', 'FULFILLED')),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK(type IN ('DEADLINE_REMINDER', 'MILESTONE', 'APPROVAL_NEEDED', 'REWARD_UPDATE')),
    dedupe_key TEXT UNIQUE,
    encrypted_message TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_tasks_family ON chore_tasks(family_id, status);
  CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON chore_tasks(assigned_to_user_id);
  CREATE INDEX IF NOT EXISTS idx_recurring_family ON recurring_tasks(family_id, active);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);
`);

// Non-destructive column migration for existing SQLite databases
const existingUserCols = new Set(
  (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name)
);
const userMigrations: Array<[string, string]> = [
  ['dino_species', 'ALTER TABLE users ADD COLUMN dino_species TEXT'],
  ['dino_name', "ALTER TABLE users ADD COLUMN dino_name TEXT NOT NULL DEFAULT ''"],
  ['dino_treats', 'ALTER TABLE users ADD COLUMN dino_treats INTEGER NOT NULL DEFAULT 1'],
  ['dino_fed_count', 'ALTER TABLE users ADD COLUMN dino_fed_count INTEGER NOT NULL DEFAULT 0'],
  ['dino_last_fed_at', 'ALTER TABLE users ADD COLUMN dino_last_fed_at TEXT'],
];
for (const [col, sql] of userMigrations) {
  if (!existingUserCols.has(col)) {
    db.exec(sql);
  }
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}
