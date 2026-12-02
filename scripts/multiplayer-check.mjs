/**
 * Short live check: three browsers, one Tank World room, then they leave.
 * Needs playwright-core installed (npm i playwright-core) and a local static server.
 */
import { createRequire } from "node:module";

function loadChromium() {
  const candidates = [import.meta.url, "/tmp/node_modules/playwright-core/package.json"];
  for (const from of candidates) {
    try {
      return createRequire(from)("playwright-core").chromium;
    } catch {
      /* try the next place playwright-core might be installed */
    }
  }
  throw new Error("playwright-core is not installed");
}

const chromium = loadChromium();
import fs from "node:fs";

const BASE = process.env.TANK_URL || "http://127.0.0.1:8765/index.html";
const OUT = "/opt/cursor/artifacts";
const room = "tw" + Math.floor(Math.random() * 1e9).toString(36);
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms) {
  const t = Date.now();
  while (Date.now() - t < ms) {
    try {
      if (await fn()) return true;
    } catch {
      /* page still loading */
    }
    await sleep(150);
  }
  return false;
}

async function open(browser, nick) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const url = `${BASE}?online=1&mode=team&room=${room}&nick=${encodeURIComponent(nick)}`;
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__tank, null, { timeout: 15000 });
  return { nick, ctx, page, errors };
}

async function phase(c) {
  return c.page.evaluate(() => window.__tank.getPhase());
}
async function info(c) {
  return c.page.evaluate(() => window.__tank.info());
}
async function players(c) {
  return c.page.evaluate(() => window.__tank.players());
}
async function me(c) {
  return c.page.evaluate(() => window.__tank.me());
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/usr/local/bin/google-chrome",
    args: ["--no-sandbox", "--disable-gpu"],
  });
  const clients = [];
  try {
    for (const nick of ["Alpha", "Bravo", "Charlie"]) {
      clients.push(await open(browser, nick));
      await sleep(400);
    }
    const lobbied = await waitFor(async () => {
      const phases = await Promise.all(clients.map(phase));
      const infos = await Promise.all(clients.map(info));
      return phases.every((p) => p === "lobby" || p === "play") && infos.every((i) => i && i.players === 3);
    }, 15000);
    const infos = await Promise.all(clients.map(info));
    check("three clients share one room", lobbied, infos.map((i) => `${i?.room}:${i?.players}:${i?.phase}`).join(" "));

    await clients[0].page.evaluate(() => window.__tank.startNow());
    const playing = await waitFor(async () => (await Promise.all(clients.map(phase))).every((p) => p === "play"), 12000);
    check("Start now begins the match", playing);

    const seen = await waitFor(async () => {
      const lists = await Promise.all(clients.map(players));
      return lists.every((list) => ["Alpha", "Bravo", "Charlie"].every((n) => list.some((p) => p.name === n && p.alive)));
    }, 8000);
    const lists = await Promise.all(clients.map(players));
    check(
      "each client sees the other two tanks",
      seen,
      lists.map((l) => l.map((p) => p.name).join(",")).join(" | "),
    );

    const teams = lists[0].map((p) => p.team);
    const red = teams.filter((t) => t === 0).length;
    const blue = teams.filter((t) => t === 1).length;
    check("team mode splits red and blue", red > 0 && blue > 0 && red + blue === 3, `red=${red} blue=${blue}`);

    const before = await Promise.all(clients.map(me));
    await Promise.all([
      clients[0].page.keyboard.down("KeyD"),
      clients[1].page.keyboard.down("KeyA"),
      clients[2].page.keyboard.down("KeyW"),
      clients[0].page.keyboard.down("Space"),
    ]);
    await sleep(1600);
    await Promise.all([
      clients[0].page.keyboard.up("KeyD"),
      clients[1].page.keyboard.up("KeyA"),
      clients[2].page.keyboard.up("KeyW"),
      clients[0].page.keyboard.up("Space"),
    ]);
    await sleep(500);
    const after = await Promise.all(clients.map(me));
    const moved = after.map((p, i) => (p && before[i] ? Math.hypot(p.x - before[i].x, p.y - before[i].y) : 0));
    check("tanks move", moved.every((d) => d > 40), moved.map((d) => Math.round(d)).join(","));

    const shells = await Promise.all(clients.map((c) => c.page.evaluate(() => window.__tank.shells())));
    check("shots are on the field", shells.some((n) => n > 0), `shells=${shells.join(",")}`);

    const peerMoved = await Promise.all(clients.map(players));
    const alphaSeen = peerMoved[1].find((p) => p.name === "Alpha");
    const alphaDelta = alphaSeen && before[0] ? Math.hypot(alphaSeen.x - before[0].x, alphaSeen.y - before[0].y) : 0;
    check("another client sees Alpha move", alphaDelta > 30, `delta=${Math.round(alphaDelta)}`);

    const shotA = await clients[0].page.screenshot({ type: "png" });
    const shotB = await clients[1].page.screenshot({ type: "png" });
    fs.writeFileSync(`${OUT}/online_alpha.png`, shotA);
    fs.writeFileSync(`${OUT}/online_bravo.png`, shotB);
    const page = await browser.newPage({ viewport: { width: 2260, height: 760 } });
    await page.setContent(
      `<!doctype html><body style="margin:0;background:#111;display:flex;gap:8px;padding:8px;color:#fff;font:600 16px sans-serif">
        <figure style="margin:0"><figcaption>Alpha</figcaption><img width="1100" src="data:image/png;base64,${shotA.toString("base64")}"></figure>
        <figure style="margin:0"><figcaption>Bravo</figcaption><img width="1100" src="data:image/png;base64,${shotB.toString("base64")}"></figure>
      </body>`,
    );
    await page.screenshot({ path: `${OUT}/online_two_clients.png` });
    await page.close();

    for (const c of clients) {
      check(`${c.nick} has no page errors`, c.errors.length === 0, c.errors.slice(0, 2).join(" | "));
    }

    const roles = await Promise.all(clients.map(info));
    const hostIdx = roles.findIndex((r) => r && r.hosting);
    const host = clients[hostIdx];
    const other = clients.find((_, i) => i !== hostIdx);
    const watcher = clients.find((_, i) => i !== hostIdx && clients[i] !== other);
    const watcherBefore = await me(watcher);
    await host.ctx.close();
    const migrated = await waitFor(async () => {
      const infos = await Promise.all(clients.filter((c) => c !== host).map(info));
      return infos.every((i) => i && i.players === 2) && infos.filter((i) => i.hosting).length === 1;
    }, 12000);
    const afterInfos = await Promise.all(clients.filter((c) => c !== host).map(info));
    check(
      "host leaving migrates the room",
      migrated,
      `closed=${host.nick}, hosts=${afterInfos.map((i) => `${i?.hosting}:${i?.players}`).join(" ")}`,
    );
    await sleep(700);
    const watcherAfter = await me(watcher);
    const drift =
      watcherBefore && watcherAfter ? Math.hypot(watcherAfter.x - watcherBefore.x, watcherAfter.y - watcherBefore.y) : 9999;
    check("migration does not reset the field", drift < 900 && watcherAfter && watcherAfter.alive, `drift=${Math.round(drift)}`);
  } finally {
    await browser.close().catch(() => {});
  }
  const failed = results.filter((r) => !r.ok);
  fs.writeFileSync(`${OUT}/multiplayer-check.json`, JSON.stringify(results, null, 2));
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

async function infoSafe(c) {
  try {
    return await info(c);
  } catch {
    return null;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
