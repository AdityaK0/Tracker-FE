import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, CornerDownLeft, MessageSquareText, Sparkles, X } from 'lucide-react';
import { aiApi, apiErrorMessage } from '../../api/endpoints';
import { useAuth } from '../../contexts/AuthContext';
import { useAIConfig } from '../../hooks/useAIConfig';
import { toast } from '../ui/Toaster';
import { cn } from '../../utils/cn';

const EXAMPLES = [
  'Walked 8k steps and read 20 pages',
  'Drank 6 glasses of water, meditated 15 min',
  'Skipped the gym, knee was sore',
];

// Opens on Ctrl/⌘+J or via openCheckIn() from utils/checkIn.

function amount(u, which) {
  const value = which === 'before' ? u.before_value : u.value;
  const unit = u.kind === 'duration' ? 'min' : (u.unit || '');
  return `${value ?? 0}/${u.target} ${unit}`.trim();
}

function UpdateRow({ update, checked, onToggle }) {
  const measurable = update.kind !== 'check' && update.target;
  return (
    <label className={cn(
      'flex items-start gap-2.5 px-3 py-2 border rounded-md cursor-pointer transition-colors',
      checked ? 'border-[#111111] bg-white' : 'border-[#E5E5E5] bg-[#FAFAFA] opacity-60',
    )}>
      <input type="checkbox" checked={checked} onChange={onToggle} className="mt-1 accent-[#111111]" aria-label={`Apply ${update.habit_name}`} />
      <div className="flex-1 min-w-0">
        <p className="text-sm text-[#111111] font-medium truncate">{update.habit_name}</p>
        <p className="text-[11px] text-[#888888] truncate">{update.tracker_name}</p>
      </div>
      <div className="flex items-center gap-1.5 text-xs flex-shrink-0 mt-0.5">
        {measurable ? (
          <>
            <span className="text-zinc-400 tabular-nums">{amount(update, 'before')}</span>
            <ArrowRight className="w-3 h-3 text-zinc-400" />
            <span className={cn('font-semibold tabular-nums', update.done ? 'text-emerald-700' : 'text-[#111111]')}>
              {amount(update, 'after')}
            </span>
          </>
        ) : (
          <span className={cn(
            'px-1.5 py-0.5 rounded font-semibold',
            update.done ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600',
          )}>
            {update.done ? 'Done' : 'Skipped'}
          </span>
        )}
      </div>
    </label>
  );
}

