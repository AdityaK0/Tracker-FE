import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route } from 'react-router-dom';
import { format } from 'date-fns';
import { aiApi, trackersApi } from '../api/endpoints';
import NewTrackerPage from '../pages/trackers/NewTrackerPage';
import CreateTrackerPage from '../pages/trackers/CreateTrackerPage';
import { renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, aiApi: mocked(actual.aiApi), trackersApi: mocked(actual.trackersApi) };
});

beforeEach(() => vi.clearAllMocks());

describe('New tracker entry point', () => {
  it('offers manual and AI creation', async () => {
    aiApi.config.mockResolvedValue({ enabled: true, provider: 'anthropic', model: 'claude-opus-5' });
    renderRoute(<NewTrackerPage />, { path: '/trackers/new' });
    expect(screen.getByRole('link', { name: /create manually/i })).toHaveAttribute('href', '/trackers/new/manual');
    expect(await screen.findByRole('link', { name: /create with ai/i })).toHaveAttribute('href', '/trackers/new/ai');
  });

  it('disables AI creation when AI is not configured', async () => {
    aiApi.config.mockResolvedValue({ enabled: false, provider: null, model: null });
    renderRoute(<NewTrackerPage />, { path: '/trackers/new' });
    expect(await screen.findByText("AI isn't set up on this server yet.")).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /create with ai/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /create manually/i })).toBeInTheDocument();
  });
});

describe('Manual creation still works', () => {
  it('walks the wizard and posts the same TrackerCreate payload as before', async () => {
    const user = userEvent.setup();
    trackersApi.create.mockResolvedValue({ id: 12 });
    renderRoute(<CreateTrackerPage />, {
      path: '/trackers/new/manual',
      extraRoutes: <Route path="/trackers/new" element={<p>Chooser</p>} />,
    });

    // Wait for each step's heading: the previous step stays mounted during its exit animation.
    const nextOn = async (heading) => {
      await screen.findByRole('heading', { name: heading });
      await waitFor(() => expect(screen.getAllByRole('button', { name: /next/i })).toHaveLength(1));
      await user.click(screen.getByRole('button', { name: /next/i }));
    };
    await user.type(screen.getByPlaceholderText('e.g. 75 Hard Challenge'), 'Reading');
    await nextOn('Tracker Details');
    await nextOn('Duration & Start Date');
    await screen.findByRole('heading', { name: 'Add Habits' });
    await user.type(screen.getByPlaceholderText(/morning run/i), 'Read 20 pages{Enter}');
    await nextOn('Add Habits');
    await screen.findByRole('heading', { name: 'Review & Create' });
    await user.click(await screen.findByRole('button', { name: /create tracker/i }));

    expect(trackersApi.create).toHaveBeenCalledTimes(1);
    expect(trackersApi.create.mock.calls[0][0]).toEqual({
      name: 'Reading',
      description: undefined,
      duration_days: 30,
      start_date: format(new Date(), 'yyyy-MM-dd'),
      habits: [{ name: 'Read 20 pages', position: 0 }],
    });
    expect(await screen.findByText('Tracker page 12')).toBeInTheDocument();
  });

  it('back button returns to the chooser', async () => {
    const user = userEvent.setup();
    renderRoute(<CreateTrackerPage />, {
      path: '/trackers/new/manual',
      extraRoutes: <Route path="/trackers/new" element={<p>Chooser</p>} />,
    });
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('Chooser')).toBeInTheDocument();
  });
});
