import { apiClient } from './client';
import { setTokens, setSessionExpiresAt } from './tokenStore';

// Auth. login/register are the ONLY two endpoints that mint a session, so
// this is where the returned tokens + absolute session expiration are written
// to the token store; every other call just reads them (see tokenStore.js).
export const authApi = {
  login: (username, password) =>
    apiClient
      .post('/auth/login', { username, password })
      .then((r) => {
        setTokens({ accessToken: r.data.access_token, refreshToken: r.data.refresh_token });
        setSessionExpiresAt(r.data.session_expires_at);
        return r.data;
      }),

  register: (username, fullname, email, password) =>
    apiClient
      .post('/auth/register', { username, fullname, email, password })
      .then((r) => {
        setTokens({ accessToken: r.data.access_token, refreshToken: r.data.refresh_token });
        setSessionExpiresAt(r.data.session_expires_at);
        return r.data;
      }),

  logout: (refresh_token) =>
    apiClient.post('/auth/logout', { refresh_token }),

  me: () => apiClient.get('/auth/me').then((r) => r.data),
};

// Notes
export const notesApi = {
  list: (params) =>
    apiClient.get('/notes', { params }).then((r) => r.data),

  create: (title, content) =>
    apiClient.post('/notes', { title, content }).then((r) => r.data),

  update: (id, data) => apiClient.patch(`/notes/${id}`, data).then((r) => r.data),

  delete: (id) => apiClient.delete(`/notes/${id}`),
};

// Trackers
export const trackersApi = {
  list: (status) =>
    apiClient
      .get('/trackers', {
        params: status ? { status } : {},
      })
      .then((r) => r.data),

  create: (data) => apiClient.post('/trackers', data).then((r) => r.data),

  get: (id) =>
    apiClient.get(`/trackers/${id}`).then((r) => r.data),

  update: (id, data) =>
    apiClient
      .patch(`/trackers/${id}`, data)
      .then((r) => r.data),

  delete: (id) => apiClient.delete(`/trackers/${id}`),

  // Check habits: completed true/false. Count/duration habits: pass value (the day's amount).
  updateProgress: (id, day_index, habit_id, completed, value) =>
    apiClient
      .patch(`/trackers/${id}/progress`, value === undefined
        ? { day_index, habit_id, completed }
        : { day_index, habit_id, value })
      .then((r) => r.data),

  // Chart-ready analytics: series, weekly, weekdays, habits, streaks, trend, highlights.
  insights: (id) => apiClient.get(`/trackers/${id}/insights`).then((r) => r.data),

  // Edit setup + habit columns. habits = full ordered list; { habit_id: null } adds a habit from today.
  updateStructure: (id, data) =>
    apiClient.put(`/trackers/${id}/structure`, data).then((r) => r.data),

  togglePin: (id) => apiClient.patch(`/trackers/${id}/pin`).then((r) => r.data),

  upsertDayNote: (id, dayIndex, content) =>
    apiClient.put(`/trackers/${id}/notes/${dayIndex}`, { content }).then((r) => r.data),
};

// Trash
export const trashApi = {
  list: () => apiClient.get('/trash').then(r => r.data),
  restoreNote: (id) => apiClient.post(`/trash/notes/${id}/restore`).then(r => r.data),
  restoreTracker: (id) => apiClient.post(`/trash/trackers/${id}/restore`).then(r => r.data),
  deleteNotePermanently: (id) => apiClient.delete(`/trash/notes/${id}`),
  deleteTrackerPermanently: (id) => apiClient.delete(`/trash/trackers/${id}`),
  emptyTrash: () => apiClient.delete('/trash').then(r => r.data),
};

// Dashboard
export const dashboardApi = {
  stats: () => apiClient.get('/dashboard').then((r) => r.data),
};

