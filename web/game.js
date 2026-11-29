// Kinder Type — browser version (started as a port of game.py). Static: no server logic,
// speech is pre-rendered mp3. See also storage.js, lessons.js and hands.js.
"use strict";

const SCREEN_W = 900, MAIN_H = 700, KEYBOARD_H = 330;   // taller than the keys so the ghost hands' palms fit below
const MUSIC_VOLUME = 0.224, SFX_VOLUME = 0.64, SPEECH_VOLUME = 0.8;
const TARGET = "#3ee253", TEXT = "#b4b4c8", LASER = "#ff3c3c", HUD = "#78dc8c", OVER = "#ff5050";
const BLINK = "#ff2828", WHITE = "#ffffff", INERT_OUT = "#505064", INERT_LET = "#5f5f73";
const BLINK_PERIOD_MS = 300, WRONG_FLASH = 0.25, SHAKE_PX = 8, SHAKE_HZ = 16;
const TOP_BAR_H = 44, SHIP_RADIUS = 22, LASER_SPEED = 900, LASER_BOLT_LEN = 22;
const FALL_START = 35, FALL_MAX = 140, SPAWN_START = 1.6, SPAWN_MIN = 0.6, RAMP_TIME = 600;
const MAX_WORDS_START = 1, MAX_WORDS_END = 4, LIVES_START = 5;
const SCORE_PER_LENGTH = 500, RECENT_WORDS = 10, BEGINNER_DELAY = 0.2;
const BEGINNER_WORD_Y = TOP_BAR_H + (MAIN_H - TOP_BAR_H) * 0.35;
const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");
const PUNCT = [".", ",", "'", "-"];
const PUNCT_AUDIO = {
  ".": "p_period", ",": "p_comma", "'": "p_apostrophe", "-": "p_dash", ";": "p_semicolon", "/": "p_slash",
};
const NORMAL_POOL = LETTERS.concat(PUNCT);
const FONT = '"DejaVu Sans Mono", Menlo, Consolas, "Liberation Mono", monospace';

const KEYBOARD_ROWS = [
  [["`",1],["1",1],["2",1],["3",1],["4",1],["5",1],["6",1],["7",1],["8",1],["9",1],["0",1],["-",1],["=",1],["Bksp",2]],
  [["Tab",1.5],["Q",1],["W",1],["E",1],["R",1],["T",1],["Y",1],["U",1],["I",1],["O",1],["P",1],["[",1],["]",1],["\\",1.5]],
  [["Caps",1.75],["A",1],["S",1],["D",1],["F",1],["G",1],["H",1],["J",1],["K",1],["L",1],[";",1],["'",1],["Enter",2.25]],
  [["Shift",2.25],["Z",1],["X",1],["C",1],["V",1],["B",1],["N",1],["M",1],[",",1],[".",1],["/",1],["Shift",2.75]],
  [["Ctrl",1.25],["Win",1.25],["Alt",1.25],["Space",7.5],["Alt",1.25],["Fn",1.25],["Ctrl",1.25]],
];
const ROW_UNITS = 15;
const KEY_PITCH = 50, KEY_H = 38, KEY_GAP = 4;

