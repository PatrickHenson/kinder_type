// Per-player progress, kept in this browser's localStorage (one family computer).
"use strict";

const Store = (() => {
  const KEY = "kindertype.v1";
  const MAX_PLAYERS = 8;
  let data = { players: [], lastPlayer: null, muted: false };
  let ok = true;              // false if the browser refuses to save

  try {
    const raw = localStorage.getItem(KEY);
    if (raw) data = Object.assign(data, JSON.parse(raw));
  } catch (e) { ok = false; }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); ok = true; }
    catch (e) { ok = false; }
  }
  const find = name => data.players.find(p => p.name.toLowerCase() === name.toLowerCase());

  // Returns the existing player of that name, a new one, or null if the list is full.
  function addPlayer(name) {
    const existing = find(name);
    if (existing) return existing;
    if (data.players.length >= MAX_PLAYERS) return null;
    // lessons: id -> {bestAccuracy}   resume: id -> unfinished run   best: high scores
    const player = { name, lessons: {}, resume: {}, best: { words: 0, challenge: 0 } };
    data.players.push(player);
    save();
    return player;
  }
  function removePlayer(player) {
    data.players = data.players.filter(p => p !== player);
    save();
  }

  return {
    MAX_PLAYERS, save, addPlayer, removePlayer,
    get data() { return data; },
    get ok() { return ok; },
  };
})();
