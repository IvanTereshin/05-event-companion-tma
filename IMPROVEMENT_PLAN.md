# Improvement plan: Event Companion TMA

Основано на `CUSTOMER_REVIEW.md`. Цель - сделать афишу и билет живыми, а check-in быстрым и надежным.

## Целевое направление

Ниша: event companion for local events.
Визуальный стиль: poster-led, high contrast, крупные даты, разные mood-палитры событий.
Главное ощущение: пользователь видит событие, понимает статус билета и быстро проходит check-in.

## Фаза 1. Дизайн-система

- Сделать первый экран как curated agenda: today, this week, featured event.
- Переработать карточки событий в poster cards.
- Детальную страницу сделать как event poster + practical info.
- Билет оформить как настоящий pass: owner, type, token, QR-zone, status.
- Check-in mode сделать dark/high-contrast.
- Организаторский режим отделить как operations console.
- Добавить live states: doors open, starting soon, checked in, ended, canceled.

## Фаза 2. Функционал

- Добавить waitlist для sold out.
- Добавить ticket types: standard, VIP, guest.
- Добавить paid/free ticket states.
- Добавить event reminders.
- Добавить attendee search с фильтрами.
- Добавить повторный check-in с ясной причиной отказа.
- Добавить transfer/share ticket.
- Добавить post-event feedback.

## GSAP-анимации

Добавить зависимости:

```bash
npm install gsap @gsap/react
```

Где применить:

- Event poster reveal: featured event появляется с легким image scale и text stagger.
- Category switch: poster grid перестраивается через opacity/y, без layout jumps.
- Ticket reveal: после RSVP ticket pass выезжает снизу, QR-zone появляется последней.
- Check-in success: status stamp быстро ставится поверх билета через scale/rotation, но без мультяшности.
- Organizer stats: live counters и attendee rows появляются stagger-анимацией.
- Doors open state: тонкая animated border у live-события, без бесконечного яркого мигания.

Ограничения:

- QR/token нельзя анимировать так, чтобы он становился плохо читаемым.
- Check-in экран должен оставаться быстрым: минимум motion перед результатом.
- При `prefers-reduced-motion` оставлять только мгновенные state changes.

## Технические шаги

- Создать `src/motion/eventMotion.ts`.
- Разделить компоненты: `AgendaScreen`, `EventPosterCard`, `EventDetail`, `TicketPass`, `CheckInMode`, `OrganizerConsole`, `AttendeeSearch`.
- Добавить модели ticket type, event status, waitlist status.
- Добавить empty/error states для check-in и attendee search.
- Прогнать e2e: RSVP -> ticket -> check-in -> duplicate check-in -> organizer.

## Критерии готовности

- Афиша выглядит как подборка событий, а не список карточек.
- Билет визуально надежен.
- Check-in можно использовать быстро на входе.
- Live states легко отличить.
- GSAP усиливает момент RSVP и check-in, не мешая скорости.
