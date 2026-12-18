import crypto from 'node:crypto';
import {
  computeDinoProgress,
  type ChoreTask,
  type DinoSpecies,
  type Family,
  type FamilySnapshot,
  type NotificationDispatch,
  type RecurringTask,
  type Reward,
  type RewardClaim,
  type ScheduleType,
  type SyncMutation,
  type TaskPriority,
  type TaskStatus,
  type UserProfile,
} from '../shared/types.ts';
import { decryptField, encryptField } from './crypto.ts';
import { db } from './db.ts';
import { runScheduledJobsForFamily } from './scheduler.ts';

interface UserRow {
  id: string;
  family_id: string | null;
  role: 'PARENT' | 'CHILD';
  encrypted_email: string;
  encrypted_name: string;
  avatar_id: string;
  points_balance: number;
  lifetime_points: number;
  milestones_json: string;
  dino_species: DinoSpecies | null;
  dino_name: string;
  dino_treats: number;
  dino_fed_count: number;
  dino_last_fed_at: string | null;
  created_at: string;
}

export function mapUserRow(row: UserRow): UserProfile {
  let milestones: string[] = [];
  try {
    milestones = JSON.parse(row.milestones_json || '[]');
  } catch {
    milestones = [];
  }
  return {
    id: row.id,
    familyId: row.family_id,
    role: row.role,
    name: decryptField(row.encrypted_name) || 'Explorer',
    email: decryptField(row.encrypted_email),
    avatarId: row.avatar_id,
    pointsBalance: row.points_balance,
    lifetimePoints: row.lifetime_points,
    milestones,
    dinoSpecies: row.dino_species || null,
    dinoName: row.dino_name || '',
    dinoTreats: row.dino_treats ?? 1,
    dinoFedCount: row.dino_fed_count ?? 0,
    dinoLastFedAt: row.dino_last_fed_at || null,
    createdAt: row.created_at,
  };
}

