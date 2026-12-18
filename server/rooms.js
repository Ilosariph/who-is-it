// Online match state. The server owns the game and validates every move.
// Game rules live in ../public/js/who-is-it.js (shared with the browser) and must export:
//   newGame(starter, rng)       → full game state, `starter` (0|1) moves first
//   applyMove(game, seat, move) → true if the move was legal and applied (move is untrusted input)
//   outcome(game)               → null while running, 0 | 1 for the winning seat, "draw"
//   viewFor(game, seat)         → what that seat may see (hide secrets, e.g. the enemy fleet)
//   turnOf(game)                → seat whose turn it is, or -1 when both may act
import crypto from "node:crypto";
import { applyMove, newGame, outcome, turnOf, viewFor } from "../public/js/who-is-it.js";

// No 0/O/1/I so codes survive being read aloud or typed from a screenshot.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const CODE_LEN = 4;
const SEATS = 2;

export function newCode(taken, rng = Math.random) {
  for (;;) {
    let code = "";
    for (let i = 0; i < CODE_LEN; i++) code += CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)];
    if (!taken.has(code)) return code;
  }
}

export class Room {
  constructor(code, { quick = false, rng = Math.random } = {}) {
    this.code = code;
    this.quick = quick;
    this.rng = rng;
    this.seats = []; // { token, name, conn, rematch, left, score }
    this.phase = "wait"; // wait | play | over
    this.game = null;
    this.starter = -1;
    this.winner = -1; // seat, or 2 for a draw
    this.moves = 0;
    this.closed = false; // someone left; the room can't continue
    this.touched = Date.now();
  }

  get full() {
    return this.seats.length === SEATS;
  }

  seatOf(token) {
    return this.seats.findIndex((s) => s.token === token);
  }

  /** Returns the new seat index, or -1 if the room is full or closed. */
  addPlayer(name) {
    if (this.full || this.closed) return -1;
    this.seats.push({ token: crypto.randomUUID(), name, conn: null, rematch: false, left: false, score: 0 });
    if (this.full) this.#start(this.rng() < 0.5 ? 0 : 1);
    return this.seats.length - 1;
  }

  #start(starter) {
    Object.assign(this, { phase: "play", game: newGame(starter, this.rng), starter, winner: -1, moves: 0 });
    for (const s of this.seats) s.rematch = false;
  }

  /** Seat i plays a move. Returns true if it was legal. */
  move(i, m) {
    if (this.phase !== "play" || this.closed) return false;
    const turn = turnOf(this.game);
    if (turn !== -1 && turn !== i) return false;
    if (!applyMove(this.game, i, m)) return false;
    this.moves++;
    const result = outcome(this.game);
    if (result !== null) {
      this.phase = "over";
      this.winner = result === "draw" ? 2 : result;
      if (result !== "draw") this.seats[result].score++;
    }
    return true;
  }

  /** Both players asked for a rematch: the other player starts. */
  rematch(i) {
    if (this.phase !== "over" || this.closed) return;
    this.seats[i].rematch = true;
    if (this.seats.every((s) => s.rematch)) this.#start(1 - this.starter);
  }

  /** A player left for good: the opponent wins a running game. */
  leave(i) {
    if (this.phase === "play") {
      this.phase = "over";
      this.winner = 1 - i;
    }
    this.seats[i].left = true;
    this.closed = true;
  }

  /** Full snapshot for one seat. Sent after every change; clients just render it. */
  stateFor(i) {
    const me = this.seats[i];
    const opp = this.seats[1 - i];
    const over = this.phase === "over";
    const turn = this.game ? turnOf(this.game) : -1;
    return {
      t: "state",
      code: this.code,
      phase: this.phase,
      closed: this.closed,
      seat: i,
      game: this.game ? viewFor(this.game, i) : null,
      myTurn: this.phase === "play" && (turn === i || turn === -1),
      iStarted: this.starter === i,
      moves: this.moves,
      winner: over ? (this.winner === 2 ? "draw" : this.winner === i ? "me" : "opp") : null,
      me: { name: me.name, rematch: me.rematch, score: me.score },
      opp: opp ? { name: opp.name, connected: !!opp.conn, left: opp.left, rematch: opp.rematch, score: opp.score } : null,
    };
  }
}
