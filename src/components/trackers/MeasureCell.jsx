import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, Check } from 'lucide-react';
import { cn } from '../../utils/cn';
import { unitLabel } from '../../utils/habits';

// Grid cell for count/duration habits: shows "6/8" with a fill bar; click to log an amount.
export default function MeasureCell({ habit, value = 0, done, editable, disabled, lockedTitle, onSave }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value ?? 0));
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const popRef = useRef(null);
  const pct = Math.min(100, Math.round(((value || 0) / habit.target) * 100));
  const unit = unitLabel(habit);
  const step = habit.kind === 'duration' ? 5 : 1;

  useEffect(() => { if (!open) setDraft(String(value ?? 0)); }, [value, open]);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const width = 208;
    setPos({
      top: Math.min(rect.bottom + 6, window.innerHeight - 170),
      left: Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8)),
    });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (!popRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    const onScroll = () => setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
    };
  }, [open]);

  const save = (next) => {
    const amount = Math.max(0, Math.min(100000, Math.round(Number(next) || 0)));
    onSave(amount);
    setOpen(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => editable && !disabled && setOpen(o => !o)}
        disabled={!editable || disabled}
        title={editable ? `Log ${habit.name}` : lockedTitle}
        aria-label={`${habit.name}: ${value || 0} of ${habit.target} ${unit}`}
        className={cn(
          'relative w-14 h-6 mx-auto flex items-center justify-center overflow-hidden border text-[10px] tabular-nums transition-colors',
          !editable
            ? 'border-[#E5E5E5] bg-[#FAFAFA] text-[#999999] cursor-not-allowed'
            : done
              ? 'border-[#111111] bg-[#111111] text-white hover:bg-[#2A2A2A]'
              : 'border-[#E5E5E5] bg-white text-[#333333] hover:border-[#999999]',
        )}
      >
        {!done && pct > 0 && (
          <span
            aria-hidden="true"
            className={cn('absolute left-0 bottom-0 h-full', editable ? 'bg-[#111111]/10' : 'bg-[#D4D4D4]/50')}
            style={{ width: `${pct}%` }}
          />
        )}
        <span className="relative font-medium">
          {done && <Check className="inline w-2.5 h-2.5 mr-0.5 -mt-px" />}
          {value || 0}/{habit.target}
        </span>
      </button>

      {open && pos && createPortal(
        <div
          ref={popRef}
          role="dialog"
          aria-label={`Log ${habit.name}`}
          className="fixed z-[60] w-52 bg-white border border-[#111111] rounded-md p-3 text-left"
          style={{ top: pos.top, left: pos.left, boxShadow: '3px 3px 0 0 rgba(0,0,0,0.8)' }}
        >
          <p className="text-xs font-semibold text-[#111111] truncate">{habit.name}</p>
          <p className="text-[10px] text-[#888888] mb-2">Target {habit.target} {unit} / day</p>
          <form
            onSubmit={(e) => { e.preventDefault(); save(draft); }}
            className="flex items-center gap-1.5"
          >
            <button type="button" className="btn-secondary p-1.5" aria-label="Decrease"
              onClick={() => setDraft(d => String(Math.max(0, (Number(d) || 0) - step)))}>
              <Minus className="w-3 h-3" />
            </button>
            <input
              autoFocus
              type="number"
              min={0}
              aria-label="Amount"
              value={draft}
              onChange={e => setDraft(e.target.value)}
              className="input-base w-full py-1 px-2 text-center text-sm tabular-nums"
            />
            <button type="button" className="btn-secondary p-1.5" aria-label="Increase"
              onClick={() => setDraft(d => String((Number(d) || 0) + step))}>
              <Plus className="w-3 h-3" />
            </button>
          </form>
          <div className="flex gap-1.5 mt-2">
            <button type="button" onClick={() => save(draft)} className="btn-primary flex-1 text-xs py-1">Save</button>
            <button type="button" onClick={() => save(habit.target)} className="btn-secondary flex-1 text-xs py-1">
              Hit target
            </button>
          </div>
          {(value || 0) > 0 && (
            <button type="button" onClick={() => save(0)} className="text-[10px] text-[#888888] hover:text-red-600 mt-2">
              Clear
            </button>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
