import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { aiApi, trackersApi } from '../api/endpoints';
import AICheckInModal from '../components/ai/AICheckInModal';
import InsightsPage from '../pages/trackers/InsightsPage';
import MeasureCell from '../components/trackers/MeasureCell';
import { openCheckIn } from '../utils/checkIn';
import { renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, aiApi: mocked(actual.aiApi), trackersApi: mocked(actual.trackersApi) };
});

vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, user: { username: 'alice' } }) }));

const checkIn = {
  id: 40, purpose: 'check_in', status: 'active', tracker_id: null, title: 'x',
  created_at: '2026-12-27T10:00:00Z', updated_at: '2026-12-27T10:00:00Z', messages: [], proposals: [],
  current_proposal: {
    id: 41, kind: 'check_in', version: 1, source: 'assistant', status: 'pending', created_at: '2026-12-27T10:00:00Z',
    payload: {
      summary: 'Logging water and a skipped journal.',
      date: '2026-12-27',
      updates: [
        { tracker_id: 1, tracker_name: 'Wellness', day_index: 0, habit_id: 11, habit_name: 'Water', kind: 'count', target: 8, unit: 'glasses', done: false, value: 6, before_done: false, before_value: 2 },
        { tracker_id: 1, tracker_name: 'Wellness', day_index: 0, habit_id: 12, habit_name: 'Journal', kind: 'check', target: null, unit: null, done: false, value: null, before_done: false, before_value: null },
      ],
      notes: [{ tracker_id: 1, tracker_name: 'Wellness', day_index: 0, text: 'Long day at work' }],
      unmatched: ['played guitar'],
    },
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  aiApi.config.mockResolvedValue({ enabled: true, provider: 'gemini', model: 'x' });
  aiApi.checkInToday.mockResolvedValue({ trackers: [{ tracker_id: 1, tracker: 'Wellness', habits: [{ name: 'Water' }, { name: 'Journal' }] }] });
});

describe('AICheckInModal', () => {
  it('turns a sentence into reviewable check-ins and applies the selected ones', async () => {
    const user = userEvent.setup();
    aiApi.createCheckIn.mockResolvedValue(checkIn);
    aiApi.applyCheckIn.mockResolvedValue({ applied: [0], failed: [], notes_saved: [0], conversation: checkIn });
    renderRoute(<AICheckInModal />);

    await waitFor(() => expect(aiApi.config).toHaveBeenCalled());
    act(() => openCheckIn('6 glasses, no journal, long day'));
    const box = await screen.findByLabelText('What did you do today?');
    expect(box).toHaveValue('6 glasses, no journal, long day');
    await user.click(screen.getByRole('button', { name: 'Check in' }));

    expect(await screen.findByText('Logging water and a skipped journal.')).toBeInTheDocument();
    expect(screen.getByText('2/8 glasses')).toBeInTheDocument();
    expect(screen.getByText('6/8 glasses')).toBeInTheDocument();
    expect(screen.getByText('Skipped')).toBeInTheDocument();
    expect(screen.getByText('“Long day at work”')).toBeInTheDocument();
    expect(screen.getByText(/played guitar/)).toBeInTheDocument();

    await user.click(screen.getByLabelText('Apply Journal'));        // untick one
    await user.click(screen.getByRole('button', { name: /Apply 2/ }));
    await waitFor(() => expect(aiApi.applyCheckIn).toHaveBeenCalledWith(40, 41, [0], [0]));
  });
});

describe('MeasureCell', () => {
  it('logs an amount and offers hit-target', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    renderRoute(
      <MeasureCell habit={{ name: 'Water', kind: 'count', target: 8, unit: 'glasses' }} value={3} done={false} editable onSave={onSave} />,
    );
    await user.click(screen.getByRole('button', { name: 'Water: 3 of 8 glasses' }));
    await user.click(screen.getByRole('button', { name: 'Increase' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(4);
    await user.click(screen.getByRole('button', { name: 'Water: 3 of 8 glasses' }));
    await user.click(screen.getByRole('button', { name: 'Hit target' }));
    expect(onSave).toHaveBeenLastCalledWith(8);
  });
});

const insights = {
  tracker: { name: 'Fitness', duration_days: 30 },
  progress: { completion_percent: 72.5, days_elapsed: 14, complete_days: 9, current_streak: 2, longest_streak: 7 },
  series: Array.from({ length: 14 }, (_, i) => ({ day: i + 1, date: `2026-12-${String(i + 10).padStart(2, '0')}`, completion_percent: i === 8 ? 33.3 : 100, all_done: i !== 8, in_progress: i === 13, has_note: i === 8 })),
  weekly: [{ week: 1, completion_percent: 100, complete_days: 7, days_counted: 7, start_date: 'a', end_date: 'b' }],
  weekdays: { weekdays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((w, i) => ({ weekday: w, short: w.slice(0, 3), completion_percent: i === 0 ? 50 : 100, days_counted: 2 })), best: 'Tuesday', worst: 'Monday' },
  habits: [{ habit_id: 1, name: 'Walk', kind: 'check', completion_rate: 100, done_days: 13, finished_days: 13, current_run: 13, longest_run: 13 }],
  streaks: { runs: [], breaks: [] },
  trend: { recent: { completion_percent: 80 }, previous: { completion_percent: 70 }, change_points: 10 },
  highlights: [{ kind: 'worst_day', tone: 'negative', title: 'Toughest day: Monday', detail: 'Only 50% done on Mondays.' }],
};

describe('InsightsPage', () => {
  it('shows stats, highlights, charts and generates a weekly review', async () => {
    const user = userEvent.setup();
    trackersApi.insights.mockResolvedValue(insights);
    aiApi.listReviews.mockResolvedValue([]);
    aiApi.generateReview.mockResolvedValue({
      id: 1, tracker_id: 5, conversation_id: 9, period_start: '2026-12-20', period_end: '2026-12-26',
      content: {
        headline: 'Strong week, Mondays are the weak spot', mood: 'steady',
        wins: [{ title: 'Walk every day', detail: '7 of 7 days.' }], slips: [], patterns: [],
        suggestion: { title: 'Prep Sunday night', detail: 'Mondays dip to 50%.' },
      },
      stats: { period: { completion_percent: 80 }, change_points: 10 }, model: 'x', created_at: '2026-12-27T10:00:00Z', proposal: null,
    });
    renderRoute(<InsightsPage />, { path: '/trackers/:id/insights', route: '/trackers/5/insights' });

    expect(await screen.findByText('72.5%')).toBeInTheDocument();
    expect(screen.getByText('+10 pts vs previous 7 days')).toBeInTheDocument();
    expect(screen.getByText('Toughest day: Monday')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Completion per day/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('cell', { name: '33.3%' })).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: /Generate review/ }));
    expect(await screen.findByText('Strong week, Mondays are the weak spot')).toBeInTheDocument();
    expect(screen.getByText('Prep Sunday night')).toBeInTheDocument();
  });
});
