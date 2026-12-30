# Voidstock

An unofficial companion for Warframe: which prime parts, mods and arcanes to sell, what to trade for ducats, how good a
riven is, and what is still missing. It runs at [junegob.eu/voidstock](https://junegob.eu/voidstock).

It never touches the game: no memory reading, overlay, automation or Warframe login. It never asks for a
warframe.market password or token either. Everything is typed in by hand, and every sale is posted by hand.

## How it works

- People log in with Discord or Google. Only the id and the display name are kept, both encrypted.
  Then they choose a name for Voidstock, which nobody else can have.
- Profiles are private. Whoever wants to can make theirs public and choose what it shows. Whoever knows the name can open it and see what they could do together.
- Set contents, ducats and prices come from [warframe.market](https://warframe.market). Relics, recipes and weapon
  stats come from [warframe-items](https://github.com/WFCD/warframe-items) and
  [warframe-public-export-plus](https://github.com/calamity-inc/warframe-public-export-plus), drop places from
  [warframe-drop-data](https://github.com/WFCD/warframe-drop-data). Riven trade
  prices are published weekly by Digital Extremes, and Baro Ki'Teer's visits and stock in the public state of the game. Riven base values are from the Warframe Wiki.
- All requests to warframe.market go through one queue, at most two per second, and stop for a while when the site
  asks for it. Answers are stored and shared. If the site is down, the old price stays, with its age.

The rules for selling and ducats are in `src/lib/stock.ts`, those for rivens in `src/lib/riven.ts`.

## Run it on your computer

Needs Node 22.17 or newer and pnpm.

```sh
pnpm install
node scripts/dev-db.js 54329 .data        # a small Postgres, keep it running
```

In a second terminal:

```sh
export DATABASE_URL=postgres://postgres@127.0.0.1:54329/postgres DB_POOL_MAX=1
export ORIGIN=http://localhost:5173 DATA_KEY=$(openssl rand -hex 32)
export DISCORD_CLIENT_ID=... DISCORD_CLIENT_SECRET=...
node scripts/migrate.js
pnpm dev
```

The first start takes about two minutes, because the contents of all sets are fetched slowly.

## Tests

```sh
pnpm check && pnpm test
pnpm build && pnpm test:e2e
```

The tests never contact another site. The browser tests also print how long entering 50 parts takes.

## Install on a server

Needs Postgres 16 or newer and a proxy that provides HTTPS. Images are at `ghcr.io/junegob/voidstock`.

1. Create an empty database and a user that owns it.
2. Create the login apps at [Discord](https://discord.com/developers/applications) and
   [Google](https://console.cloud.google.com/apis/credentials), with the redirect addresses
   `<origin>/voidstock/account/login/discord/callback` and `.../google/callback`. One of the two is enough.
3. Put the settings below in a file, `voidstock.env`.
4. Run `docker run --rm --env-file voidstock.env ghcr.io/junegob/voidstock:<version> node scripts/migrate.js`.
5. Run `docker run -d --env-file voidstock.env -p 127.0.0.1:3000:3000 ghcr.io/junegob/voidstock:<version>`.

Run only one copy: the limit of two requests per second is kept per process.

| Setting | |
|---|---|
| `DATABASE_URL` | `postgres://user:password@host/database` |
| `DATA_KEY` | 64 hex digits. Encrypts login ids. **If it is lost, nobody gets back into their account.** |
| `ORIGIN` | For example `https://junegob.eu`. Requests from anywhere else are refused. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | |
| `ADDRESS_HEADER` | The header with the visitor's address, for example `CF-Connecting-IP`. Only behind a proxy that sets it. |
| `MAX_ACCOUNTS` | Optional. No new accounts beyond this number. |

`/voidstock/healthz` answers when the process runs, `/voidstock/readyz` when the database does too.

## Update

Make a backup, run step 4 with the new version, then replace the container. On June's server, change the
version in `apps/voidstock` of the k8s-gitops repository, which does both.

## Backup and restore

There is no automatic backup in this app. Back up the database **and** `DATA_KEY`, in different places.

```sh
pg_dump --format=custom --no-owner "$DATABASE_URL" > voidstock.dump
```

To restore, stop the app, then load the file into an empty database:

```sh
pg_restore --no-owner --exit-on-error --single-transaction --dbname "$DATABASE_URL" voidstock.dump
```

## Look after accounts

```sh
node scripts/admin.js list
node scripts/admin.js delete-account <id>
```

Accounts that nobody used for two years are deleted automatically.

## Licence

The code is under the [AGPL-3.0](LICENSE). The font Hanken Grotesk is under the
[SIL Open Font License](static/OFL.txt). `tests/e2e/fixtures.json` contains extracts from the MIT-licensed
data projects named above.

Warframe, its names and its pictures belong to Digital Extremes and are not covered by the licence. The
pictures are not part of this repository. Voidstock is not affiliated with Digital Extremes or
warframe.market.
