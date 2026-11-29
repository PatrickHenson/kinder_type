// "Learn to Type" curriculum: home row, then top row, then bottom row, a few new keys at a time.
// Lesson ids are saved in player progress, so don't rename them.
"use strict";

const Lessons = (() => {
  const UNITS = ["Home Row", "Top Row", "Bottom Row"];
  const list = [];
  let learned = "";
  function lesson(unit, id, title, keys) {
    learned += keys;
    list.push({ unit, id, title, newKeys: keys.split(""), learned: learned.split(""), review: false });
  }
  function review(unit, id, title, keys) {
    list.push({ unit, id, title, newKeys: keys.split(""), learned: learned.split(""), review: true });
  }

  lesson(0, "home-fj", "F and J", "fj");
  lesson(0, "home-dk", "D and K", "dk");
  lesson(0, "home-sl", "S and L", "sl");
  lesson(0, "home-a", "A and ;", "a;");
  lesson(0, "home-gh", "G and H", "gh");
  review(0, "home-review", "Review", "asdfghjkl");
  lesson(1, "top-ru", "R and U", "ru");
  lesson(1, "top-ei", "E and I", "ei");
  lesson(1, "top-wo", "W and O", "wo");
  lesson(1, "top-qp", "Q and P", "qp");
  lesson(1, "top-ty", "T and Y", "ty");
  review(1, "top-review", "Review", "qwertyuiop");
  lesson(2, "bottom-vm", "V and M", "vm");
  lesson(2, "bottom-c", "C and ,", "c,");
  lesson(2, "bottom-x", "X and .", "x.");
  lesson(2, "bottom-z", "Z and /", "z/");
  lesson(2, "bottom-bn", "B and N", "bn");
  review(2, "bottom-review", "Review", "zxcvbnm");
  review(2, "all-review", "All Letters", "abcdefghijklmnopqrstuvwxyz");

  const rand = a => a[Math.floor(Math.random() * a.length)];
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // A short drill such as "fjjf": at least one new key, the rest from everything learned.
  function group(l) {
    const len = 3 + Math.floor(Math.random() * 2);
    const chars = [rand(l.newKeys)];
    while (chars.length < len) chars.push(rand(Math.random() < 0.6 ? l.newKeys : l.learned));
    return shuffle(chars).join("");
  }

  // One run of a lesson: single keys, then letter groups, then real words where possible.
  // Each item is {text, kind: "key" | "group" | "word"}.
  function build(l, allWords) {
    const items = [];
    const add = (text, kind) => items.push({ text, kind });
    if (!l.review) {
      for (const k of l.newKeys) for (let i = 0; i < 3; i++) add(k, "key");
      let prev = "";
      for (let i = 0, run = 0; i < 10; i++) {
        let k = rand(l.newKeys);
        run = k === prev ? run + 1 : 0;
        if (run >= 2) { k = l.newKeys.find(x => x !== prev); run = 0; }
        add(k, "key"); prev = k;
      }
    }
    const usable = allWords.filter(w =>
      [...w].every(c => l.learned.includes(c)) && l.newKeys.some(k => w.includes(k)));
    const words = shuffle(usable).slice(0, l.review ? 15 : 10);
    const groups = (l.review ? 20 : 16) - words.length;
    for (let i = 0; i < Math.max(6, groups); i++) add(group(l), "group");
    for (const w of words) add(w, "word");
    return items;
  }

  return { UNITS, list, build };
})();
