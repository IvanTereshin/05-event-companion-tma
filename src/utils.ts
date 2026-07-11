import type { EventItem, Ticket } from './types';

export type EventPhase = 'draft' | 'canceled' | 'ended' | 'live' | 'starting' | 'upcoming';

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const dayFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: '2-digit',
});

const monthFormatter = new Intl.DateTimeFormat('ru-RU', {
  month: 'short',
});

const weekdayFormatter = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
});

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
});

const moneyFormatter = new Intl.NumberFormat('ru-RU');

export const formatDateTime = (value: string) => dateFormatter.format(new Date(value));

export const formatTimeRange = (event: EventItem) =>
  `${formatDateTime(event.startsAt)} - ${timeFormatter.format(new Date(event.endsAt))}`;

export const formatEventDateParts = (event: EventItem) => {
  const start = new Date(event.startsAt);

  return {
    day: dayFormatter.format(start),
    month: monthFormatter.format(start).replace('.', ''),
    time: timeFormatter.format(start),
    weekday: weekdayFormatter.format(start).replace('.', ''),
  };
};

export const formatPrice = (price: number) => (price === 0 ? 'Free' : `${moneyFormatter.format(price)} ₽`);

export const isPastEvent = (event: EventItem) => new Date(event.endsAt).getTime() < Date.now();

export const getEventPhase = (event: EventItem): EventPhase => {
  if (event.status === 'draft') return 'draft';
  if (event.status === 'canceled') return 'canceled';
  if (event.status === 'ended') return 'ended';

  const now = Date.now();
  const startsAt = new Date(event.startsAt).getTime();
  const endsAt = new Date(event.endsAt).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  if (startsAt <= now && endsAt >= now) return 'live';
  if (endsAt < now) return 'ended';
  if (startsAt - now <= dayMs) return 'starting';

  return event.status === 'live' ? 'live' : 'upcoming';
};

export const eventPhaseLabel = (phase: EventPhase) => {
  if (phase === 'draft') return 'DRAFT / ЧЕРНОВИК';
  if (phase === 'canceled') return 'CANCELED / ОТМЕНЕНО';
  if (phase === 'ended') return 'ENDED / ЗАВЕРШЕНО';
  if (phase === 'live') return 'LIVE / ДВЕРИ ОТКРЫТЫ';
  if (phase === 'starting') return 'DOORS OPEN / СКОРО';
  return 'UPCOMING / СКОРО';
};

export const eventPhaseTone = (phase: EventPhase): 'neutral' | 'success' | 'warning' | 'danger' => {
  if (phase === 'canceled') return 'danger';
  if (phase === 'live') return 'success';
  if (phase === 'starting') return 'warning';
  return 'neutral';
};

export const ticketEvent = (events: EventItem[], ticket: Ticket) =>
  events.find((event) => event.id === ticket.eventId);

export const initials = (name: string) =>
  name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export const statusLabel = (status: Ticket['status']) => {
  if (status === 'checked-in') return 'CHECKED-IN / ПРОШЁЛ';
  if (status === 'cancelled') return 'CANCELED / ОТМЕНЁН';
  return 'REGISTERED / ОЖИДАЕТ';
};

export const statusTone = (status: Ticket['status']) => {
  if (status === 'checked-in') return 'success';
  if (status === 'cancelled') return 'danger';
  return 'neutral';
};
