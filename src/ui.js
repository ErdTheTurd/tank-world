/** DOM screens. Text only ever goes through textContent. */

import { CLASSES } from "./sim/classes.js";
import { STATS, STAT_CAP, EV_CLASS, EV_DIE, EV_HURT, EV_LEVEL } from "./sim/constants.js";
import { localTank } from "./sim/world.js";
import { PAINTS, drawBarrel, drawTreads, drawTurret, getHull, hullBox } from "./render/art.js";
import { playTick } from "./audio.js";
import { coinLine, coinParts } from "./shop/purse.js";
import { mountStall } from "./shop/stall.js";

function readStore(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function cleanName(raw) {
  const t = String(raw || "")
    .replace(/[\u0000-\u001f<>]/g, "")
    .trim()
    .slice(0, 14);
  return t || "Wanderer";
}

function clock(t) {
  const s = Math.max(0, Math.floor(t));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function paintCard(canvas, classId) {
  const ctx = canvas.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 200;
  const h = canvas.clientHeight || 96;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const cls = CLASSES[classId];
  const box = hullBox(cls.hull);
  let longest = 24;
  for (let i = 0; i < cls.barrels.length; i++) longest = Math.max(longest, cls.barrels[i].length);
  const sc = Math.min((w * 0.7) / (box.rx + longest), (h * 0.82) / (box.ry * 2 + 18));
  ctx.translate(w * 0.32, h * 0.58);
  ctx.scale(sc, sc);
  drawTreads(ctx, box.rx, box.ry, 12);
  const hull = getHull(classId, 0, 1);
  ctx.drawImage(hull.canvas, -hull.lw / 2, -hull.lh / 2, hull.lw, hull.lh);
  drawTurret(ctx, PAINTS[0], 2, 0);
  for (let i = 0; i < cls.barrels.length; i++) drawBarrel(ctx, cls.barrels[i], 0);
}

export function createUi(handlers, wallet) {
  const $ = (id) => document.getElementById(id);
  const title = $("title");
  const hud = $("hud");
  const pause = $("pause-screen");
  const over = $("over");
  const choice = $("choice");
  const cards = $("choice-cards");
  const nick = $("nick");
  const best = $("best");
  const scrap = $("scrap");
  const upgrades = $("upgrades");
  const row = $("stat-row");
  const lvl = $("lvl");
  const clsName = $("cls-name");
  const score = $("score");
  const xpFill = $("xp-fill");
  const hpRead = $("hp-read");
  const hpFill = $("hp-fill");
  const hpBar = $("hp-bar");
  const hpTick = $("hp-tick");
  const board = $("board");
  const banner = $("banner");
  const bannerKicker = $("banner-kicker");
  const bannerMain = $("banner-main");
  const scrapHint = $("scrap-hint");
  const modeNote = $("mode-note");
  const modeFfa = $("mode-ffa");
  const modeTeam = $("mode-team");
  let mode = "ffa";
  let link = "solo";
  const linkSolo = $("link-solo");
  const linkOnline = $("link-online");
  function paintLink() {
    linkSolo.classList.toggle("on", link === "solo");
    linkOnline.classList.toggle("on", link === "online");
    linkSolo.setAttribute("aria-pressed", link === "solo" ? "true" : "false");
    linkOnline.setAttribute("aria-pressed", link === "online" ? "true" : "false");
  }
  linkSolo.addEventListener("click", () => {
    link = "solo";
    paintLink();
  });
  linkOnline.addEventListener("click", () => {
    link = "online";
    paintLink();
  });
  paintLink();
  function paintMode() {
    modeFfa.setAttribute("aria-pressed", mode === "ffa" ? "true" : "false");
    modeTeam.setAttribute("aria-pressed", mode === "teams" ? "true" : "false");
    modeFfa.classList.toggle("on", mode === "ffa");
    modeTeam.classList.toggle("on", mode === "teams");
    modeNote.textContent =
      mode === "teams"
        ? "Two sides. Red keeps the left, blue the right. No shots at your own ink."
        : "Free-for-all. Every hull for itself.";
  }
  modeFfa.addEventListener("click", () => {
    mode = "ffa";
    paintMode();
  });
  modeTeam.addEventListener("click", () => {
    mode = "teams";
    paintMode();
  });
  paintMode();
  const autoBtn = $("auto");
  const soundBtn = $("sound");
  const lobby = $("lobby");
  const lobbyList = $("lobby-list");
  const lobbyTimer = $("lobby-timer");
  const join = $("join");
  const joinTitle = $("join-title");
  const joinCopy = $("join-copy");
  const joinFill = $("join-fill");
  const toast = $("toast");
  $("start-now").addEventListener("click", () => handlers.startNow());
  $("lobby-leave").addEventListener("click", () => handlers.menu());
  $("join-cancel").addEventListener("click", () => handlers.cancelJoin());
  board.addEventListener("click", () => {
    if (!document.body.classList.contains("portrait")) return;
    board.classList.toggle("open");
  });
  const overBy = $("over-by");
  const overScore = $("over-score");
  const overLevel = $("over-level");
  const overHull = $("over-hull");
  const overTime = $("over-time");
  const overBest = $("over-best");
  const overCoins = $("over-coins");
  const overEarn = $("over-earn");
  const purse = $("purse");

  nick.value = readStore("tankworld-name") || "";
  let bestScore = 0;
  function paintBest() {
    bestScore = Number(readStore("tankworld-best") || 0) || 0;
    if (best) best.textContent = bestScore ? "Best scratch  " + bestScore : "No scratch yet";
  }
  function rememberScore(score) {
    const n = score | 0;
    if (n > bestScore) {
      bestScore = n;
      writeStore("tankworld-best", String(bestScore));
    }
    paintBest();
  }
  paintBest();
  let screen = "title";

  function paintPurse() {
    if (purse && wallet) purse.textContent = "Purse  " + wallet.coins();
  }
  paintPurse();

  let soundOn = readStore("tankworld-sound") !== "0";
  const statButtons = [];
  for (let i = 0; i < STATS.length; i++) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "stat";
    b.dataset.i = String(i);
    const k = document.createElement("span");
    k.className = "key";
    k.textContent = String(i + 1);
    const nm = document.createElement("span");
    nm.className = "nm";
    nm.textContent = STATS[i].name;
    const pips = document.createElement("span");
    pips.className = "pips";
    for (let p = 0; p < STAT_CAP; p++) {
      const pip = document.createElement("i");
      pips.appendChild(pip);
    }
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = STATS[i].hint;
    b.append(k, nm, pips, hint);
    b.addEventListener("click", () => handlers.upgrade(i));
    row.appendChild(b);
    statButtons.push(b);
  }

  $("play-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = cleanName(nick.value);
    nick.value = name === "Wanderer" && !nick.value.trim() ? "" : nick.value;
    writeStore("tankworld-name", name);
    handlers.start(mode, name, link);
  });
  $("roll").disabled = false;
  $("pause").addEventListener("click", () => handlers.pause());
  $("resume").addEventListener("click", () => handlers.resume());
  $("quit").addEventListener("click", () => {
    if (liveWorld) {
      const me = localTank(liveWorld);
      if (me) rememberScore(me.score);
    }
    flushPay();
    handlers.menu();
  });
  $("again").addEventListener("click", () => {
    flushPay();
    handlers.respawn();
  });
  $("menu").addEventListener("click", () => {
    if (liveWorld) {
      const me = localTank(liveWorld);
      if (me) rememberScore(me.score);
    }
    flushPay();
    handlers.menu();
  });
  autoBtn.addEventListener("click", () => handlers.toggleAuto());
  soundBtn.addEventListener("click", () => {
    soundOn = !soundOn;
    writeStore("tankworld-sound", soundOn ? "1" : "0");
    handlers.sound(soundOn);
    paintSound();
  });

  function paintSound() {
    soundBtn.textContent = soundOn ? "Sound on" : "Sound off";
    soundBtn.setAttribute("aria-pressed", soundOn ? "true" : "false");
  }
  paintSound();

  let shownChoice = "";
  let boardSig = "";
  let bannerT = 0;
  let toastT = 0;
  let sawDead = false;
  let liveWorld = null;
  let payToken = 0;
  let payGranted = 0;
  let paySnap = null;

  const stall = mountStall(wallet, {
    onChange: paintPurse,
    phase: () => screen,
  });
  $("stall").addEventListener("click", () => stall.open());

  function lifeStats(world) {
    const me = localTank(world);
    if (world.deathReady) {
      return {
        score: world.deathScore | 0,
        level: world.deathLevel | 0 || 1,
        time: world.deathTime || 0,
        kills: world.deathKills | 0,
        classId: world.deathClass,
      };
    }
    return {
      score: me ? me.score | 0 : 0,
      level: me ? me.level | 0 || 1 : 1,
      time: me && Number.isFinite(me._lifeT) ? me._lifeT : 0,
      kills: me ? me.kills | 0 : 0,
      classId: me && me.classId ? me.classId : "scuff",
    };
  }

  function payParts() {
    const live = liveWorld ? lifeStats(liveWorld) : paySnap;
    const base = paySnap || live;
    const parts = coinParts({
      score: base.score,
      level: base.level,
      time: base.time,
      kills: Math.max(base.kills | 0, live ? live.kills : 0),
    });
    const bonus = wallet && wallet.coinBonus ? wallet.coinBonus() : 0;
    if (bonus > 0) {
      parts.purse = Math.floor(parts.total * bonus);
      parts.total += parts.purse;
    }
    return parts;
  }

  function flushPay() {
    if (!paySnap) return;
    const parts = payParts();
    const add = parts.total - payGranted;
    if (add > 0 && wallet) wallet.addCoins(add);
    payGranted = Math.max(payGranted, parts.total);
    paySnap = null;
    payToken++;
    if (overCoins) overCoins.textContent = String(parts.total);
    paintPurse();
    if (stall.isOpen()) stall.refresh();
  }

  function startPay(world) {
    payToken++;
    const token = payToken;
    paySnap = lifeStats(world);
    payGranted = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const first = coinParts(paySnap);
    if (overEarn) overEarn.textContent = coinLine(first);
    const finish = () => {
      if (token !== payToken) return;
      const parts = payParts();
      const add = parts.total - payGranted;
      if (add > 0 && wallet) wallet.addCoins(add);
      payGranted = parts.total;
      if (overCoins) overCoins.textContent = String(parts.total);
      if (overEarn) overEarn.textContent = coinLine(parts);
      paintPurse();
    };
    if (reduce || !overCoins) {
      finish();
      return;
    }
    overCoins.textContent = "0";
    const t0 = performance.now();
    let sounded = 0;
    const stepCoins = (now) => {
      if (token !== payToken) return;
      const parts = payParts();
      const dur = 880 + Math.min(520, parts.total * 10);
      const u = Math.min(1, (now - t0) / dur);
      const shown = Math.round(parts.total * (1 - (1 - u) * (1 - u)));
      overCoins.textContent = String(shown);
      if (parts.total > 0 && sounded < 4 && shown >= ((sounded + 1) / 4) * parts.total) {
        sounded += 1;
        playTick();
      }
      if (u < 1) requestAnimationFrame(stepCoins);
      else finish();
    };
    requestAnimationFrame(stepCoins);
  }
  let lastLevel = 1;
  let lastClass = "";
  let lastScore = "0";
  let lastFrac = -1;
  let lastHp = -1;
  let hpHitUntil = 0;
  const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");

  function paintHealth(player, hurt) {
    if (!hpRead || !player) return;
    const cur = Math.max(0, Math.round(player.hp));
    const max = Math.max(1, Math.round(player.maxHp));
    const text = cur + " / " + max;
    if (hpRead.textContent !== text) hpRead.textContent = text;
    const frac = Math.max(0, Math.min(1, player.maxHp > 0 ? player.hp / player.maxHp : 0));
    hpFill.style.width = Math.round(frac * 100) + "%";
    hpFill.classList.toggle("mid", frac <= 0.45 && frac > 0.22);
    hpFill.classList.toggle("low", frac <= 0.22);
    if (hurt) {
      hpTick.style.left = Math.round(frac * 100) + "%";
      hpBar.classList.add("hit");
      hpHitUntil = performance.now() + (reduceMq.matches ? 220 : 160);
    } else if (hpBar.classList.contains("hit") && performance.now() > hpHitUntil) {
      hpBar.classList.remove("hit");
    }
  }

  function setBanner(kicker, main) {
    bannerKicker.textContent = kicker;
    bannerMain.textContent = main;
    banner.hidden = false;
    bannerT = 1.7;
  }

  function showDeath(world) {
    const run = lifeStats(world);
    if (run.score > bestScore) rememberScore(run.score);
    else paintBest();
    overBy.textContent =
      world.killerKind === "tank"
        ? "Last thing in the way: " + world.killerName + "."
        : world.killerKind === "shape"
          ? "You leaned on a " + world.killerName.toLowerCase() + "."
          : "The paper took you back.";
    overScore.textContent = String(run.score);
    overLevel.textContent = String(run.level);
    overHull.textContent = CLASSES[run.classId] ? CLASSES[run.classId].name : "Scuff";
    overTime.textContent = clock(run.time);
    overBest.textContent = String(bestScore);
    over.hidden = false;
    startPay(world);
  }

  return {
    soundOn() {
      return soundOn;
    },
    name() {
      return cleanName(nick.value);
    },
    setPhase(phase) {
      screen = phase;
      if (phase !== "title" && stall.isOpen()) stall.close();
      document.body.classList.toggle("playing", phase === "play");
      document.body.classList.toggle("paused", phase === "pause");
      title.hidden = phase !== "title" || stall.isOpen();
      if (phase === "title") {
        paintBest();
        paintPurse();
      }
      hud.hidden = phase !== "play" && phase !== "pause";
      pause.hidden = phase !== "pause";
      lobby.hidden = phase !== "lobby";
      join.hidden = phase !== "connecting";
      if (phase !== "play") choice.hidden = true;
      if (phase === "title" || phase === "pause" || phase === "lobby" || phase === "connecting") over.hidden = true;
    },
    showJoin(titleText, copy, frac) {
      joinTitle.textContent = titleText;
      joinCopy.textContent = copy;
      const pct = Math.max(0, Math.min(1, frac || 0));
      joinFill.style.width = Math.round(pct * 100) + "%";
    },
    setLayout(flags) {
      document.body.classList.toggle("portrait", !!flags.portrait);
      document.body.classList.toggle("short", !!flags.short);
      if (!flags.portrait) board.classList.remove("open");
    },
    notice(text) {
      toast.textContent = text;
      toast.hidden = !text;
      toastT = text ? 3.2 : 0;
    },
    showLobby(info) {
      lobbyList.replaceChildren();
      const names = (info && info.names) || [];
      for (let i = 0; i < names.length; i++) {
        const li = document.createElement("li");
        li.textContent = names[i] + (i === 0 ? " · host" : "");
        lobbyList.appendChild(li);
      }
      const left = info && info.startsAt ? Math.max(0, Math.ceil((info.startsAt - Date.now()) / 1000)) : 0;
      lobbyTimer.textContent = info && info.phase === "lobby" ? "Starting in " + left + "s. The host's field stays as it is." : "Joining the field.";
    },
    setAuto(on) {
      autoBtn.classList.toggle("on", on);
      autoBtn.textContent = on ? "Auto on" : "Auto";
      autoBtn.setAttribute("aria-pressed", on ? "true" : "false");
    },
    setTouch(on) {
      document.body.classList.toggle("touch", on);
    },
    sync(world, dt) {
      liveWorld = world;
      const player = localTank(world);
      if (bannerT > 0) {
        bannerT -= dt;
        if (bannerT <= 0) banner.hidden = true;
      }
      if (toastT > 0) {
        toastT -= dt;
        if (toastT <= 0) toast.hidden = true;
      }

      for (let i = 0; i < world.evN; i++) {
        const e = world.events[i];
        if (e.type === EV_LEVEL && e.a === 0) setBanner("level", String(e.b));
        if (e.type === EV_CLASS && e.a === 0) {
          const id = player.classId;
          setBanner("new hull", CLASSES[id] ? CLASSES[id].name : "");
        }
        if (e.type === EV_DIE && e.b === 0 && e.a > 0) {
          const victim = world.tanks[e.a];
          if (victim) {
            toast.textContent = victim.name + " scattered";
            toast.hidden = false;
            toastT = 1.5;
          }
        }
      }

      document.body.classList.toggle("dead", !!world.playerDead);
      let hurt = false;
      if (player) {
        for (let i = 0; i < world.evN; i++) {
          const e = world.events[i];
          if (e.type === EV_HURT && e.a === player.index) hurt = true;
        }
        if (lastHp >= 0 && player.hp < lastHp - 0.4) hurt = true;
        if (!player.alive) lastHp = -1;
        else lastHp = player.hp;
        paintHealth(player, hurt && player.alive);
      }
      if (world.playerDead) {
        if (!sawDead) {
          sawDead = true;
          choice.hidden = true;
          banner.hidden = true;
          bannerT = 0;
          showDeath(world);
        }
        upgrades.hidden = true;
      } else {
        sawDead = false;
        over.hidden = true;
      }

      if (!player.alive) return;

      if (player.level !== lastLevel) {
        lastLevel = player.level;
        lvl.textContent = String(player.level);
      }
      if (player.classId !== lastClass) {
        lastClass = player.classId;
        clsName.textContent = CLASSES[player.classId].name;
      }
      const scoreText = String(player.score);
      if (scoreText !== lastScore) {
        lastScore = scoreText;
        score.textContent = scoreText;
      }
      const frac = player.level >= 45 ? 1 : player.xp / player.xpNext;
      const pct = Math.round(Math.max(0, Math.min(1, frac)) * 100);
      if (pct !== lastFrac) {
        lastFrac = pct;
        xpFill.style.width = pct + "%";
      }

      scrap.textContent = player.points + " scrap";
      scrap.classList.toggle("hot", player.points > 0);
      scrapHint.textContent =
        player.points > 0
          ? "Spend the scrap before you leak. Keys 1–8, or tap a ticket."
          : "Each level hands you one scrap. The tickets wait until then.";
      upgrades.classList.toggle("locked", player.points <= 0);
      const portrait = document.body.classList.contains("portrait");
      const short = document.body.classList.contains("short") && !portrait;
      upgrades.hidden = (portrait || short) && player.points <= 0;
      for (let i = 0; i < statButtons.length; i++) {
        const b = statButtons[i];
        const have = player.stat[i];
        if (b.dataset.v !== String(have)) {
          b.dataset.v = String(have);
          const pips = b.querySelectorAll("i");
          for (let p = 0; p < pips.length; p++) pips[p].classList.toggle("on", p < have);
        }
        b.disabled = player.points <= 0 || have >= STAT_CAP;
      }

      const opts = player.choosing ? CLASSES[player.classId].next : null;
      const sig = opts ? opts.join(",") : "";
      if (sig !== shownChoice) {
        shownChoice = sig;
        cards.replaceChildren();
        if (!opts) {
          choice.hidden = true;
        } else {
          choice.hidden = false;
          const keys = ["Z", "X", "C"];
          for (let i = 0; i < opts.length; i++) {
            const id = opts[i];
            const cls = CLASSES[id];
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "card";
            const fig = document.createElement("canvas");
            fig.className = "fig";
            fig.width = 180;
            fig.height = 110;
            const key = document.createElement("span");
            key.className = "card-key";
            key.textContent = keys[i] || "";
            const h = document.createElement("span");
            h.className = "card-name";
            h.textContent = cls.name;
            const p = document.createElement("span");
            p.className = "card-flavor";
            p.textContent = cls.flavor;
            btn.append(key, fig, h, p);
            btn.addEventListener("click", () => handlers.choose(i));
            cards.appendChild(btn);
            paintCard(fig, id);
          }
        }
      }

      const shortBoard = document.body.classList.contains("short") && !document.body.classList.contains("portrait");
      const cap = shortBoard ? 3 : window.innerHeight < 560 ? 5 : 8;
      const parts = [];
      const tanks = world.tanks;
      for (let i = 0; i < world.tankN; i++) {
        const t = tanks[i];
        if (!t.alive && !(t.isPlayer && world.playerDead)) continue;
        parts.push(t);
      }
      parts.sort((a, b) => b.score - a.score || b.level - a.level);
      let line = world.mode === "teams" ? world.teamScore[0] + "/" + world.teamScore[1] + "|" : "";
      const top = Math.min(cap, parts.length);
      const pinned = [];
      for (let i = 0; i < parts.length; i++) {
        if (i < top) continue;
        if (shortBoard) {
          if (parts[i].isPlayer) pinned.push(parts[i]);
        } else if (!parts[i].isBot) {
          pinned.push(parts[i]);
        }
      }
      for (let i = 0; i < top; i++) {
        const t = parts[i];
        line += (t.isPlayer ? "*" : "") + t.name + ":" + t.score + ":" + t.level + ":" + t.paint + "|";
      }
      for (let i = 0; i < pinned.length; i++) line += "pin:" + pinned[i].name + "|";
      if (line !== boardSig) {
        boardSig = line;
        board.replaceChildren();
        const head = document.createElement("li");
        head.className = "head";
        if (world.mode === "teams") {
          const red = document.createElement("span");
          red.className = "team-red";
          red.textContent = "Red " + world.teamScore[0];
          const blue = document.createElement("span");
          blue.className = "team-blue";
          blue.textContent = "Blue " + world.teamScore[1];
          head.append(red, document.createTextNode("  "), blue);
        } else {
          head.textContent = "On the paper";
        }
        board.appendChild(head);
        const shown = new Set();
        for (let i = 0; i < top; i++) {
          board.appendChild(rowFor(parts[i], i + 1));
          shown.add(parts[i]);
        }
        for (let i = 0; i < pinned.length; i++) {
          if (shown.has(pinned[i])) continue;
          board.appendChild(rowFor(pinned[i], parts.indexOf(pinned[i]) + 1));
        }
      }
    },
  };
}

function rowFor(tank, place) {
  const li = document.createElement("li");
  if (tank.isPlayer) li.classList.add("you");
  const sw = document.createElement("i");
  sw.className = "swatch p" + tank.paint;
  const name = document.createElement("span");
  name.className = "who";
  name.textContent = place + "  " + tank.name;
  const meta = document.createElement("span");
  meta.className = "meta";
  meta.textContent = tank.level + " · " + tank.score;
  li.append(sw, name, meta);
  return li;
}
