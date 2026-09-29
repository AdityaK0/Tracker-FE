import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { format } from 'date-fns';
import { aiApi } from '../api/endpoints';
import AICreateTrackerPage from '../pages/trackers/AICreateTrackerPage';
import { conversation, message, renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    aiApi: Object.fromEntries(Object.keys(actual.aiApi).map(key => [key, vi.fn()])),
  };
});

const today = format(new Date(), 'yyyy-MM-dd');

const proposal = (overrides = {}) => ({
  id: 3, kind: 'tracker_create', version: 1, source: 'assistant', status: 'pending',
  created_at: '2026-09-29T10:00:00Z', resolved_at: null,
  payload: {
    name: '30-Day Weight Loss Routine', description: 'Small daily steps.', duration_days: 30, start_date: today,
    habits: [
      { name: 'Walk 8,000 steps', position: 0 },
      { name: 'Drink enough water', position: 1 },
      { name: 'Record weight', position: 2 },
    ],
  },
  ...overrides,
});

const withProposal = (p = proposal()) => conversation({
  status: 'awaiting_confirmation',
  messages: [
    message(1, 'assistant', 'Hi! What would you like to achieve?'),
    message(2, 'user', 'I want to lose weight'),
    message(3, 'assistant', 'Here is a plan that fits your mornings.', p.id),
  ],
  proposals: [p],
  current_proposal: p,
});

function renderPage(route = '/trackers/new/ai') {
  return renderRoute(<AICreateTrackerPage />, { path: '/trackers/new/ai', route });
}

beforeEach(() => {
  vi.clearAllMocks();
  aiApi.config.mockResolvedValue({ enabled: true, provider: 'anthropic', model: 'claude-opus-5' });
  aiApi.listCreationConversations.mockResolvedValue([]);
});

