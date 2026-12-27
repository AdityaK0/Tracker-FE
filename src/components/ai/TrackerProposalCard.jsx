import { useState } from 'react';
import { motion } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { Calendar, Clock, MessageSquare, Pencil, RotateCcw, Square, Target } from 'lucide-react';
import { formatLocalDate, parseLocalDate, todayYMD } from '../../utils/date';
import TrackerProposalEditor from './TrackerProposalEditor';
import { targetLabel } from '../../utils/habits';

export default function TrackerProposalCard({
  proposal, onCreate, onSave, onAskChange, onStartOver, isCreating, isSaving, disabled,
}) {
  const [editing, setEditing] = useState(false);
  const plan = proposal.payload;
  const endDate = format(addDays(parseLocalDate(plan.start_date), plan.duration_days - 1), 'MMM d, yyyy');
  const startInPast = plan.start_date < todayYMD();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="card p-5 ml-8"
      aria-label="Proposed tracker"
    >
      <div className="flex items-center justify-between mb-3">
        <p className="section-label">Your tracker</p>
        <span className="text-[10px] text-zinc-400">
          Draft {proposal.version}{proposal.source === 'user' ? ' · edited by you' : ''}
        </span>
      </div>

      {editing ? (
        <TrackerProposalEditor
          proposal={plan}
          isSaving={isSaving}
          onCancel={() => setEditing(false)}
          onSave={async (payload) => {
            const saved = await onSave(payload);
            if (saved) setEditing(false);
          }}
        />
      ) : (
        <>
          <h2 className="text-lg font-bold text-[#111111] leading-tight" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
            {plan.name}
          </h2>
          {plan.description && <p className="text-sm text-[#555555] mt-1">{plan.description}</p>}

          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-[#555555]">
            <span className="flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-zinc-400" />{plan.duration_days} days</span>
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              {formatLocalDate(plan.start_date)} – {endDate}
            </span>
          </div>

          <p className="section-label mt-4 mb-2">Daily habits</p>
          <ul className="space-y-1.5">
            {plan.habits.map(habit => (
              <li key={habit.position} className="flex items-center gap-2 text-sm text-[#111111]">
                <Square className="w-4 h-4 text-zinc-300 flex-shrink-0" aria-hidden="true" />
                {habit.name}
                {targetLabel(habit) && (
                  <span className="text-[10px] font-medium text-[#555555] bg-[#F2F2F2] border border-[#E5E5E5] rounded px-1.5 py-0.5">
                    {targetLabel(habit)} / day
                  </span>
                )}
              </li>
            ))}
          </ul>

          {startInPast && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 px-2.5 py-1.5 mt-4" style={{ borderRadius: '4px' }}>
              The start date has passed. Customize it before creating the tracker.
            </p>
          )}

          <p className="text-sm text-[#111111] font-medium mt-4">Does this look right?</p>
          <div className="flex flex-wrap gap-2 mt-3">
            <button onClick={onCreate} disabled={disabled || isCreating || startInPast} className="btn-primary">
              <Target className="w-3.5 h-3.5" />
              {isCreating ? 'Creating…' : 'Create tracker'}
            </button>
            <button onClick={() => setEditing(true)} disabled={disabled || isCreating} className="btn-secondary">
              <Pencil className="w-3.5 h-3.5" /> Customize
            </button>
            <button onClick={onAskChange} disabled={disabled || isCreating} className="btn-ghost">
              <MessageSquare className="w-3.5 h-3.5" /> Tell AI what to change
            </button>
            <button onClick={onStartOver} disabled={isCreating} className="btn-ghost text-zinc-400">
              <RotateCcw className="w-3.5 h-3.5" /> Start over
            </button>
          </div>
        </>
      )}
    </motion.div>
  );
}
