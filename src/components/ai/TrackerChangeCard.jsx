import { ArrowRight, Check, Minus, Plus } from 'lucide-react';
import { cn } from '../../utils/cn';

const STATUS_LABEL = {
  applied: 'Applied',
  dismissed: 'Dismissed',
  superseded: 'Replaced by a newer suggestion',
};

// Before/after view of a proposed change to an existing tracker. Nothing changes until Apply.
export default function TrackerChangeCard({ proposal, onApply, onDismiss, isBusy }) {
  const { summary, revision, before } = proposal.payload;
  const kept = new Map(revision.habits.filter(h => h.habit_id != null).map(h => [h.habit_id, h.name]));
  const hasAdded = revision.habits.some(h => h.habit_id == null);
  const removed = before.habits.filter(h => !kept.has(h.habit_id));
  const beforeNames = new Map(before.habits.map(h => [h.habit_id, h.name]));
  const pending = proposal.status === 'pending';

  return (
    <div className="card p-4 ml-8 text-sm" aria-label="Proposed change">
      <p className="section-label mb-2">Suggested change</p>
      <p className="text-[#333333]">{summary}</p>

      {revision.name && (
        <p className="flex flex-wrap items-center gap-1.5 mt-3 text-xs">
          <span className="text-zinc-400">Name</span>
          <span className="line-through text-zinc-400">{before.name}</span>
          <ArrowRight className="w-3 h-3 text-zinc-400" />
          <span className="font-medium text-[#111111]">{revision.name}</span>
        </p>
      )}
      {revision.duration_days != null && (
        <p className="flex flex-wrap items-center gap-1.5 mt-2 text-xs">
          <span className="text-zinc-400">Duration</span>
          <span className="line-through text-zinc-400">{before.duration_days} days</span>
          <ArrowRight className="w-3 h-3 text-zinc-400" />
          <span className="font-medium text-[#111111]">{revision.duration_days} days</span>
        </p>
      )}
      {revision.description !== null && revision.description !== undefined && (
        <p className="mt-2 text-xs"><span className="text-zinc-400">Description</span> <span className="text-[#111111]">{revision.description || '(removed)'}</span></p>
      )}

      <ul className="mt-3 space-y-1">
        {revision.habits.map((habit, index) => {
          if (habit.habit_id == null) {
            return (
              <li key={`new-${index}`} className="flex items-center gap-2">
                <Plus className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
                <span className="text-[#111111]">{habit.name}</span>
                {habit.kind && habit.kind !== 'check' && habit.target && (
                  <span className="text-[10px] text-[#555555] bg-[#F2F2F2] border border-[#E5E5E5] rounded px-1.5">
                    {habit.target} {habit.kind === 'duration' ? 'min' : (habit.unit || '')} / day
                  </span>
                )}
                <span className="text-xs text-emerald-700">new</span>
              </li>
            );
          }
          const previous = beforeNames.get(habit.habit_id);
          return (
            <li key={habit.habit_id} className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" aria-hidden="true" />
              <span className="text-[#111111]">{habit.name}</span>
              {habit.kind && habit.kind !== 'check' && habit.target && (
                <span className="text-[10px] text-[#555555] bg-[#F2F2F2] border border-[#E5E5E5] rounded px-1.5">
                  {habit.target} {habit.kind === 'duration' ? 'min' : (habit.unit || '')} / day
                </span>
              )}
              {previous && previous !== habit.name && <span className="text-xs text-zinc-400">(was “{previous}”)</span>}
            </li>
          );
        })}
        {removed.map(habit => (
          <li key={habit.habit_id} className="flex items-center gap-2">
            <Minus className="w-3.5 h-3.5 text-red-500 flex-shrink-0" aria-hidden="true" />
            <span className="line-through text-zinc-400">{habit.name}</span>
            <span className="text-xs text-red-500">removed</span>
          </li>
        ))}
      </ul>

      {hasAdded && pending && (
        <p className="text-xs text-zinc-500 mt-3">New habits count from today. Past days aren't counted as missed.</p>
      )}
      {removed.length > 0 && pending && (
        <p className="text-xs text-zinc-500 mt-3">
          Removing a habit deletes its check-ins. Finished days stay recorded in the tracker's history.
        </p>
      )}

      {pending ? (
        <div className="flex gap-2 mt-3">
          <button onClick={onApply} disabled={isBusy} className="btn-primary">{isBusy ? 'Applying…' : 'Apply changes'}</button>
          <button onClick={onDismiss} disabled={isBusy} className="btn-secondary">Dismiss</button>
        </div>
      ) : (
        <p className={cn('text-xs mt-3 font-medium', proposal.status === 'applied' ? 'text-emerald-700' : 'text-zinc-400')}>
          {STATUS_LABEL[proposal.status] ?? proposal.status}
        </p>
      )}
    </div>
  );
}
