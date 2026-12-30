# JSC-713

A phone game for touring Space Center Houston. A two-person crew crash-lands on planet JSC-713 and rebuilds
their rocket by finding real exhibits. A host runs Mission Control from another phone.

It is served from `/jsc` on a shared hostname, so all links in `public/` must stay relative.

- `/jsc/` is the players' game.
- `/jsc/control` is Mission Control: approve photos, give parts, send hints and messages, trigger master alarms, clear for launch.

## Change the game

All missions, questions, answers, hints, codes and alarms are in `public/js/missions.js`.
After changing any file in `public/`, bump `VERSION` in `public/sw.js`.

## Run it locally

Needs Node 22 or later, and nothing to install.

    npm run dev     # http://localhost:8787/jsc/, passcode "test"
    npm test

## Deploy to Cloudflare

Merging to the default branch publishes the game through `.github/workflows/publish.yml`. It needs the repository
secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` and `HOST_KEY` (the Mission Control passcode).

To deploy by hand instead:

    npx wrangler d1 create jsc713              # put the id in wrangler.jsonc
    npx wrangler d1 execute jsc713 --remote --file schema.sql
    npx wrangler secret put HOST_KEY           # the Mission Control passcode
    npx wrangler deploy

It runs on the routes `space.anglinvibes.app/jsc` and `/jsc/*` only. The hostname needs a proxied DNS record.
To use another path, change `BASE` in `src/worker.js` and `deploy/from-github.js`, and the paths in `wrangler.jsonc`.
Needs Wrangler 4.148.0 or later.

## How it copes with bad signal

The game is saved on the players' phone and works offline after the first load. If the link to Mission Control
drops, the host can text a code word (listed in Mission Control) and the crew types it into the Radio screen.

Messages and photos go through the game. Photos are shrunk on the phone (which also drops location data), wait in a
queue until there is signal, and are kept in the private D1 database, never in this repo. Seeing one takes the crew
code and the photo's random id. They are deleted when the game is restarted or removed, and after 14 days at most.
Ordinary texting stays as a small backup link.

Fonts: Bungee, Barlow Condensed (SIL Open Font License) and Special Elite (Apache License 2.0), from Fontsource.

### Without wrangler

`node deploy/build.js` writes `deploy/worker.bundle.js`, one small module that can be uploaded through the Cloudflare
API with `DB`, `HOST_KEY` and `COMMIT` set. It copies the files in `public/` from this repo at that commit.

## Alerts

Mission Control can send push alerts when the crew writes, sends a photo, asks for a hint or launches. On an iPhone
(iOS 16.4 or later) it must first be added to the Home Screen. The signing key is made on first use and kept in D1.
