/** The title-screen stall. Text goes through textContent. */

import { GROUPS, itemById, itemsIn } from "./catalog.js";
import { PERKS, RUNS, TURRETS, formatPerk, perkDef, runDef, turretDef } from "./perks.js";
import { paintPerkIcon, paintStage, paintThumb } from "./preview.js";

export function mountStall(wallet, hooks) {
  const root = document.getElementById("shop");
  const list = document.getElementById("shop-list");
  const stage = document.getElementById("shop-preview");
  const blurb = document.getElementById("shop-blurb");
  const purse = document.getElementById("shop-purse");
  const act = document.getElementById("shop-act");
  const closeBtn = document.getElementById("shop-close");
  const title = document.getElementById("title");
  let selected = "soot";
  let shelf = "ink";
  let benchId = "perk:hp";
  let confirmKey = "";
  let confirmAt = 0;
  let confirmTimer = 0;
  let lastAct = 0;
  let lastKey = "";
  let open = false;
  let raf = 0;
  const cards = [];
  const benchCards = [];
  const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = reduceMq.matches;
  reduceMq.addEventListener?.("change", () => {
    reduce = reduceMq.matches;
    if (open) startShow();
  });

  function startShow() {
    cancelAnimationFrame(raf);
    const draw = (now) => {
      if (!open) return;
      paintStage(stage, itemById(selected), wallet.look(), (now || 0) / 1000, reduce);
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    if (reduce) draw(0);
    else raf = requestAnimationFrame(draw);
  }

  function askOrBuy(price, key, go) {
    const now = performance.now();
    if (price > 500) {
      if (confirmKey !== key || now - confirmAt < 450) {
        if (confirmKey !== key) {
          confirmKey = key;
          confirmAt = now;
          clearTimeout(confirmTimer);
          confirmTimer = setTimeout(() => {
            if (confirmKey === key) {
              confirmKey = "";
              paint();
            }
          }, 2400);
          paint();
        }
        return;
      }
    } else if (now - lastAct < 450 && lastKey === key) {
      return;
    }
    confirmKey = "";
    clearTimeout(confirmTimer);
    lastAct = now;
    lastKey = key;
    go();
    paint();
    if (hooks.onChange) hooks.onChange();
  }

  function inkAction(item) {
    const now = performance.now();
    const key = "ink:" + item.id;
    if (now - lastAct < 450 && lastKey === key) return;
    const worn = wallet.equipped(item.slot) === item.id;
    const have = wallet.owns(item.id);
    if (worn || have) {
      lastAct = now;
      lastKey = key;
      if (worn) wallet.clear(item.slot);
      else wallet.equip(item.id);
      paint();
      if (hooks.onChange) hooks.onChange();
      return;
    }
    askOrBuy(item.price, "ink:" + item.id, () => {
      wallet.buy(item.id);
    });
  }

  function benchAction() {
    const now = performance.now();
    if (now - lastAct < 450 && lastKey === benchId && confirmKey !== benchId) return;
    const kind = benchId.split(":")[0];
    const id = benchId.split(":")[1];
    if (kind === "perk") {
      const def = perkDef(id);
      const line = formatPerk(def, wallet.perkTier(id));
      if (line.maxed) return;
      askOrBuy(line.price, "perk:" + id, () => wallet.buyPerk(id));
    } else if (kind === "run") {
      const def = runDef(id);
      if (wallet.armed(id)) return;
      askOrBuy(def.price, "run:" + id, () => wallet.armRun(id));
    } else {
      const def = turretDef(id);
      if (wallet.turret() === id) {
        lastAct = now;
        lastKey = benchId;
        wallet.clearTurret();
        paint();
        if (hooks.onChange) hooks.onChange();
        return;
      }
      if (wallet.ownsTurret(id)) {
        lastAct = now;
        lastKey = benchId;
        wallet.equipTurret(id);
        paint();
        if (hooks.onChange) hooks.onChange();
        return;
      }
      askOrBuy(def.price, "gun:" + id, () => wallet.buyTurret(id));
    }
  }

  function select(id) {
    selected = id;
    paint();
  }

  function paintInk() {
    const item = itemById(selected);
    if (item) {
      blurb.textContent = item.name + ". " + item.blurb;
      if (reduce) paintStage(stage, item, wallet.look(), 0, true);
    }
    act.hidden = true;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const id = card.dataset.id;
      const it = itemById(id);
      const have = wallet.owns(id);
      const worn = wallet.equipped(it.slot) === id;
      card.classList.toggle("on", id === selected);
      const buy = card.querySelector(".ware-buy");
      const pending = confirmKey === "ink:" + id;
      if (worn) buy.textContent = "Equipped";
      else if (have) buy.textContent = "Equip";
      else if (pending) buy.textContent = "Confirm  " + it.price;
      else if (wallet.coins() < it.price) buy.textContent = "Need  " + it.price;
      else buy.textContent = "Buy  " + it.price;
      buy.disabled = !worn && !have && !pending && wallet.coins() < it.price;
    }
  }

  function paintBenchCard(btn) {
    const kind = btn.dataset.kind;
    const id = btn.dataset.pid;
    const nums = btn.querySelector(".nums");
    const tag = btn.querySelector(".ware-buy");
    const pending = confirmKey === btn.dataset.bid;
    if (kind === "perk") {
      const def = perkDef(id);
      const tier = wallet.perkTier(id);
      const line = formatPerk(def, tier);
      nums.textContent = def.stat + "  " + line.now + (line.maxed ? "" : "  →  " + line.next);
      const pips = btn.querySelectorAll(".tier i");
      for (let p = 0; p < pips.length; p++) pips[p].classList.toggle("on", p < tier);
      if (line.maxed) tag.textContent = "Tier III";
      else if (pending) tag.textContent = "Confirm  " + line.price;
      else if (wallet.coins() < line.price) tag.textContent = "Need  " + line.price;
      else tag.textContent = "Buy  " + line.price;
      tag.disabled = line.maxed || (!pending && wallet.coins() < line.price);
    } else if (kind === "run") {
      const def = runDef(id);
      nums.textContent = def.blurb;
      const armed = wallet.armed(id);
      if (armed) tag.textContent = "Armed";
      else if (pending) tag.textContent = "Confirm  " + def.price;
      else if (wallet.coins() < def.price) tag.textContent = "Need  " + def.price;
      else tag.textContent = "Buy  " + def.price;
      tag.disabled = armed || (!pending && wallet.coins() < def.price);
    } else {
      const def = turretDef(id);
      nums.textContent = def.blurb;
      const worn = wallet.turret() === id;
      const have = wallet.ownsTurret(id);
      if (worn) tag.textContent = "Equipped";
      else if (have) tag.textContent = "Equip";
      else if (pending) tag.textContent = "Confirm  " + def.price;
      else if (wallet.coins() < def.price) tag.textContent = "Need  " + def.price;
      else tag.textContent = "Buy  " + def.price;
      tag.disabled = !worn && !have && !pending && wallet.coins() < def.price;
    }
    btn.classList.toggle("on", btn.dataset.bid === benchId);
    btn.setAttribute("aria-pressed", btn.dataset.bid === benchId ? "true" : "false");
  }

  function paintBench() {
    const kind = benchId.split(":")[0];
    const id = benchId.split(":")[1];
    if (kind === "perk") {
      const def = perkDef(id);
      const line = formatPerk(def, wallet.perkTier(id));
      blurb.textContent = def.name + ". " + def.stat + " " + line.now + (line.maxed ? "." : ", next " + line.next + ".");
    } else if (kind === "run") {
      const def = runDef(id);
      blurb.textContent = def.name + ". " + def.blurb;
    } else {
      const def = turretDef(id);
      blurb.textContent = def.name + ". " + def.blurb;
    }
    act.hidden = true;
    for (let i = 0; i < benchCards.length; i++) {
      const card = benchCards[i];
      paintBenchCard(card);
      const fig = card.querySelector("canvas");
      if (!fig || fig.clientWidth < 8) continue;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pw = Math.round(fig.clientWidth * dpr);
      const ph = Math.round(fig.clientHeight * dpr);
      if (fig.width !== pw || fig.height !== ph) paintPerkIcon(fig, card.dataset.pid);
    }
  }

  function paint() {
    purse.textContent = "Purse  " + wallet.coins();
    const inkOn = shelf === "ink";
    list.hidden = !inkOn;
    const bench = document.getElementById("shop-bench");
    if (bench) bench.hidden = inkOn;
    const tabInk = document.getElementById("shop-tab-ink");
    const tabBench = document.getElementById("shop-tab-bench");
    if (tabInk) {
      tabInk.classList.toggle("on", inkOn);
      tabInk.setAttribute("aria-pressed", inkOn ? "true" : "false");
    }
    if (tabBench) {
      tabBench.classList.toggle("on", !inkOn);
      tabBench.setAttribute("aria-pressed", inkOn ? "false" : "true");
    }
    if (inkOn) paintInk();
    else paintBench();
  }

  function performBench() {
    const kind = benchId.split(":")[0];
    const id = benchId.split(":")[1];
    if (kind === "perk") {
      if (wallet.buyPerk(id) === "short") return;
    } else if (kind === "run") {
      if (wallet.armRun(id) === "short") return;
    } else if (wallet.turret() === id) wallet.clearTurret();
    else if (wallet.buyTurret(id) === "short") return;
    paint();
    if (hooks.onChange) hooks.onChange();
  }

  function perform() {
    if (shelf === "bench") {
      performBench();
      return;
    }
    const item = itemById(selected);
    if (!item) return;
    if (wallet.equipped(item.slot) === item.id) wallet.clear(item.slot);
    else if (wallet.owns(item.id)) wallet.equip(item.id);
    else if (wallet.buy(item.id) !== "bought") return;
    paint();
    if (hooks.onChange) hooks.onChange();
  }

  function buildBench() {
    const bench = document.getElementById("shop-bench");
    if (!bench) return;
    bench.replaceChildren();
    benchCards.length = 0;
    const groups = [
      ["Permanent", PERKS, "perk"],
      ["Next run", RUNS, "run"],
      ["Turrets", TURRETS, "gun"],
    ];
    for (let g = 0; g < groups.length; g++) {
      const block = document.createElement("section");
      const h = document.createElement("h3");
      h.textContent = groups[g][0];
      const row = document.createElement("div");
      row.className = "bench-row";
      const items = groups[g][1];
      for (let i = 0; i < items.length; i++) {
        const def = items[i];
        const card = document.createElement("div");
        card.className = "perk";
        card.dataset.kind = groups[g][2];
        card.dataset.pid = def.id;
        card.dataset.bid = groups[g][2] + ":" + def.id;
        const fig = document.createElement("canvas");
        fig.className = "perk-fig";
        fig.setAttribute("aria-hidden", "true");
        const body = document.createElement("div");
        body.className = "perk-copy";
        const name = document.createElement("span");
        name.className = "perk-name";
        name.textContent = def.name;
        const nums = document.createElement("span");
        nums.className = "nums";
        const pips = document.createElement("span");
        pips.className = "tier";
        if (groups[g][2] === "perk") {
          for (let p = 0; p < 3; p++) {
            const pip = document.createElement("i");
            pip.textContent = ["I", "II", "III"][p];
            pips.appendChild(pip);
          }
        }
        const buy = document.createElement("button");
        buy.type = "button";
        buy.className = "ware-buy";
        body.append(name, nums, pips);
        card.append(fig, body, buy);
        card.addEventListener("click", (e) => {
          if (e.target.closest(".ware-buy")) return;
          benchId = card.dataset.bid;
          paint();
        });
        buy.addEventListener("click", () => {
          benchId = card.dataset.bid;
          benchAction();
        });
        row.appendChild(card);
        benchCards.push(card);
        paintPerkIcon(fig, def.id);
      }
      block.append(h, row);
      bench.appendChild(block);
    }
  }

  function build() {
    list.replaceChildren();
    cards.length = 0;
    for (let g = 0; g < GROUPS.length; g++) {
      const group = GROUPS[g];
      const block = document.createElement("section");
      const h = document.createElement("h3");
      h.textContent = group.title;
      const row = document.createElement("div");
      row.className = "stall-row";
      const items = itemsIn(group.slot);
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const card = document.createElement("div");
        card.className = "ware";
        card.dataset.id = item.id;
        const fig = document.createElement("canvas");
        fig.className = "ware-fig";
        fig.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "ware-name";
        name.textContent = item.name;
        const buy = document.createElement("button");
        buy.type = "button";
        buy.className = "ware-buy";
        card.append(fig, name, buy);
        card.addEventListener("click", (e) => {
          if (e.target.closest(".ware-buy")) return;
          select(item.id);
        });
        buy.addEventListener("click", () => {
          select(item.id);
          inkAction(item);
        });
        row.appendChild(card);
        cards.push(card);
      }
      block.append(h, row);
      list.appendChild(block);
      const figs = row.querySelectorAll("canvas");
      for (let i = 0; i < items.length; i++) paintThumb(figs[i], items[i]);
    }
  }

  function move(key) {
    const pool = shelf === "bench" ? benchCards : cards;
    const current = shelf === "bench" ? benchId : selected;
    const i = pool.findIndex((c) => (shelf === "bench" ? c.dataset.bid : c.dataset.id) === current);
    const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
    const n = pool.length;
    if (!n) return;
    const next = pool[(i + step + n) % n];
    const buy = next.querySelector(".ware-buy");
    if (shelf === "bench") benchId = next.dataset.bid;
    else selected = next.dataset.id;
    paint();
    if (buy) buy.focus();
    else next.focus();
  }

  root.addEventListener("keydown", (e) => {
    if (!open) return;
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      api.close();
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key);
    }
  });
  act.addEventListener("click", perform);
  const tabInk = document.getElementById("shop-tab-ink");
  const tabBench = document.getElementById("shop-tab-bench");
  if (tabInk) {
    tabInk.addEventListener("click", () => {
      shelf = "ink";
      const sheet = root.querySelector(".sheet");
      if (sheet) sheet.scrollTop = 0;
      paint();
    });
  }
  if (tabBench) {
    tabBench.addEventListener("click", () => {
      shelf = "bench";
      const sheet = root.querySelector(".sheet");
      if (sheet) sheet.scrollTop = 0;
      paint();
    });
  }
  closeBtn.addEventListener("click", () => api.close());
  root.addEventListener("click", (e) => {
    if (e.target === root) api.close();
  });

  const api = {
    isOpen() {
      return open;
    },
    refresh() {
      if (!cards.length) build();
      else {
        for (let i = 0; i < cards.length; i++) paintThumb(cards[i].querySelector("canvas"), itemById(cards[i].dataset.id));
      }
      if (!benchCards.length) buildBench();
      paint();
    },
    open() {
      open = true;
      root.hidden = false;
      title.hidden = true;
      document.body.classList.add("stall");
      api.refresh();
      startShow();
      const current = cards.find((c) => c.dataset.id === selected) || act;
      current.focus();
    },
    close() {
      if (!open) return;
      open = false;
      cancelAnimationFrame(raf);
      root.hidden = true;
      document.body.classList.remove("stall");
      if (hooks.phase && hooks.phase() === "title") title.hidden = false;
      const back = document.getElementById("stall");
      if (back) back.focus();
    },
  };
  return api;
}
