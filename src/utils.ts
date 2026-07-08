import type { EventItem, Ticket } from './types';

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  hour: '2-digit',
  minute: '2-digit',
});

const moneyFormatter = new Intl.NumberFormat('ru-RU');

export const formatDateTime = (value: string) => dateFormatter.format(new Date(value));

export const formatTimeRange = (event: EventItem) =>
  `${formatDateTime(event.startsAt)} - ${timeFormatter.format(new Date(event.endsAt))}`;

export const formatPrice = (price: number) => (price === 0 ? 'Free' : `${moneyFormatter.format(price)} ₽`);

export const isPastEvent = (event: EventItem) => new Date(event.endsAt).getTime() < Date.now();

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
  if (status === 'checked-in') return 'Checked-in';
  if (status === 'cancelled') return 'Cancelled';
  return 'Registered';
};

export const statusTone = (status: Ticket['status']) => {
  if (status === 'checked-in') return 'success';
  if (status === 'cancelled') return 'danger';
  return 'neutral';
};
