import { HABIT_KINDS } from '../../utils/habits';
import { cn } from '../../utils/cn';

// Compact control for a habit's type: Check / Count / Minutes, plus a daily target (and unit for counts).
export default function HabitTypePicker({ value, onChange, idPrefix = 'habit', compact = false }) {
  const kind = value?.kind || 'check';
  const set = (patch) => onChange({ kind, target: value?.target ?? '', unit: value?.unit ?? '', ...patch });

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', compact && 'text-xs')}>
      <div role="radiogroup" aria-label="Habit type" className="inline-flex border border-[#E5E5E5] rounded-md overflow-hidden">
        {HABIT_KINDS.map(option => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={kind === option.value}
            onClick={() => set({ kind: option.value, target: option.value === 'check' ? '' : (value?.target || (option.value === 'duration' ? 10 : 1)) })}
            className={cn(
              'px-2 py-1 text-[11px] font-medium transition-colors',
              kind === option.value ? 'bg-[#111111] text-white' : 'bg-white text-[#555555] hover:bg-[#F2F2F2]',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
      {kind !== 'check' && (
        <>
          <input
            id={`${idPrefix}-target`}
            aria-label="Daily target"
            type="number"
            min={1}
            max={100000}
            value={value?.target ?? ''}
            onChange={e => set({ target: e.target.value })}
            className="input-base w-16 py-1 px-2 text-xs"
          />
          {kind === 'count' ? (
            <input
              aria-label="Unit"
              placeholder="unit"
              maxLength={20}
              value={value?.unit ?? ''}
              onChange={e => set({ unit: e.target.value })}
              className="input-base w-20 py-1 px-2 text-xs"
            />
          ) : (
            <span className="text-[11px] text-[#888888]">min / day</span>
          )}
        </>
      )}
    </div>
  );
}
