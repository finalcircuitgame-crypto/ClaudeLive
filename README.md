# ClaudeLive

Peer-to-peer live streaming with chat. Next.js 15, React 19, TypeScript, PeerJS (WebRTC). No database, no backend of your own.

## Run

```
npm install
npm run dev
```

Open http://localhost:3000, pick a channel name under "Go live", share your screen or camera, then send the watch link (`/watch/your-channel`) to viewers.

## Deploy

Import the repo in Vercel. Framework is auto-detected as Next.js, no settings needed.

## Notes

- Screen and camera capture need HTTPS (or localhost).
- Video goes from the streamer's browser to each viewer directly, so keep it to roughly 5 to 15 viewers.
- Strict firewalls may need a TURN server, which isn't included.
