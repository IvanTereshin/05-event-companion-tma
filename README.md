# Event Companion TMA

Production-ready demo Telegram Mini App для мероприятий: афиша, RSVP, билеты, QR-like check-in и кабинет организатора.

Первый экран — рабочее приложение, не лендинг. Все данные живут локально в `localStorage`, а mock API имитирует задержки backend и реальные изменения состояния.

## Функции

- App shell под Telegram Mini App: mobile-first, safe-area отступы, поддержка `Telegram.WebApp.themeParams`.
- Афиша событий с фильтрами по дате и категории.
- Детальная страница события: обложка, время, место, цена, гости, RSVP.
- Регистрация: имя, контакт и ответ на вопрос организатора.
- Билет: QR-like код, токен, статус, адрес и share simulation.
- Мои билеты: будущие и прошедшие события.
- Check-in: ручной поиск по имени, контакту или токену, защита от повторного входа.
- Организатор: статистика, guest list, смена статусов и создание demo draft-события.
- Реалистичные demo-данные для tech, design, music, breakfast и прошедшего события.
- `public/assets` содержит обложки:
  - `event-tech.png`
  - `event-design.png`
  - `event-music.png`
  - `event-breakfast.png`
  - `event-cover.png`

Если ассет удален или не загрузился, UI показывает аккуратный градиентный fallback без битой картинки.

## Запуск

```bash
npm install
npm run dev
```

Проверки:

```bash
npm run lint
npm run build
```

## Demo Flow

1. Откройте `Афиша`.
2. Выберите фильтр `7 дней` или категорию `Design`.
3. Откройте событие и нажмите `Зарегистрироваться`.
4. Перейдите в `Билеты`, проверьте QR-like код и кнопку `Share ticket`.
5. Перейдите в `Check-in`, вставьте токен билета и нажмите `Отметить вход`.
6. Повторите check-in по тому же токену: приложение покажет защиту от повторного входа.
7. Перейдите в `Орг`, посмотрите статистику, guest list и смените статус гостя.
8. Создайте demo draft-событие через форму `Demo event draft`.

Кнопка `Reset` в верхней панели очищает `localStorage` и возвращает seed-данные.

## Production Notes

- Mock API находится в `src/mockApi.ts`. В реальном backend его можно заменить на HTTP-клиент без переписывания UI.
- Основная модель данных лежит в `src/types.ts`: `events`, `tickets`, `status`, `qr token`.
- Локальное состояние хранится в `src/storage.ts`. Для production нужна серверная авторизация по Telegram user id.
- QR-like код сейчас визуальный и детерминированный по токену. Для production нужен настоящий QR payload, подписанный backend.
- Check-in должен выполняться атомарно на backend, чтобы два устройства не могли одновременно отметить один билет.
- Organizer-операции должны проверять права владельца события.
- Для платежных билетов нужен отдельный payment flow и серверная проверка оплаты.

## Telegram Bot / QR Notes

- Bot menu button может открывать Mini App на экран афиши.
- После RSVP backend должен отправлять сообщение с кнопкой `Открыть билет`.
- Share ticket в demo только имитируется. В production можно использовать `Telegram.WebApp.openTelegramLink` или share-ссылку на deep link.
- QR payload лучше делать коротким: `ticket_id + signed_nonce`.
- На входе scanner/admin открывает Mini App в режиме `Check-in`, сканирует QR и отправляет token на backend.
- Backend отвечает одним из статусов: `valid`, `already_checked_in`, `cancelled`, `not_found`.

## Структура

- `src/App.tsx` — экраны и UI-компоненты.
- `src/data.ts` — seed events/tickets.
- `src/mockApi.ts` — локальные mock API операции.
- `src/storage.ts` — `localStorage`.
- `src/styles.css` — дизайн-система и адаптив.
- `public/assets` — demo-обложки событий.
