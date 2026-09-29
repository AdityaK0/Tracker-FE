import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';

function TrackerStub() {
  const { id } = useParams();
  return <p>Tracker page {id}</p>;
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}{location.search}</p>;
}

// Renders `element` at `path`, with stub routes for the pages flows navigate to.
export function renderRoute(element, { path = '/', route = path, extraRoutes = null } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <LocationProbe />
        <Routes>
          <Route path={path} element={element} />
          <Route path="/trackers/:id" element={<TrackerStub />} />
          {extraRoutes}
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient };
}

export function conversation(overrides = {}) {
  return {
    id: 7,
    purpose: 'tracker_creation',
    status: 'discovery',
    tracker_id: null,
    title: null,
    created_at: '2026-09-29T10:00:00Z',
    updated_at: '2026-09-29T10:00:00Z',
    messages: [{ id: 1, role: 'assistant', content: 'Hi! What would you like to achieve?', proposal_id: null, created_at: '2026-09-29T10:00:00Z' }],
    proposals: [],
    current_proposal: null,
    ...overrides,
  };
}

export function message(id, role, content, proposal_id = null) {
  return { id, role, content, proposal_id, created_at: '2026-09-29T10:00:00Z' };
}
