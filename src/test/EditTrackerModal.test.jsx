import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { trackersApi } from '../api/endpoints';
import EditTrackerModal from '../components/trackers/EditTrackerModal';
import { renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, trackersApi: mocked(actual.trackersApi) };
});

const tracker = {
  id: 5, name: 'Fitness', description: 'Get fit', duration_days: 30, start_date: '2026-12-11',
  end_date: '2027-01-09', status: 'active', days_elapsed: 14, days_remaining: 16,
  habits: [
    { id: 1, name: 'Walk', position: 0, start_day: 0 },
    { id: 2, name: 'Stretch', position: 1, start_day: 0 },
    { id: 3, name: 'Water', position: 2, start_day: 0 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  trackersApi.updateStructure.mockResolvedValue({ ...tracker });
});

describe('EditTrackerModal', () => {
  it('renames, reorders, removes and adds habits in one save', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderRoute(<EditTrackerModal tracker={tracker} open onClose={onClose} />);

    const walk = screen.getByLabelText('Habit 1');
    await user.clear(walk);
    await user.type(walk, 'Walk 8k steps');
    await user.click(screen.getByLabelText('Move Water up'));
    await user.click(screen.getByLabelText('Remove Stretch'));
    expect(screen.getByText(/deletes its check-ins/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('New habit'), 'Meditate{Enter}');
    expect(screen.getByText('new · from day 14')).toBeInTheDocument();

    const duration = screen.getByLabelText('Duration (days)');
    await user.clear(duration);
    await user.type(duration, '45');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(trackersApi.updateStructure).toHaveBeenCalledWith(5, {
      name: 'Fitness',
      description: 'Get fit',
      duration_days: 45,
      habits: [
        { habit_id: 1, name: 'Walk 8k steps', kind: 'check', target: null, unit: null },
        { habit_id: 3, name: 'Water', kind: 'check', target: null, unit: null },
        { habit_id: null, name: 'Meditate', kind: 'check', target: null, unit: null },
      ],
    }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('blocks duplicate names and too-short durations', async () => {
    const user = userEvent.setup();
    renderRoute(<EditTrackerModal tracker={tracker} open onClose={vi.fn()} />);

    await user.type(screen.getByLabelText('New habit'), 'walk{Enter}');
    expect(screen.getByText('Habit names must be unique')).toBeInTheDocument();
    await user.click(screen.getByLabelText('Remove walk'));

    const duration = screen.getByLabelText('Duration (days)');
    await user.clear(duration);
    await user.type(duration, '10');
    expect(screen.getByText('Between 14 and 365 days')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByLabelText('Start date')).toBeDisabled();
  });

  it('can restore a removed habit before saving', async () => {
    const user = userEvent.setup();
    renderRoute(<EditTrackerModal tracker={tracker} open onClose={vi.fn()} />);
    await user.click(screen.getByLabelText('Remove Stretch'));
    await user.click(screen.getByRole('button', { name: /Undo/ }));
    expect(screen.queryByText(/deletes its check-ins/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('textbox', { name: /Habit \d/ })).toHaveLength(3);
  });
});
