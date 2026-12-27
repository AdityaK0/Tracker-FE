import { ArrowUpRight, Check, Lightbulb, MessageCircle, TrendingDown, TrendingUp, Search } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { cn } from '../../utils/cn';
import TrackerChangeCard from './TrackerChangeCard';

const MOOD = {
  great: { label: 'Great week', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: TrendingUp },
  steady: { label: 'Steady', className: 'bg-zinc-50 text-zinc-700 border-zinc-200', icon: ArrowUpRight },
  struggling: { label: 'Struggling', className: 'bg-amber-50 text-amber-800 border-amber-200', icon: TrendingDown },
};

function Section({ title, icon: Icon, points, tone }) {
  if (!points?.length) return null;
  return (
    <div>
      <p className={cn('flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest mb-2',
        tone === 'good' ? 'text-emerald-700' : tone === 'bad' ? 'text-red-600' : 'text-[#888888]')}>
        <Icon className="w-3 h-3" /> {title}
      </p>
      <ul className="space-y-2">
        {points.map((p, i) => (
          <li key={i} className="text-sm leading-snug">
            <span className="font-semibold text-[#111111]">{p.title}</span>
            <span className="text-[#555555]"> · {p.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A saved AI weekly review: mood, headline, wins/slips/patterns, one suggestion and
// (optionally) a tracker change the user can apply.
export default function WeeklyReviewCard({ review, onApply, onDismiss, onDiscuss, isBusy }) {
  const { content, stats } = review;
  const mood = MOOD[content.mood] ?? MOOD.steady;
  const MoodIcon = mood.icon;
  const change = stats?.change_points;

  return (
    <article className="card p-5" style={{ boxShadow: '3px 3px 0 0 rgba(0,0,0,0.8)' }} aria-label="Weekly review">
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <span className={cn('inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 border rounded', mood.className)}>
          <MoodIcon className="w-3 h-3" /> {mood.label}
        </span>
        <span className="text-[11px] text-[#888888]">
          {format(parseISO(review.period_start), 'MMM d')} – {format(parseISO(review.period_end), 'MMM d')}
        </span>
        {stats?.period && (
          <span className="text-[11px] text-[#555555] tabular-nums ml-auto">
            <span className="font-semibold text-[#111111]">{stats.period.completion_percent}%</span> done
            {change !== null && change !== undefined && (
              <span className={cn('ml-1', change > 0 ? 'text-emerald-700' : change < 0 ? 'text-red-600' : 'text-[#888888]')}>
                ({change > 0 ? '+' : ''}{change} pts vs previous week)
              </span>
            )}
          </span>
        )}
      </div>

      <h3 className="text-lg font-bold text-[#111111] leading-snug mb-4" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>
        {content.headline}
      </h3>

      <div className="grid gap-5 sm:grid-cols-3">
        <Section title="What went well" icon={Check} points={content.wins} tone="good" />
        <Section title="What slipped" icon={TrendingDown} points={content.slips} tone="bad" />
        <Section title="Patterns" icon={Search} points={content.patterns} />
      </div>

      <div className="mt-5 border border-[#111111] rounded-md p-3 bg-[#FAFAFA]">
        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-widest text-[#111111] mb-1">
          <Lightbulb className="w-3 h-3" /> Try next week
        </p>
        <p className="text-sm font-semibold text-[#111111]">{content.suggestion.title}</p>
        <p className="text-sm text-[#555555]">{content.suggestion.detail}</p>
      </div>

      {review.proposal && (
        <div className="mt-3 -ml-8">
          <TrackerChangeCard
            proposal={review.proposal}
            isBusy={isBusy}
            onApply={() => onApply(review)}
            onDismiss={() => onDismiss(review)}
          />
        </div>
      )}

      <div className="flex items-center justify-between mt-4">
        <p className="text-[10px] text-[#AAAAAA]">Generated from your check-ins and notes. Not medical advice.</p>
        {review.conversation_id && (
          <button onClick={() => onDiscuss(review)} className="btn-ghost text-xs px-2 py-1">
            <MessageCircle className="w-3.5 h-3.5" /> Ask a follow-up
          </button>
        )}
      </div>
    </article>
  );
}
