# AI assistance log

This project was implemented with OpenAI Codex. The original assignment described RapidDispatch's double-save problem and specified both tracks. These are the user instructions that guided the build.

> on github there is my repo named conccurency inside that repo build this project and deploy on vercel/render whereever required

> also rememebr it should look like the page has been designed by a beginner should be not very polished and all beginner friendly

## How AI was used

- Implemented React, Express and Socket.IO together with a basic table and simple forms.
- Chose a Map from ticket ID to socket ID and name. Keeping the check and write synchronous ensures one winner within the Node process.
- Combined save and release in one server handler. A failed validation or version check keeps the lock. A disconnected socket loses all its locks.
- Registered socket listeners once in a React effect with cleanup for Strict Mode. No periodic ticket fetches.
- Wrote integration tests with independent socket clients, built the app and checked it with separate Chromium sessions. The demo uses two recorded browser viewports, captions and pointer highlights. Closing the first page triggers a real socket disconnect.
- Vercel project creation returned HTTP 403. Render serves both client and server at the same origin.