export function getFamilySnapshot(userId: string): FamilySnapshot {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  if (!userRow) {
    throw new Error('User not found');
  }

  const currentUser = mapUserRow(userRow);
  if (!userRow.family_id) {
    return {
      family: null,
      currentUser,
      members: [currentUser],
      tasks: [],
      recurringTasks: [],
      rewards: [],
      rewardClaims: [],
      notifications: [],
      serverTime: new Date().toISOString(),
    };
  }

  runScheduledJobsForFamily(userRow.family_id);

  const famRow = db
    .prepare('SELECT * FROM families WHERE id = ?')
    .get(userRow.family_id) as {
    id: string;
    name: string;
    invite_code: string;
    timezone: string;
    created_at: string;
  };

  const family: Family = {
    id: famRow.id,
    name: famRow.name,
    inviteCode: famRow.invite_code,
    timezone: famRow.timezone,
    createdAt: famRow.created_at,
  };

  const memberRows = db
    .prepare('SELECT * FROM users WHERE family_id = ? ORDER BY role DESC, created_at ASC')
    .all(family.id) as UserRow[];

  const taskRows = db
    .prepare('SELECT * FROM chore_tasks WHERE family_id = ? ORDER BY due_date ASC, created_at DESC')
    .all(family.id) as Array<{
    id: string;
    family_id: string;
    created_by_user_id: string;
    assigned_to_user_id: string | null;
    assigned_date: string | null;
    recurring_task_id: string | null;
    scheduled_for_date: string | null;
    title: string;
    encrypted_notes: string;
    priority: TaskPriority;
    status: TaskStatus;
    points: number;
    due_date: string;
    is_bounty: number;
    approved_by_user_id: string | null;
    encrypted_feedback: string;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const recurringRows = db
    .prepare('SELECT * FROM recurring_tasks WHERE family_id = ? ORDER BY created_at DESC')
    .all(family.id) as Array<{
    id: string;
    family_id: string;
    created_by_user_id: string;
    default_assignee_user_id: string | null;
    title: string;
    encrypted_notes: string;
    priority: TaskPriority;
    points: number;
    schedule_type: ScheduleType;
    days_of_week_json: string;
    days_of_month_json: string;
    assign_time: string;
    due_offset_hours: number;
    is_bounty: number;
    active: number;
    last_generated_for_date: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const rewardRows = db
    .prepare('SELECT * FROM rewards WHERE family_id = ? AND active = 1 ORDER BY cost_points ASC')
    .all(family.id) as Array<{
    id: string;
    family_id: string;
    title: string;
    description: string;
    cost_points: number;
    active: number;
    created_at: string;
  }>;

  const claimRows = db
    .prepare('SELECT * FROM reward_claims WHERE family_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(family.id) as Array<{
    id: string;
    reward_id: string;
    reward_title: string;
    family_id: string;
    child_user_id: string;
    cost_points: number;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'FULFILLED';
    created_at: string;
    updated_at: string;
  }>;

  const notifRows = db
    .prepare(
      'SELECT * FROM notifications WHERE family_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 40'
    )
    .all(family.id, currentUser.id) as Array<{
    id: string;
    family_id: string;
    user_id: string;
    type: NotificationDispatch['type'];
    encrypted_message: string;
    read: number;
    created_at: string;
  }>;

  const tasks: ChoreTask[] = taskRows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    createdByUserId: r.created_by_user_id,
    assignedToUserId: r.assigned_to_user_id,
    assignedDate: r.assigned_date,
    recurringTaskId: r.recurring_task_id,
    scheduledForDate: r.scheduled_for_date,
    title: r.title,
    notes: decryptField(r.encrypted_notes),
    priority: r.priority,
    status: r.status,
    points: r.points,
    dueDate: r.due_date,
    isBounty: r.is_bounty === 1,
    approvedByUserId: r.approved_by_user_id,
    parentFeedback: decryptField(r.encrypted_feedback),
    completedAt: r.completed_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const recurringTasks: RecurringTask[] = recurringRows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    createdByUserId: r.created_by_user_id,
    defaultAssigneeUserId: r.default_assignee_user_id,
    title: r.title,
    notes: decryptField(r.encrypted_notes),
    priority: r.priority,
    points: r.points,
    scheduleType: r.schedule_type,
    daysOfWeek: JSON.parse(r.days_of_week_json || '[]'),
    daysOfMonth: JSON.parse(r.days_of_month_json || '[]'),
    assignTime: r.assign_time,
    dueOffsetHours: r.due_offset_hours,
    isBounty: r.is_bounty === 1,
    active: r.active === 1,
    lastGeneratedForDate: r.last_generated_for_date,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const rewards: Reward[] = rewardRows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    title: r.title,
    description: r.description,
    costPoints: r.cost_points,
    active: r.active === 1,
    createdAt: r.created_at,
  }));

  const rewardClaims: RewardClaim[] = claimRows.map((r) => ({
    id: r.id,
    rewardId: r.reward_id,
    rewardTitle: r.reward_title,
    familyId: r.family_id,
    childUserId: r.child_user_id,
    costPoints: r.cost_points,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));

  const notifications: NotificationDispatch[] = notifRows.map((r) => ({
    id: r.id,
    familyId: r.family_id,
    userId: r.user_id,
    type: r.type,
    message: decryptField(r.encrypted_message),
    read: r.read === 1,
    createdAt: r.created_at,
  }));

  return {
    family,
    currentUser: mapUserRow(userRow),
    members: memberRows.map(mapUserRow),
    tasks,
    recurringTasks,
    rewards,
    rewardClaims,
    notifications,
    serverTime: new Date().toISOString(),
  };
}

function addNotification(
  familyId: string,
  userId: string,
  type: NotificationDispatch['type'],
  message: string
): void {
  db.prepare(
    `INSERT INTO notifications (id, family_id, user_id, type, dedupe_key, encrypted_message, read, created_at)
     VALUES (?, ?, ?, ?, NULL, ?, 0, ?)`
  ).run(crypto.randomUUID(), familyId, userId, type, encryptField(message), new Date().toISOString());
}

