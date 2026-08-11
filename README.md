# Continue the Song 🎵

A family entertainment game built with React + Vite, hosted on Netlify. Songs are added as YouTube links instead of file uploads (no storage limits).

## Run locally

Requires Node.js 20+ and the Netlify CLI (installed automatically as a dev dependency).

```bash
npm install
npm run dev
```

This starts `netlify dev`, which serves both the app and the backend function locally (usually http://localhost:8888).

## How to use

1. Paste a YouTube link and set the start/stop time (seconds) plus the lyrics/answer to reveal.
2. Add more songs. The Song Library shows every song that has been added (thumbnail, video ID, clip times, answer, and when it was added).
3. Click START GAME. A random song plays its clip (start→stop) using the YouTube player (hidden, so it's audio-only), then stops.
4. Click REVEAL ANSWER, then NEXT SONG for the next round.

## Notes

- The same YouTube video cannot be added twice — duplicates are rejected and the existing song is highlighted in the Library.
- Song metadata is stored in **Netlify Blobs** (persistent) via a Netlify Function. No audio files are uploaded, so there are no size limits.
- Requires internet at game time (YouTube playback).
- The YouTube player is positioned off-screen; audio plays while the video stays hidden. If the hidden-player trick stops working for a video, you may need to switch to showing the player.

## Deploy to Netlify

```bash
npx netlify login
npx netlify deploy --prod
```

Or push the repo to GitHub and connect it to Netlify (auto-detects `netlify.toml`).
