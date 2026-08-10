# План развития — Город / Сегодня Event Companion

## Фактическое состояние

Проект уже доказал operations core, который нельзя переписывать как обычный mock:
same-origin backend выдаёт HMAC-signed demo pass с expiry, различает invalid,
expired, revoked, duplicate и offline, атомарно переводит `valid → checked-in` и
пишет audit events без персональных данных. API contract test проверяет подпись,
offline defer и два параллельных скана с результатом `200 + 409`.

Visitor flow, афиша, регистрация, City Pass, tickets, organizer view и часть данных
остаются frontend/localStorage demo. Backend state хранится в памяти одного процесса
и теряется после restart; Telegram auth, роли, camera QR, реальные платежи и CRM не
подключены. Уже реализованные signed pass, verdicts и concurrent duplicate test не
нужно снова планировать — их нужно сохранить при переносе в persistence.

## Покупатель, задача и коммерческий результат

- Покупатель: организатор локальных событий, конференций и площадок; операторы —
  event manager и сотрудники входа.
- Посетитель должен быстро зарегистрироваться, получить понятный pass и пройти вход.
- Организатор должен выдавать/отзывать пропуска, видеть поток и разбирать спорные
  входы без ручной сверки разных систем.
- Измеримый результат: меньше времени проверки, отсутствие повторного прохода,
  ниже число ручных разбирательств, сохранный audit и фактический check-in rate.

## Честные demo-границы

- Payment всегда `SIMULATED`; новые pass не означают реальную продажу билета.
- In-memory server не переживает restart и не поддерживает несколько процессов.
- Организатор и operator не авторизованы, `/api/operations` не является защищённым
  кабинетом, а demo signing secret имеет fallback.
- QR-like рисунок не сканируется камерой; offline режим откладывает вход и не
  синхронизирует его автоматически.

## P0 — persistent role-scoped check-in

Один вертикальный срез: `import/registration → signed pass → scanner → persistent
check-in/audit → organizer incident view` без изменения публичных verdict contracts.

- Ввести PostgreSQL-модель `Event`, `Attendee`, `Order`, `Pass`, `CheckIn`,
  `Operator`, `RoleGrant`, `AuditEvent` и миграции.
- Перенести state machine в транзакционный сервис; concurrent scanners должны
  сохранить инвариант один вход → один accepted check-in.
- Убрать production fallback signing secret; поддержать key id и безопасную ротацию,
  не логируя ключи и raw pass.
- Проверять Telegram `initData`; роли organizer и check-in operator ограничить
  конкретным событием и минимальными действиями.
- Добавить настоящий camera scanner с ручным вводом и verdict states:
  online/offline/error/revoked/expired/invalid/duplicate/not-found.
- Импортировать участников из CSV через preview, server validation, idempotency и
  отчёт строк с ошибками; реальные данные в public demo не использовать.
- Показывать organizer incident/audit view без лишних персональных данных.

### Критерии приёмки P0

- Два одновременных скана одного pass дают один `checked-in` и один
  `duplicate/conflict`; контракт verdict не меняется.
- Restart и запуск второго процесса не теряют pass, status и audit trail.
- Tampered, expired и revoked pass не проходят; ротация ключа не ломает ещё
  действующие pass согласно документированной политике.
- Operator может сканировать только назначенное событие и не может менять event,
  экспортировать гостей или выдавать роли.
- Повторный CSV import не создаёт дубликаты; ошибки видны до подтверждения.
- Проверены яркий свет, слабая сеть, 360 px, permission denied, camera denied,
  retry, duplicate и работа статусов без одного только цвета.

## P1 — билетный коммерческий контур

- Sandbox payment adapter и проверенный webhook; до этого `SIMULATED` остаётся
  видимым во всех экранах и README.
- Order/payment state machine, refund/cancel, квоты, промокоды с атомарным лимитом.
- Reissue pass отзывает старый pass и сохраняет связанную audit history.
- Dashboard: продажи, check-in rate, no-show, поток по времени и источники; значения
  только из фактических событий.
- Экспорт участников/audit и webhook/CRM handoff с retry/idempotency.

## P2 — несколько входов и offline policy

- Несколько площадок и входных зон, scoped devices и мониторинг очереди.
- Offline sync реализовывать только после threat model и conflict policy: срок
  offline-разрешения, защита replay, порядок reconciliation и действия оператора.
- Monitoring, alerting, backup/restore drill и incident runbook.

## Дизайн без ИИ-слопа

- Сохранить конкретный городской poster-led арт-дирекшен visitor flow и физическую
  метафору City Pass; не заменять его типовым event SaaS.
- Scanner остаётся утилитарным: крупный verdict, причина, следующее действие и retry.
  Афишная декоративность не должна снижать скорость входа.
- Не использовать декоративные event gradients, glow и выдуманные KPI-карточки.
  Операционный экран строить вокруг очереди, verdict и журнала.
- Цвет всегда дополнять текстом, формой и иконкой; учитывать яркий свет, мокрый экран,
  слабую сеть и работу одной рукой.
- Поддержать reduced motion, keyboard/focus, camera denied, offline и permission
  denied как полноценные состояния.

## Open-source референсы

- [pretix](https://github.com/pretix/pretix) и
  [pretixSCAN](https://github.com/pretix/pretixscan-android) — изучить order/pass
  lifecycle, device scanner и синхронизацию. Не копировать весь ticket shop и UI.
- [Indico](https://github.com/indico/indico) — взять паттерны event roles,
  registration, timetable и participant operations. Не переносить тяжёлую
  конференционную модель в P0 локального события.
- [alf.io](https://github.com/alfio-event/alf.io) — изучить reservation, promo quotas
  и backoffice; отдельно учесть известный класс race condition в лимитах. Не
  копировать legacy frontend и plugin surface.

## GitHub и доказательства

- Вверху README сохранить live demo, visitor screenshot и operator screenshot;
  добавить схему trust boundary и GIF реального camera/check-in flow после QA.
- Ясно перечислять in-memory, simulated, unauthenticated и QR-like ограничения до
  их фактического устранения.
- Добавить license, `.env.example`, CI `lint + typecheck + API contract + integration
  + build`, description, Homepage, topics и Release `v0.2.0-persistent-checkin`.
- Расширить contract tests persistence/restart, RBAC, key rotation, CSV idempotency и
  multi-process concurrency; сохранить тест `200 + 409` как обязательный gate.
- Публичный статус повышать только после отдельной проверки container, route,
  HTTPS/API и browser QA; синтетические гости и отсутствие секретов обязательны.
