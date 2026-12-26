# The private preview

The prototype is on Cloudflare Pages, **behind Cloudflare Access**: only Mark can open it (the same rule as Luwte's
preview: Access app "pinball-ww preview (private)", policy "Mark only", his two addresses, one-time PIN or his identity
provider, 24 h session). It is not a public site; a public site, repo or domain needs Mark's "mag openbaar".

| | |
|---|---|
| Address | https://pinball-ww.pages.dev (and `<hash>.pinball-ww.pages.dev` per deploy) |
| Pages project | `pinball-ww` (direct upload, production branch `main`), created 26 Dec 2026 |
| Access app | "pinball-ww preview (private)", id `10c19655-4cf0-460d-83a3-765681f49bd1`, on `pinball-ww.pages.dev` and `*.pinball-ww.pages.dev`, created before the first deploy |
| Headers | `web/_headers`: a strict CSP (nothing from another origin), `noindex`, no referrer, no framing |

## Deploy

```sh
set -a; . ~/.config/cloudflare/global.env; . ~/.config/cloudflare/nines-ci-pages.env; set +a   # email + key + account id
unset CLOUDFLARE_API_TOKEN
npm run -s check
npx --yes wrangler@4 pages deploy web --project-name pinball-ww --branch main --commit-hash "$(git rev-parse HEAD)"
curl -sI https://pinball-ww.pages.dev/ | grep -i '^location'    # must point to cloudflareaccess.com
```

## CI

`.github/workflows/ci.yml` cannot start while the repo is private (the account's Actions budget is 0; the same
question for Luwte is MWest2020/luwte#2). Until then the same steps (`npm run -s check`) run on the agent host before
every merge and their output goes in the PR.

## Rollback

Instant, no data involved (the game keeps settings and best scores on the device only):

- **Back to the previous version:** Cloudflare dashboard › Pages › pinball-ww › Deployments › the previous one ›
  *Rollback*, or `POST /accounts/$A/pages/projects/pinball-ww/deployments/<id>/rollback`.
- **Take it offline:** delete the project (`DELETE /accounts/$A/pages/projects/pinball-ww`); the Access app can stay.