export default function AICheckInModal() {
  const { isAuthenticated } = useAuth();
  const { enabled } = useAIConfig();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [result, setResult] = useState(null);       // conversation with current_proposal
  const [excluded, setExcluded] = useState(new Set());
  const [excludedNotes, setExcludedNotes] = useState(new Set());
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setOpen(o => !o);
      }
    };
    const onOpen = (e) => {
      setOpen(true);
      if (e.detail?.text) setText(e.detail.text);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('open-checkin', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('open-checkin', onOpen);
    };
  }, []);

  const close = () => {
    setOpen(false);
    setTimeout(() => { setText(''); setResult(null); setExcluded(new Set()); setExcludedNotes(new Set()); }, 200);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const { data: today } = useQuery({
    queryKey: ['check-in-today'],
    queryFn: aiApi.checkInToday,
    enabled: open && isAuthenticated && enabled,
    staleTime: 10_000,
  });

  const createMutation = useMutation({
    mutationFn: (clarification) => aiApi.createCheckIn(
      text.trim(), typeof clarification === 'string' ? { clarification } : undefined,
    ),
    onSuccess: (conversation) => {
      setResult(conversation);
      setExcluded(new Set());
      setExcludedNotes(new Set());
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Couldn't read that. Try again.")),
  });

  const proposal = result?.current_proposal;
  const payload = proposal?.payload;

  const applyMutation = useMutation({
    mutationFn: () => {
      const include = payload.updates.map((_, i) => i).filter(i => !excluded.has(i));
      const includeNotes = payload.notes.map((_, i) => i).filter(i => !excludedNotes.has(i));
      return aiApi.applyCheckIn(result.id, proposal.id, include, includeNotes);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['tracker'] });
      qc.invalidateQueries({ queryKey: ['trackers'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['insights'] });
      qc.invalidateQueries({ queryKey: ['check-in-today'] });
      const parts = [];
      if (data.applied.length) parts.push(`${data.applied.length} check-in${data.applied.length > 1 ? 's' : ''}`);
      if (data.notes_saved.length) parts.push(`${data.notes_saved.length} note${data.notes_saved.length > 1 ? 's' : ''}`);
      if (data.failed.length) toast.error(`${data.failed.length} couldn't be saved: ${data.failed[0].message}`);
      if (parts.length) toast.success(`Logged ${parts.join(' and ')}`);
      close();
    },
    onError: (error) => toast.error(apiErrorMessage(error, "Couldn't save the check-in")),
  });

  const dismiss = () => {
    if (proposal) aiApi.dismissCheckIn(result.id, proposal.id).catch(() => {});
    setResult(null);
  };

  const habitCount = useMemo(
    () => (today?.trackers ?? []).reduce((n, t) => n + t.habits.length, 0),
    [today],
  );
  const selectedCount = payload
    ? payload.updates.length - excluded.size + payload.notes.length - excludedNotes.size
    : 0;

  if (!isAuthenticated || !enabled) return null;

  const toggle = (setter) => (i) => setter(prev => {
    const next = new Set(prev);
    if (next.has(i)) next.delete(i); else next.add(i);
    return next;
  });

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4">
          <motion.div
            className="fixed inset-0 bg-black/25 backdrop-blur-sm"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={close}
          />
          <motion.div
            role="dialog"
            aria-label="Check in with AI"
            className="relative w-full max-w-lg bg-white border border-[#111111] rounded-md overflow-hidden z-10"
            style={{ boxShadow: '4px 4px 0 0 rgba(0,0,0,0.85)' }}
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18 }}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-[#E5E5E5]">
              <div className="w-6 h-6 bg-[#111111] flex items-center justify-center" style={{ borderRadius: 4 }}>
                <Sparkles className="w-3.5 h-3.5 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-bold text-[#111111]" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>Check in with AI</p>
                <p className="text-[11px] text-[#888888]">Tell me what you did today. I'll tick the right boxes.</p>
              </div>
              <button onClick={close} className="btn-ghost p-1.5" aria-label="Close"><X className="w-4 h-4" /></button>
            </div>

            {!payload ? (
              <form
                className="p-4 space-y-3"
                onSubmit={(e) => { e.preventDefault(); if (text.trim()) createMutation.mutate(); }}
              >
                <textarea
                  ref={inputRef}
                  value={text}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) createMutation.mutate(); } }}
                  rows={3}
                  maxLength={2000}
                  disabled={createMutation.isPending}
                  aria-label="What did you do today?"
                  placeholder="e.g. Ran 5k, drank 6 glasses of water, no journaling: long day at work"
                  className="input-base resize-none text-sm"
                />
                <div className="flex flex-wrap gap-1.5">
                  {EXAMPLES.map(example => (
                    <button key={example} type="button" onClick={() => setText(example)}
                      className="text-[11px] px-2 py-1 border border-[#E5E5E5] hover:border-[#111111] rounded text-[#555555]">
                      {example}
                    </button>
                  ))}
                </div>
                {today && (
                  today.trackers.length ? (
                    <p className="text-[11px] text-[#AAAAAA]">
                      {habitCount} habit{habitCount !== 1 ? 's' : ''} across {today.trackers.length} tracker{today.trackers.length !== 1 ? 's' : ''} today:{' '}
                      {today.trackers.flatMap(t => t.habits.map(h => h.name)).slice(0, 8).join(', ')}
                      {habitCount > 8 ? '…' : ''}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-700">No trackers are running today, so there's nothing to check in to.</p>
                  )
                )}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-[#AAAAAA] flex items-center gap-1">
                    <CornerDownLeft className="w-3 h-3" /> to send · Ctrl/⌘ J to open anywhere
                  </span>
                  <button type="submit" disabled={!text.trim() || createMutation.isPending || today?.trackers.length === 0} className="btn-primary text-xs">
                    {createMutation.isPending ? 'Reading your day…' : 'Check in'}
                  </button>
                </div>
              </form>
            ) : payload.clarify ? (
              <div className="p-4 space-y-3">
                <p className="text-sm font-semibold text-[#111111]">🤔 {payload.clarify.question}</p>
                <div className="flex flex-col gap-1.5">
                  {payload.clarify.options.map(option => (
                    <button
                      key={option}
                      type="button"
                      disabled={createMutation.isPending}
                      onClick={() => createMutation.mutate(option)}
                      className="text-left text-sm px-3 py-2 border border-[#E5E5E5] hover:border-[#111111] rounded-md"
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <div className="flex justify-between">
                  <button type="button" onClick={dismiss} className="btn-secondary text-xs">Edit message</button>
                  {createMutation.isPending && <span className="text-xs text-[#888888]">Reading your day…</span>}
                </div>
              </div>
            ) : (
              <div className="p-4 space-y-3">
                <p className="text-sm text-[#333333]">{payload.summary}</p>

                {payload.updates.length > 0 && (
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {payload.updates.map((u, i) => (
                      <UpdateRow key={`${u.tracker_id}-${u.habit_id}`} update={u} checked={!excluded.has(i)} onToggle={() => toggle(setExcluded)(i)} />
                    ))}
                  </div>
                )}

                {payload.notes.map((n, i) => (
                  <label key={n.tracker_id} className={cn(
                    'flex items-start gap-2.5 px-3 py-2 border rounded-md cursor-pointer',
                    excludedNotes.has(i) ? 'border-[#E5E5E5] opacity-60' : 'border-[#111111]',
                  )}>
                    <input type="checkbox" checked={!excludedNotes.has(i)} onChange={() => toggle(setExcludedNotes)(i)} className="mt-1 accent-[#111111]" aria-label={`Save note for ${n.tracker_name}`} />
                    <MessageSquareText className="w-3.5 h-3.5 text-[#888888] mt-0.5 flex-shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#888888]">Day note · {n.tracker_name}</p>
                      <p className="text-sm text-[#111111]">“{n.text}”</p>
                    </div>
                  </label>
                ))}

                {payload.unmatched.length > 0 && (
                  <p className="text-[11px] text-[#888888]">
                    Not matched to a habit: {payload.unmatched.join(', ')}
                  </p>
                )}
                {payload.updates.length === 0 && payload.notes.length === 0 && (
                  <p className="text-sm text-[#888888]">Nothing matched today's habits. Try naming the habit.</p>
                )}

                <div className="flex justify-between gap-2 pt-1">
                  <button type="button" onClick={dismiss} className="btn-secondary text-xs">Edit message</button>
                  <button
                    type="button"
                    onClick={() => applyMutation.mutate()}
                    disabled={selectedCount === 0 || applyMutation.isPending}
                    className="btn-primary text-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {applyMutation.isPending ? 'Saving…' : `Apply ${selectedCount}`}
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
