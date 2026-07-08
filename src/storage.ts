import { initialState } from './data';
import type { AppState } from './types';

const storageKey = 'event-companion-tma-state-v1';

export const loadState = (): AppState => {
  const raw = localStorage.getItem(storageKey);

  if (!raw) {
    return initialState;
  }

  try {
    const parsed = JSON.parse(raw) as AppState;
    return {
      events: parsed.events?.length ? parsed.events : initialState.events,
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : initialState.tickets,
      activeTicketId: parsed.activeTicketId,
    };
  } catch {
    return initialState;
  }
};

export const saveState = (state: AppState) => {
  localStorage.setItem(storageKey, JSON.stringify(state));
};

export const resetState = () => {
  localStorage.removeItem(storageKey);
};
