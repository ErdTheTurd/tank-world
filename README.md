# Tank World

A hand-inked, top-down tank arena for the browser. You roll a dented hull across a paper field, crack stones for scrap, and spend it before the other machines do. The title screen offers Solo or Online, and for each, Individual (free-for-all) or Team (red and blue, each with a home half). Online uses Supabase Realtime broadcast and presence only: the oldest player in the room runs the match, everyone else sends inputs, and bots fill the empty slots. If the connection fails, the game rolls out alone and says so.

There is no build step. `index.html` at the repository root loads everything with relative paths, so it works on GitHub Pages under `/tank-world/` and on a pinned preview such as `https://rawcdn.githack.com/ErdTheTurd/tank-world/<sha>/index.html`.

## Play locally

ES modules need HTTP, not a `file://` URL.

```bash
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`.

## Controls

| | |
|---|---|
| Roll | WASD or arrows. On a phone, the left stick. |
| Aim | Mouse, or the right stick (it fires while you hold it). |
| Fire | Hold the mouse button. `F` or **Auto** keeps firing. Space also fires. |
| Scrap | Keys `1`–`8`, or the tickets, once you have a point. |
| New hull | `Z` `X` `C` when a choice is offered, at levels 10, 20, and 30. |
| Pause | `Esc` or **Hold**. |

A nickname stays in `localStorage` on this browser. Online play sends that nickname (letters, numbers, and spaces only) plus a random per-tab id. Nothing is written to a database.

## The stall

Coins are paid when a life ends, from the scratch, the kills, the level, and the time on the paper. Solo and online use the same count. **The stall** on the title screen sells ink only: a hull color or paper finish, a mark on the barrel or the treads, a shell trail, the way a hull scatters, and a flourish on the name. None of it changes the machine.

The purse is `tankworld-wallet-v1` in `localStorage` on this browser: coins, owned ids, what is equipped, and bench perks. There is no account and no payment. Other players see the equipped ink as one integer on room presence, and the bench as a second small integer the host applies. The 15Hz snapshots stay the same size. A full resync still carries each tank's kill count so the payout can match.

A decent life, about level 10, pays enough for the cheapest ink. The top bench tiers take many lives. Adding `?coins=5000` to the page URL grants that many coins once on this page load, then the parameter is removed from the address so a refresh or a return to the title does not grant them again. `?hurt=1` drops the player to about a quarter of their health on each spawn, once per page load, and is removed the same way. `?hitdemo=1` nicks the player for 8 health every second and a half, from a random side, and never takes them below 10. It is removed the same way.

## Hulls

Everyone starts as a **Scuff**. At level 10 the tree splits into **Brace** (two barrels), **Longline** (a patient cannon), or **Hulker** (plate and a short temper). Later hulls are Triad, Scatterkettle, Needler, Kite, Ramhorn, Pitfall, and then Cadence, Hailspit, Lancer, Rookery, Ironhide, and Quagmire.

Stones on the field are Pebbles, Cinders, Boulders, and the rare Standing stone. Other tanks are worth more.

## Deploy

GitHub Pages has to use **GitHub Actions** as the source (Settings → Pages → Build and deployment → Source: GitHub Actions). The workflow in `.github/workflows/pages.yml` publishes this folder on pushes to `main`. If that setting is still on “Deploy from a branch”, Pages will serve the raw repository and the game will come up blank.

## Fonts

Fraunces (The Fraunces Project Authors, 2018) and Atkinson Hyperlegible (Braille Institute of America, 2020) are included under the SIL Open Font License. The license texts are in `assets/fonts/`.
