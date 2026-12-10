# Website on Cloudflare Pages

Step 2 of running the game without Lovable. The site is a plain Vite build
(`npm run build` → `dist/`), so any static host works. Cloudflare Pages is used
because the Together table server already lives on the same Cloudflare account.

## How it deploys

`.github/workflows/deploy-site.yml` runs on every push to main: `npm ci`,
`npm test`, `npm run build`, then `wrangler pages deploy dist` to the Pages
project `whoop-whoop`. Every merge goes live; there is no separate publish step.

`public/_headers` caches hashed `/assets/*` files for a year.

Pages serves `index.html` for unknown paths (SPA fallback, because there is no
`404.html`), and serves `classic.html`, `daily.html` and `daily/index.html` as
real files, so link previews keep working.

## The 9 images that used to live on Lovable

They were `src/assets/*.asset.json` pointers to `/__l5e/assets-v1/...`, a path
only Lovable hosting serves. They are now real files in `src/assets/` imported
normally, so they ship inside the build.

## Switching whoop-whoop.com (one time)

The domain stays registered at Namecheap. Only its DNS moves to Cloudflare
(free), because Pages can only serve the bare domain when Cloudflare runs the DNS.

1. Cloudflare dashboard → Add a domain → whoop-whoop.com (Free plan). It copies
   the existing DNS records. Check they all came over.
2. **Email:** hello@whoop-whoop.com is a Namecheap forward. It stops when the
   nameservers move. Set it up again first in Cloudflare → Email → Email Routing.
3. Namecheap → Domain → Nameservers → Custom DNS → the two Cloudflare names.
4. Pages project → Custom domains → add whoop-whoop.com and www.whoop-whoop.com.
5. Remove the domain from Lovable's publish settings only after the site works.

Undo: point the domain back at Lovable's records (or Namecheap nameservers).
