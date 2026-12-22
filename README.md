# Live Ops Helpdesk

[Open the board](https://live-ops-mahiiv.onrender.com/) · [Watch the dual-window demo](https://github.com/Mahiiv/concurrency/raw/refs/heads/main/Live-Ops-Demo.mp4) · [Health check](https://live-ops-mahiiv.onrender.com/health)

RapidDispatch support agents can search by ticket, shipment or subject, create a ticket, edit resolution notes, and switch between active and resolved work.

## Try it in two windows

1. Open the board twice. Each tab joins as a separate numbered agent. For named agents open [Alex](https://live-ops-mahiiv.onrender.com/?agent=Alex) and [Sam](https://live-ops-mahiiv.onrender.com/?agent=Sam) in fresh tabs. No login is required for the demo.
2. Open #105 on the left. Its row turns gray on the right, with the lock holder's name and a disabled Edit button.
3. Save a note or use Close to discard the draft. The other window can edit immediately. Resolved items move to the Resolved filter.
4. Open #105 again and close the browser tab itself. Watch Edit become available in the other tab. Abrupt network loss takes longer because the server must detect a missing heartbeat.
5. Create a new ticket and check the other active board. No refresh is needed.

## Run locally with Node 24

```sh
npm ci
npm test
npm run build
npm start
```

Open http://localhost:3000. For hot reload, keep the server running and run npm run dev in another terminal at http://localhost:5173.

## How it works

- React uses one Socket.IO client with WebSocket transport. On every connection, join_dashboard returns the current tickets, locks and active count. Disconnect disables writes. After reconnect a stale draft remains available to copy.
- lock_ticket checks the ticket revision and reserves its ID in a Map before yielding. Each value has a socket ID and display name. The server rejects competing requests.
- unlock_ticket without changes means Close. Save includes changes. The server checks ownership, validates fields and updates SQLite only if the revision still matches. It broadcasts the saved ticket before releasing the lock.
- disconnect iterates over the Map and releases every lock belonging to that socket. The tests include a 50-client race, invalid and stale saves, late joins, a transport disconnect, creation and origin checks.

## Deployment limits

Render runs the compiled React frontend and Express server together. The browser uses WSS on the same origin. The server checks the handshake origin in addition to CORS. The health endpoint is /health. A separate Vercel build is supported by vercel.json. For that setup, set FRONTEND_URL on Render to the exact confirmed HTTPS origin without a trailing slash and redeploy. Preview origins are not broadly trusted.

Use fictional data only. Display names are labels, not authentication. The free server's local tickets.db can reset during a restart or redeploy. For real customer records add authentication and durable storage. Keep one server instance while using the process-local Map. Multiple instances would require shared atomic locks.
