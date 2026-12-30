# Voidstock

Public web app at junegob.eu/voidstock, for anyone who plays Warframe. English, formal style.

## Never

- Never interact with the game: no memory reading, injection, overlays, traffic interception, input
  automation, or Warframe login or session use. June was banned once over a third-party tool.
- Never ask for, receive or store a warframe.market password or token.
- Never let the app change a price, a sale or a part by itself. It suggests, people confirm.

## warframe.market

- Every request goes through the one queue in `src/lib/server/queue.ts`. At most two per second.
- Slugs only come from `/v2/items`. Send the User-Agent from `catalog.ts`; don't imitate a browser.
- Store and share answers. If the site is down, show the stored price and its age.
- The riven search is the undocumented v1 one. It may disappear: the page must keep working without it.

## Rules that are easy to break

- Available for ducats = owned - for sale - protected. One full set of every prime that is not crafted
  is protected. Mastered counts as crafted. `quantityInSet` matters.
- Mods and arcanes are priced per rank. Their key is `id` for rank 0 and `id@10` for rank 10, see
  `src/lib/items.ts`. They are never suggested for ducats.
- Requiem and antivirus mods (`charges`) go backwards: rank 0 is full, the highest rank is used up. Used up copies are never
  suggested for sale.
- People enter all their mods and arcanes. One copy of each is protected: the highest rank not for sale.
- A missing price never means "trade it for ducats".
- Rivens use disposition 1.20 everywhere. Never invent a base value: show "no data".
- Every query on user data filters by `account_id`. Only the check for a taken name and `src/lib/server/people.ts` look at others. Add new actions to `tests/isolation.test.ts`.
- Profiles are private by default. Every query in `people.ts` checks `public` and the shown group in SQL. Credits,
  resources, trade history, notes, settings and logins are never shown. Something new stays private until people choose to show it.

## Baro Ki'Teer

- His visits come from `api.warframe.com/cdn/worldState.php`, a public file that needs no login. His stock is only in it
  while he is there. One request an hour is enough, see `src/lib/server/baro.ts`.

## Working on it

- Commands are in the README. Run `pnpm check`, `pnpm test`, `pnpm build` and `pnpm test:e2e`.
- `src/lib/formal` is a copy of the shared style from agent-config. Don't edit it.
- Never change a migration that was released. Add a new one.
- A `v*` tag publishes the image. Deploying happens in k8s-gitops. If what is stored changes, change the
  privacy notice there in the same deploy.