function notifyParents(
  familyId: string,
  type: NotificationDispatch['type'],
  message: string
): void {
  const parents = db
    .prepare("SELECT id FROM users WHERE family_id = ? AND role = 'PARENT'")
    .all(familyId) as Array<{ id: string }>;
  for (const p of parents) {
    addNotification(familyId, p.id, type, message);
  }
}

const MILESTONE_DEFINITIONS = [
  { id: 'FIRST_QUEST', label: 'First Expedition Complete', check: (doneCount: number) => doneCount >= 1 },
  { id: 'FIVE_QUESTS', label: 'Trailblazer (5 Quests)', check: (doneCount: number) => doneCount >= 5 },
  { id: 'TEN_QUESTS', label: 'Master Explorer (10 Quests)', check: (doneCount: number) => doneCount >= 10 },
  { id: 'CENTURY_CLUB', label: '100 Gold Points Earned', check: (_d: number, pts: number) => pts >= 100 },
  { id: 'LEGEND_250', label: '250 Gold Points Legend', check: (_d: number, pts: number) => pts >= 250 },
];

function evaluateMilestones(familyId: string, childUserId: string): void {
  const row = db
    .prepare('SELECT lifetime_points, milestones_json FROM users WHERE id = ?')
    .get(childUserId) as { lifetime_points: number; milestones_json: string } | undefined;
  if (!row) return;

  const doneCountRow = db
    .prepare("SELECT COUNT(*) as c FROM chore_tasks WHERE assigned_to_user_id = ? AND status = 'DONE'")
    .get(childUserId) as { c: number };

  let existing: string[] = [];
  try {
    existing = JSON.parse(row.milestones_json || '[]');
  } catch {
    existing = [];
  }

  const unlocked: string[] = [];
  for (const m of MILESTONE_DEFINITIONS) {
    if (!existing.includes(m.id) && m.check(doneCountRow.c, row.lifetime_points)) {
      existing.push(m.id);
      unlocked.push(m.label);
    }
  }

  if (unlocked.length > 0) {
    db.prepare('UPDATE users SET milestones_json = ? WHERE id = ?').run(
      JSON.stringify(existing),
      childUserId
    );
    for (const label of unlocked) {
      addNotification(
        familyId,
        childUserId,
        'MILESTONE',
        `Milestone unlocked: ${label}!`
      );
    }
  }
}

export class ForbiddenError extends Error {
  status = 403;
}
export class BadRequestError extends Error {
  status = 400;
}
export class ConflictError extends Error {
  status = 409;
}

