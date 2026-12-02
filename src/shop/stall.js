/** The title-screen stall. Text goes through textContent. */

import { GROUPS, itemById, itemsIn } from "./catalog.js";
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
  let open = false;
  let raf = 0;
  const cards = [];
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

  function paint() {
    const item = itemById(selected);
    purse.textContent = "Purse  " + wallet.coins();
    if (item) {
      blurb.textContent = item.name + ". " + item.blurb;
      if (reduce) paintStage(stage, item, wallet.look(), 0, true);
    }
    const owned = item && wallet.owns(item.id);
    const on = item && wallet.equipped(item.slot) === item.id;
    if (!item) {
      act.hidden = true;
    } else if (on) {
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
      const tag = card.querySelector(".tag");
      tag.textContent = worn ? "Equipped" : have ? "Owned" : String(it.price);
    }
  }

  function perform() {
    const item = itemById(selected);
    if (!item) return;
    if (wallet.equipped(item.slot) === item.id) wallet.clear(item.slot);
    else if (wallet.owns(item.id)) wallet.equip(item.id);
    else if (wallet.buy(item.id) !== "bought") return;
    paint();
    if (hooks.onChange) hooks.onChange();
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
    const i = cards.findIndex((c) => c.dataset.id === selected);
    const step = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
    const n = cards.length;
    const next = cards[(i + step + n) % n];
    select(next.dataset.id);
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
