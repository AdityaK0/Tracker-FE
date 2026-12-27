import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft, Sparkles, TrendingUp, TrendingDown, Minus, CalendarCheck, Flame, Trophy, Target, Table2, LineChart,
} from 'lucide-react';
import { aiApi, apiErrorMessage, trackersApi } from '../../api/endpoints';
import { useAIConfig } from '../../hooks/useAIConfig';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import TrendChart from '../../components/charts/TrendChart';
import ColumnChart from '../../components/charts/ColumnChart';
import DayStrip from '../../components/charts/DayStrip';
import WeeklyReviewCard from '../../components/ai/WeeklyReviewCard';
import TrackerAssistantPanel from '../../components/ai/TrackerAssistantPanel';
import { toast } from '../../components/ui/Toaster';
import { cn } from '../../utils/cn';

function StatTile({ label, value, sub, icon: Icon, delta }) {
  return (
    <div className="card px-4 py-3">
      <p className="flex items-center gap-1.5 text-[11px] text-[#888888]"><Icon className="w-3 h-3" />{label}</p>
      <p className="text-2xl font-bold text-[#111111] tabular-nums mt-1 leading-none" style={{ fontFamily: "'Space Grotesk', sans-serif" }}>{value}</p>
      {delta !== undefined && delta !== null ? (
        <p className={cn('text-[11px] mt-1 tabular-nums flex items-center gap-0.5',
          delta > 0 ? 'text-emerald-700' : delta < 0 ? 'text-red-600' : 'text-[#888888]')}>
          {delta > 0 ? <TrendingUp className="w-3 h-3" /> : delta < 0 ? <TrendingDown className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
          {delta > 0 ? '+' : ''}{delta} pts vs previous 7 days
        </p>
      ) : sub ? <p className="text-[11px] text-[#AAAAAA] mt-1">{sub}</p> : null}
    </div>
  );
}

const TONE = {
  positive: { icon: TrendingUp, className: 'text-emerald-700', label: 'Good' },
  negative: { icon: TrendingDown, className: 'text-red-600', label: 'Watch' },
  neutral: { icon: Minus, className: 'text-[#888888]', label: 'Info' },
};

function Card({ title, subtitle, action, children, className }) {
  return (
    <section className={cn('card p-4', className)}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-xs font-semibold text-[#111111] uppercase tracking-wider">{title}</h2>
          {subtitle && <p className="text-[11px] text-[#AAAAAA] mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function InsightsPage() {
  const { id } = useParams();
  const trackerId = parseInt(id, 10);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { enabled: aiEnabled } = useAIConfig();
  const [showTable, setShowTable] = useState(false);
  const [assistant, setAssistant] = useState({ open: false, conversationId: null });
  const [reviewIndex, setReviewIndex] = useState(0);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['insights', trackerId],
    queryFn: () => trackersApi.insights(trackerId),
  });
  const { data: reviews = [] } = useQuery({
    queryKey: ['reviews', trackerId],
    queryFn: () => aiApi.listReviews(trackerId),
    enabled: aiEnabled,
  });

  const generate = useMutation({
    mutationFn: () => aiApi.generateReview(trackerId),
    onSuccess: (review) => {
      qc.setQueryData(['reviews', trackerId], (old = []) => [review, ...old]);
      setReviewIndex(0);
      toast.success('Weekly review ready');
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Couldn't generate the review")),
  });

  const proposalAction = useMutation({
    mutationFn: ({ review, action }) => action === 'apply'
      ? aiApi.applyTrackerProposal(trackerId, review.conversation_id, review.proposal.id)
      : aiApi.dismissTrackerProposal(trackerId, review.conversation_id, review.proposal.id),
    onSuccess: (_conversation, { action }) => {
      qc.invalidateQueries({ queryKey: ['reviews', trackerId] });
      if (action === 'apply') {
        qc.invalidateQueries({ queryKey: ['tracker', trackerId] });
        qc.invalidateQueries({ queryKey: ['insights', trackerId] });
        qc.invalidateQueries({ queryKey: ['trackers'] });
        toast.success('Tracker updated');
      }
    },
    onError: (err) => toast.error(apiErrorMessage(err, "Couldn't update the tracker")),
  });

  if (isLoading) return <LoadingSpinner />;
  if (isError || !data) {
    return <p className="text-sm text-red-600">{apiErrorMessage(error, "Couldn't load insights.")}</p>;
  }

  const { tracker, progress, series, weekly, weekdays, habits, trend, highlights } = data;
  const review = reviews[reviewIndex];
  const finishedDays = series.filter(p => !p.in_progress).length;

  const weeklyData = weekly.map(w => ({
    key: w.week, label: `W${w.week}`, value: w.completion_percent,
    detail: `Week ${w.week} · ${w.complete_days}/${w.days_counted} complete days`,
  }));
  const bestWeek = Math.max(...weekly.map(w => w.completion_percent), -1);
  weeklyData.forEach(w => { w.highlight = w.value === bestWeek || w === weeklyData[weeklyData.length - 1]; });

  const weekdayData = weekdays.weekdays.map(w => ({
    key: w.short, label: w.short, value: w.days_counted ? w.completion_percent : null,
    detail: `${w.weekday}s · ${w.days_counted} day${w.days_counted !== 1 ? 's' : ''} counted`,
    highlight: w.weekday === weekdays.best || w.weekday === weekdays.worst,
  }));

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-start gap-3">
        <button onClick={() => navigate(`/trackers/${trackerId}`)} className="btn-ghost p-1.5 mt-0.5" aria-label="Back to tracker">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-[#AAAAAA]">Insights</p>
          <h1 className="page-title truncate">{tracker.name}</h1>
        </div>
        {aiEnabled && (
          <button onClick={() => setAssistant({ open: true, conversationId: null })} className="btn-secondary text-xs px-2.5 py-1.5">
            <Sparkles className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Ask AI</span>
          </button>
        )}
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Overall completion" value={`${progress.completion_percent}%`} sub={`${progress.days_elapsed} of ${tracker.duration_days} days`} icon={Target} />
        <StatTile label="Last 7 days" value={`${trend.recent.completion_percent}%`} delta={trend.change_points} icon={LineChart} />
        <StatTile label="Complete days" value={progress.complete_days} sub="every habit done" icon={CalendarCheck} />
        <StatTile label="Streak" value={`${progress.current_streak}d`} sub={`best ${progress.longest_streak}d`} icon={progress.current_streak ? Flame : Trophy} />
      </div>

      {/* AI weekly review */}
      {aiEnabled && (
        <section aria-label="AI weekly review">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-xs font-semibold text-[#111111] uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> AI weekly review
              </h2>
              <p className="text-[11px] text-[#AAAAAA] mt-0.5">The AI reads your last 7 days and notes, then suggests one change.</p>
            </div>
            <div className="flex items-center gap-2">
              {reviews.length > 1 && (
                <select
                  aria-label="Past reviews"
                  value={reviewIndex}
                  onChange={e => setReviewIndex(Number(e.target.value))}
                  className="input-base py-1 text-xs w-auto"
                >
                  {reviews.map((r, i) => (
                    <option key={r.id} value={i}>{i === 0 ? 'Latest' : r.period_start} · {r.content.headline.slice(0, 28)}</option>
                  ))}
                </select>
              )}
              <button
                onClick={() => generate.mutate()}
                disabled={generate.isPending || finishedDays === 0}
                className="btn-primary text-xs"
                title={finishedDays === 0 ? 'Available after the first full day' : undefined}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {generate.isPending ? 'Reviewing your week…' : reviews.length ? 'New review' : 'Generate review'}
              </button>
            </div>
          </div>
          {review ? (
            <WeeklyReviewCard
              review={review}
              isBusy={proposalAction.isPending}
              onApply={(r) => proposalAction.mutate({ review: r, action: 'apply' })}
              onDismiss={(r) => proposalAction.mutate({ review: r, action: 'dismiss' })}
              onDiscuss={(r) => setAssistant({ open: true, conversationId: r.conversation_id })}
            />
          ) : (
            <div className="border border-dashed border-[#D4D4D4] rounded-md p-6 text-center">
              <p className="text-sm text-[#555555]">
                {finishedDays === 0 ? 'Your first review unlocks after one full day of tracking.' : 'No review yet. Generate one to see wins, slips and a suggestion for next week.'}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Highlights */}
      {highlights.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-2">
          {highlights.map(h => {
            const tone = TONE[h.tone] ?? TONE.neutral;
            const Icon = tone.icon;
            return (
              <div key={h.kind} className="flex items-start gap-2.5 border border-[#E5E5E5] rounded-md px-3 py-2.5 bg-white">
                <Icon className={cn('w-4 h-4 mt-0.5 flex-shrink-0', tone.className)} aria-label={tone.label} />
                <div>
                  <p className="text-sm font-semibold text-[#111111]">{h.title}</p>
                  <p className="text-xs text-[#888888]">{h.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Daily trend */}
      <Card
        title="Daily completion"
        subtitle={`% of habits done each finished day · ${finishedDays} day${finishedDays !== 1 ? 's' : ''}`}
        action={(
          <button onClick={() => setShowTable(t => !t)} className="btn-ghost text-xs px-2 py-1" aria-pressed={showTable}>
            {showTable ? <LineChart className="w-3.5 h-3.5" /> : <Table2 className="w-3.5 h-3.5" />}
            {showTable ? 'Chart' : 'Table'}
          </button>
        )}
      >
        {showTable ? (
          <div className="max-h-64 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="text-left text-[#888888] border-b border-[#E5E5E5]">
                  <th className="py-1.5 font-medium">Day</th><th className="font-medium">Date</th>
                  <th className="font-medium text-right">Completion</th><th className="font-medium text-right">Note</th>
                </tr>
              </thead>
              <tbody>
                {series.map(p => (
                  <tr key={p.day} className="border-b border-[#F5F5F5]">
                    <td className="py-1.5 tabular-nums">{p.day}</td>
                    <td className="tabular-nums text-[#555555]">{p.date}</td>
                    <td className="text-right tabular-nums font-medium">{p.in_progress ? 'in progress' : `${p.completion_percent}%`}</td>
                    <td className="text-right">{p.has_note ? '✓' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <TrendChart points={series} />
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card title="By weekday" subtitle={weekdays.best ? `Best ${weekdays.best} · toughest ${weekdays.worst}` : 'Needs a few finished days'}>
          <ColumnChart data={weekdayData} ariaLabel="Completion by weekday" />
        </Card>
        <Card title="By week" subtitle="Completion per 7-day week">
          {weeklyData.length ? (
            <ColumnChart data={weeklyData} ariaLabel="Completion by week" />
          ) : <p className="text-xs text-[#AAAAAA] py-12 text-center">No finished weeks yet</p>}
        </Card>
      </div>

      {/* Day strip */}
      <Card title="Every day at a glance" subtitle="Darker = more habits done">
        <DayStrip points={series} />
      </Card>

      {/* Habit breakdown */}
      <Card title="Habits" subtitle="Over finished days, from the day each habit started">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-[#888888] border-b border-[#E5E5E5]">
                <th className="py-2 font-medium">Habit</th>
                <th className="font-medium w-[40%]">Done</th>
                <th className="font-medium text-right">Run</th>
                <th className="font-medium text-right">Best</th>
                <th className="font-medium text-right hidden sm:table-cell">Avg / day</th>
              </tr>
            </thead>
            <tbody>
              {habits.map(h => (
                <tr key={h.habit_id} className="border-b border-[#F5F5F5]">
                  <td className="py-2.5 pr-3">
                    <p className="font-medium text-[#111111]">{h.name}</p>
                    {h.kind !== 'check' && (
                      <p className="text-[10px] text-[#888888]">target {h.target} {h.kind === 'duration' ? 'min' : h.unit || ''}</p>
                    )}
                  </td>
                  <td className="pr-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 bg-[#F2F2F2] rounded-full overflow-hidden">
                        <div className="h-full bg-[#111111] rounded-full" style={{ width: `${h.completion_rate}%` }} />
                      </div>
                      <span className="text-xs tabular-nums font-semibold text-[#111111] w-10 text-right">{h.completion_rate}%</span>
                    </div>
                    <p className="text-[10px] text-[#AAAAAA] mt-0.5">{h.done_days}/{h.finished_days} days</p>
                  </td>
                  <td className="text-right tabular-nums text-[#555555]">{h.current_run}d</td>
                  <td className="text-right tabular-nums text-[#555555]">{h.longest_run}d</td>
                  <td className="text-right tabular-nums text-[#555555] hidden sm:table-cell">
                    {h.kind !== 'check' ? `${h.average_per_day} ${h.kind === 'duration' ? 'min' : h.unit || ''}` : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {aiEnabled && (
        <TrackerAssistantPanel
          trackerId={trackerId}
          trackerName={tracker.name}
          open={assistant.open}
          initialConversationId={assistant.conversationId}
          onClose={() => setAssistant({ open: false, conversationId: null })}
        />
      )}
    </div>
  );
}
