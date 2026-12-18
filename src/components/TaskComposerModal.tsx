import React, { useState } from 'react';
import { Calendar, Repeat, X } from 'lucide-react';
import type {
  ChoreTask,
  ScheduleType,
  TaskPriority,
  UserProfile,
} from '../../shared/types';

interface TaskComposerModalProps {
  members: UserProfile[];
  inviteCode?: string;
  editingTask: ChoreTask | null;
  defaultMode?: 'ONCE' | 'RECURRING';
  onClose: () => void;
  onSaveTask: (data: {
    taskId?: string;
    title: string;
    notes: string;
    priority: TaskPriority;
    points: number;
    dueDate: string;
    assignedToUserId: string | null;
    isBounty: boolean;
  }) => void;
  onSaveRecurring: (data: {
    title: string;
    notes: string;
    priority: TaskPriority;
    points: number;
    scheduleType: ScheduleType;
    daysOfWeek: number[];
    daysOfMonth: Array<number | 'LAST'>;
    assignTime: string;
    dueOffsetHours: number;
    defaultAssigneeUserId: string | null;
    isBounty: boolean;
  }) => void;
}

const WEEKDAYS = [
  { idx: 0, label: 'Sun' },
  { idx: 1, label: 'Mon' },
  { idx: 2, label: 'Tue' },
  { idx: 3, label: 'Wed' },
  { idx: 4, label: 'Thu' },
  { idx: 5, label: 'Fri' },
  { idx: 6, label: 'Sat' },
];

