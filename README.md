# Who is it

Guess your opponent's secret character with yes/no questions, vs the computer or online with a friend.

A small Node server (no npm dependencies) serves `public/` and runs online matches over a WebSocket at `/ws`. Games against the computer run entirely client-side.

## Features

- **24 generated faces per game**: every round deals a fresh board of characters (gender, hair colour, length and texture, glasses, beard/moustache and its colour, hat, earrings, smile, shirt colour), checked so every face can be told apart and no question is useless.
- **18 yes/no questions** in a chip picker; answers are computed from the secret character, so nobody can answer wrongly. Faces that no longer fit flip down automatically (can be turned off), tap a face to flip it by hand.
- **Guess** at any time on your turn: right wins, wrong loses. Both players see how many candidates the other has left, plus a log of every question and answer.
- **vs Computer**: Easy (random questions, guesses early) / Normal / Hard (always the most even split, gambles only when you are one guess from winning), win/loss record per difficulty, auto-saved to `localStorage`.
- **vs Player online**: create a room and share the 4-letter code or invite link, or use *Quick match* to pair with whoever is waiting. The server owns the game state. Reloading or a dropped connection rejoins the same seat.
- Light/dark theme.
- **Animated how-to-play guide**: the `?` button (or `?` key) walks through the rules on little animated boards.

## Run

```sh
docker compose up -d --build   # port 5000 (expects the external `proxy` network)
npm start                      # → http://localhost:5000 (Node >= 20)
```

The reverse proxy in front must forward WebSocket upgrades for `/ws`.

| Env | Default | |
| --- | --- | --- |
| `PORT` | `5000` | HTTP + WebSocket port |
| `MAX_CLIENTS` | `300` | Max concurrent WebSocket connections |
| `MAX_ROOMS` | `500` | Max open rooms |

## Test

```sh
npm test                       # logic, room and end-to-end WebSocket tests (node --test, no deps)
```

## Layout

| Path | Purpose |
| --- | --- |
| `public/js/who-is-it.js` | Pure game logic and computer opponent (shared with the server) |
| `public/js/online.js` | WebSocket client: connect, reconnect, seat tokens, invite links |
| `public/js/faces.js` | SVG portraits drawn from a character's traits |
| `public/js/main.js` | Menu, vs-computer and online game flow |
| `public/js/tutorial.js`, `public/js/howto.js` | Animated how-to-play guide (shared modal + this game's scripted pages) |
| `server/rooms.js` | Online room state and validation |
| `server/server.js` | Static file server, WebSocket message handling, room cleanup |
| `server/ws.js` | Minimal WebSocket implementation |
| `Dockerfile`, `docker-compose.yml` | Container image and compose file |
