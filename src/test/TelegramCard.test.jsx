import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { telegramApi } from '../api/endpoints';
import TelegramCard from '../components/integrations/TelegramCard';
import { renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, telegramApi: mocked(actual.telegramApi) };
});

const linked = {
  enabled: true, bot_username: 'HabbitBot', linked: true,
  link: { telegram_username: 'aditya', telegram_name: 'Aditya', linked_at: '2026-12-27T10:00:00', timezone: 'Asia/Kolkata', reminders_enabled: true, reminder_time: '21:00', weekly_review_enabled: true },
};

beforeEach(() => vi.clearAllMocks());

describe('TelegramCard', () => {
  it('opens the one-tap deep link and waits for the bot', async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    telegramApi.status.mockResolvedValue({ enabled: true, bot_username: 'HabbitBot', linked: false, link: null });
    telegramApi.connect.mockResolvedValue({ url: 'https://t.me/HabbitBot?start=abc', expires_in: 600, bot_username: 'HabbitBot' });
    renderRoute(<TelegramCard />);

    await user.click(await screen.findByRole('button', { name: 'Connect Telegram' }));
    expect(open).toHaveBeenCalledWith('https://t.me/HabbitBot?start=abc', '_blank', 'noopener');
    expect(await screen.findByText(/Waiting for you to tap/)).toBeInTheDocument();
  });

  it('shows the connection and saves reminder settings', async () => {
    const user = userEvent.setup();
    telegramApi.status.mockResolvedValue(linked);
    telegramApi.updateSettings.mockResolvedValue({ ...linked, link: { ...linked.link, reminders_enabled: false } });
    renderRoute(<TelegramCard />);

    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByText('· @aditya')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Evening reminder' }));
    await waitFor(() => expect(telegramApi.updateSettings).toHaveBeenCalledWith({ reminders_enabled: false }));
  });

  it('explains when the server has no bot token', async () => {
    telegramApi.status.mockResolvedValue({ enabled: false, bot_username: null, linked: false, link: null });
    renderRoute(<TelegramCard />);
    expect(await screen.findByText(/isn't set up on this server/)).toBeInTheDocument();
  });
});