describe('AICreateTrackerPage', () => {
  it('starts a conversation, asks follow-ups, and creates the tracker only after confirmation', async () => {
    const user = userEvent.setup();
    aiApi.startCreationConversation.mockResolvedValue(conversation());
    aiApi.getCreationConversation.mockResolvedValue(conversation());
    aiApi.sendCreationMessage
      .mockResolvedValueOnce(conversation({
        status: 'gathering_context',
        messages: [
          message(1, 'assistant', 'Hi! What would you like to achieve?'),
          message(2, 'user', 'I want to lose weight'),
          message(3, 'assistant', 'Got it. What does a typical day look like?'),
        ],
      }))
      .mockResolvedValueOnce(withProposal());
    aiApi.confirmProposal.mockResolvedValue({ tracker_id: 42, conversation: conversation({ status: 'tracker_created', tracker_id: 42 }) });

    renderPage();
    expect(await screen.findByText('Hi! What would you like to achieve?')).toBeInTheDocument();
    expect(aiApi.startCreationConversation).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('location')).toHaveTextContent('/trackers/new/ai?c=7');

    await user.type(screen.getByLabelText('Message'), 'I want to lose weight{Enter}');
    expect(aiApi.sendCreationMessage).toHaveBeenCalledWith(7, 'I want to lose weight');
    expect(await screen.findByText('Got it. What does a typical day look like?')).toBeInTheDocument();
    expect(screen.queryByLabelText('Proposed tracker')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Message'), 'Desk job, no exercise{Enter}');
    const card = await screen.findByLabelText('Proposed tracker');
    expect(within(card).getByText('30-Day Weight Loss Routine')).toBeInTheDocument();
    expect(within(card).getByText('Walk 8,000 steps')).toBeInTheDocument();
    expect(within(card).getByText('Does this look right?')).toBeInTheDocument();
    expect(within(card).getByText('30 days')).toBeInTheDocument();
    expect(aiApi.confirmProposal).not.toHaveBeenCalled();

    await user.click(within(card).getByRole('button', { name: /create tracker/i }));
    expect(aiApi.confirmProposal).toHaveBeenCalledWith(7, 1);
    expect(await screen.findByText('Tracker page 42')).toBeInTheDocument();
  });

  it('resumes an open draft instead of starting a new one', async () => {
    aiApi.listCreationConversations.mockResolvedValue([{ id: 9 }]);
    aiApi.getCreationConversation.mockResolvedValue(withProposal());

    renderPage();
    expect(await screen.findByLabelText('Proposed tracker')).toBeInTheDocument();
    expect(aiApi.getCreationConversation).toHaveBeenCalledWith(9);
    expect(aiApi.startCreationConversation).not.toHaveBeenCalled();
  });

  it('lets the user customize the proposal before creating it', async () => {
    const user = userEvent.setup();
    aiApi.getCreationConversation.mockResolvedValue(withProposal());
    const edited = proposal({ id: 4, version: 2, source: 'user' });
    edited.payload = { ...edited.payload, habits: [{ name: 'Walk after lunch', position: 0 }, { name: 'Record weight', position: 1 }] };
    aiApi.updateProposal.mockResolvedValue(withProposal(edited));

    renderPage('/trackers/new/ai?c=7');
    const card = await screen.findByLabelText('Proposed tracker');
    await user.click(within(card).getByRole('button', { name: /customize/i }));

    const firstHabit = screen.getByLabelText('Habit 1');
    await user.clear(firstHabit);
    await user.type(firstHabit, 'Walk after lunch');
    await user.click(screen.getByRole('button', { name: 'Remove habit 2' }));
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(aiApi.updateProposal).toHaveBeenCalledTimes(1));
    expect(aiApi.updateProposal).toHaveBeenCalledWith(7, {
      name: '30-Day Weight Loss Routine',
      description: 'Small daily steps.',
      duration_days: 30,
      start_date: today,
      habits: [{ name: 'Walk after lunch', position: 0 }, { name: 'Record weight', position: 1 }],
    });
    const updated = await screen.findByLabelText('Proposed tracker');
    expect(within(updated).getByText(/edited by you/)).toBeInTheDocument();
    expect(within(updated).getByText('Walk after lunch')).toBeInTheDocument();
  });

  it('blocks invalid customizations in the editor', async () => {
    const user = userEvent.setup();
    aiApi.getCreationConversation.mockResolvedValue(withProposal());
    renderPage('/trackers/new/ai?c=7');
    const card = await screen.findByLabelText('Proposed tracker');
    await user.click(within(card).getByRole('button', { name: /customize/i }));
    const duration = screen.getByLabelText('Duration (days)');
    await user.clear(duration);
    await user.type(duration, '400');
    await user.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText('At most 365 days')).toBeInTheDocument();
    expect(aiApi.updateProposal).not.toHaveBeenCalled();
  });

  it('"Tell AI what to change" focuses the composer and sends the request', async () => {
    const user = userEvent.setup();
    aiApi.getCreationConversation.mockResolvedValue(withProposal());
    aiApi.sendCreationMessage.mockResolvedValue(withProposal(proposal({ id: 5, version: 2 })));
    renderPage('/trackers/new/ai?c=7');

    const card = await screen.findByLabelText('Proposed tracker');
    await user.click(within(card).getByRole('button', { name: /tell ai what to change/i }));
    expect(screen.getByLabelText('Message')).toHaveFocus();
    await user.keyboard('Make it simpler{Enter}');
    expect(aiApi.sendCreationMessage).toHaveBeenCalledWith(7, 'Make it simpler');
    expect(await screen.findByText('Draft 2')).toBeInTheDocument();
  });

  it('shows provider errors with a retry', async () => {
    const user = userEvent.setup();
    aiApi.getCreationConversation.mockResolvedValue(conversation());
    aiApi.sendCreationMessage
      .mockRejectedValueOnce({ response: { data: { message: 'The assistant is busy right now. Please try again in a moment.' } } })
      .mockResolvedValueOnce(conversation({
        status: 'gathering_context',
        messages: [message(1, 'assistant', 'Hi!'), message(2, 'user', 'Run a 5k'), message(3, 'assistant', 'How often do you run now?')],
      }));
    renderPage('/trackers/new/ai?c=7');

    await user.type(await screen.findByLabelText('Message'), 'Run a 5k{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('The assistant is busy right now.');
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('How often do you run now?')).toBeInTheDocument();
    expect(aiApi.sendCreationMessage).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('points to manual creation when AI is not configured', async () => {
    aiApi.config.mockResolvedValue({ enabled: false, provider: null, model: null });
    renderPage();
    expect(await screen.findByText(/AI isn't set up on this server/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /create a tracker manually/i })).toHaveAttribute('href', '/trackers/new/manual');
    expect(aiApi.startCreationConversation).not.toHaveBeenCalled();
  });
});
