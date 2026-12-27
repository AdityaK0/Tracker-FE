import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import Modal from '../ui/Modal';
import { trackersApi, apiErrorMessage } from '../../api/endpoints';
import { toast } from '../ui/Toaster';
import { cn } from '../../utils/cn';
import HabitTypePicker from './HabitTypePicker';
import { habitTypeError } from '../../utils/habits';

const MAX_HABITS = 50;
let tempId = 0;

function initialState(tracker) {
  return {
    name: tracker.name,
    description: tracker.description ?? '',
    durationDays: String(tracker.duration_days),
    startDate: tracker.start_date,
    habits: tracker.habits.map(h => ({
      key: `h${h.id}`, habitId: h.id, name: h.name, startDay: h.start_day ?? 0,
      kind: h.kind || 'check', target: h.target ?? '', unit: h.unit ?? '',
    })),
    removed: [],
  };
}

// Edit a tracker's setup: name, description, duration (and start date before it begins)
// plus its habit columns: rename, reorder, remove, or add habits that count from today.
export default function EditTrackerModal({ tracker, open, onClose }) {
  const qc = useQueryClient();
  const [form, setForm] = useState(() => initialState(tracker));
  const [newHabit, setNewHabit] = useState('');
  const [newType, setNewType] = useState({ kind: 'check', target: '', unit: '' });

  useEffect(() => {
    if (open) {
      setForm(initialState(tracker));
      setNewHabit('');
      setNewType({ kind: 'check', target: '', unit: '' });
    }
  }, [open, tracker]);

  const started = tracker.status !== 'upcoming';
  // Days already under way (incl. today) can't be cut off.
  const minDuration = started ? Math.max(1, tracker.days_elapsed) : 1;
  const ended = started && tracker.days_remaining === 0 && tracker.status === 'completed';
  const todayDay = started ? tracker.days_elapsed : 1; // 1-based day new habits start on

  const errors = useMemo(() => {
    const e = {};
    if (!form.name.trim()) e.name = 'Name is required';
    const duration = Number(form.durationDays);
    if (!Number.isInteger(duration) || duration < minDuration || duration > 365) {
      e.duration = `Between ${minDuration} and 365 days`;
    }
    if (form.habits.length === 0) e.habits = 'Keep at least one habit';
    const names = form.habits.map(h => h.name.trim().toLowerCase());
    if (names.some(n => !n)) e.habits = "Habit names can't be empty";
    else if (new Set(names).size !== names.length) e.habits = 'Habit names must be unique';
    else if (form.habits.some(h => habitTypeError(h))) e.habits = 'Count and minute habits need a daily target of at least 1';
    const adding = form.habits.some(h => h.habitId === null);
    if (adding && ended && duration <= tracker.duration_days) {
      e.habits = 'This tracker has ended. Extend the duration to add habits.';
    }
    return e;
  }, [form, minDuration, ended, tracker.duration_days]);

  const mutation = useMutation({
    mutationFn: (body) => trackersApi.updateStructure(tracker.id, body),
    onSuccess: (data) => {
      qc.setQueryData(['tracker', tracker.id], data);
      qc.invalidateQueries({ queryKey: ['trackers'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Tracker updated');
      onClose();
    },
    onError: (error) => toast.error(apiErrorMessage(error, 'Failed to update tracker')),
  });

  const update = (patch) => setForm(f => ({ ...f, ...patch }));
  const setHabit = (key, patch) =>
    update({ habits: form.habits.map(h => (h.key === key ? { ...h, ...patch } : h)) });

  const move = (index, delta) => {
    const habits = [...form.habits];
    const target = index + delta;
    if (target < 0 || target >= habits.length) return;
    [habits[index], habits[target]] = [habits[target], habits[index]];
    update({ habits });
  };

  const remove = (habit) => {
    update({
      habits: form.habits.filter(h => h.key !== habit.key),
      // New habits just disappear; existing ones can be restored before saving.
      removed: habit.habitId === null ? form.removed : [...form.removed, habit],
    });
  };

  const restore = (habit) =>
    update({ habits: [...form.habits, habit], removed: form.removed.filter(h => h.key !== habit.key) });

  const addHabit = () => {
    const name = newHabit.trim();
    if (!name || form.habits.length >= MAX_HABITS || habitTypeError(newType)) return;
    tempId += 1;
    update({ habits: [...form.habits, { key: `new${tempId}`, habitId: null, name, startDay: null, ...newType }] });
    setNewHabit('');
    setNewType({ kind: 'check', target: '', unit: '' });
  };

  const submit = (event) => {
    event.preventDefault();
    if (Object.keys(errors).length) return;
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      duration_days: Number(form.durationDays),
      habits: form.habits.map(h => ({
        habit_id: h.habitId,
        name: h.name.trim(),
        kind: h.kind || 'check',
        target: h.kind && h.kind !== 'check' ? Number(h.target) : null,
        unit: h.kind === 'count' ? (String(h.unit || '').trim() || null) : h.kind === 'duration' ? 'min' : null,
      })),
    };
    if (!started && form.startDate !== tracker.start_date) body.start_date = form.startDate;
    mutation.mutate(body);
  };

  const todayIso = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

  return (
    <Modal open={open} onClose={onClose} title="Edit tracker" maxWidth="max-w-lg">
      <form onSubmit={submit} className="space-y-4 max-h-[70vh] overflow-y-auto -mx-1 px-1" noValidate>
        <div>
          <label htmlFor="edit-name" className="section-label block mb-1">Name</label>
          <input
            id="edit-name"
            className="input-base"
            value={form.name}
            maxLength={200}
            onChange={e => update({ name: e.target.value })}
          />
          {errors.name && <p className="text-xs text-red-600 mt-1">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="edit-description" className="section-label block mb-1">Description</label>
          <textarea
            id="edit-description"
            className="input-base resize-none"
            rows={2}
            maxLength={1000}
            value={form.description}
            onChange={e => update({ description: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="edit-duration" className="section-label block mb-1">Duration (days)</label>
            <input
              id="edit-duration"
              type="number"
              min={minDuration}
              max={365}
              className="input-base"
              value={form.durationDays}
              onChange={e => update({ durationDays: e.target.value })}
            />
            {errors.duration
              ? <p className="text-xs text-red-600 mt-1">{errors.duration}</p>
              : started && <p className="text-[11px] text-[#888888] mt-1">Minimum {minDuration}: days already under way.</p>}
          </div>
          <div>
            <label htmlFor="edit-start" className="section-label block mb-1">Start date</label>
            <input
              id="edit-start"
              type="date"
              className="input-base disabled:opacity-60"
              value={form.startDate}
              min={todayIso}
              disabled={started}
              onChange={e => update({ startDate: e.target.value })}
            />
            {started && <p className="text-[11px] text-[#888888] mt-1">Locked once started.</p>}
          </div>
        </div>

        <div>
          <p className="section-label mb-1.5">Habits (columns)</p>
          <ul className="space-y-1.5" aria-label="Habits">
            {form.habits.map((habit, index) => (
              <li key={habit.key} className="border border-[#F0F0F0] rounded-md p-2 space-y-1.5">
                <div className="flex items-center gap-1.5">
                <input
                  aria-label={`Habit ${index + 1}`}
                  className="input-base flex-1"
                  value={habit.name}
                  maxLength={200}
                  onChange={e => setHabit(habit.key, { name: e.target.value })}
                />
                {habit.habitId === null && (
                  <span className="text-[10px] text-emerald-700 whitespace-nowrap" title="New habits count from today; earlier days aren't scored as missed.">
                    new · from day {todayDay}
                  </span>
                )}
                {habit.habitId !== null && habit.startDay > 0 && (
                  <span className="text-[10px] text-[#888888] whitespace-nowrap">from day {habit.startDay + 1}</span>
                )}
                <button type="button" className="btn-ghost p-1.5" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Move ${habit.name} up`}>
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="btn-ghost p-1.5" onClick={() => move(index, 1)} disabled={index === form.habits.length - 1} aria-label={`Move ${habit.name} down`}>
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button type="button" className="btn-ghost p-1.5 hover:text-red-600" onClick={() => remove(habit)} aria-label={`Remove ${habit.name}`}>
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                </div>
                <HabitTypePicker
                  compact
                  idPrefix={habit.key}
                  value={habit}
                  onChange={(type) => setHabit(habit.key, type)}
                />
              </li>
            ))}
          </ul>

          <div className="flex gap-2 mt-2">
            <input
              aria-label="New habit"
              className="input-base flex-1"
              placeholder="Add a habit, e.g. Read 20 pages"
              value={newHabit}
              maxLength={200}
              onChange={e => setNewHabit(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addHabit(); } }}
            />
            <button type="button" onClick={addHabit} disabled={!newHabit.trim() || form.habits.length >= MAX_HABITS || Boolean(habitTypeError(newType))} className="btn-secondary px-2.5" aria-label="Add habit">
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="mt-1.5">
            <HabitTypePicker compact idPrefix="new" value={newType} onChange={setNewType} />
          </div>
          {started && (
            <p className="text-[11px] text-[#888888] mt-1.5">
              New habits count from today. Past days are locked, so they aren't counted as missed.
            </p>
          )}
          {errors.habits && <p className="text-xs text-red-600 mt-1">{errors.habits}</p>}

          {form.removed.length > 0 && (
            <div className="mt-3 rounded-md border border-red-100 bg-red-50 px-3 py-2">
              <p className="text-xs text-red-700">
                Removing a habit deletes its check-ins. Finished days stay recorded in the tracker's history.
              </p>
              <ul className="mt-1.5 space-y-1">
                {form.removed.map(habit => (
                  <li key={habit.key} className="flex items-center justify-between text-xs">
                    <span className="line-through text-red-700/70">{habit.name}</span>
                    <button type="button" onClick={() => restore(habit)} className="flex items-center gap-1 text-[#555555] hover:text-[#111111]">
                      <RotateCcw className="w-3 h-3" /> Undo
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1 border-t border-[#F2F2F2]">
          <button type="button" onClick={onClose} className="btn-secondary mt-3">Cancel</button>
          <button
            type="submit"
            disabled={mutation.isPending || Object.keys(errors).length > 0}
            className={cn('btn-primary mt-3', mutation.isPending && 'opacity-70')}
          >
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