export const TaskComposerModal: React.FC<TaskComposerModalProps> = ({
  members,
  inviteCode,
  editingTask,
  defaultMode = 'ONCE',
  onClose,
  onSaveTask,
  onSaveRecurring,
}) => {
  const [mode, setMode] = useState<'ONCE' | 'RECURRING'>(editingTask ? 'ONCE' : defaultMode);
  const [title, setTitle] = useState(editingTask?.title || '');
  const [notes, setNotes] = useState(editingTask?.notes || '');
  const [priority, setPriority] = useState<TaskPriority>(editingTask?.priority || 'MEDIUM');
  const [points, setPoints] = useState(String(editingTask?.points || 20));
  const [isBounty, setIsBounty] = useState(
    editingTask ? editingTask.isBounty && !editingTask.assignedToUserId : false
  );
  const [assigneeId, setAssigneeId] = useState(
    editingTask?.assignedToUserId || members.find((m) => m.role === 'CHILD')?.id || members[0]?.id || ''
  );

  const defaultDue = editingTask?.dueDate
    ? new Date(editingTask.dueDate).toISOString().slice(0, 16)
    : new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 16);
  const [dueDateInput, setDueDateInput] = useState(defaultDue);

  // Recurring fields
  const [scheduleType, setScheduleType] = useState<ScheduleType>('WEEKLY');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0]); // Default Sunday
  const [daysOfMonth, setDaysOfMonth] = useState<Array<number | 'LAST'>>([1]);
  const [assignTime, setAssignTime] = useState('08:00');
  const [dueOffsetHours, setDueOffsetHours] = useState('12');
  const [error, setError] = useState('');

  const toggleWeekday = (idx: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const toggleMonthDay = (day: number | 'LAST') => {
    setDaysOfMonth((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please write a quest title.');
      return;
    }
    const pts = Math.max(1, Number(points) || 10);

    if (mode === 'ONCE') {
      onSaveTask({
        taskId: editingTask?.id,
        title: title.trim(),
        notes: notes.trim(),
        priority,
        points: pts,
        dueDate: new Date(dueDateInput || Date.now()).toISOString(),
        assignedToUserId: isBounty ? null : assigneeId || null,
        isBounty: isBounty || !assigneeId,
      });
      onClose();
      return;
    }

    if (scheduleType === 'WEEKLY' && daysOfWeek.length === 0) {
      setError('Pick at least one day of the week.');
      return;
    }
    if (scheduleType === 'MONTHLY' && daysOfMonth.length === 0) {
      setError('Pick at least one day of the month.');
      return;
    }

    onSaveRecurring({
      title: title.trim(),
      notes: notes.trim(),
      priority,
      points: pts,
      scheduleType,
      daysOfWeek,
      daysOfMonth,
      assignTime,
      dueOffsetHours: Math.max(1, Number(dueOffsetHours) || 12),
      defaultAssigneeUserId: isBounty ? null : assigneeId || null,
      isBounty: isBounty || !assigneeId,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#2C1E14]/50 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#D8C7A8] bg-[#FDF9EE] p-5 shadow-2xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#D8C7A8] sm:hidden" />
        <div className="flex items-center justify-between">
          <h2 className="font-hand text-3xl font-bold text-[#2C1E14]">
            {editingTask ? 'Edit Field Quest' : 'New Field Quest'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#6E5643] hover:bg-[#F4EBD6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!editingTask && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4EBD6] p-1">
            <button
              type="button"
              onClick={() => setMode('ONCE')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'ONCE' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
              }`}
            >
              <Calendar className="h-4 w-4" />
              One-Time Quest
            </button>
            <button
              type="button"
              onClick={() => setMode('RECURRING')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                mode === 'RECURRING' ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs' : 'text-[#6E5643]'
              }`}
            >
              <Repeat className="h-4 w-4" />
              Recurring Rule
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <p className="rounded-xl bg-[#A83226]/10 px-3 py-2 text-xs font-semibold text-[#A83226]">
              {error}
            </p>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#6E5643]">Quest Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Clear camp kitchen dishes"
              className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 text-base font-medium text-[#2C1E14] focus:border-[#A83226] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#6E5643]">Field Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Instructions or checklist details..."
              className="mt-1 w-full rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3.5 py-2.5 text-sm text-[#2C1E14] focus:border-[#A83226] focus:outline-none"
            />
          </div>

          {/* Assignee / Open Bounty */}
          <div>
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#6E5643]">Assign To</label>
              <button
                type="button"
                onClick={() => setIsBounty((b) => !b)}
                className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                  isBounty
                    ? 'bg-[#B97D10] text-[#FDF9EE]'
                    : 'border border-[#D8C7A8] bg-[#FAF4E6] text-[#6E5643]'
                }`}
              >
                {isBounty ? 'Open Bounty Active' : 'Make Open Bounty'}
              </button>
            </div>
            {!isBounty && (
              <>
                <select
                  value={assigneeId}
                  onChange={(e) => setAssigneeId(e.target.value)}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-sm font-medium text-[#2C1E14]"
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role === 'PARENT' ? 'Leader' : 'Explorer'})
                    </option>
                  ))}
                </select>
                {members.length <= 1 && (
                  <p className="mt-1.5 text-xs text-[#6E5643]">
                    No other explorers have joined this ledger yet. Share invite code{' '}
                    <span className="font-mono-nums font-bold text-[#A83226]">
                      {inviteCode || 'from the top bar'}
                    </span>{' '}
                    or make this an Open Bounty.
                  </p>
                )}
              </>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#6E5643]">Priority</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 text-sm font-medium text-[#2C1E14]"
              >
                <option value="URGENT">Urgent</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#6E5643]">Gold Points</label>
              <input
                type="number"
                min={1}
                max={10000}
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 font-mono-nums text-sm font-semibold text-[#2C1E14]"
              />
            </div>
          </div>

          {mode === 'ONCE' ? (
            <div>
              <label className="block text-xs font-semibold text-[#6E5643]">Due Date & Time</label>
              <input
                type="datetime-local"
                value={dueDateInput}
                onChange={(e) => setDueDateInput(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] px-3 font-mono-nums text-sm text-[#2C1E14]"
              />
            </div>
          ) : (
            <div className="space-y-3 rounded-2xl border border-[#D8C7A8] bg-[#FAF4E6] p-3.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F4EBD6] p-1">
                <button
                  type="button"
                  onClick={() => setScheduleType('WEEKLY')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                    scheduleType === 'WEEKLY'
                      ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs'
                      : 'text-[#6E5643]'
                  }`}
                >
                  Days of Week
                </button>
                <button
                  type="button"
                  onClick={() => setScheduleType('MONTHLY')}
                  className={`min-h-[40px] rounded-lg text-xs font-semibold ${
                    scheduleType === 'MONTHLY'
                      ? 'bg-[#FDF9EE] text-[#2C1E14] shadow-xs'
                      : 'text-[#6E5643]'
                  }`}
                >
                  Day of Month
                </button>
              </div>

              {scheduleType === 'WEEKLY' ? (
                <div>
                  <p className="mb-2 text-xs font-semibold text-[#6E5643]">
                    Assign on these days:
                  </p>
                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAYS.map((d) => {
                      const active = daysOfWeek.includes(d.idx);
                      return (
                        <button
                          key={d.idx}
                          type="button"
                          onClick={() => toggleWeekday(d.idx)}
                          className={`min-h-[44px] rounded-lg text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#A83226] text-[#FDF9EE]'
                              : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
                          }`}
                        >
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#6E5643]">
                      Assign on calendar day(s):
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleMonthDay('LAST')}
                      className={`min-h-[34px] rounded-lg px-2.5 text-xs font-semibold ${
                        daysOfMonth.includes('LAST')
                          ? 'bg-[#A83226] text-[#FDF9EE]'
                          : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
                      }`}
                    >
                      Last Day
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
                      const active = daysOfMonth.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleMonthDay(day)}
                          className={`min-h-[38px] rounded-lg font-mono-nums text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#A83226] text-[#FDF9EE]'
                              : 'border border-[#D8C7A8] bg-[#FDF9EE] text-[#2C1E14]'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#6E5643]">Assign Time</label>
                  <input
                    type="time"
                    value={assignTime}
                    onChange={(e) => setAssignTime(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 font-mono-nums text-sm text-[#2C1E14]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E5643]">Due After (hrs)</label>
                  <input
                    type="number"
                    min={1}
                    max={336}
                    value={dueOffsetHours}
                    onChange={(e) => setDueOffsetHours(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-[#D8C7A8] bg-[#FDF9EE] px-3 font-mono-nums text-sm text-[#2C1E14]"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] flex-1 rounded-xl border border-[#D8C7A8] bg-[#FAF4E6] text-sm font-semibold text-[#2C1E14]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[48px] flex-1 rounded-xl bg-[#A83226] text-sm font-semibold text-[#FDF9EE] shadow-sm hover:bg-[#8E281E]"
            >
              {editingTask ? 'Save Changes' : mode === 'ONCE' ? 'Assign Quest' : 'Save Schedule'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
