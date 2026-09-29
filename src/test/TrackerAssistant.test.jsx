import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { aiApi, trackersApi } from '../api/endpoints';
import TrackerAssistantPanel from '../components/ai/TrackerAssistantPanel';
import TrackerDetailPage from '../pages/trackers/TrackerDetailPage';
import { conversation, message, renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, aiApi: mocked(actual.aiApi), trackersApi: mocked(actual.trackersApi) };
});

const greeting = conversation({
  id: 11, purpose: 'tracker_assistant', status: 'active', tracker_id: 5,
  messages: [message(1, 'assistant', 'Ask me anything about “Fitness”.')],
});

const revision = {
  id: 21, kind: 'tracker_revision', version: 1, source: 'assistant', status: 'pending',
  created_at: '2026-09-29T10:00:00Z', resolved_at: null,
  payload: {
    summary: 'Drop stretching and shorten the walk.',
    revision: { name: null, description: null, habits: [{ habit_id: 1, name: 'Walk 20 minutes' }, { habit_id: 3, name: 'Water' }] },
    before: { name: 'Fitness', description: null, habits: [{ habit_id: 1, name: 'Walk' }, { habit_id: 2, name: 'Stretch' }, { habit_id: 3, name: 'Water' }] },
  },
};

function renderPanel(onClose = vi.fn()) {
  return renderRoute(<TrackerAssistantPanel trackerId={5} trackerName="Fitness" open onClose={onClose} />);
}

beforeEach(() => {
  vi.clearAllMocks();
  aiApi.config.mockResolvedValue({ enabled: true, provider: 'anthropic', model: 'claude-opus-5' });
});

describe('TrackerAssistantPanel', () => {
  it('starts a conversation and answers a suggested question', async () => {
    const user = userEvent.setup();
    aiApi.listTrackerConversations.mockResolvedValue([]);
    aiApi.startTrackerConversation.mockResolvedValue(greeting);
    aiApi.getTrackerConversation.mockResolvedValue(greeting);
    aiApi.sendTrackerMessage.mockResolvedValue({
      ...greeting,
      messages: [
        ...greeting.messages,
        message(2, 'user', 'How am I doing?'),
        message(3, 'assistant', '**What the data shows**\n- Week 1: 100%\n- Week 2: 67%\n\n<script>alert(1)</script>'),
      ],
    });

    const { container } = renderPanel();
    expect(await screen.findByText('Ask me anything about “Fitness”.')).toBeInTheDocument();
    expect(aiApi.startTrackerConversation).toHaveBeenCalledWith(5);

    await user.click(screen.getByRole('button', { name: 'How am I doing?' }));
    expect(aiApi.sendTrackerMessage).toHaveBeenCalledWith(5, 11, 'How am I doing?');
    expect(await screen.findByText('What the data shows')).toHaveProperty('tagName', 'STRONG');
    expect(screen.getByText('Week 1: 100%').tagName).toBe('LI');
    // Model output is rendered as text, never as HTML.
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Why am I falling behind?' })).not.toBeInTheDocument();
  });

  it('shows a proposed change and applies it only when the user confirms', async () => {
    const user = userEvent.setup();
    const withProposal = {
      ...greeting,
      messages: [...greeting.messages, message(2, 'user', 'Make it easier'), message(3, 'assistant', 'Here is a lighter version.', 21)],
      proposals: [revision],
      current_proposal: revision,
    };
    aiApi.listTrackerConversations.mockResolvedValue([{ id: 11 }]);
    aiApi.getTrackerConversation.mockResolvedValue(withProposal);
    aiApi.applyTrackerProposal.mockResolvedValue({
      ...withProposal, proposals: [{ ...revision, status: 'applied' }], current_proposal: null,
    });

    renderPanel();
    const card = await screen.findByLabelText('Proposed change');
    expect(aiApi.startTrackerConversation).not.toHaveBeenCalled();
    expect(within(card).getByText('Stretch')).toHaveClass('line-through');
    expect(within(card).getByText('(was “Walk”)')).toBeInTheDocument();
    expect(aiApi.applyTrackerProposal).not.toHaveBeenCalled();

    await user.click(within(card).getByRole('button', { name: /apply changes/i }));
    expect(aiApi.applyTrackerProposal).toHaveBeenCalledWith(5, 11, 21);
    expect(await screen.findByText('Applied')).toBeInTheDocument();
  });

  it('closes on the close button and Escape', async () => {
    const user = userEvent.setup();
    aiApi.listTrackerConversations.mockResolvedValue([{ id: 11 }]);
    aiApi.getTrackerConversation.mockResolvedValue(greeting);
    const onClose = vi.fn();
    renderPanel(onClose);
    await user.click(await screen.findByRole('button', { name: 'Close assistant' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('TrackerDetailPage AI entry point', () => {
  const tracker = {
    id: 5, name: 'Fitness', description: null, duration_days: 30, start_date: format(new Date(), 'yyyy-MM-dd'),
    end_date: format(new Date(), 'yyyy-MM-dd'), status: 'active', is_pinned: false,
    habits: [{ id: 1, name: 'Walk', position: 0 }], progress: [], completion_percent: 0, current_streak: 0,
    longest_streak: 0, completed_habits: 0, missed_habits: 1, days_elapsed: 1, days_remaining: 29,
    created_at: '2026-09-29T10:00:00', history: {}, day_notes: {},
  };

  it('opens the assistant scoped to the tracker', async () => {
    const user = userEvent.setup();
    trackersApi.get.mockResolvedValue(tracker);
    aiApi.listTrackerConversations.mockResolvedValue([{ id: 11 }]);
    aiApi.getTrackerConversation.mockResolvedValue(greeting);

    renderRoute(<TrackerDetailPage />, { path: '/trackers/:id', route: '/trackers/5' });
    await user.click(await screen.findByRole('button', { name: /ask ai/i }));
    expect(await screen.findByRole('dialog', { name: 'Tracker assistant' })).toBeInTheDocument();
    await waitFor(() => expect(aiApi.listTrackerConversations).toHaveBeenCalledWith(5));
    // The tracker itself stays on the page.
    expect(screen.getByText('Daily Progress')).toBeInTheDocument();
  });

  it('hides the AI entry point when AI is not configured', async () => {
    aiApi.config.mockResolvedValue({ enabled: false, provider: null, model: null });
    trackersApi.get.mockResolvedValue(tracker);
    renderRoute(<TrackerDetailPage />, { path: '/trackers/:id', route: '/trackers/5' });
    expect(await screen.findByText('Daily Progress')).toBeInTheDocument();
    await waitFor(() => expect(aiApi.config).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /ask ai/i })).not.toBeInTheDocument();
  });
});
