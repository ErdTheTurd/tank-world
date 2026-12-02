/** The title-screen stall. Text goes through textContent. */

import { GROUPS, itemById, itemsIn } from "./catalog.js";
import { PERKS, RUNS, TURRETS, formatPerk, perkDef, runDef, turretDef } from "./perks.js";
import { paintStage, paintThumb } from "./preview.js";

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
    const owned = item && wallet.owns(item.id);
    const on = item && wallet.equipped(item.slot) === item.id;
    if (!item) act.hidden = true;
    else if (on) {
      act.hidden = false;
      act.disabled = false;
      act.textContent = "Put away";
    } else if (owned) {
      act.hidden = false;
      act.disabled = false;
      act.textContent = "Equip";
    } else if (wallet.coins() >= item.price) {
      act.hidden = false;
      act.disabled = false;
      act.textContent = "Buy  " + item.price;
    } else {
      act.hidden = false;
      act.disabled = true;
      act.textContent = "Need " + item.price;
    }
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const id = card.dataset.id;
      const it = itemById(id);
      const have = wallet.owns(id);
      const worn = wallet.equipped(it.slot) === id;
      card.classList.toggle("on", id === selected);
      card.classList.toggle("worn", worn);
      card.setAttribute("aria-pressed", id === selected ? "true" : "false");
      card.querySelector(".tag").textContent = worn ? "Equipped" : have ? "Owned" : String(it.price);
    }
  }

  function paintBenchCard(btn) {
    const kind = btn.dataset.kind;
    const id = btn.dataset.pid;
    const nums = btn.querySelector(".nums");
    const tag = btn.querySelector(".tag");
    if (kind === "perk") {
      const def = perkDef(id);
      const tier = wallet.perkTier(id);
      const line = formatPerk(def, tier);
      nums.textContent = def.stat + "  " + line.now + (line.maxed ? "" : "  →  " + line.next);
      tag.textContent = line.maxed ? "Tier III" : "Buy  " + line.price;
    } else if (kind === "run") {
      const def = runDef(id);
      nums.textContent = def.blurb;
      tag.textContent = wallet.armed(id) ? "Armed" : "Buy  " + def.price;
    } else {
      const def = turretDef(id);
      nums.textContent = def.blurb;
      tag.textContent = wallet.turret() === id ? "Equipped" : wallet.ownsTurret(id) ? "Owned" : "Buy  " + def.price;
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
      act.hidden = false;
      act.disabled = line.maxed || wallet.coins() < line.price;
      act.textContent = line.maxed ? "Tier III" : wallet.coins() < line.price ? "Need " + line.price : "Buy  " + line.price;
    } else if (kind === "run") {
      const def = runDef(id);
      blurb.textContent = def.name + ". " + def.blurb;
      const armed = wallet.armed(id);
      act.hidden = false;
      act.disabled = armed || wallet.coins() < def.price;
      act.textContent = armed ? "Armed" : wallet.coins() < def.price ? "Need " + def.price : "Buy  " + def.price;
    } else {
      const def = turretDef(id);
      blurb.textContent = def.name + ". " + def.blurb;
      const worn = wallet.turret() === id;
      const have = wallet.ownsTurret(id);
      act.hidden = false;
      act.disabled = !worn && !have && wallet.coins() < def.price;
      act.textContent = worn ? "Put away" : have ? "Equip" : wallet.coins() < def.price ? "Need " + def.price : "Buy  " + def.price;
    }
    for (let i = 0; i < benchCards.length; i++) paintBenchCard(benchCards[i]);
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
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "perk";
        btn.dataset.kind = groups[g][2];
        btn.dataset.pid = def.id;
        btn.dataset.bid = groups[g][2] + ":" + def.id;
        const name = document.createElement("span");
        name.className = "perk-name";
        name.textContent = def.name;
        const nums = document.createElement("span");
        nums.className = "nums";
        const tag = document.createElement("span");
        tag.className = "tag";
        btn.append(name, nums, tag);
        btn.addEventListener("click", () => {
          if (benchId === btn.dataset.bid) performBench();
          else {
            benchId = btn.dataset.bid;
            paint();
          }
        });
        row.appendChild(btn);
        benchCards.push(btn);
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
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ware";
        btn.dataset.id = item.id;
        const fig = document.createElement("canvas");
        fig.className = "ware-fig";
        fig.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "ware-name";
        name.textContent = item.name;
        const tag = document.createElement("span");
        tag.className = "tag";
        btn.append(fig, name, tag);
        btn.addEventListener("click", () => {
          if (selected === item.id) perform();
          else select(item.id);
        });
        row.appendChild(btn);
        cards.push(btn);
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
    if (shelf === "bench") benchId = next.dataset.bid;
    else selected = next.dataset.id;
    paint();
    next.focus();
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
  if (tabInk) tabInk.addEventListener("click", () => { shelf = "ink"; paint(); });
  if (tabBench) tabBench.addEventListener("click", () => { shelf = "bench"; paint(); });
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
