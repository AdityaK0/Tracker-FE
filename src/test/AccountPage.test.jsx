import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { profileApi, telegramApi } from '../api/endpoints';
import { apiClient } from '../api/client';
import { avatarSrc } from '../utils/avatar';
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

  it('Google-created account: sets a first password without a current one', async () => {
    const user = userEvent.setup();
    profileApi.getMe.mockResolvedValue({
      id: 2, username: 'google_1a2b3c4d', fullname: 'Aditya', email: 'a@example.com', created_at: '2026-12-01T10:00:00',
      has_password: false, google_linked: true,
    });
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { message: 'ok' } });
    renderRoute(<ProfilePage />, { path: '/profile', route: '/profile?tab=settings' });

    expect(await screen.findByRole('heading', { name: /Set a password/ })).toBeInTheDocument();
    expect(screen.getByText('Signed in with Google')).toBeInTheDocument();
    expect(screen.getByText('google_1a2b3c4d')).toBeInTheDocument();
    expect(screen.queryByText('Current password')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('New password'), 'brand-new-pass');
    await user.type(screen.getByLabelText('Confirm new password'), 'brand-new-pass');
    await user.click(screen.getByRole('button', { name: 'Set password' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/users/change-password', {
      current_password: undefined, new_password: 'brand-new-pass',
    }));
    post.mockRestore();
  });

  it('account with a password and Google linked: change form plus badge', async () => {
    profileApi.getMe.mockResolvedValue({
      id: 3, username: 'aditya', fullname: 'Aditya', email: 'a@example.com', created_at: '2026-12-01T10:00:00',
      has_password: true, google_linked: true,
    });
    renderRoute(<ProfilePage />, { path: '/profile', route: '/profile?tab=settings' });
    expect(await screen.findByRole('heading', { name: /Change password/ })).toBeInTheDocument();
    expect(screen.getByText('Google linked')).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update password' })).toBeInTheDocument();
  });
});

describe('avatarSrc', () => {
  it('keeps Google picture URLs and prefixes uploaded paths', () => {
    expect(avatarSrc('https://lh3.googleusercontent.com/a/x')).toBe('https://lh3.googleusercontent.com/a/x');
    expect(avatarSrc('uploads/profile/1.png')).toMatch(/^http:\/\/localhost:8000\/uploads\/profile\/1\.png$/);
    expect(avatarSrc(null)).toBeNull();
  });
});
