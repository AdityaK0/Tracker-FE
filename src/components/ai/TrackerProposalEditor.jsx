import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ChevronDown, ChevronUp, Plus, X } from 'lucide-react';
import { todayYMD } from '../../utils/date';
import HabitTypePicker from '../trackers/HabitTypePicker';
import { habitTypeError, habitTypeFields } from '../../utils/habits';

// Mirrors the backend TrackerProposal limits so most mistakes are caught before saving.
const schema = z.object({
  name: z.string().trim().min(1, 'Name required').max(200),
  description: z.string().max(1000).optional(),
  duration_days: z.coerce.number().int('Whole days only').min(1, 'At least 1 day').max(365, 'At most 365 days'),
  start_date: z.string().min(1, 'Pick a start date').refine(v => v >= todayYMD(), "Start date can't be in the past"),
  habits: z.array(z.object({
    name: z.string().trim().min(1, 'Habit name required').max(120),
    kind: z.string().optional(),
    target: z.any().optional(),
    unit: z.any().optional(),
  }))
    .min(1, 'Add at least one habit')
    .max(12, 'At most 12 habits')
    .refine(list => list.every(h => !habitTypeError(h)), 'Count and minute habits need a daily target of at least 1')
    .refine(list => new Set(list.map(h => h.name.trim().toLowerCase())).size === list.length, 'Habit names must be unique'),
});

export default function TrackerProposalEditor({ proposal, onSave, onCancel, isSaving }) {
  const [newHabit, setNewHabit] = useState('');
  const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: proposal.name,
      description: proposal.description ?? '',
      duration_days: proposal.duration_days,
      start_date: proposal.start_date,
      habits: proposal.habits.map(h => ({
        name: h.name, kind: h.kind || 'check', target: h.target ?? '', unit: h.unit ?? '',
      })),
    },
  });
  const { fields, append, remove, move } = useFieldArray({ control, name: 'habits' });

  const addHabit = () => {
    const name = newHabit.trim();
    if (!name) return;
    append({ name, kind: 'check', target: '', unit: '' });
    setNewHabit('');
  };

  const submit = handleSubmit(values => onSave({
    name: values.name.trim(),
    description: values.description?.trim() || null,
    duration_days: values.duration_days,
    start_date: values.start_date,
    habits: values.habits.map((h, position) => ({ name: h.name.trim(), position, ...habitTypeFields(h) })),
  }));

  const habitsError = errors.habits?.message || errors.habits?.root?.message;

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label="Edit tracker">
      <div>
        <label htmlFor="proposal-name" className="block text-xs font-medium text-[#555555] mb-1.5">Tracker name</label>
        <input id="proposal-name" {...register('name')} className="input-base" />
        {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
      </div>

      <div>
        <label htmlFor="proposal-description" className="block text-xs font-medium text-[#555555] mb-1.5">Description</label>
        <textarea id="proposal-description" {...register('description')} rows={2} className="input-base resize-none" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="proposal-duration" className="block text-xs font-medium text-[#555555] mb-1.5">Duration (days)</label>
          <input id="proposal-duration" type="number" min={1} max={365} {...register('duration_days')} className="input-base" />
          {errors.duration_days && <p className="text-red-500 text-xs mt-1">{errors.duration_days.message}</p>}
        </div>
        <div>
          <label htmlFor="proposal-start" className="block text-xs font-medium text-[#555555] mb-1.5">Start date</label>
          <input id="proposal-start" type="date" min={todayYMD()} {...register('start_date')} className="input-base" />
          {errors.start_date && <p className="text-red-500 text-xs mt-1">{errors.start_date.message}</p>}
        </div>
      </div>

      <div>
        <p className="block text-xs font-medium text-[#555555] mb-1.5">Daily habits</p>
        <div className="space-y-1.5">
          {fields.map((field, index) => (
            <div key={field.id} className="space-y-1">
            <div className="flex items-center gap-1.5">
              <input
                {...register(`habits.${index}.name`)}
                aria-label={`Habit ${index + 1}`}
                className="input-base py-1.5"
              />
              <button type="button" onClick={() => move(index, index - 1)} disabled={index === 0}
                className="btn-ghost p-1.5 disabled:opacity-30" aria-label={`Move habit ${index + 1} up`}>
                <ChevronUp className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => move(index, index + 1)} disabled={index === fields.length - 1}
                className="btn-ghost p-1.5 disabled:opacity-30" aria-label={`Move habit ${index + 1} down`}>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => remove(index)}
                className="btn-ghost p-1.5 hover:text-red-500" aria-label={`Remove habit ${index + 1}`}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <HabitTypePicker
              compact
              idPrefix={`proposal-${index}`}
              value={watch(`habits.${index}`)}
              onChange={(type) => {
                setValue(`habits.${index}.kind`, type.kind);
                setValue(`habits.${index}.target`, type.target);
                setValue(`habits.${index}.unit`, type.unit);
              }}
            />
            </div>
          ))}
        </div>
        <div className="flex gap-1.5 mt-2">
          <input
            value={newHabit}
            onChange={(e) => setNewHabit(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addHabit(); } }}
            placeholder="Add a habit"
            aria-label="New habit"
            className="input-base py-1.5"
          />
          <button type="button" onClick={addHabit} disabled={!newHabit.trim()} className="btn-secondary px-2.5" aria-label="Add habit">
            <Plus className="w-4 h-4" />
          </button>
        </div>
        {habitsError && <p className="text-red-500 text-xs mt-1">{habitsError}</p>}
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button type="submit" disabled={isSaving} className="btn-primary">{isSaving ? 'Saving…' : 'Save changes'}</button>
      </div>
    </form>
  );
}