export function applyMutationForUser(
  actor: UserProfile,
  mutation: SyncMutation
): void {
  if (!actor.familyId) {
    throw new BadRequestError('Join or create a family ledger first.');
  }
  const familyId = actor.familyId;
  const nowIso = new Date().toISOString();
  const p = mutation.payload || {};

  switch (mutation.type) {
    case 'CREATE_TASK': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can create new tasks.');
      }
      const title = String(p.title || '').trim();
      if (!title) throw new BadRequestError('Task title is required.');
      const points = Math.max(1, Math.min(10000, Math.round(Number(p.points || 10))));
      const priority = (['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(String(p.priority))
        ? String(p.priority)
        : 'MEDIUM') as TaskPriority;
      const isBounty = Boolean(p.isBounty) || !p.assignedToUserId;
      const assignedToUserId = isBounty ? null : String(p.assignedToUserId);
      const assignedDate = isBounty ? null : nowIso;
      const dueDate = String(p.dueDate || new Date(Date.now() + 24 * 3600 * 1000).toISOString());
      const notes = String(p.notes || '');
      const id = String(p.id || crypto.randomUUID());

      if (assignedToUserId) {
        const target = db
          .prepare('SELECT id FROM users WHERE id = ? AND family_id = ?')
          .get(assignedToUserId, familyId);
        if (!target) throw new BadRequestError('Assignee does not belong to this family.');
      }

      db.prepare(`
        INSERT OR IGNORE INTO chore_tasks (
          id, family_id, created_by_user_id, assigned_to_user_id, assigned_date,
          title, encrypted_notes, priority, status, points, due_date, is_bounty,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'TODO', ?, ?, ?, ?, ?)
      `).run(
        id,
        familyId,
        actor.id,
        assignedToUserId,
        assignedDate,
        title,
        encryptField(notes),
        priority,
        points,
        dueDate,
        isBounty ? 1 : 0,
        nowIso,
        nowIso
      );
      break;
    }

    case 'UPDATE_TASK_STATUS': {
      const taskId = String(p.taskId || '');
      const nextStatus = String(p.status || '') as TaskStatus;
      if (!['TODO', 'IN_PROGRESS', 'PENDING_APPROVAL', 'DONE'].includes(nextStatus)) {
        throw new BadRequestError('Invalid status.');
      }
      const task = db
        .prepare('SELECT * FROM chore_tasks WHERE id = ? AND family_id = ?')
        .get(taskId, familyId) as {
        id: string;
        assigned_to_user_id: string | null;
        status: TaskStatus;
        title: string;
        points: number;
      } | undefined;
      if (!task) throw new BadRequestError('Task not found.');

      if (actor.role === 'CHILD') {
        if (task.assigned_to_user_id !== actor.id) {
          throw new ForbiddenError('Children can only update their own assigned tasks.');
        }
        const allowed =
          (task.status === 'TODO' && nextStatus === 'IN_PROGRESS') ||
          (task.status === 'IN_PROGRESS' && nextStatus === 'PENDING_APPROVAL') ||
          (task.status === 'PENDING_APPROVAL' && nextStatus === 'IN_PROGRESS');
        if (!allowed) {
          throw new ForbiddenError('Start the quest before crossing it off.');
        }
      }

      if (nextStatus === 'DONE' && actor.role === 'PARENT') {
        applyMutationForUser(actor, {
          clientMutationId: mutation.clientMutationId,
          type: 'APPROVE_TASK',
          payload: { taskId },
          createdAt: nowIso,
        });
        return;
      }

      db.prepare('UPDATE chore_tasks SET status = ?, updated_at = ? WHERE id = ?').run(
        nextStatus,
        nowIso,
        task.id
      );

      if (nextStatus === 'PENDING_APPROVAL') {
        notifyParents(
          familyId,
          'APPROVAL_NEEDED',
          `${actor.name} crossed off "${task.title}" and awaits your wax seal!`
        );
      }
      break;
    }

    case 'UPDATE_TASK_DETAILS': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can edit task details.');
      }
      const taskId = String(p.taskId || '');
      const existing = db
        .prepare('SELECT * FROM chore_tasks WHERE id = ? AND family_id = ?')
        .get(taskId, familyId) as {
        id: string;
        assigned_to_user_id: string | null;
        assigned_date: string | null;
      } | undefined;
      if (!existing) throw new BadRequestError('Task not found.');

      const title = String(p.title || '').trim();
      if (!title) throw new BadRequestError('Title is required.');
      const points = Math.max(1, Math.min(10000, Math.round(Number(p.points || 10))));
      const priority = (['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(String(p.priority))
        ? String(p.priority)
        : 'MEDIUM') as TaskPriority;
      const isBounty = Boolean(p.isBounty) || !p.assignedToUserId;
      const assignedToUserId = isBounty ? null : String(p.assignedToUserId);
      const assignedDate = isBounty
        ? null
        : existing.assigned_to_user_id === assignedToUserId && existing.assigned_date
          ? existing.assigned_date
          : nowIso;
      const dueDate = String(p.dueDate || nowIso);
      const notes = String(p.notes || '');

      db.prepare(`
        UPDATE chore_tasks
        SET title = ?, encrypted_notes = ?, priority = ?, points = ?, due_date = ?,
            is_bounty = ?, assigned_to_user_id = ?, assigned_date = ?, updated_at = ?
        WHERE id = ?
      `).run(
        title,
        encryptField(notes),
        priority,
        points,
        dueDate,
        isBounty ? 1 : 0,
        assignedToUserId,
        assignedDate,
        nowIso,
        taskId
      );
      break;
    }

    case 'DELETE_TASK': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can delete tasks.');
      }
      db.prepare('DELETE FROM chore_tasks WHERE id = ? AND family_id = ?').run(
        String(p.taskId || ''),
        familyId
      );
      break;
    }

    case 'CLAIM_BOUNTY': {
      const taskId = String(p.taskId || '');
      const res = db
        .prepare(`
          UPDATE chore_tasks
          SET assigned_to_user_id = ?, assigned_date = ?, status = 'TODO', updated_at = ?
          WHERE id = ? AND family_id = ? AND is_bounty = 1 AND assigned_to_user_id IS NULL
        `)
        .run(actor.id, nowIso, nowIso, taskId, familyId);
      if (res.changes === 0) {
        throw new ConflictError('This bounty was already claimed by another explorer.');
      }
      break;
    }

    case 'ABANDON_BOUNTY': {
      const taskId = String(p.taskId || '');
      const task = db
        .prepare('SELECT id, assigned_to_user_id, is_bounty, status FROM chore_tasks WHERE id = ? AND family_id = ?')
        .get(taskId, familyId) as {
        id: string;
        assigned_to_user_id: string | null;
        is_bounty: number;
        status: TaskStatus;
      } | undefined;
      if (!task) throw new BadRequestError('Task not found.');
      if (task.is_bounty !== 1) {
        throw new ForbiddenError('Assigned quests cannot be abandoned—only claimed bounties can return to the pool.');
      }
      if (actor.role === 'CHILD' && task.assigned_to_user_id !== actor.id) {
        throw new ForbiddenError('You can only abandon a bounty you claimed.');
      }
      if (task.status === 'PENDING_APPROVAL' || task.status === 'DONE') {
        throw new BadRequestError('Completed or submitted bounties cannot be abandoned.');
      }

      db.prepare(`
        UPDATE chore_tasks
        SET assigned_to_user_id = NULL, assigned_date = NULL, status = 'TODO', updated_at = ?
        WHERE id = ? AND family_id = ?
      `).run(nowIso, task.id, familyId);
      break;
    }

    case 'APPROVE_TASK': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can approve completed tasks.');
      }
      const taskId = String(p.taskId || '');
      const tx = db.transaction(() => {
        const task = db
          .prepare('SELECT * FROM chore_tasks WHERE id = ? AND family_id = ?')
          .get(taskId, familyId) as {
          id: string;
          assigned_to_user_id: string | null;
          status: TaskStatus;
          points: number;
          title: string;
        } | undefined;
        if (!task) throw new BadRequestError('Task not found.');
        if (task.status === 'DONE') return;

        db.prepare(`
          UPDATE chore_tasks
          SET status = 'DONE', approved_by_user_id = ?, completed_at = ?, updated_at = ?
          WHERE id = ?
        `).run(actor.id, nowIso, nowIso, task.id);

        if (task.assigned_to_user_id) {
          const prevUser = db
            .prepare('SELECT lifetime_points, dino_fed_count, dino_species, dino_name FROM users WHERE id = ?')
            .get(task.assigned_to_user_id) as {
            lifetime_points: number;
            dino_fed_count: number;
            dino_species: DinoSpecies | null;
            dino_name: string;
          } | undefined;

          db.prepare(
            'UPDATE users SET points_balance = points_balance + ?, lifetime_points = lifetime_points + ?, dino_treats = dino_treats + 1 WHERE id = ?'
          ).run(task.points, task.points, task.assigned_to_user_id);

          addNotification(
            familyId,
            task.assigned_to_user_id,
            'MILESTONE',
            `Approved! "${task.title}" earned +${task.points} Gold Points and +1 Dino Treat!`
          );

          if (prevUser && prevUser.dino_species) {
            const beforeStage = computeDinoProgress(prevUser.lifetime_points, prevUser.dino_fed_count).stage;
            const afterProg = computeDinoProgress(
              prevUser.lifetime_points + task.points,
              prevUser.dino_fed_count
            );
            if (afterProg.stage !== beforeStage) {
              const dinoLabel = prevUser.dino_name || 'Your dinosaur';
              addNotification(
                familyId,
                task.assigned_to_user_id,
                'MILESTONE',
                `${dinoLabel} evolved into a ${afterProg.stageLabel}!`
              );
            }
          }

          evaluateMilestones(familyId, task.assigned_to_user_id);
        }
      });
      tx();
      break;
    }

    case 'SEND_BACK_TASK': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can send tasks back.');
      }
      const taskId = String(p.taskId || '');
      const feedback = String(p.feedback || 'Please double-check and finish all steps.');
      const task = db
        .prepare('SELECT id, assigned_to_user_id, title FROM chore_tasks WHERE id = ? AND family_id = ?')
        .get(taskId, familyId) as { id: string; assigned_to_user_id: string | null; title: string } | undefined;
      if (!task) throw new BadRequestError('Task not found.');

      db.prepare(
        "UPDATE chore_tasks SET status = 'IN_PROGRESS', encrypted_feedback = ?, updated_at = ? WHERE id = ?"
      ).run(encryptField(feedback), nowIso, task.id);

      if (task.assigned_to_user_id) {
        addNotification(
          familyId,
          task.assigned_to_user_id,
          'REWARD_UPDATE',
          `Parent note on "${task.title}": ${feedback}`
        );
      }
      break;
    }

    case 'CREATE_RECURRING': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can create recurring schedules.');
      }
      const title = String(p.title || '').trim();
      if (!title) throw new BadRequestError('Schedule title is required.');
      const scheduleType = p.scheduleType === 'MONTHLY' ? 'MONTHLY' : 'WEEKLY';
      const daysOfWeek = Array.isArray(p.daysOfWeek) ? p.daysOfWeek.map(Number) : [];
      const daysOfMonth = Array.isArray(p.daysOfMonth)
        ? p.daysOfMonth.map((d) => (d === 'LAST' ? 'LAST' : Number(d)))
        : [];
      if (scheduleType === 'WEEKLY' && daysOfWeek.length === 0) {
        throw new BadRequestError('Select at least one day of the week.');
      }
      if (scheduleType === 'MONTHLY' && daysOfMonth.length === 0) {
        throw new BadRequestError('Select at least one day of the month.');
      }
      const points = Math.max(1, Math.min(10000, Math.round(Number(p.points || 15))));
      const priority = (['URGENT', 'HIGH', 'MEDIUM', 'LOW'].includes(String(p.priority))
        ? String(p.priority)
        : 'MEDIUM') as TaskPriority;
      const isBounty = Boolean(p.isBounty) || !p.defaultAssigneeUserId;
      const defaultAssigneeUserId = isBounty ? null : String(p.defaultAssigneeUserId);
      const assignTime = String(p.assignTime || '08:00');
      const dueOffsetHours = Math.max(1, Math.min(336, Math.round(Number(p.dueOffsetHours || 12))));
      const notes = String(p.notes || '');
      const id = String(p.id || crypto.randomUUID());

      db.prepare(`
        INSERT OR IGNORE INTO recurring_tasks (
          id, family_id, created_by_user_id, default_assignee_user_id, title, encrypted_notes,
          priority, points, schedule_type, days_of_week_json, days_of_month_json,
          assign_time, due_offset_hours, is_bounty, active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        id,
        familyId,
        actor.id,
        defaultAssigneeUserId,
        title,
        encryptField(notes),
        priority,
        points,
        scheduleType,
        JSON.stringify(daysOfWeek),
        JSON.stringify(daysOfMonth),
        assignTime,
        dueOffsetHours,
        isBounty ? 1 : 0,
        nowIso,
        nowIso
      );

      runScheduledJobsForFamily(familyId);
      break;
    }

    case 'TOGGLE_RECURRING': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can toggle recurring schedules.');
      }
      const active = p.active ? 1 : 0;
      db.prepare(
        'UPDATE recurring_tasks SET active = ?, updated_at = ? WHERE id = ? AND family_id = ?'
      ).run(active, nowIso, String(p.recurringTaskId || ''), familyId);
      break;
    }

    case 'DELETE_RECURRING': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can delete recurring schedules.');
      }
      db.prepare('DELETE FROM recurring_tasks WHERE id = ? AND family_id = ?').run(
        String(p.recurringTaskId || ''),
        familyId
      );
      break;
    }

    case 'CREATE_REWARD': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can add rewards.');
      }
      const title = String(p.title || '').trim();
      if (!title) throw new BadRequestError('Reward title is required.');
      const costPoints = Math.max(1, Math.min(100000, Math.round(Number(p.costPoints || 50))));
      const description = String(p.description || '');
      const id = String(p.id || crypto.randomUUID());
      db.prepare(
        'INSERT OR IGNORE INTO rewards (id, family_id, title, description, cost_points, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)'
      ).run(id, familyId, title, description, costPoints, nowIso);
      break;
    }

    case 'REDEEM_REWARD': {
      const rewardId = String(p.rewardId || '');
      const tx = db.transaction(() => {
        const reward = db
          .prepare('SELECT * FROM rewards WHERE id = ? AND family_id = ? AND active = 1')
          .get(rewardId, familyId) as { id: string; title: string; cost_points: number } | undefined;
        if (!reward) throw new BadRequestError('Reward not found.');

        const res = db
          .prepare(
            'UPDATE users SET points_balance = points_balance - ? WHERE id = ? AND points_balance >= ?'
          )
          .run(reward.cost_points, actor.id, reward.cost_points);
        if (res.changes === 0) {
          throw new ConflictError('Not enough Gold Points for this reward yet.');
        }

        const claimId = String(p.claimId || crypto.randomUUID());
        db.prepare(`
          INSERT OR IGNORE INTO reward_claims (
            id, reward_id, reward_title, family_id, child_user_id, cost_points, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)
        `).run(claimId, reward.id, reward.title, familyId, actor.id, reward.cost_points, nowIso, nowIso);

        notifyParents(
          familyId,
          'APPROVAL_NEEDED',
          `${actor.name} requested reward "${reward.title}" (${reward.cost_points} pts).`
        );
      });
      tx();
      break;
    }

    case 'DECIDE_REWARD_CLAIM': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can approve or reject reward claims.');
      }
      const claimId = String(p.claimId || '');
      const decision = String(p.status || '') as 'APPROVED' | 'REJECTED' | 'FULFILLED';
      if (!['APPROVED', 'REJECTED', 'FULFILLED'].includes(decision)) {
        throw new BadRequestError('Invalid reward decision.');
      }

      const tx = db.transaction(() => {
        const claim = db
          .prepare('SELECT * FROM reward_claims WHERE id = ? AND family_id = ?')
          .get(claimId, familyId) as {
          id: string;
          child_user_id: string;
          reward_title: string;
          cost_points: number;
          status: string;
        } | undefined;
        if (!claim) throw new BadRequestError('Reward claim not found.');
        if (claim.status === 'REJECTED' || claim.status === 'FULFILLED') return;

        db.prepare('UPDATE reward_claims SET status = ?, updated_at = ? WHERE id = ?').run(
          decision,
          nowIso,
          claim.id
        );

        if (decision === 'REJECTED') {
          db.prepare('UPDATE users SET points_balance = points_balance + ? WHERE id = ?').run(
            claim.cost_points,
            claim.child_user_id
          );
          addNotification(
            familyId,
            claim.child_user_id,
            'REWARD_UPDATE',
            `Reward "${claim.reward_title}" was returned; ${claim.cost_points} pts refunded.`
          );
        } else {
          addNotification(
            familyId,
            claim.child_user_id,
            'REWARD_UPDATE',
            `Reward "${claim.reward_title}" is ${decision.toLowerCase()}!`
          );
        }
      });
      tx();
      break;
    }

    case 'MARK_NOTIFICATION_READ': {
      if (p.all) {
        db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ? AND family_id = ?').run(
          actor.id,
          familyId
        );
      } else {
        db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(
          String(p.notificationId || ''),
          actor.id
        );
      }
      break;
    }

    case 'SELECT_DINO': {
      const species = String(p.species || '').toUpperCase() as DinoSpecies;
      if (!['TREX', 'TRICERATOPS', 'VELOCIRAPTOR', 'BRACHIOSAURUS'].includes(species)) {
        throw new BadRequestError('Choose a valid dinosaur species.');
      }
      const dinoName = String(p.dinoName || '').trim().slice(0, 24);
      db.prepare('UPDATE users SET dino_species = ?, dino_name = ? WHERE id = ?').run(
        species,
        dinoName,
        actor.id
      );
      break;
    }

    case 'FEED_DINO': {
      const tx = db.transaction(() => {
        const user = db
          .prepare(
            'SELECT lifetime_points, dino_treats, dino_fed_count, dino_species, dino_name FROM users WHERE id = ?'
          )
          .get(actor.id) as {
          lifetime_points: number;
          dino_treats: number;
          dino_fed_count: number;
          dino_species: DinoSpecies | null;
          dino_name: string;
        } | undefined;
        if (!user || !user.dino_species) {
          throw new BadRequestError('Pick a dinosaur egg to incubate first!');
        }
        const res = db
          .prepare(
            'UPDATE users SET dino_treats = dino_treats - 1, dino_fed_count = dino_fed_count + 1, dino_last_fed_at = ? WHERE id = ? AND dino_treats >= 1'
          )
          .run(nowIso, actor.id);
        if (res.changes === 0) {
          throw new ConflictError('No Dino Treats left—complete another quest to earn more!');
        }

        const beforeStage = computeDinoProgress(user.lifetime_points, user.dino_fed_count).stage;
        const afterProg = computeDinoProgress(user.lifetime_points, user.dino_fed_count + 1);
        if (afterProg.stage !== beforeStage) {
          const dinoLabel = user.dino_name || 'Your dinosaur';
          addNotification(
            familyId,
            actor.id,
            'MILESTONE',
            `${dinoLabel} grew into a ${afterProg.stageLabel}!`
          );
        }
      });
      tx();
      break;
    }

    case 'ADJUST_MEMBER_GOLD': {
      if (actor.role !== 'PARENT') {
        throw new ForbiddenError('Only parents can add or remove Gold Points.');
      }
      const targetUserId = String(p.targetUserId || '');
      const rawDelta = Math.round(Number(p.delta || 0));
      if (!Number.isFinite(rawDelta) || rawDelta === 0) {
        throw new BadRequestError('Enter a non-zero Gold Points amount.');
      }
      const delta = Math.max(-100000, Math.min(100000, rawDelta));
      const reason = String(p.reason || '').trim().slice(0, 120);

      const tx = db.transaction(() => {
        const target = db
          .prepare('SELECT id, points_balance FROM users WHERE id = ? AND family_id = ?')
          .get(targetUserId, familyId) as { id: string; points_balance: number } | undefined;
        if (!target) {
          throw new BadRequestError('Family member not found.');
        }

        const nextBalance = Math.max(0, target.points_balance + delta);
        const actualDelta = nextBalance - target.points_balance;
        if (actualDelta === 0) {
          throw new ConflictError('Explorer already has 0 Gold Points.');
        }

        db.prepare('UPDATE users SET points_balance = ? WHERE id = ?').run(
          nextBalance,
          target.id
        );

        if (target.id !== actor.id) {
          const noteSuffix = reason ? ` (${reason})` : '';
          const msg =
            actualDelta > 0
              ? `${actor.name} added +${actualDelta} Gold Points${noteSuffix}.`
              : `${actor.name} redeemed ${Math.abs(actualDelta)} Gold Points${noteSuffix}.`;
          addNotification(familyId, target.id, 'REWARD_UPDATE', msg);
        }
      });
      tx();
      break;
    }
  }
}
