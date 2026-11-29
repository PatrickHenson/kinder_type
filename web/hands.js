// Ghost hands: translucent hand outlines over the on-screen keyboard that show which finger
// presses the next key (standard touch-typing assignments).
"use strict";

const GhostHands = (() => {
  // finger ids: hand (L/R) + p=pinky, r=ring, m=middle, i=index, t=thumb
  const FINGER_KEYS = {
    Lp: "`1qaz", Lr: "2wsx", Lm: "3edc", Li: "45rtfgvb",
    Ri: "67yuhjnm", Rm: "8ik,", Rr: "9ol.", Rp: "0-=p[]\;'/", Rt: " ",
  };
  const KEY_FINGER = {};
  for (const [f, keys] of Object.entries(FINGER_KEYS)) for (const k of keys) KEY_FINGER[k] = f;

  const NAMES = { p: "pinky", r: "ring finger", m: "middle finger", i: "pointer finger", t: "thumb" };
  const HOME = { Lp: "a", Lr: "s", Lm: "d", Li: "f", Ri: "j", Rm: "k", Rr: "l", Rp: ";" };
  const LENGTH = { p: 58, r: 76, m: 86, i: 76 };    // fingertip-to-knuckle, px
  const WIDTH = { p: 24, r: 27, m: 28, i: 29, t: 33 };
  const SHIFT = 0.35;                              // how far the hand follows a reaching finger
  const EASE = 14;                                 // higher = snappier movement

  let keys = {};            // char -> {x, y} key centre, canvas coords
  let top = 0, height = 0;  // keyboard panel bounds
  const pos = {};           // animated {tip, base} per finger, plus palm offsets
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");

  function setLayout(keyCentres, panelTop, panelHeight, width) {
    keys = keyCentres; top = panelTop; height = panelHeight;
    layer.width = width; layer.height = panelHeight;
    for (const k of Object.keys(pos)) delete pos[k];
  }

  // Where every part of one hand should be, given the key being reached for (if any).
  function targets(side, nextKey) {
    const finger = KEY_FINGER[nextKey];
    const active = finger && finger[0] === side ? finger : null;
    const left = side === "L";
    const homeY = keys.f.y + 5;
    const thumbRest = { x: keys[left ? "v" : "n"].x + (left ? 8 : -8), y: keys[" "].y + 3 };
    const restTip = f => f[1] === "t" ? thumbRest : { x: keys[HOME[f]].x, y: homeY };

    let dx = 0, dy = 0;
    if (active && active[1] !== "t") {
      const r = restTip(active);
      dx = (keys[nextKey].x - r.x) * SHIFT;
      dy = (keys[nextKey].y + 5 - r.y) * SHIFT;
    }
    const fingers = ["p", "r", "m", "i"].map(n => side + n);
    const centre = (restTip(side + "r").x + restTip(side + "m").x) / 2;
    const out = {};
    for (const f of fingers) {
      const rest = restTip(f);
      const tip = f === active ? { x: keys[nextKey].x, y: keys[nextKey].y + 5 }
        : { x: rest.x + dx * 0.25, y: rest.y + dy * 0.25 };
      out[f] = {
        tip,
        base: { x: centre + (rest.x - centre) * 0.82 + dx, y: homeY + LENGTH[f[1]] + dy },
      };
    }
    const dir = left ? 1 : -1;
    const index = out[side + "i"].base;
    out[side + "t"] = {
      tip: thumbRest,
      base: { x: index.x - dir * 2, y: homeY + 135 + dy },
    };
    return { out, active };
  }

  function lerp(cur, to, k) { cur.x += (to.x - cur.x) * k; cur.y += (to.y - cur.y) * k; }

  function capsule(c, f, width) {
    const { tip, base } = pos[f];
    c.lineWidth = width; c.beginPath();
    c.moveTo(base.x, base.y - top); c.lineTo(tip.x, tip.y - top); c.stroke();
  }
  function palm(c, side) {
    const p = pos[side + "p"].base, r = pos[side + "r"].base, m = pos[side + "m"].base;
    const i = pos[side + "i"].base, t = pos[side + "t"].base;
    const dir = side === "L" ? 1 : -1, bottom = height + 20;
    c.beginPath();
    c.moveTo(p.x, p.y - top); c.lineTo(r.x, r.y - top); c.lineTo(m.x, m.y - top); c.lineTo(i.x, i.y - top);
    c.lineTo(t.x + dir * 6, t.y - top);
    c.lineTo(i.x - dir * 4, bottom); c.lineTo(p.x + dir * 14, bottom);
    c.closePath();
  }

  // Draw the union of palm + fingers at `grow` px larger than the hand.
  function silhouette(side, grow, color) {
    lctx.strokeStyle = lctx.fillStyle = color;
    lctx.lineCap = lctx.lineJoin = "round";
    palm(lctx, side); lctx.fill(); lctx.lineWidth = 22 + grow * 2; lctx.stroke();
    for (const n of ["p", "r", "m", "i", "t"]) capsule(lctx, side + n, WIDTH[n] + grow * 2);
  }

  function draw(ctx, nextKey, dt, highlight) {
    if (!keys.f) return;
    const k = 1 - Math.exp(-EASE * dt);
    for (const side of ["L", "R"]) {
      const { out, active } = targets(side, nextKey);
      for (const [f, t] of Object.entries(out)) {
        if (!pos[f]) pos[f] = { tip: { ...t.tip }, base: { ...t.base } };
        lerp(pos[f].tip, t.tip, k); lerp(pos[f].base, t.base, k);
      }
      // faint fill
      lctx.clearRect(0, 0, layer.width, layer.height);
      silhouette(side, 0, "#8ec5ff");
      ctx.globalAlpha = 0.13; ctx.drawImage(layer, 0, top);
      // outline: grown shape minus the shape itself
      lctx.clearRect(0, 0, layer.width, layer.height);
      silhouette(side, 2, "#bfe0ff");
      lctx.globalCompositeOperation = "destination-out";
      silhouette(side, 0, "#000");
      lctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.7; ctx.drawImage(layer, 0, top);

      if (active) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0, top, layer.width, height); ctx.clip();
        ctx.strokeStyle = highlight; ctx.lineCap = "round";
        ctx.globalAlpha = 0.4; capsule2(ctx, active, WIDTH[active[1]] - 4);
        ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.beginPath();
        ctx.arc(pos[active].tip.x, pos[active].tip.y, WIDTH[active[1]] / 2, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }
  function capsule2(c, f, width) {
    const { tip, base } = pos[f];
    c.lineWidth = width; c.beginPath();
    c.moveTo(base.x, base.y); c.lineTo(tip.x, tip.y); c.stroke();
  }

  function hint(nextKey) {
    const f = KEY_FINGER[nextKey];
    if (!f) return "";
    return (f[0] === "L" ? "Left " : "Right ") + NAMES[f[1]];
  }

  return { setLayout, draw, hint, fingerFor: k => KEY_FINGER[k] };
})();
