export type UserRole = 'PARENT' | 'CHILD';

export type TaskPriority = 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW';

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'PENDING_APPROVAL' | 'DONE';

export type ScheduleType = 'WEEKLY' | 'MONTHLY';

export type RewardClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FULFILLED';

export type NotificationType =
  | 'DEADLINE_REMINDER'
  | 'MILESTONE'
  | 'APPROVAL_NEEDED'
  | 'REWARD_UPDATE';

export type DinoSpecies = 'TREX' | 'TRICERATOPS' | 'VELOCIRAPTOR' | 'BRACHIOSAURUS';

export type DinoStage = 'EGG' | 'HATCHLING' | 'JUVENILE' | 'ADULT';

export interface DinoProgress {
  xp: number;
  stage: DinoStage;
  stageLabel: string;
  nextStageLabel: string | null;
  currentThreshold: number;
  nextThreshold: number | null;
  percent: number;
}

export function computeDinoProgress(lifetimePoints: number, dinoFedCount: number): DinoProgress {
  const xp = Math.max(0, lifetimePoints) + Math.max(0, dinoFedCount) * 10;
  if (xp < 25) {
    return {
      xp,
      stage: 'EGG',
      stageLabel: 'Amber Egg',
      nextStageLabel: 'Hatchling',
      currentThreshold: 0,
      nextThreshold: 25,
      percent: Math.min(100, Math.round((xp / 25) * 100)),
    };
  }
  if (xp < 100) {
    return {
      xp,
      stage: 'HATCHLING',
      stageLabel: 'Hatchling',
      nextStageLabel: 'Juvenile',
      currentThreshold: 25,
      nextThreshold: 100,
      percent: Math.min(100, Math.round(((xp - 25) / 75) * 100)),
    };
  }
  if (xp < 250) {
    return {
      xp,
      stage: 'JUVENILE',
      stageLabel: 'Juvenile',
      nextStageLabel: 'Apex Adult',
      currentThreshold: 100,
      nextThreshold: 250,
      percent: Math.min(100, Math.round(((xp - 100) / 150) * 100)),
    };
  }
  return {
    xp,
    stage: 'ADULT',
    stageLabel: 'Apex Adult',
    nextStageLabel: null,
    currentThreshold: 250,
    nextThreshold: null,
    percent: 100,
  };
}

export interface Family {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  familyId: string | null;
  role: UserRole;
  name: string;
  email: string;
  avatarId: string;
  pointsBalance: number;
  lifetimePoints: number;
  milestones: string[];
  dinoSpecies: DinoSpecies | null;
  dinoName: string;
  dinoTreats: number;
  dinoFedCount: number;
  dinoLastFedAt: string | null;
  createdAt: string;
}

export interface RecurringTask {
  id: string;
  familyId: string;
  createdByUserId: string;
  defaultAssigneeUserId: string | null;
  title: string;
  notes: string;
  priority: TaskPriority;
  points: number;
  scheduleType: ScheduleType;
  daysOfWeek: number[];
  daysOfMonth: Array<number | 'LAST'>;
  assignTime: string;
  dueOffsetHours: number;
  isBounty: boolean;
  active: boolean;
  lastGeneratedForDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChoreTask {
  id: string;
  familyId: string;
  createdByUserId: string;
  assignedToUserId: string | null;
  assignedDate: string | null;
  recurringTaskId: string | null;
  scheduledForDate: string | null;
  title: string;
  notes: string;
  priority: TaskPriority;
  status: TaskStatus;
  points: number;
  dueDate: string;
  isBounty: boolean;
  approvedByUserId: string | null;
  parentFeedback: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Reward {
  id: string;
  familyId: string;
  title: string;
  description: string;
  costPoints: number;
  active: boolean;
  createdAt: string;
}

export interface RewardClaim {
  id: string;
  rewardId: string;
  rewardTitle: string;
  familyId: string;
  childUserId: string;
  costPoints: number;
  status: RewardClaimStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDispatch {
  id: string;
  familyId: string;
  userId: string;
  type: NotificationType;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface FamilySnapshot {
  family: Family | null;
  currentUser: UserProfile;
  members: UserProfile[];
  tasks: ChoreTask[];
  recurringTasks: RecurringTask[];
  rewards: Reward[];
  rewardClaims: RewardClaim[];
  notifications: NotificationDispatch[];
  serverTime: string;
}

export type SyncMutationType =
  | 'CREATE_TASK'
  | 'UPDATE_TASK_STATUS'
  | 'UPDATE_TASK_DETAILS'
  | 'DELETE_TASK'
  | 'CLAIM_BOUNTY'
  | 'ABANDON_BOUNTY'
  | 'APPROVE_TASK'
  | 'SEND_BACK_TASK'
  | 'CREATE_RECURRING'
  | 'TOGGLE_RECURRING'
  | 'DELETE_RECURRING'
  | 'CREATE_REWARD'
  | 'REDEEM_REWARD'
  | 'DECIDE_REWARD_CLAIM'
  | 'MARK_NOTIFICATION_READ'
  | 'SELECT_DINO'
  | 'FEED_DINO'
  | 'ADJUST_MEMBER_GOLD';

export interface SyncMutation {
  clientMutationId: string;
  type: SyncMutationType;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AuthConfigStatus {
  googleOAuthConfigured: boolean;
  callbackUrl: string;
}
