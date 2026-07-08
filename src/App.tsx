import { FormEvent, useEffect, useMemo, useState } from 'react';
import { categories } from './data';
import { checkInByQuery, createDraftEvent, registerForEvent, updateTicketStatus } from './mockApi';
import { loadState, resetState, saveState } from './storage';
import type { AppState, AppTab, Category, EventItem, Ticket, TicketStatus } from './types';
import {
  formatPrice,
  formatTimeRange,
  initials,
  isPastEvent,
  statusLabel,
  statusTone,
  ticketEvent,
} from './utils';

type DateFilter = 'all' | 'today' | 'week' | 'past';
type NoticeTone = 'success' | 'warning' | 'danger';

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
  { id: 'events', label: 'Афиша', icon: 'cal' },
  { id: 'tickets', label: 'Билеты', icon: 'qr' },
  { id: 'checkin', label: 'Check-in', icon: 'scan' },
  { id: 'organizer', label: 'Орг', icon: 'list' },
];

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

function App() {
  const [appState, setAppState] = useState<AppState>(() => loadState());
  const [activeTab, setActiveTab] = useState<AppTab>('events');
  const [selectedEventId, setSelectedEventId] = useState(appState.events[0]?.id ?? '');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<Category | 'All'>('All');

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
          <p className="meta-label">Telegram Mini App</p>
          <h1>Event Companion</h1>
        </div>
        <button className="ghost-button" type="button" onClick={handleResetDemo}>
          Reset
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
            onSelectEvent={setSelectedEventId}
            onStatusChange={async (ticketId, status) =>
              setStateFromApi(await updateTicketStatus(appState, ticketId, status))
            }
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
  onRegister,
  onSelectEvent,
}: {
  appState: AppState;
  categoryFilter: Category | 'All';
  dateFilter: DateFilter;
  events: EventItem[];
  selectedEvent?: EventItem;
  onCategoryChange: (category: Category | 'All') => void;
  onDateChange: (filter: DateFilter) => void;
  onOpenTicket: () => void;
  onRegister: (payload: {
    eventId: string;
    guestName: string;
    contact: string;
    answer: string;
  }) => Promise<void>;
  onSelectEvent: (eventId: string) => void;
}) {
  return (
    <section className="screen stack">
      <div className="screen-title">
        <div>
          <h2>Афиша</h2>
          <p>Выберите событие, зарегистрируйтесь и получите билет.</p>
        </div>
      </div>

      <FilterRail
        categoryFilter={categoryFilter}
        dateFilter={dateFilter}
        onCategoryChange={onCategoryChange}
        onDateChange={onDateChange}
      />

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

      {selectedEvent && (
        <EventDetail
          event={selectedEvent}
          tickets={appState.tickets}
          onOpenTicket={onOpenTicket}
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
  return (
    <button className={isSelected ? 'event-card selected' : 'event-card'} type="button" onClick={onSelect}>
      <CoverImage event={event} compact />
      <div className="event-card-body">
        <div className="card-line">
          <span className={`category-dot ${categoryClass[event.category]}`} />
          <span>{event.category}</span>
          {event.status === 'draft' && <span className="small-badge">Draft</span>}
        </div>
        <h3>{event.title}</h3>
        <p>{formatTimeRange(event)}</p>
        <div className="card-footer">
          <span>{formatPrice(event.price)}</span>
          <span>{guestsCount}/{event.capacity}</span>
        </div>
      </div>
    </button>
  );
}

function EventDetail({
  event,
  tickets,
  onOpenTicket,
  onRegister,
}: {
  event: EventItem;
  tickets: Ticket[];
  onOpenTicket: () => void;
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
  const past = isPastEvent(event);

  return (
    <article className="detail-panel">
      <CoverImage event={event} />
      <div className="detail-content">
        <div className="detail-heading">
          <div>
            <p className="meta-label">{event.host}</p>
            <h2>{event.title}</h2>
          </div>
          <StatusPill label={event.status === 'draft' ? 'Draft' : past ? 'Past' : 'Live'} tone={past ? 'neutral' : 'success'} />
        </div>

        <p className="description">{event.description}</p>

        <div className="info-grid">
          <InfoTile label="Время" value={formatTimeRange(event)} />
          <InfoTile label="Место" value={event.location} detail={event.address} />
          <InfoTile label="Цена" value={formatPrice(event.price)} />
          <InfoTile label="Гости" value={`${activeTickets.length}/${event.capacity}`} detail="registered" />
        </div>

        <GuestStrip tickets={activeTickets} />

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
          <RegistrationForm event={event} disabled={soldOut || past} onRegister={onRegister} />
        )}
      </div>
    </article>
  );
}

function RegistrationForm({
  disabled,
  event,
  onRegister,
}: {
  disabled: boolean;
  event: EventItem;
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
        <span>{disabled ? 'Регистрация закрыта' : '1 минута до билета'}</span>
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
        {loading ? 'Регистрируем...' : 'Зарегистрироваться'}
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
          <h2>Мои билеты</h2>
          <p>QR-like код, статус и адрес доступны без backend.</p>
        </div>
      </div>

      <div className="segmented">
        <button className={mode === 'upcoming' ? 'active' : ''} type="button" onClick={() => setMode('upcoming')}>
          Будущие
        </button>
        <button className={mode === 'past' ? 'active' : ''} type="button" onClick={() => setMode('past')}>
          Прошедшие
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

  return (
    <article className="ticket-card">
      <div className="ticket-top">
        <div>
          <p className="meta-label">Ticket</p>
          <h2>{event.title}</h2>
        </div>
        <StatusPill label={statusLabel(ticket.status)} tone={statusTone(ticket.status)} />
      </div>

      <div className="ticket-body">
        <QrCode token={ticket.token} />
        <div className="ticket-info">
          <span>{ticket.guestName}</span>
          <strong>{ticket.token}</strong>
          <small>{formatTimeRange(event)}</small>
          <small>{event.address}</small>
        </div>
      </div>

      <button
        className={shared ? 'secondary-button success' : 'secondary-button'}
        type="button"
        onClick={() => {
          setShared(true);
          window.setTimeout(() => setShared(false), 1600);
        }}
      >
        {shared ? 'Ссылка скопирована' : 'Share ticket'}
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

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    const result = await onCheckIn(query);
    setNotice(result);
    setLoading(false);
  };

  return (
    <section className="screen stack">
      <div className="screen-title">
        <div>
          <h2>Check-in</h2>
          <p>Ручной поиск по имени, контакту или токену. Повторный вход блокируется.</p>
        </div>
      </div>

      <form className="scan-panel" onSubmit={submit}>
        <div className="scan-frame">
          <span />
          <span />
          <span />
          <span />
          <strong>SCAN</strong>
        </div>
        <label>
          Токен или гость
          <input
            placeholder="Например EVT-AI-1008 или Анна"
            value={query}
            onChange={(input) => setQuery(input.target.value)}
          />
        </label>
        <button className="primary-button wide" disabled={loading} type="submit">
          {loading ? 'Проверяем...' : 'Отметить вход'}
        </button>
        {notice && <div className={`notice ${notice.tone}`}>{notice.message}</div>}
      </form>

      <div className="quick-list">
        <h3>Последние билеты</h3>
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
  onSelectEvent,
  onStatusChange,
}: {
  appState: AppState;
  selectedEvent?: EventItem;
  onCreateDraft: (title: string) => Promise<void>;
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
    <section className="screen stack">
      <div className="screen-title">
        <div>
          <h2>Организатор</h2>
          <p>Гости, статистика, статусы и черновик события.</p>
        </div>
      </div>

      <div className="stats-grid">
        <InfoTile label="Events" value={String(totalStats.events)} />
        <InfoTile label="Registered" value={String(totalStats.registered)} />
        <InfoTile label="Checked-in" value={String(totalStats.checkedIn)} />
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

function StatusPill({ label, tone }: { label: string; tone: 'neutral' | 'success' | 'danger' }) {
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