// Key rectangles, shared by the keyboard drawing and the ghost hands.
const KEY_RECTS = KEYBOARD_ROWS.flatMap((row, ri) => {
  const y = MAIN_H + 14 + ri * (KEY_H + KEY_GAP);
  let x = (SCREEN_W - (ROW_UNITS * KEY_PITCH - KEY_GAP)) / 2;
  return row.map(([label, units]) => {
    const rect = { label, x, y, w: units * KEY_PITCH - KEY_GAP, h: KEY_H };
    x += rect.w + KEY_GAP;
    return rect;
  });
});
const KEY_CENTRES = {};
for (const r of KEY_RECTS) {
  const ch = r.label === "Space" ? " " : r.label.length === 1 ? r.label.toLowerCase() : null;
  if (ch) KEY_CENTRES[ch] = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
GhostHands.setLayout(KEY_CENTRES, MAIN_H, KEYBOARD_H, SCREEN_W);

const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const logo = new Image(); logo.src = "logo.svg";

let dictionary = {};          // length -> [words]
let maxLen = 3;
let allWords = [];
let normalRecentMax = 15;

// ---------------------------------------------------------------- audio
let actx = null, musicGain, sfxGain, speechGain, musicSrc = null;
const buffers = {};           // url -> AudioBuffer | Promise
let muted = Store.data.muted;

function loadBuffer(url) {
  if (!actx) return Promise.resolve(null);
  if (!buffers[url]) {
    buffers[url] = fetch(url).then(r => r.arrayBuffer()).then(b => actx.decodeAudioData(b)).catch(() => null);
  }
  return Promise.resolve(buffers[url]);
}
function initAudio() {
  if (actx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  musicGain = actx.createGain(); sfxGain = actx.createGain(); speechGain = actx.createGain();
  applyVolume();
  musicGain.connect(actx.destination); sfxGain.connect(actx.destination); speechGain.connect(actx.destination);
  for (const u of ["sfx/laser.wav", "sfx/fail.wav"]) loadBuffer(u);
  loadBuffer("sfx/music_loop.wav").then(buf => {
    if (!buf) return;
    musicSrc = actx.createBufferSource();
    musicSrc.buffer = buf; musicSrc.loop = true;
    musicSrc.connect(musicGain); musicSrc.start();
  });
}
function play(url, gain) {
  if (!actx) return;
  loadBuffer(url).then(buf => {
    if (!buf) return;
    const s = actx.createBufferSource();
    s.buffer = buf; s.connect(gain); s.start();
  });
}
const sfx = name => play("sfx/" + name + ".wav", sfxGain);
function say(name) {
  if (actx) play("audio/" + encodeURIComponent(name) + ".mp3", speechGain);
}
const sayText = t => say(PUNCT_AUDIO[t] || t);
function applyVolume() {
  if (!actx) return;
  musicGain.gain.value = muted ? 0 : MUSIC_VOLUME;
  sfxGain.gain.value = muted ? 0 : SFX_VOLUME;
  speechGain.gain.value = muted ? 0 : SPEECH_VOLUME;
}
function toggleMute() {
  muted = !muted;
  applyVolume();
  Store.data.muted = muted; Store.save();
}

// ---------------------------------------------------------------- word pools
function maxLengthForScore(score) {
  return Math.min(maxLen, 3 + Math.floor(score / SCORE_PER_LENGTH));
}
function poolByMaxLength(n) {
  const pool = [];
  for (const [len, words] of Object.entries(dictionary)) if (+len <= n) pool.push(...words);
  return pool;
}
const randChoice = a => a[Math.floor(Math.random() * a.length)];

function pickNormalText(existing, recent, score) {
  const letterChance = Math.max(0.1, 0.5 - (score / 3000) * 0.4);
  const pool = Math.random() >= letterChance ? poolByMaxLength(maxLengthForScore(score)) : NORMAL_POOL;
  let choices = pool.filter(t => !existing.includes(t) && !recent.includes(t));
  if (!choices.length) choices = pool.filter(t => !existing.includes(t));
  if (!choices.length) choices = pool;
  return randChoice(choices);
}

// ---------------------------------------------------------------- game state
let state = "gate";           // gate | players | menu | lessons | playing | lessonDone
let mode = null;              // lesson | words | challenge
let player = null;            // the selected profile from Store
let g;                        // per-run state
const ui = { playerIdx: 0, naming: false, name: "", confirmDelete: false, notice: "", lessonIdx: 0, result: null };

function resetRun() {
  g = {
    shipX: SCREEN_W / 2, shipY: MAIN_H - 60, shipAngle: 0,
    words: [], lasers: [], spawnTimer: 0, elapsed: 0, score: 0, lives: LIVES_START,
    target: null, gameOver: false, nextTimer: 0, wrongTimer: 0,
    recentWords: [], recentNormal: [],
    lesson: null, run: null,  // lesson mode: curriculum entry and saved progress through it
  };
}
resetRun();

function setHeight(h) { canvas.height = h; fitCanvas(); }
function fitCanvas() {
  const scale = Math.min(window.innerWidth / SCREEN_W, window.innerHeight / canvas.height);
  canvas.style.width = Math.floor(SCREEN_W * scale) + "px";
  canvas.style.height = Math.floor(canvas.height * scale) + "px";
}
window.addEventListener("resize", fitCanvas);

const hasKeyboard = () => mode === "lesson" || mode === "words";

function begin(newMode) {
  mode = newMode; setHeight(MAIN_H + (hasKeyboard() ? KEYBOARD_H : 0));
  resetRun(); state = "playing";
}
function startWords() { begin("words"); spawnWordTarget(); }
function startChallenge() { begin("challenge"); }
function goMenu() { setHeight(MAIN_H); state = "menu"; mode = null; }

// ---------------------------------------------------------------- players
function showPlayers() {
  setHeight(MAIN_H); state = "players"; mode = null;
  const players = Store.data.players;
  ui.playerIdx = Math.max(0, players.findIndex(p => p.name === Store.data.lastPlayer));
  ui.naming = !players.length; ui.name = ""; ui.confirmDelete = false; ui.notice = "";
}
function choosePlayer(p) {
  player = p; Store.data.lastPlayer = p.name; Store.save(); goMenu();
}

// ---------------------------------------------------------------- lessons
const isDone = i => Boolean(player.lessons[Lessons.list[i].id]);

function showLessons(select) {
  setHeight(MAIN_H); state = "lessons"; mode = null;
  if (select === undefined) {   // continue where the player left off
    const last = Lessons.list.findIndex(l => l.id === player.lastLesson);
    select = last < 0 ? 0 : isDone(last) ? Math.min(last + 1, Lessons.list.length - 1) : last;
  }
  ui.lessonIdx = select;
}
function startLesson(i) {
  const lesson = Lessons.list[i];
  begin("lesson");
  g.lesson = lesson; ui.lessonIdx = i;
  let run = player.resume[lesson.id];
  if (!run || run.version !== Lessons.VERSION || run.index >= run.items.length) {
    run = { version: Lessons.VERSION, items: Lessons.build(lesson, allWords), index: 0, hits: 0, misses: 0 };
    player.resume[lesson.id] = run;
  }
  player.lastLesson = lesson.id; Store.save();
  g.run = run;
  spawnLessonTarget();
}
function spawnLessonTarget() {
  const item = g.run.items[g.run.index];
  const word = { text: item.text, x: SCREEN_W / 2, y: BEGINNER_WORD_Y, speed: 0, typed: 0 };
  g.words = [word]; g.target = word;
  if (item.kind !== "group") sayText(item.text);
}
// Saved on the last keystroke, so leaving before the results screen appears can't lose it.
function recordLesson() {
  const { lesson, run } = g;
  const total = run.hits + run.misses;
  const accuracy = total ? Math.round(100 * run.hits / total) : 100;
  const old = player.lessons[lesson.id];
  const best = Math.max(accuracy, old ? old.bestAccuracy : 0);
  player.lessons[lesson.id] = { bestAccuracy: best };
  delete player.resume[lesson.id];
  Store.save();
  ui.result = { accuracy, best };
}
function showLessonDone() {
  setHeight(MAIN_H); state = "lessonDone"; mode = null;
  say("lesson_complete");
}

const diffT = () => Math.min(1, g.elapsed / RAMP_TIME);
const fallSpeed = () => FALL_START + (FALL_MAX - FALL_START) * diffT();
const spawnInterval = () => SPAWN_START + (SPAWN_MIN - SPAWN_START) * diffT();
const maxWords = () => Math.round(MAX_WORDS_START + (MAX_WORDS_END - MAX_WORDS_START) * diffT());

function textWidth(text, size) { ctx.font = size + "px " + FONT; return ctx.measureText(text).width; }

function spawnNormal() {
  const text = pickNormalText(g.words.map(w => w.text), g.recentNormal, g.score);
  g.recentNormal.push(text);
  while (g.recentNormal.length > normalRecentMax) g.recentNormal.shift();
  const margin = 40, half = textWidth(text, 32) / 2;
  const lo = Math.round(margin + half), hi = Math.round(SCREEN_W - margin - half);
  const x = lo < hi ? lo + Math.floor(Math.random() * (hi - lo + 1)) : SCREEN_W / 2;
  g.words.push({ text, x, y: TOP_BAR_H - 20, speed: fallSpeed(), typed: 0 });
}
function spawnWordTarget() {
  const pool = poolByMaxLength(maxLengthForScore(g.score));
  const text = randChoice(pool.filter(w => !g.recentWords.includes(w)).length ? pool.filter(w => !g.recentWords.includes(w)) : pool);
  const word = { text, x: SCREEN_W / 2, y: BEGINNER_WORD_Y, speed: 0, typed: 0 };
  g.words = [word]; g.target = word;
  say(text);
  g.recentWords.push(text);
  while (g.recentWords.length > RECENT_WORDS) g.recentWords.shift();
}

function charTargetPos(word, i) {
  i = Math.max(0, Math.min(i, word.text.length - 1));
  const cw = textWidth("M", 48);
  return [word.x - cw * word.text.length / 2 + cw * i + cw / 2, word.y + 28];
}
function fireLaser(word) {
  const [tx, ty] = hasKeyboard() ? charTargetPos(word, word.typed - 1) : [word.x, word.y];
  const dx = tx - g.shipX, dy = ty - g.shipY, d = Math.hypot(dx, dy) || 1;
  g.lasers.push({ x: g.shipX, y: g.shipY, vx: dx / d * LASER_SPEED, vy: dy / d * LASER_SPEED, alive: true });
  g.shipAngle = Math.atan2(dx, -dy);
  sfx("laser");
}
function destroyWord(word) {
  g.words = g.words.filter(w => w !== word);
  if (mode === "lesson") return;
  g.score += word.text.length * 10;
  if (g.score > player.best[mode]) { player.best[mode] = g.score; Store.save(); }
}
function wrongKey() {
  g.wrongTimer = WRONG_FLASH; sfx("fail");
  if (mode === "lesson") { g.run.misses++; Store.save(); }
}

function handleChar(ch) {
  if (g.target && g.words.includes(g.target)) {
    if (g.target.text[g.target.typed] === ch) {
      g.target.typed++;
      fireLaser(g.target);
      if (mode === "lesson") g.run.hits++;
      if (g.target.typed >= g.target.text.length) {
        const done = g.target;
        destroyWord(done); g.target = null;
        if (mode === "challenge") sayText(done.text);
        else g.nextTimer = BEGINNER_DELAY;
        if (mode === "lesson") {
          g.run.index++;
          if (g.run.index >= g.run.items.length) recordLesson(); else Store.save();
        }
      }
    } else wrongKey();
    return;
  }
  if (mode !== "challenge") return;   // between targets
  const cands = g.words.filter(w => w.text[w.typed] === ch).sort((a, b) => b.y - a.y);
  if (!cands.length) return;
  const w = cands[0];
  w.typed++; g.target = w; fireLaser(w);
  if (w.typed >= w.text.length) { destroyWord(w); g.target = null; sayText(w.text); }
}

function update(dt) {
  if (state !== "playing" || g.gameOver) return;
  g.elapsed += dt;
  if (g.wrongTimer > 0) g.wrongTimer = Math.max(0, g.wrongTimer - dt);
  if (g.nextTimer > 0) {
    g.nextTimer -= dt;
    if (g.nextTimer <= 0) {
      if (mode === "words") spawnWordTarget();
      else if (g.run.index < g.run.items.length) spawnLessonTarget();
      else return showLessonDone();
    }
  }
  if (mode === "challenge") {
    g.spawnTimer += dt;
    if (g.words.length < maxWords() && g.spawnTimer >= spawnInterval()) { g.spawnTimer = 0; spawnNormal(); }
  }
  for (const w of g.words) w.y += w.speed * dt;
  for (const l of g.lasers) {
    l.x += l.vx * dt; l.y += l.vy * dt;
    if (l.x < -50 || l.x > SCREEN_W + 50 || l.y < -50 || l.y > MAIN_H + 50) l.alive = false;
  }
  g.lasers = g.lasers.filter(l => l.alive);
  if (mode === "challenge") {
    for (const w of g.words.filter(w => w.y >= MAIN_H - 40)) {
      g.words = g.words.filter(x => x !== w);
      if (w === g.target) g.target = null;
      g.lives--; sfx("fail");
      if (g.lives <= 0) g.gameOver = true;
    }
  }
}

// ---------------------------------------------------------------- drawing
function text(str, x, y, size, color, align = "left", bold = false) {
  ctx.font = (bold ? "bold " : "") + size + "px " + FONT;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}
function draw() {
  ctx.fillStyle = "#05050f"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (state === "gate") return drawGate();
  if (state === "players") return drawPlayers();
  if (state === "menu") return drawMenu();
  if (state === "lessons") return drawLessons();
  if (state === "lessonDone") return drawLessonDone();
  drawPlay(); drawTopBar();
  if (hasKeyboard()) drawKeyboard();
}
function drawGate() {
  text("Kinder Type", SCREEN_W / 2, MAIN_H / 2 - 60, 56, TARGET, "center");
  const ready = Object.keys(dictionary).length > 0;
  text(ready ? "Press any key to start" : "Loading…", SCREEN_W / 2, MAIN_H / 2 + 20, 30, TEXT, "center");
}
function box(x, y, w, h, color, width = 2) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 8); ctx.stroke();
}
function footer(str) { text(str, SCREEN_W / 2, MAIN_H - 30, 18, TEXT, "center"); }
function drawPlayers() {
  text("Who is playing?", SCREEN_W / 2, 90, 44, TARGET, "center");
  const players = Store.data.players;
  if (ui.naming) {
    text("Type your name, then press Enter", SCREEN_W / 2, 250, 24, TEXT, "center");
    box(SCREEN_W / 2 - 170, 300, 340, 64, TARGET, 3);
    const cursor = Math.floor(performance.now() / 500) % 2 ? "_" : " ";
    text(ui.name + cursor, SCREEN_W / 2, 332, 32, WHITE, "center");
    footer(players.length ? "Esc to go back" : "");
  } else {
    const rows = players.map(p => p.name).concat("+ New player");
    rows.forEach((label, i) => {
      const y = 170 + i * 48, selected = i === ui.playerIdx;
      if (selected) box(SCREEN_W / 2 - 170, y - 21, 340, 42, TARGET, 3);
      text(label, SCREEN_W / 2, y, 28, selected ? TARGET : TEXT, "center");
    });
    if (ui.confirmDelete) {
      footer("Delete " + players[ui.playerIdx].name + " and all progress?  Y = delete, any other key = keep");
    } else footer("Up / Down to choose, Enter to play, Delete to remove a player");
  }
  if (ui.notice) text(ui.notice, SCREEN_W / 2, MAIN_H - 70, 20, OVER, "center");
}
function menuOption(num, label, detail, y) {
  const x = SCREEN_W / 2 - 200;
  box(x, y - 23, 46, 46, TARGET, 3);
  text(num, x + 23, y, 30, TARGET, "center", true);
  text(label, x + 64, y - (detail ? 10 : 0), 30, TEXT);
  if (detail) text(detail, x + 64, y + 20, 18, INERT_LET);
}
function drawMenu() {
  text("Kinder Type", SCREEN_W / 2, 120, 56, TARGET, "center");
  text("Player: " + player.name, SCREEN_W / 2, 190, 26, HUD, "center");
  const done = Lessons.list.filter((_, i) => isDone(i)).length;
  menuOption("1", "Learn to Type", done + " of " + Lessons.list.length + " lessons done", 290);
  menuOption("2", "Word Challenge", "Best score: " + player.best.words, 380);
  menuOption("3", "Challenge Mode", "Best score: " + player.best.challenge, 470);
  text((muted ? "M to unmute" : "M to mute") + "   •   P to switch player", SCREEN_W / 2, 570, 24, TEXT, "center");
  if (!Store.ok) text("Progress can't be saved in this browser", SCREEN_W / 2, 620, 20, OVER, "center");
}
// Lesson tiles: one column per keyboard row; the final all-letters review spans the bottom.
function drawLessons() {
  text("Learn to Type — " + player.name, SCREEN_W / 2, 45, 36, TARGET, "center");
  const count = [0, 0, 0];
  Lessons.UNITS.forEach((name, u) => text(name, 160 + u * 290, 98, 24, HUD, "center"));
  Lessons.list.forEach((l, i) => {
    const last = i === Lessons.list.length - 1;
    const row = last ? 10 : count[l.unit]++;
    const w = last ? 840 : 260, x = last ? 30 : 30 + l.unit * 290, y = 116 + row * 48 + (last ? 6 : 0);
    const selected = i === ui.lessonIdx, done = isDone(i);
    const color = selected ? TARGET : done ? HUD : TEXT;
    box(x, y, w, 44, color, selected ? 4 : done ? 2 : 1);
    const resume = player.resume[l.id];
    const status = resume && resume.version === Lessons.VERSION && resume.index > 0
      ? "continue " + resume.index + "/" + resume.items.length
      : done ? "best score " + player.lessons[l.id].bestAccuracy + "%" : "";
    text((i + 1) + ". " + l.title, x + w / 2, y + (status ? 15 : 22), 18, color, "center", selected);
    if (status) text(status, x + w / 2, y + 33, 13, color, "center");
  });
  footer("Arrows to choose, Enter to start, Esc for menu");
}
function drawLessonDone() {
  const l = Lessons.list[ui.lessonIdx], last = ui.lessonIdx === Lessons.list.length - 1;
  text("Lesson complete!", SCREEN_W / 2, 180, 56, TARGET, "center");
  text((ui.lessonIdx + 1) + ". " + Lessons.UNITS[l.unit] + ": " + l.title, SCREEN_W / 2, 260, 26, TEXT, "center");
  text("Score: " + ui.result.accuracy + "%", SCREEN_W / 2, 340, 36, HUD, "center");
  text("Best score: " + ui.result.best + "%", SCREEN_W / 2, 390, 24, TEXT, "center");
  if (!last) text("Enter — next lesson", SCREEN_W / 2, 490, 26, WHITE, "center");
  text("Esc — lesson menu", SCREEN_W / 2, 540, 26, TEXT, "center");
}
function drawShip() {
  const R = SHIP_RADIUS, pts = [[0, -R], [-R * .7, R * .8], [-R * .25, R * .35], [R * .25, R * .35], [R * .7, R * .8]];
  const c = Math.cos(g.shipAngle), s = Math.sin(g.shipAngle);
  ctx.strokeStyle = "#c8dcff"; ctx.lineWidth = 2; ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const px = g.shipX + x * c - y * s, py = g.shipY + x * s + y * c;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
}
function drawPlay() {
  const size = hasKeyboard() ? 48 : 32;
  for (const w of g.words) {
    const isTarget = w === g.target, shaking = isTarget && g.wrongTimer > 0;
    const typed = w.text.slice(0, w.typed), rest = w.text.slice(w.typed);
    const tw = textWidth(typed, size), rw = textWidth(rest, size);
    const shake = shaking ? SHAKE_PX * Math.sin(g.wrongTimer * SHAKE_HZ * 2 * Math.PI) : 0;
    const x = w.x - (tw + rw) / 2 + shake, y = w.y + size * 0.6;
    text(typed, x, y, size, LASER);
    text(rest, x + tw, y, size, shaking ? LASER : (isTarget ? TARGET : TEXT));
  }
  ctx.strokeStyle = LASER; ctx.lineWidth = 3;
  for (const l of g.lasers) {
    const d = Math.hypot(l.vx, l.vy) || 1;
    ctx.beginPath(); ctx.moveTo(l.x - l.vx / d * LASER_BOLT_LEN, l.y - l.vy / d * LASER_BOLT_LEN);
    ctx.lineTo(l.x, l.y); ctx.stroke();
  }
  drawShip();
  if (g.gameOver) {
    const cy = TOP_BAR_H + (MAIN_H - TOP_BAR_H) / 2;
    text("GAME OVER", SCREEN_W / 2, cy - 20, 64, OVER, "center");
    text("Press any key to return to the menu", SCREEN_W / 2, cy + 40, 24, TEXT, "center");
  }
}
function drawTopBar() {
  ctx.fillStyle = "#0a0a19"; ctx.fillRect(0, 0, SCREEN_W, TOP_BAR_H);
  ctx.fillStyle = "#3c3c5a"; ctx.fillRect(0, TOP_BAR_H, SCREEN_W, 2);
  let left = 16;
  if (logo.complete && logo.naturalWidth) {
    const w = 28 * logo.naturalWidth / logo.naturalHeight;
    ctx.drawImage(logo, left, (TOP_BAR_H - 28) / 2, w, 28); left += w + 10;
  }
  if (mode === "lesson") {
    text((ui.lessonIdx + 1) + ". " + g.lesson.title, left, TOP_BAR_H / 2, 24, HUD);
    text(Math.min(g.run.index + 1, g.run.items.length) + " / " + g.run.items.length, SCREEN_W - 16, TOP_BAR_H / 2, 24, HUD, "right");
    ctx.fillStyle = TARGET; ctx.fillRect(0, TOP_BAR_H, SCREEN_W * g.run.index / g.run.items.length, 4);
    return;
  }
  text("Score: " + g.score, left, TOP_BAR_H / 2, 24, HUD);
  const right = mode === "challenge" ? "Lives: " + g.lives : "Best: " + player.best.words;
  text(right, SCREEN_W - 16, TOP_BAR_H / 2, 24, HUD, "right");
}
function drawKeyboard() {
  ctx.fillStyle = "#000"; ctx.fillRect(0, MAIN_H, SCREEN_W, KEYBOARD_H);
  const next = g.target ? g.target.text[g.target.typed] : null;
  const blinkOn = Math.floor(performance.now() / BLINK_PERIOD_MS) % 2 === 0;
  for (const { label, x, y, w, h } of KEY_RECTS) {
    const ch = label.toLowerCase();
    // Letters are always lit; punctuation lights up once a lesson has taught it.
    const live = /^[a-z]$/.test(ch) || (mode === "lesson" && g.lesson.learned.includes(ch));
    let out, let_;
    if (ch === next) out = let_ = blinkOn ? BLINK : WHITE;
    else if (live) out = let_ = WHITE;
    else { out = INERT_OUT; let_ = INERT_LET; }
    ctx.strokeStyle = out; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.stroke();
    text(label, x + w / 2, y + h / 2, 18, let_, "center");
  }
  GhostHands.draw(ctx, next, frameDt, BLINK);
  if (next) text(GhostHands.hint(next), SCREEN_W / 2, MAIN_H - 18, 20, TEXT, "center");
}

