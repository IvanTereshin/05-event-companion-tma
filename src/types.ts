export type Category = 'Tech' | 'Design' | 'Music' | 'Breakfast';

export type EventStatus = 'published' | 'draft' | 'live' | 'ended' | 'canceled';

export type TicketStatus = 'registered' | 'checked-in' | 'cancelled';

export type AppTab = 'events' | 'tickets' | 'checkin' | 'organizer' | 'settings';

export type EventItem = {
  id: string;
  title: string;
  category: Category;
  startsAt: string;
  endsAt: string;
  location: string;
  address: string;
  price: number;
  capacity: number;
  cover: string;
  description: string;
  host: string;
  question: string;
  status: EventStatus;
};

export type Ticket = {
  id: string;
  eventId: string;
  guestName: string;
  contact: string;
  answer: string;
  token: string;
  status: TicketStatus;
  registeredAt: string;
  checkedInAt?: string;
};

export type AppState = {
  events: EventItem[];
  tickets: Ticket[];
  activeTicketId?: string;
};

export type RegistrationPayload = {
  eventId: string;
  guestName: string;
  contact: string;
  answer: string;
};
