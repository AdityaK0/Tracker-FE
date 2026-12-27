import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { profileApi, telegramApi } from '../api/endpoints';
import ProfilePage from '../pages/ProfilePage';
import { renderRoute } from './utils';

vi.mock('../api/endpoints', async (importOriginal) => {
  const actual = await importOriginal();
  const mocked = (api) => Object.fromEntries(Object.keys(api).map(key => [key, vi.fn()]));
  return { ...actual, profileApi: mocked(actual.profileApi), telegramApi: mocked(actual.telegramApi) };
});
vi.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ refreshUser: vi.fn(), user: { username: 'alice' } }) }));

beforeEach(() => {
  vi.clearAllMocks();
  profileApi.getMe.mockResolvedValue({
    id: 1, username: 'alice', fullname: 'Alice Tester', email: 'alice@example.com', created_at: '2026-12-01T10:00:00',
  });
  telegramApi.status.mockResolvedValue({ enabled: true, bot_username: 'HabbitBot', linked: false, link: null });
});

describe('Account page', () => {
  it('has Profile and Settings tabs; Settings holds integrations and password', async () => {
    const user = userEvent.setup();
    renderRoute(<ProfilePage />, { path: '/profile' });

    expect(await screen.findByRole('button', { name: /Profile/ })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Integrations/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Settings/ }));
    expect(await screen.findByRole('heading', { name: /Integrations/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Password' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Connect Telegram' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Update password/ })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/profile?tab=settings');
  });

  it('opens Settings directly from ?tab=settings (and old ?tab=security links)', async () => {
    renderRoute(<ProfilePage />, { path: '/profile', route: '/profile?tab=security' });
    expect(await screen.findByRole('heading', { name: 'Password' })).toBeInTheDocument();
  });
});