// Profile
export const profileApi = {
  getMe: () => apiClient.get('/users/me').then(r => r.data),
  updateMe: (data) => apiClient.patch('/users/me', data).then(r => r.data),
  uploadAvatar: (file) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post('/users/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },
  deleteAvatar: () => apiClient.delete('/users/avatar').then(r => r.data),
};


// Activity (event log heatmap)
export const activityApi = {
  // Returns { data: [{date, count}], total_events, start_date, end_date }
  get: (params = {}) => apiClient.get('/activity', { params }).then(r => r.data),
};

// AI assistant. Every call goes through the backend; the browser never talks to the model provider.
// Conversation responses: { id, purpose, status, tracker_id, title, messages[], proposals[], current_proposal }
export const aiApi = {
  config: () => apiClient.get('/ai/config').then(r => r.data),

  // Create with AI
  listCreationConversations: (status = 'open') =>
    apiClient.get('/ai/tracker-conversations', { params: { status } }).then(r => r.data),
  startCreationConversation: () => apiClient.post('/ai/tracker-conversations').then(r => r.data),
  getCreationConversation: (id) => apiClient.get(`/ai/tracker-conversations/${id}`).then(r => r.data),
  sendCreationMessage: (id, content) =>
    apiClient.post(`/ai/tracker-conversations/${id}/messages`, { content }).then(r => r.data),
  generateProposal: (id) => apiClient.post(`/ai/tracker-conversations/${id}/generate`).then(r => r.data),
  updateProposal: (id, proposal) =>
    apiClient.put(`/ai/tracker-conversations/${id}/proposal`, proposal).then(r => r.data),
  // Returns { tracker_id, conversation }
  confirmProposal: (id, proposalVersion) =>
    apiClient.post(`/ai/tracker-conversations/${id}/confirm`, { proposal_version: proposalVersion }).then(r => r.data),
  abandonCreationConversation: (id) => apiClient.delete(`/ai/tracker-conversations/${id}`),

  // Assistant for an existing tracker
  listTrackerConversations: (trackerId) =>
    apiClient.get(`/trackers/${trackerId}/ai/conversations`).then(r => r.data),
  startTrackerConversation: (trackerId) =>
    apiClient.post(`/trackers/${trackerId}/ai/conversations`).then(r => r.data),
  getTrackerConversation: (trackerId, id) =>
    apiClient.get(`/trackers/${trackerId}/ai/conversations/${id}`).then(r => r.data),
  sendTrackerMessage: (trackerId, id, content) =>
    apiClient.post(`/trackers/${trackerId}/ai/conversations/${id}/messages`, { content }).then(r => r.data),
  applyTrackerProposal: (trackerId, id, proposalId) =>
    apiClient.post(`/trackers/${trackerId}/ai/conversations/${id}/proposals/${proposalId}/apply`).then(r => r.data),
  dismissTrackerProposal: (trackerId, id, proposalId) =>
    apiClient.post(`/trackers/${trackerId}/ai/conversations/${id}/proposals/${proposalId}/dismiss`).then(r => r.data),

  // Natural-language check-in across today's trackers
  checkInToday: () => apiClient.get('/ai/check-ins/today').then(r => r.data),
  // clarification answers the AI's question about the same text; trackerId limits it to one tracker
  createCheckIn: (content, { clarification, trackerId } = {}) =>
    apiClient.post('/ai/check-ins', { content, clarification, tracker_id: trackerId }).then(r => r.data),
  // Returns { applied, failed, notes_saved, conversation }
  applyCheckIn: (id, proposalId, include, includeNotes) =>
    apiClient.post(`/ai/check-ins/${id}/proposals/${proposalId}/apply`, { include, include_notes: includeNotes }).then(r => r.data),
  dismissCheckIn: (id, proposalId) =>
    apiClient.post(`/ai/check-ins/${id}/proposals/${proposalId}/dismiss`).then(r => r.data),

  // Weekly reviews
  listReviews: (trackerId) => apiClient.get(`/trackers/${trackerId}/ai/reviews`).then(r => r.data),
  generateReview: (trackerId) => apiClient.post(`/trackers/${trackerId}/ai/reviews`).then(r => r.data),
};

// Telegram bot connection
export const telegramApi = {
  // { enabled, bot_username, linked, link }
  status: () => apiClient.get('/telegram/status').then(r => r.data),
  // { url, expires_in, bot_username }: open url (t.me deep link) and tap Start
  connect: () => apiClient.post('/telegram/connect').then(r => r.data),
  updateSettings: (data) => apiClient.patch('/telegram/settings', data).then(r => r.data),
  unlink: () => apiClient.delete('/telegram/link'),
};

export function apiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.message ?? fallback;
}