// ---------------------------------------------------------------- input / loop
function playersKey(key) {
  const players = Store.data.players;
  ui.notice = "";
  if (ui.naming) {
    if (key === "Escape" && players.length) ui.naming = false;
    else if (key === "Backspace") ui.name = ui.name.slice(0, -1);
    else if (key === "Enter" && ui.name.trim()) {
      const p = Store.addPlayer(ui.name.trim());
      if (p) choosePlayer(p); else ui.notice = "The player list is full — remove one first";
    } else if (key.length === 1 && /[\p{L}\p{N} '-]/u.test(key) && ui.name.length < 12) ui.name += key;
    return;
  }
  if (ui.confirmDelete) {
    if (key.toLowerCase() === "y") {
      Store.removePlayer(players[ui.playerIdx]);
      showPlayers();
    }
    ui.confirmDelete = false;
    return;
  }
  const rows = Store.data.players.length + 1;
  if (key === "ArrowUp") ui.playerIdx = (ui.playerIdx + rows - 1) % rows;
  else if (key === "ArrowDown") ui.playerIdx = (ui.playerIdx + 1) % rows;
  else if (key === "Enter") {
    if (ui.playerIdx < players.length) choosePlayer(players[ui.playerIdx]);
    else if (players.length >= Store.MAX_PLAYERS) ui.notice = "The player list is full — remove one first";
    else { ui.naming = true; ui.name = ""; }
  } else if ((key === "Delete" || key === "Backspace") && ui.playerIdx < players.length) ui.confirmDelete = true;
}
function lessonsKey(key) {
  const i = ui.lessonIdx, last = Lessons.list.length - 1;
  if (key === "Escape") return goMenu();
  if (key === "Enter") return startLesson(i);
  let to = i;
  if (key === "ArrowUp") to = i - 1;
  else if (key === "ArrowDown") to = i + 1;
  else if ((key === "ArrowLeft" || key === "ArrowRight") && i !== last) {
    // same row in the neighbouring column (columns differ in length)
    const columns = Lessons.UNITS.map((_, u) =>
      Lessons.list.map((l, n) => n).filter(n => n !== last && Lessons.list[n].unit === u));
    const u = Lessons.list[i].unit, row = columns[u].indexOf(i);
    const column = columns[u + (key === "ArrowLeft" ? -1 : 1)];
    if (column) to = column[Math.min(row, column.length - 1)];
  }
  ui.lessonIdx = Math.max(0, Math.min(last, to));
}

window.addEventListener("keydown", e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (state === "gate") {
    if (!Object.keys(dictionary).length) return;
    e.preventDefault(); initAudio(); showPlayers(); say("welcome"); return;
  }
  e.preventDefault();
  const k = e.key.length === 1 ? e.key.toLowerCase() : "";
  if (state === "players") return playersKey(e.key);
  if (state === "menu") {
    if (k === "1") showLessons();
    else if (k === "2") startWords();
    else if (k === "3") startChallenge();
    else if (k === "m") toggleMute();
    else if (k === "p") showPlayers();
    return;
  }
  if (state === "lessons") return lessonsKey(e.key);
  if (state === "lessonDone") {
    if (e.repeat) return;
    if (e.key === "Enter" && ui.lessonIdx < Lessons.list.length - 1) startLesson(ui.lessonIdx + 1);
    else if (e.key === "Escape") showLessons();
    return;
  }
  // playing
  if (e.key === "Escape") return mode === "lesson" ? showLessons(ui.lessonIdx) : goMenu();
  if (g.gameOver) { goMenu(); return; }
  if (!k || e.repeat) return;
  if (mode === "lesson") { if (k !== " ") handleChar(k); }
  else if (/^[a-z]$/.test(k) || PUNCT.includes(k)) handleChar(k);
});

let last = performance.now();
let frameDt = 0;              // seconds since the previous frame, for hand animation
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  frameDt = dt; update(dt); draw();
  requestAnimationFrame(frame);
}

fetch("words.json").then(r => r.json()).then(d => {
  dictionary = d;
  maxLen = Math.max(...Object.keys(d).map(Number));
  allWords = Object.values(d).flat();
  normalRecentMax = Math.max(15, Math.round(allWords.length * 0.05));
});
fitCanvas();
requestAnimationFrame(frame);
