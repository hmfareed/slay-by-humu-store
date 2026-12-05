# Frontend checks and codemods

Plain Node scripts that check or rewrite files in `my-ecommerce-frontend`. They need no dependencies and no database. Run them from the repository root.

## Checks

```bash
node scripts/test-manifest.js           # PWA manifest and icons
node scripts/test-metadata.js           # root layout PWA metadata and viewport
node scripts/test-pwa-store.js          # PWA install store and registration
node scripts/test-install-ui.js         # install modal and banner
node scripts/test-service-worker.js     # offline page and service worker
node scripts/test-reviewer-findings.js  # regressions from earlier reviews
node scripts/verify-pwa-e2e.js          # all PWA checks together
```

## Codemods and assets

```bash
node scripts/makeSolid.js           # make translucent backgrounds solid
node scripts/removeBlur.js          # remove backdrop blur effects
node scripts/generate-pwa-icons.js  # regenerate PWA icons from Logo/ (needs Python + Pillow)
```

## Admin accounts

Giving an account the admin role lives in the app, because it uses the app's database models:

```bash
cd my-ecommerce-frontend
bun run make-admin <user-email>
```
