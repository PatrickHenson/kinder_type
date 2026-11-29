// "Learn to Type" curriculum for kindergarten: home row, then top row, then bottom row.
// Each pair of keys is first practised on its own, then mixed with everything learned before.
// Lesson ids are saved in player progress, so don't rename them.
"use strict";

const Lessons = (() => {
  const UNITS = ["Home Row", "Top Row", "Bottom Row"];
  const VERSION = 2;          // bump when build() changes, to discard half-finished runs
  const list = [];
  let learned = "";
  function add(unit, id, title, type, keys) {
    list.push({ unit, id, title, type, newKeys: keys.split(""), learned: learned.split("") });
  }
  // The two new keys alone, followed (once something came before) by a mix with earlier keys.
  function pair(unit, id, keys, mix = true) {
    const name = keys.toUpperCase().split("");
    const hadEarlier = learned.length > 0;
    learned += keys;
    list.push({ unit, id, title: name.join(" and "), type: "intro", newKeys: keys.split(""), learned: keys.split("") });
    if (mix && hadEarlier) add(unit, id + "-mix", name.join(" ") + " Mix", "mix", keys);
  }
  // The last pair of each row goes straight into the row review, which is its mix.
  const review = (unit, id, title, keys) => add(unit, id, title, "review", keys);

  pair(0, "home-fj", "fj");
  pair(0, "home-dk", "dk");
  pair(0, "home-sl", "sl");
  pair(0, "home-a", "a;");
  pair(0, "home-gh", "gh", false);
  review(0, "home-review", "Home Review", "asdfghjkl");
  pair(1, "top-ru", "ru");
  pair(1, "top-ei", "ei");
  pair(1, "top-wo", "wo");
  pair(1, "top-qp", "qp");
  pair(1, "top-ty", "ty", false);
  review(1, "top-review", "Top Review", "qwertyuiop");
  pair(2, "bottom-vm", "vm");
  pair(2, "bottom-c", "c,");
  pair(2, "bottom-x", "x.");
  pair(2, "bottom-z", "z/");
  pair(2, "bottom-bn", "bn", false);
  review(2, "bottom-review", "Bottom Review", "zxcvbnm");
  review(2, "all-review", "All Letters", "abcdefghijklmnopqrstuvwxyz");

  const rand = a => a[Math.floor(Math.random() * a.length)];
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // Random picks with no key three times in a row.
  function singles(keys, count) {
    const out = [];
    while (out.length < count) {
      const k = rand(keys), n = out.length;
      if (!(n > 1 && out[n - 1] === k && out[n - 2] === k)) out.push(k);
    }
    return out;
  }
  // A 2-3 key drill such as "fdj": at least one new key, the rest from everything learned.
  function group(l) {
    const len = 2 + Math.floor(Math.random() * 2);
    const chars = [rand(l.newKeys)];
    while (chars.length < len) chars.push(rand(l.learned));
    return shuffle(chars).join("");
  }

  // One run of a lesson. Each item is {text, kind: "key" | "group" | "word"}.
  function build(l, allWords) {
    const items = [];
    const push = (kind, texts) => texts.forEach(text => items.push({ text, kind }));

    if (l.type === "intro") {   // 16 items using only the two new keys
      const [a, b] = l.newKeys;
      push("key", [a, a, a, b, b, b]);
      push("key", singles(l.newKeys, 6));
      push("group", shuffle([a + b, b + a, a + a, b + b]));
      return items;
    }

    if (l.type === "mix") {     // the new keys twice each, plus four earlier ones
      const earlier = l.learned.filter(k => !l.newKeys.includes(k));
      push("key", shuffle([...l.newKeys, ...l.newKeys, ...shuffle(earlier).slice(0, 4)]));
    } else {
      push("key", shuffle([...l.newKeys]).slice(0, 8));
    }
    const longest = l.id === "all-review" ? 5 : 4;   // keep words short for beginners
    const usable = allWords.filter(w => w.length <= longest &&
      [...w].every(c => l.learned.includes(c)) && l.newKeys.some(k => w.includes(k)));
    const words = shuffle(usable).slice(0, l.type === "review" ? 6 : 4);
    const total = l.type === "review" ? 20 : 18;
    push("group", Array.from({ length: total - items.length - words.length }, () => group(l)));
    push("word", words);
    return items;
  }

  return { UNITS, VERSION, list, build };
})();
