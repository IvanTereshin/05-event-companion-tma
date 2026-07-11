# Event Companion TMA: production deploy

Public demo URL:

```text
https://tma-event-companion.ivantereshin-test.store
```

## Local production build

```bash
npm ci
npm run lint
npm run build
```

## Docker build

```bash
docker build -t tma-event-companion .
docker run --rm -p 8080:80 tma-event-companion
curl http://127.0.0.1:8080/healthz
```

## Dev-server deploy

This repository has a ready Traefik compose file:

```bash
docker compose up -d --build
```

The container must join the external `web` network. Traefik routes it by host:

```text
tma-event-companion.ivantereshin-test.store
```

## Payment production boundary

The Mini App must not store payment secrets or create final payments directly.
Use backend endpoints for:

- Telegram Stars invoice creation and `successful_payment` processing.
- YooKassa/SBP payment creation with idempotence key and receipt data.
- Webhook verification and status updates.
- Refund/audit operations.
