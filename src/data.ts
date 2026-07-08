import type { AppState, Category, EventItem, Ticket } from './types';

const dayMs = 24 * 60 * 60 * 1000;
const now = new Date();

const isoAfter = (days: number, hour: number, minute = 0) => {
  const date = new Date(now.getTime() + days * dayMs);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

const isoBefore = (days: number, hour: number, minute = 0) => {
  const date = new Date(now.getTime() - days * dayMs);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

export const categories: Category[] = ['Tech', 'Design', 'Music', 'Breakfast'];

export const seedEvents: EventItem[] = [
  {
    id: 'ev-tech',
    title: 'AI Product Builders Night',
    category: 'Tech',
    startsAt: isoAfter(1, 19),
    endsAt: isoAfter(1, 22),
    location: 'Node Space',
    address: 'Nikolskaya St, 11, Moscow',
    price: 1900,
    capacity: 120,
    cover: '/assets/event-tech.png',
    description:
      'Вечер для продуктовых команд: короткие доклады, демо-столы и нетворкинг без длинных презентаций.',
    host: 'Moscow Builders Club',
    question: 'Какой AI-продукт вы сейчас собираете или изучаете?',
    status: 'published',
  },
  {
    id: 'ev-design',
    title: 'Service Design Sprint',
    category: 'Design',
    startsAt: isoAfter(3, 14),
    endsAt: isoAfter(3, 18),
    location: 'Studio 8',
    address: 'Bersenevskaya Embankment, 6',
    price: 3200,
    capacity: 48,
    cover: '/assets/event-design.png',
    description:
      'Практический воркшоп по CJM, быстрым прототипам и фасилитации решений для цифровых сервисов.',
    host: 'Design Ops Moscow',
    question: 'Какой сервис вы хотите разобрать на воркшопе?',
    status: 'published',
  },
  {
    id: 'ev-music',
    title: 'Rooftop Vinyl Session',
    category: 'Music',
    startsAt: isoAfter(7, 20, 30),
    endsAt: isoAfter(7, 23, 30),
    location: 'Skyline Loft',
    address: 'Tverskaya St, 17',
    price: 1400,
    capacity: 86,
    cover: '/assets/event-music.png',
    description:
      'Небольшой вечер с винилом, живым сетом и спокойной зоной для общения после рабочей недели.',
    host: 'Soft Club',
    question: 'Кого вы хотите взять с собой?',
    status: 'published',
  },
  {
    id: 'ev-breakfast',
    title: 'Founders Breakfast',
    category: 'Breakfast',
    startsAt: isoAfter(10, 9),
    endsAt: isoAfter(10, 11),
    location: 'North Cafe',
    address: 'Petrovka St, 21',
    price: 2500,
    capacity: 32,
    cover: '/assets/event-breakfast.png',
    description:
      'Утренний круг предпринимателей: обмен метриками, наймом, воронками и честными выводами месяца.',
    host: 'Early Stage Circle',
    question: 'Какой главный вопрос вы хотите обсудить за завтраком?',
    status: 'published',
  },
  {
    id: 'ev-past',
    title: 'Community Ops Meetup',
    category: 'Tech',
    startsAt: isoBefore(6, 18),
    endsAt: isoBefore(6, 21),
    location: 'Hub Room',
    address: 'Myasnitskaya St, 13',
    price: 0,
    capacity: 64,
    cover: '/assets/event-cover.png',
    description: 'Прошедшая встреча про комьюнити, модерацию и работу с локальными участниками.',
    host: 'Telegram Local',
    question: 'Какая роль у вас в комьюнити?',
    status: 'published',
  },
];

export const seedTickets: Ticket[] = [
  {
    id: 'tk-1008',
    eventId: 'ev-tech',
    guestName: 'Иван Терешин',
    contact: '@ivan',
    answer: 'Собираю demo-flow для Telegram Mini Apps.',
    token: 'EVT-AI-1008',
    status: 'registered',
    registeredAt: isoBefore(1, 12),
  },
  {
    id: 'tk-1009',
    eventId: 'ev-tech',
    guestName: 'Анна Морозова',
    contact: '@annamor',
    answer: 'Хочу показать клиентский AI-ассистент.',
    token: 'EVT-AI-1009',
    status: 'checked-in',
    registeredAt: isoBefore(1, 13),
    checkedInAt: isoBefore(0, 10),
  },
  {
    id: 'tk-1010',
    eventId: 'ev-design',
    guestName: 'Никита Громов',
    contact: 'nikita@example.com',
    answer: 'Разбираю onboarding для b2b-продукта.',
    token: 'EVT-DS-1010',
    status: 'registered',
    registeredAt: isoBefore(0, 9),
  },
  {
    id: 'tk-1011',
    eventId: 'ev-past',
    guestName: 'Иван Терешин',
    contact: '@ivan',
    answer: 'Организатор локального канала.',
    token: 'EVT-PAST-1011',
    status: 'checked-in',
    registeredAt: isoBefore(10, 9),
    checkedInAt: isoBefore(6, 18, 22),
  },
];

export const initialState: AppState = {
  events: seedEvents,
  tickets: seedTickets,
  activeTicketId: 'tk-1008',
};
