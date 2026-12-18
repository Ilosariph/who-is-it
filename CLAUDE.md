# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running

- `npm start` — Node server at http://localhost:5000 (static files + `/ws`).
- `npm test` — `node --test` (no dependencies).
- `docker compose up --build` — same server in a container on port 5000 (external `proxy` network).

## Architecture

No build step, no npm dependencies. Structure mirrors `../tic-tac-toe` / `../connect-four` / `../battleships`.

- **`public/js/who-is-it.js`** — pure logic, imported by both the browser and the server: `newGame`, `applyMove`, `outcome`, `turnOf`, `viewFor`, `aiMove`, `candidates`. Game = `{ roster[24], secrets[2], turn, history[{seat, q|guess, ans}], winner }`. `makeRoster(rng)` rejects rosters with two characters identical on every question or any question with fewer than 2 yes/no answers. `QUESTIONS` (id, group, short, text, test) is the only place traits are asked about; skin tone and hat colour are cosmetic and never asked.
- **`public/js/faces.js`** — `face(character)` → SVG string (viewBox 100×112), `describe` for aria labels.
- **`public/js/online.js`** — WebSocket client: reconnect with backoff, seat token in localStorage (rejoin from menu) + sessionStorage (per tab), `?room=CODE` invite links.
- **`public/js/main.js`** — all UI. `vm()` turns either the local AI game or the latest server snapshot into one view model that `render()` draws.
- **`public/js/tutorial.js`** — animated "How to play" modal shared by the siwi.li games (copied, keep in sync; its CSS block sits at the end of `styles.css`): pages of text + a looping scene, `steps`/`pointer`/`caption`/`chips`/`keycap` helpers. Opened by the `?` top-bar button or the `?` key; swallows all keys while open.
- **`public/js/howto.js`** — this game's tutorial pages: scripted mini boards built with the game's own board markup/CSS (and logic where useful).
- **`server/rooms.js`** — `Room`: seats with reconnect tokens, phases `wait → play → over`, per-seat score across rematches, 4-char room codes.
- **`server/server.js`** — HTTP + WebSocket, quick-match queue, idle room cleanup. `server/ws.js` is copied from games-landingpage.

**Key design decisions:**
- Moves are `{ q: questionId }` or `{ guess: index }`; the game answers from the secret's traits. A wrong guess loses immediately. 100 history entries → draw (safety net).
- `viewFor` hides the opponent's secret (`oppSecret: null`) until the game is over. Candidate lists are derived from the public history (`candidates(roster, history, seat)`), so auto-flip needs no extra state; manual flips live in `wii-game.flips` (vs computer) or memory (online).
- vs the computer you are seat 0; who starts alternates per game (`aiStarter`). The AI only uses public information.
- Online the server is authoritative; clients send `create`/`quick`/`join`/`move`/`rematch`/`leave` and receive full `state` snapshots.
- localStorage keys: `wii-settings` (level, name, aiStarter, autoFlip), `wii-game` (vs-computer save), `wii-stats`, `wii-online` (room code + seat token), `dark`.
