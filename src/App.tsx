import { FormEvent, useEffect, useMemo, useState } from 'react';
import { categories } from './data';
import { checkInByQuery, createDraftEvent, registerForEvent, updateTicketStatus } from './mockApi';
import { loadState, resetState, saveState } from './storage';
import type { AppState, AppTab, Category, EventItem, Ticket, TicketStatus } from './types';
import {
  eventPhaseLabel,
  eventPhaseTone,
  formatEventDateParts,
  formatPrice,
  formatTimeRange,
  getEventPhase,
  initials,
  isPastEvent,
  statusLabel,
  statusTone,
  ticketEvent,
} from './utils';

type DateFilter = 'all' | 'today' | 'week' | 'past';
type NoticeTone = 'success' | 'warning' | 'danger';
type StatusTone = NoticeTone | 'neutral';
type PaymentProvider = 'stars' | 'sbp' | 'yookassa';

type TelegramWebApp = {
  expand?: () => void;
  colorScheme?: 'light' | 'dark';
  themeParams?: {
    bg_color?: string;
    text_color?: string;
    hint_color?: string;
    button_color?: string;
    button_text_color?: string;
    secondary_bg_color?: string;
  };
};

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

const tabs: Array<{ id: AppTab; label: string; icon: string }> = [
  { id: 'events', label: 'Афиша', icon: '01' },
  { id: 'tickets', label: 'Билеты', icon: '02' },
  { id: 'checkin', label: 'Check-in', icon: '03' },
  { id: 'organizer', label: 'Орг', icon: '04' },
];

const paymentMethods: Record<PaymentProvider, { label: string; note: string; production: string }> = {
  stars: {
    label: 'Telegram Stars',
    note: 'Для цифровых товаров: invoice в XTR, без provider_token.',
    production: 'Backend вызывает Bot API createInvoiceLink/sendInvoice, хранит telegram_payment_charge_id и умеет refundStarPayment.',
  },
  sbp: {
    label: 'СБП',
    note: 'Для рублей: redirect/QR через банк или агрегатора, срок оплаты обычно ограничен.',
    production: 'Backend создает payment_method_data.type=sbp, принимает webhook и сверяет paid/canceled.',
  },
  yookassa: {
    label: 'ЮKassa',
    note: 'Для карт, СБП и SberPay через hosted checkout или API confirmation_url.',
    production: 'Backend создает платеж с idempotence key, receipt, return_url и обрабатывает webhooks.',
  },
};

const dateFilters: Array<{ id: DateFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'today', label: 'Сегодня' },
  { id: 'week', label: '7 дней' },
  { id: 'past', label: 'Прошедшие' },
];

const categoryClass: Record<Category, string> = {
  Tech: 'tone-tech',
  Design: 'tone-design',
  Music: 'tone-music',
  Breakfast: 'tone-breakfast',
};

const applyTelegramTheme = () => {
  const webApp = window.Telegram?.WebApp;
  webApp?.expand?.();

  const theme = webApp?.themeParams;
  if (!theme) return;

  const root = document.documentElement;
  if (theme.bg_color) root.style.setProperty('--tg-bg', theme.bg_color);
  if (theme.text_color) root.style.setProperty('--tg-text', theme.text_color);
  if (theme.hint_color) root.style.setProperty('--tg-hint', theme.hint_color);
  if (theme.button_color) root.style.setProperty('--tg-accent', theme.button_color);
  if (theme.button_text_color) root.style.setProperty('--tg-button-text', theme.button_text_color);
  if (theme.secondary_bg_color) root.style.setProperty('--tg-surface', theme.secondary_bg_color);
};

const getEventTickets = (tickets: Ticket[], eventId: string) =>
  tickets.filter((ticket) => ticket.eventId === eventId && ticket.status !== 'cancelled');

const filterEvents = (events: EventItem[], dateFilter: DateFilter, category: Category | 'All') => {
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;

  return events.filter((event) => {
    const start = new Date(event.startsAt).getTime();
    const end = new Date(event.endsAt).getTime();
    const categoryMatch = category === 'All' || event.category === category;

    if (!categoryMatch) return false;
    if (dateFilter === 'today') return new Date(event.startsAt).toDateString() === new Date().toDateString();
    if (dateFilter === 'week') return start >= now && start <= week;
    if (dateFilter === 'past') return end < now;

    return true;
  });
};

const getAgendaStats = (events: EventItem[]) => {
  const now = Date.now();
  const week = now + 7 * 24 * 60 * 60 * 1000;

  return {
    today: events.filter((event) => new Date(event.startsAt).toDateString() === new Date().toDateString()).length,
    week: events.filter((event) => {
      const start = new Date(event.startsAt).getTime();
      return start >= now && start <= week;
    }).length,
    live: events.filter((event) => {
      const phase = getEventPhase(event);
      return phase === 'live' || phase === 'starting';
    }).length,
  };
};

