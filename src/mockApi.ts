import type { AppState, EventItem, RegistrationPayload, Ticket } from './types';

const delay = async () => {
  await new Promise((resolve) => window.setTimeout(resolve, 180));
};

const makeTicketToken = (eventId: string, index: number) =>
  `${eventId.replace('ev-', '').toUpperCase()}-${String(index + 1012).padStart(4, '0')}`;

export const registerForEvent = async (
  state: AppState,
  payload: RegistrationPayload,
): Promise<AppState> => {
  await delay();

  const existing = state.tickets.find(
    (ticket) =>
      ticket.eventId === payload.eventId &&
      ticket.contact.trim().toLowerCase() === payload.contact.trim().toLowerCase() &&
      ticket.status !== 'cancelled',
  );

  if (existing) {
    return { ...state, activeTicketId: existing.id };
  }

  const ticket: Ticket = {
    id: `tk-${Date.now()}`,
    eventId: payload.eventId,
    guestName: payload.guestName.trim(),
    contact: payload.contact.trim(),
    answer: payload.answer.trim(),
    token: makeTicketToken(payload.eventId, state.tickets.length),
    status: 'registered',
    registeredAt: new Date().toISOString(),
  };

  return {
    ...state,
    tickets: [ticket, ...state.tickets],
    activeTicketId: ticket.id,
  };
};

export const checkInByQuery = async (state: AppState, query: string) => {
  await delay();

  const cleanQuery = query.trim().toLowerCase();

  if (!cleanQuery) {
    return { state, message: 'Введите имя, контакт или токен.', tone: 'warning' as const };
  }

  const ticket = state.tickets.find((item) => {
    const haystack = `${item.token} ${item.guestName} ${item.contact}`.toLowerCase();
    return haystack.includes(cleanQuery);
  });

  if (!ticket) {
    return { state, message: 'Гость или билет не найден.', tone: 'danger' as const };
  }

  if (ticket.status === 'checked-in') {
    return {
      state,
      message: `${ticket.guestName} уже отмечен на входе.`,
      tone: 'warning' as const,
    };
  }

  if (ticket.status === 'cancelled') {
    return { state, message: 'Этот билет отменен, вход закрыт.', tone: 'danger' as const };
  }

  const checkedInAt = new Date().toISOString();
  const tickets = state.tickets.map((item) =>
    item.id === ticket.id ? { ...item, status: 'checked-in' as const, checkedInAt } : item,
  );

  return {
    state: { ...state, tickets, activeTicketId: ticket.id },
    message: `${ticket.guestName} успешно отмечен.`,
    tone: 'success' as const,
  };
};

export const updateTicketStatus = async (
  state: AppState,
  ticketId: string,
  status: Ticket['status'],
): Promise<AppState> => {
  await delay();

  return {
    ...state,
    tickets: state.tickets.map((ticket) =>
      ticket.id === ticketId
        ? {
            ...ticket,
            status,
            checkedInAt: status === 'checked-in' ? ticket.checkedInAt ?? new Date().toISOString() : undefined,
          }
        : ticket,
    ),
  };
};

export const createDraftEvent = async (state: AppState, title: string): Promise<AppState> => {
  await delay();

  const startsAt = new Date();
  startsAt.setDate(startsAt.getDate() + 14);
  startsAt.setHours(18, 30, 0, 0);

  const endsAt = new Date(startsAt);
  endsAt.setHours(21, 0, 0, 0);

  const draft: EventItem = {
    id: `ev-draft-${Date.now()}`,
    title: title.trim() || 'New Community Event',
    category: 'Tech',
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    location: 'Draft venue',
    address: 'Address to be confirmed',
    price: 0,
    capacity: 40,
    cover: '/assets/event-cover.png',
    description: 'Черновик события. Организатор может уточнить место, цену и вопросы перед публикацией.',
    host: 'Demo Organizer',
    question: 'Что вы ожидаете от события?',
    status: 'draft',
  };

  return {
    ...state,
    events: [draft, ...state.events],
  };
};