const isEventClosedForRegistration = (event: EventItem) => {
  const phase = getEventPhase(event);
  return phase === 'draft' || phase === 'canceled' || phase === 'ended';
};

const eventStatus = (event: EventItem, guestsCount: number) => {
  if (guestsCount >= event.capacity) {
    return { label: 'SOLD OUT / МЕСТ НЕТ', tone: 'danger' as const };
  }

  const phase = getEventPhase(event);
  return { label: eventPhaseLabel(phase), tone: eventPhaseTone(phase) };
};

function App() {
  const [appState, setAppState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<AppTab>('events');
  const [selectedEventId, setSelectedEventId] = useState(appState.events[0]?.id ?? '');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<Category | 'All'>('All');
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('stars');

  useEffect(() => {
    applyTelegramTheme();
  }, []);

  useEffect(() => {
    saveState(appState);
  }, [appState]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab]);

  const selectedEvent =
    appState.events.find((event) => event.id === selectedEventId) ?? appState.events[0];
  const filteredEvents = filterEvents(appState.events, dateFilter, categoryFilter);
  const activeTicket =
    appState.tickets.find((ticket) => ticket.id === appState.activeTicketId) ?? appState.tickets[0];
  const activeTicketEvent = activeTicket ? ticketEvent(appState.events, activeTicket) : undefined;

  const setStateFromApi = (nextState: AppState) => {
    setAppState(nextState);
  };

  const handleResetDemo = () => {
    resetState();
    const nextState = loadState();
    setAppState(nextState);
    setSelectedEventId(nextState.events[0]?.id ?? '');
    setActiveTab('events');
  };

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="meta-label">City pass / Telegram</p>
          <h1>ГОРОД / СЕГОДНЯ</h1>
        </div>
        <button className="ghost-button" type="button" onClick={() => setActiveTab('tickets')}>
          МОИ БИЛЕТЫ →
        </button>
      </header>

      <main className="content">
        {activeTab === 'events' && (
          <EventsScreen
            appState={appState}
            categoryFilter={categoryFilter}
            dateFilter={dateFilter}
            events={filteredEvents}
            selectedEvent={selectedEvent}
            onCategoryChange={setCategoryFilter}
            onDateChange={setDateFilter}
            onOpenTicket={() => setActiveTab('tickets')}
            paymentProvider={paymentProvider}
            onPaymentProviderChange={setPaymentProvider}
            onRegister={async (payload) => {
              const nextState = await registerForEvent(appState, payload);
              setStateFromApi(nextState);
              setActiveTab('tickets');
            }}
            onSelectEvent={setSelectedEventId}
          />
        )}

        {activeTab === 'tickets' && (
          <TicketsScreen
            activeTicket={activeTicket}
            activeTicketEvent={activeTicketEvent}
            events={appState.events}
            tickets={appState.tickets}
            onSelectTicket={(ticketId) => setAppState({ ...appState, activeTicketId: ticketId })}
          />
        )}

        {activeTab === 'checkin' && (
          <CheckInScreen
            events={appState.events}
            tickets={appState.tickets}
            onCheckIn={async (query) => {
              const result = await checkInByQuery(appState, query);
              setStateFromApi(result.state);
              return { message: result.message, tone: result.tone };
            }}
          />
        )}

        {activeTab === 'organizer' && (
          <OrganizerScreen
            appState={appState}
            selectedEvent={selectedEvent}
            onCreateDraft={async (title) => setStateFromApi(await createDraftEvent(appState, title))}
            onReset={handleResetDemo}
            onSelectEvent={setSelectedEventId}
            onStatusChange={async (ticketId, status) =>
              setStateFromApi(await updateTicketStatus(appState, ticketId, status))
            }
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            paymentProvider={paymentProvider}
            onPaymentProviderChange={setPaymentProvider}
          />
        )}
      </main>

      <nav className="tabbar" aria-label="Основная навигация">
        {tabs.map((tab) => (
          <button
            className={tab.id === activeTab ? 'tab active' : 'tab'}
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
          >
            <span className="tab-icon">{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function EventsScreen({
  appState,
  categoryFilter,
  dateFilter,
  events,
  selectedEvent,
  onCategoryChange,
  onDateChange,
  onOpenTicket,
  onPaymentProviderChange,
  onRegister,
  onSelectEvent,
  paymentProvider,
}: {
  appState: AppState;
  categoryFilter: Category | 'All';
  dateFilter: DateFilter;
  events: EventItem[];
  selectedEvent?: EventItem;
  onCategoryChange: (category: Category | 'All') => void;
  onDateChange: (filter: DateFilter) => void;
  onOpenTicket: () => void;
  onPaymentProviderChange: (provider: PaymentProvider) => void;
  onRegister: (payload: {
    eventId: string;
    guestName: string;
    contact: string;
    answer: string;
  }) => Promise<void>;
  onSelectEvent: (eventId: string) => void;
  paymentProvider: PaymentProvider;
}) {
  const featuredEvent =
    appState.events.find((event) => {
      const phase = getEventPhase(event);
      return phase === 'live' || phase === 'starting' || phase === 'upcoming';
    }) ?? appState.events[0];
  const agendaStats = getAgendaStats(appState.events);

  return (
    <section className="screen stack">
      <div className="screen-title">
        <div>
          <h2>ВЫБРАНО РЕДАКЦИЕЙ</h2>
          <p>{agendaStats.live} в эфире · {agendaStats.week} на этой неделе</p>
        </div>
      </div>

      {featuredEvent && (
        <AgendaHero
          event={featuredEvent}
          guestsCount={getEventTickets(appState.tickets, featuredEvent.id).length}
          onSelect={() => onSelectEvent(featuredEvent.id)}
        />
      )}

      <FilterRail
        categoryFilter={categoryFilter}
        dateFilter={dateFilter}
        onCategoryChange={onCategoryChange}
        onDateChange={onDateChange}
      />

      <div className="section-rule">
        <h3>НА ЭТОЙ НЕДЕЛЕ</h3>
        <span>{String(events.length).padStart(2, '0')} СОБЫТИЙ</span>
      </div>

      {events.length ? (
        <div className="event-list">
          {events.map((event) => (
            <EventCard
              event={event}
              guestsCount={getEventTickets(appState.tickets, event.id).length}
              isSelected={event.id === selectedEvent?.id}
              key={event.id}
              onSelect={() => onSelectEvent(event.id)}
            />
          ))}
        </div>
      ) : (
        <EmptyState title="В подборке пусто" text="Смените дату или категорию, чтобы увидеть события." />
      )}

      {selectedEvent && (
        <EventDetail
          event={selectedEvent}
          paymentProvider={paymentProvider}
          tickets={appState.tickets}
          onOpenTicket={onOpenTicket}
          onPaymentProviderChange={onPaymentProviderChange}
          onRegister={onRegister}
        />
      )}
    </section>
  );
}

function FilterRail({
  categoryFilter,
  dateFilter,
  onCategoryChange,
  onDateChange,
}: {
  categoryFilter: Category | 'All';
  dateFilter: DateFilter;
  onCategoryChange: (category: Category | 'All') => void;
  onDateChange: (filter: DateFilter) => void;
}) {
  return (
    <div className="filters">
      <div className="chip-row" aria-label="Фильтр по дате">
        {dateFilters.map((item) => (
          <button
            className={dateFilter === item.id ? 'chip active' : 'chip'}
            key={item.id}
            type="button"
            onClick={() => onDateChange(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="chip-row" aria-label="Фильтр по категории">
        {(['All', ...categories] as Array<Category | 'All'>).map((item) => (
          <button
            className={categoryFilter === item ? 'chip active' : 'chip'}
            key={item}
            type="button"
            onClick={() => onCategoryChange(item)}
          >
            {item}
          </button>
        ))}
      </div>
    </div>
  );
}

function AgendaHero({
  event,
  guestsCount,
  onSelect,
}: {
  event: EventItem;
  guestsCount: number;
  onSelect: () => void;
}) {
  const date = formatEventDateParts(event);
  const displayStatus = eventStatus(event, guestsCount);

  return (
    <section className={`agenda-hero ${categoryClass[event.category]}`}>
      <div className="agenda-poster">
        <CoverImage event={event} />
        <div className="poster-title">
          <span>{event.category} / {event.host}</span>
          <h3>{event.title}</h3>
        </div>
      </div>
      <div className="agenda-copy">
        <div className="poster-date">
          <strong>{date.day}</strong>
          <span>{date.month} / {date.weekday}</span>
        </div>
        <div>
          <StatusPill label={displayStatus.label} tone={displayStatus.tone} />
          <p><strong>{date.time}</strong> · {event.location}</p>
          <small>{guestsCount}/{event.capacity} гостей</small>
        </div>
      </div>
      <button className="primary-button wide" type="button" onClick={onSelect}>
        ОТКРЫТЬ СОБЫТИЕ <span aria-hidden="true">→</span>
      </button>
    </section>
  );
}

function EventCard({
  event,
  guestsCount,
  isSelected,
  onSelect,
}: {
  event: EventItem;
  guestsCount: number;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const date = formatEventDateParts(event);
  const displayStatus = eventStatus(event, guestsCount);

  return (
    <button className={isSelected ? 'event-card selected' : 'event-card'} type="button" onClick={onSelect}>
      <div className={`event-date ${categoryClass[event.category]}`}>
        <strong>{date.day}</strong>
        <span>{date.month}</span>
        <small>{date.weekday}</small>
      </div>
      <div className="event-card-body">
        <div className="card-line">
          <span>{date.time} / {event.category}</span>
          <StatusPill label={displayStatus.label} tone={displayStatus.tone} />
        </div>
        <h3>{event.title}</h3>
        <p>{event.location} / {formatPrice(event.price)}</p>
        <div className="card-footer">
          <span>{guestsCount}/{event.capacity} ГОСТЕЙ</span>
          <span aria-hidden="true">→</span>
        </div>
      </div>
    </button>
  );
}

function EventDetail({
  event,
  paymentProvider,
  tickets,
  onOpenTicket,
  onPaymentProviderChange,
  onRegister,
}: {
  event: EventItem;
  paymentProvider: PaymentProvider;
  tickets: Ticket[];
  onOpenTicket: () => void;
  onPaymentProviderChange: (provider: PaymentProvider) => void;
  onRegister: (payload: {
    eventId: string;
    guestName: string;
    contact: string;
    answer: string;
  }) => Promise<void>;
}) {
  const activeTickets = getEventTickets(tickets, event.id);
  const ownTicket = tickets.find((ticket) => ticket.eventId === event.id && ticket.guestName === 'Иван Терешин');
  const soldOut = activeTickets.length >= event.capacity;
  const phase = getEventPhase(event);
  const registrationClosed = soldOut || isEventClosedForRegistration(event);

  return (
    <article className="detail-panel">
      <div className="detail-poster">
        <CoverImage event={event} />
        <div className="detail-poster-copy">
          <span>{formatEventDateParts(event).day} {formatEventDateParts(event).month} / {formatEventDateParts(event).time}</span>
          <strong>{event.title}</strong>
        </div>
      </div>
      <div className="detail-content">
        <div className="detail-heading">
          <div>
            <p className="meta-label">ПРОГРАММА / {event.host}</p>
            <h2>ПРАКТИЧЕСКАЯ ИНФОРМАЦИЯ</h2>
          </div>
          <StatusPill label={eventPhaseLabel(phase)} tone={eventPhaseTone(phase)} />
        </div>

        <p className="description">{event.description}</p>

        <div className="info-grid">
          <InfoTile label="Время" value={formatTimeRange(event)} />
          <InfoTile label="Место" value={event.location} detail={event.address} />
          <InfoTile label="Цена" value={formatPrice(event.price)} />
          <InfoTile label="Гости" value={`${activeTickets.length}/${event.capacity}`} detail="registered" />
        </div>

        <div className="arrival-card">
          <strong>КАК ПОПАСТЬ</strong>
          <span>{event.address}</span>
          <small>{phase === 'live' ? 'Двери открыты. Подготовьте билет до входа.' : 'Покажите City Pass сотруднику на входе.'}</small>
        </div>

        <GuestStrip tickets={activeTickets} />

        <PaymentPanel
          event={event}
          provider={paymentProvider}
          registrationClosed={registrationClosed}
          onProviderChange={onPaymentProviderChange}
        />

        {ownTicket ? (
          <div className="inline-action">
            <div>
              <strong>Вы уже в списке</strong>
              <span>{statusLabel(ownTicket.status)} · {ownTicket.token}</span>
            </div>
            <button className="primary-button" type="button" onClick={onOpenTicket}>
              Открыть билет
            </button>
          </div>
        ) : (
          <RegistrationForm
            event={event}
            disabled={registrationClosed}
            paymentProvider={paymentProvider}
            onRegister={onRegister}
          />
        )}
      </div>
    </article>
  );
}

function PaymentPanel({
  event,
  provider,
  registrationClosed,
  onProviderChange,
}: {
  event: EventItem;
  provider: PaymentProvider;
  registrationClosed: boolean;
  onProviderChange: (provider: PaymentProvider) => void;
}) {
  const selected = paymentMethods[provider];
  const isFree = event.price === 0;

  return (
    <section className="payment-panel">
      <div className="payment-heading">
        <div>
          <span>Payment route</span>
          <strong>{isFree ? 'Free RSVP' : formatPrice(event.price)}</strong>
        </div>
        <StatusPill
          label={registrationClosed ? 'Closed' : isFree ? 'No payment' : 'Ready'}
          tone={registrationClosed ? 'neutral' : 'success'}
        />
      </div>

      {!isFree && (
        <PaymentMethodPicker
          provider={provider}
          onProviderChange={onProviderChange}
        />
      )}

      <p>{isFree ? 'Билет бесплатный. Backend все равно должен записать RSVP и Telegram user id.' : selected.note}</p>
      <small>{isFree ? 'Production: проверка initData, rate limit, webhook события.' : selected.production}</small>
    </section>
  );
}

function PaymentMethodPicker({
  provider,
  onProviderChange,
}: {
  provider: PaymentProvider;
  onProviderChange: (provider: PaymentProvider) => void;
}) {
  return (
    <div className="payment-methods" role="group" aria-label="Payment provider">
      {(Object.keys(paymentMethods) as PaymentProvider[]).map((method) => (
        <button
          className={provider === method ? 'payment-method active' : 'payment-method'}
          key={method}
          type="button"
          onClick={() => onProviderChange(method)}
        >
          <strong>{paymentMethods[method].label}</strong>
          <span>{method === 'stars' ? 'XTR' : method === 'sbp' ? 'QR/redirect' : 'Checkout'}</span>
        </button>
      ))}
    </div>
  );
}

function RegistrationForm({
  disabled,
  event,
  paymentProvider,
  onRegister,
}: {
  disabled: boolean;
  event: EventItem;
  paymentProvider: PaymentProvider;
  onRegister: (payload: {
    eventId: string;
    guestName: string;
    contact: string;
    answer: string;
  }) => Promise<void>;
}) {
  const [guestName, setGuestName] = useState('Иван Терешин');
  const [contact, setContact] = useState('@ivan');
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (eventForm: FormEvent<HTMLFormElement>) => {
    eventForm.preventDefault();
    if (disabled || loading || !guestName.trim() || !contact.trim()) return;

    setLoading(true);
    await onRegister({ eventId: event.id, guestName, contact, answer });
    setLoading(false);
  };

  return (
    <form className="form-panel" onSubmit={submit}>
      <div className="form-title">
        <strong>RSVP</strong>
        <span>{disabled ? 'Регистрация закрыта' : event.price > 0 ? paymentMethods[paymentProvider].label : '1 минута до билета'}</span>
      </div>
      <label>
        Имя
        <input value={guestName} onChange={(input) => setGuestName(input.target.value)} />
      </label>
      <label>
        Контакт
        <input value={contact} onChange={(input) => setContact(input.target.value)} />
      </label>
      <label>
        {event.question}
        <textarea value={answer} onChange={(input) => setAnswer(input.target.value)} rows={3} />
      </label>
      <button className="primary-button wide" disabled={disabled || loading} type="submit">
        {loading ? 'Регистрируем...' : event.price > 0 ? 'Создать оплату и RSVP' : 'Зарегистрироваться'}
      </button>
    </form>
  );
}

function TicketsScreen({
  activeTicket,
  activeTicketEvent,
  events,
  tickets,
  onSelectTicket,
}: {
  activeTicket?: Ticket;
  activeTicketEvent?: EventItem;
  events: EventItem[];
  tickets: Ticket[];
  onSelectTicket: (ticketId: string) => void;
}) {
  const [mode, setMode] = useState<'upcoming' | 'past'>('upcoming');
  const listedTickets = tickets.filter((ticket) => {
    const event = ticketEvent(events, ticket);
    if (!event) return false;
    return mode === 'past' ? isPastEvent(event) : !isPastEvent(event);
  });

  return (
    <section className="screen stack">
      <div className="screen-title">
        <div>
          <h2>МОИ CITY PASS</h2>
          <p>Билет, статус входа и маршрут — в одном документе.</p>
        </div>
      </div>

      <div className="segmented">
        <button className={mode === 'upcoming' ? 'active' : ''} type="button" onClick={() => setMode('upcoming')}>
          ПРЕДСТОЯЩИЕ
        </button>
        <button className={mode === 'past' ? 'active' : ''} type="button" onClick={() => setMode('past')}>
          АРХИВ
        </button>
      </div>

      <div className="ticket-list">
        {listedTickets.map((ticket) => {
          const event = ticketEvent(events, ticket);
          if (!event) return null;

          return (
            <button
              className={ticket.id === activeTicket?.id ? 'ticket-row active' : 'ticket-row'}
              key={ticket.id}
              type="button"
              onClick={() => onSelectTicket(ticket.id)}
            >
              <span className="avatar">{initials(ticket.guestName)}</span>
              <span>
                <strong>{event.title}</strong>
                <small>{formatTimeRange(event)}</small>
              </span>
              <StatusPill label={statusLabel(ticket.status)} tone={statusTone(ticket.status)} />
            </button>
          );
        })}
      </div>

      {activeTicket && activeTicketEvent ? (
        <TicketCard event={activeTicketEvent} ticket={activeTicket} />
      ) : (
        <EmptyState title="Билетов пока нет" text="Зарегистрируйтесь на событие из афиши." />
      )}
    </section>
  );
}

function TicketCard({ event, ticket }: { event: EventItem; ticket: Ticket }) {
  const [shared, setShared] = useState(false);
  const date = formatEventDateParts(event);
  const phase = getEventPhase(event);

  return (
    <article className="ticket-card">
      <div className="ticket-stub">
        <span>CITY PASS / ENTRY</span>
        <strong>{date.day} {date.month}</strong>
        <small>{date.time}</small>
      </div>
      <div className="ticket-top">
        <div>
          <p className="meta-label">БИЛЕТ № {ticket.id.replace('tk-', '')}</p>
          <h2>{event.title}</h2>
        </div>
        <div className="ticket-status-stack">
          <StatusPill label={statusLabel(ticket.status)} tone={statusTone(ticket.status)} />
          <StatusPill label={eventPhaseLabel(phase)} tone={eventPhaseTone(phase)} />
        </div>
      </div>

      <div className="ticket-body">
        <QrCode token={ticket.token} />
        <div className="ticket-info">
          <span>ВЛАДЕЛЕЦ</span>
          <strong>{ticket.guestName}</strong>
          <span>ТОКЕН ВХОДА</span>
          <strong>{ticket.token}</strong>
        </div>
      </div>

      <div className="ticket-meta-grid">
        <InfoTile label="ВХОД" value={ticket.status === 'checked-in' ? 'ПРОЙДЕН' : 'ГОТОВ'} detail={ticket.status === 'checked-in' ? 'Повторный вход заблокирован' : 'Покажите код сотруднику'} />
        <InfoTile label="ТИП" value="STANDARD" detail={formatPrice(event.price)} />
        <InfoTile label="АДРЕС" value={event.location} detail={event.address} />
      </div>

      <button
        className={shared ? 'secondary-button success' : 'secondary-button'}
        type="button"
        onClick={() => {
          setShared(true);
          window.setTimeout(() => setShared(false), 1600);
        }}
      >
        {shared ? 'ССЫЛКА СКОПИРОВАНА' : 'ПОДЕЛИТЬСЯ БИЛЕТОМ'}
      </button>
    </article>
  );
}

function CheckInScreen({
  events,
  tickets,
  onCheckIn,
}: {
  events: EventItem[];
  tickets: Ticket[];
  onCheckIn: (query: string) => Promise<{ message: string; tone: NoticeTone }>;
}) {
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<{ message: string; tone: NoticeTone }>();
  const [loading, setLoading] = useState(false);
  const latestTickets = tickets.slice(0, 5);
  const activeTickets = tickets.filter((ticket) => ticket.status !== 'cancelled');
  const checkedIn = activeTickets.filter((ticket) => ticket.status === 'checked-in').length;
  const matchedTicket = tickets.find((ticket) => {
    const value = query.trim().toLowerCase();
    return value && `${ticket.token} ${ticket.guestName} ${ticket.contact}`.toLowerCase().includes(value);
  });
  const matchedEvent = matchedTicket ? ticketEvent(events, matchedTicket) : undefined;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    const result = await onCheckIn(query);
    setNotice(result);
    setLoading(false);
  };

  return (
    <section className="screen stack checkin-screen">
      <div className="screen-title">
        <div>
          <p className="meta-label">ВХОД / OPERATION MODE</p>
          <h2>CHECK-IN</h2>
          <p>Токен, имя или контакт. Вердикт должен читаться с расстояния.</p>
        </div>
      </div>

      <div className="gate-summary">
        <div>
          <span>В ЗАЛЕ</span>
          <strong>{checkedIn}/{activeTickets.length}</strong>
          <small>ИЗ {activeTickets.length} ГОСТЕЙ</small>
        </div>
        <div>
          <span>ПОВТОРНЫЙ ВХОД</span>
          <strong>BLOCK</strong>
          <small>ПРИЧИНА НА ЭКРАНЕ</small>
        </div>
      </div>

      <form className="scan-panel" onSubmit={submit}>
        <div className="scan-frame">
          <span />
          <span />
          <span />
          <span />
          <strong>READY / 01</strong>
        </div>
        <label>
          ТОКЕН, ИМЯ ИЛИ КОНТАКТ
          <input
            placeholder="Например EVT-AI-1008 или Анна"
            value={query}
            onChange={(input) => setQuery(input.target.value)}
          />
        </label>
        <button className="primary-button wide" disabled={loading} type="submit">
          {loading ? 'ПРОВЕРЯЕМ...' : 'ПРОВЕРИТЬ БИЛЕТ'}
        </button>
        {notice && (
          <div className={`gate-verdict ${notice.tone}`} role="status">
            <span>{notice.tone === 'success' ? 'ВХОД РАЗРЕШЁН' : notice.tone === 'warning' ? 'ПОВТОРНЫЙ ВХОД' : 'ВХОД ЗАКРЫТ'}</span>
            <strong>{matchedTicket?.guestName ?? 'БИЛЕТ НЕ НАЙДЕН'}</strong>
            <small>{matchedEvent?.title ?? notice.message}</small>
            <b>{notice.message}</b>
          </div>
        )}
      </form>

      <div className="quick-list">
        <h3>ОЧЕРЕДЬ / БЫСТРЫЙ ДОСТУП</h3>
        {latestTickets.map((ticket) => {
          const event = ticketEvent(events, ticket);
          return (
            <button className="quick-row" key={ticket.id} type="button" onClick={() => setQuery(ticket.token)}>
              <span>{ticket.token}</span>
              <small>{ticket.guestName} · {event?.title ?? 'Unknown event'}</small>
              <StatusPill label={statusLabel(ticket.status)} tone={statusTone(ticket.status)} />
            </button>
          );
        })}
      </div>
    </section>
  );
}

function OrganizerScreen({
  appState,
  selectedEvent,
  onCreateDraft,
  onReset,
  onSelectEvent,
  onStatusChange,
}: {
  appState: AppState;
  selectedEvent?: EventItem;
  onCreateDraft: (title: string) => Promise<void>;
  onReset: () => void;
  onSelectEvent: (eventId: string) => void;
  onStatusChange: (ticketId: string, status: TicketStatus) => Promise<void>;
}) {
  const [draftTitle, setDraftTitle] = useState('Private Product Meetup');
  const [loading, setLoading] = useState(false);
  const eventTickets = selectedEvent ? getEventTickets(appState.tickets, selectedEvent.id) : [];
  const checkedIn = eventTickets.filter((ticket) => ticket.status === 'checked-in').length;
  const registered = eventTickets.length;

  const totalStats = useMemo(() => {
    const activeTickets = appState.tickets.filter((ticket) => ticket.status !== 'cancelled');
    return {
      registered: activeTickets.length,
      checkedIn: activeTickets.filter((ticket) => ticket.status === 'checked-in').length,
      events: appState.events.length,
    };
  }, [appState.events.length, appState.tickets]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    await onCreateDraft(draftTitle);
    setLoading(false);
  };

  return (
    <section className="screen stack organizer-screen">
      <div className="screen-title">
        <div>
          <p className="meta-label">OPERATIONS CONSOLE</p>
          <h2>ОРГАНИЗАТОР</h2>
          <p>Гости, пропускная способность и ручное управление статусами.</p>
        </div>
        <button className="ghost-button operational-reset" type="button" onClick={onReset}>
          СБРОС ДЕМО
        </button>
      </div>

      <div className="stats-grid">
        <InfoTile label="СОБЫТИЯ" value={String(totalStats.events).padStart(2, '0')} />
        <InfoTile label="ГОСТИ" value={String(totalStats.registered).padStart(2, '0')} />
        <InfoTile label="ВОШЛИ" value={String(totalStats.checkedIn).padStart(2, '0')} />
      </div>

      <form className="draft-form" onSubmit={create}>
        <label>
          Demo event draft
          <input value={draftTitle} onChange={(input) => setDraftTitle(input.target.value)} />
        </label>
        <button className="secondary-button" disabled={loading} type="submit">
          {loading ? 'Создаем...' : 'Создать draft'}
        </button>
      </form>

      <div className="event-selector">
        {appState.events.map((event) => (
          <button
            className={event.id === selectedEvent?.id ? 'chip active' : 'chip'}
            key={event.id}
            type="button"
            onClick={() => onSelectEvent(event.id)}
          >
            {event.title}
          </button>
        ))}
      </div>

      {selectedEvent && (
        <section className="guest-panel">
          <div className="guest-header">
            <div>
              <p className="meta-label">Guest list</p>
              <h3>{selectedEvent.title}</h3>
            </div>
            <StatusPill label={`${checkedIn}/${registered} in`} tone="success" />
          </div>

          {eventTickets.length ? (
            eventTickets.map((ticket) => (
              <GuestRow
                key={ticket.id}
                ticket={ticket}
                onStatusChange={(status) => onStatusChange(ticket.id, status)}
              />
            ))
          ) : (
            <EmptyState title="Нет гостей" text="Пока никто не зарегистрировался на это событие." />
          )}
        </section>
      )}
    </section>
  );
}

function GuestRow({
  ticket,
  onStatusChange,
}: {
  ticket: Ticket;
  onStatusChange: (status: TicketStatus) => Promise<void>;
}) {
  const [loadingStatus, setLoadingStatus] = useState<TicketStatus>();

  const update = async (status: TicketStatus) => {
    setLoadingStatus(status);
    await onStatusChange(status);
    setLoadingStatus(undefined);
  };

  return (
    <div className="guest-row">
      <span className="avatar">{initials(ticket.guestName)}</span>
      <div>
        <strong>{ticket.guestName}</strong>
        <small>{ticket.contact} · {ticket.token}</small>
      </div>
      <div className="guest-actions">
        <button disabled={loadingStatus === 'registered'} type="button" onClick={() => update('registered')}>
          RSVP
        </button>
        <button disabled={loadingStatus === 'checked-in'} type="button" onClick={() => update('checked-in')}>
          In
        </button>
        <button disabled={loadingStatus === 'cancelled'} type="button" onClick={() => update('cancelled')}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function SettingsScreen({
  paymentProvider,
  onPaymentProviderChange,
}: {
  paymentProvider: PaymentProvider;
  onPaymentProviderChange: (provider: PaymentProvider) => void;
}) {
  const checklist = [
    ['Telegram auth', 'Validate initData on backend before ticket, check-in and organizer actions.'],
    ['Payments', 'Create invoice/payment session only on server, never in the Mini App client.'],
    ['Receipts', 'For YooKassa/SBP add receipt data, webhook signature checks and idempotence keys.'],
    ['Operations', 'Atomic check-in, organizer roles, audit log, refunds and monitoring.'],
  ];

  return (
    <section className="screen stack settings-screen">
      <div className="screen-title">
        <div>
          <h2>Settings</h2>
          <p>Production режим, оплата и безопасные backend-контуры.</p>
        </div>
      </div>

      <section className="settings-panel">
        <div className="payment-heading">
          <div>
            <span>Default payment</span>
            <strong>{paymentMethods[paymentProvider].label}</strong>
          </div>
          <StatusPill label="Demo ready" tone="success" />
        </div>
        <PaymentMethodPicker provider={paymentProvider} onProviderChange={onPaymentProviderChange} />
        <p>{paymentMethods[paymentProvider].production}</p>
      </section>

      <section className="settings-panel">
        <div className="payment-heading">
          <div>
            <span>Production checklist</span>
            <strong>Before launch</strong>
          </div>
        </div>
        <div className="settings-list">
          {checklist.map(([title, text]) => (
            <article className="settings-row" key={title}>
              <strong>{title}</strong>
              <span>{text}</span>
            </article>
          ))}
        </div>
      </section>
    </section>
  );
}

function CoverImage({ compact = false, event }: { compact?: boolean; event: EventItem }) {
  const [loaded, setLoaded] = useState(true);

  return (
    <div className={`cover ${compact ? 'compact' : ''} ${categoryClass[event.category]}`}>
      {loaded && <img alt="" src={event.cover} onError={() => setLoaded(false)} />}
      <div className="cover-copy">
        <span>{event.category}</span>
        {!compact && <strong>{event.location}</strong>}
      </div>
    </div>
  );
}

function GuestStrip({ tickets }: { tickets: Ticket[] }) {
  const visibleTickets = tickets.slice(0, 5);

  return (
    <div className="guest-strip">
      <div className="avatar-stack">
        {visibleTickets.map((ticket) => (
          <span className="avatar" key={ticket.id}>{initials(ticket.guestName)}</span>
        ))}
      </div>
      <span>{tickets.length ? `${tickets.length} гостей уже в списке` : 'Будьте первым гостем'}</span>
    </div>
  );
}

function InfoTile({ detail, label, value }: { detail?: string; label: string; value: string }) {
  return (
    <div className="info-tile">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

function StatusPill({ label, tone }: { label: string; tone: StatusTone }) {
  return <span className={`status-pill ${tone}`}>{label}</span>;
}

function QrCode({ token }: { token: string }) {
  const cells = Array.from({ length: 81 }, (_, index) => {
    const code = token.charCodeAt(index % token.length);
    const finder =
      (index < 27 && index % 9 < 3) ||
      (index < 27 && index % 9 > 5) ||
      (index > 53 && index % 9 < 3);
    return finder || (code + index * 7) % 4 === 0;
  });

  return (
    <div className="qr" aria-label={`QR-like token ${token}`}>
      {cells.map((filled, index) => (
        <span className={filled ? 'filled' : ''} key={`${token}-${index}`} />
      ))}
    </div>
  );
}

function EmptyState({ text, title }: { text: string; title: string }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <span>{text}</span>
    </div>
  );
}

export default App;
