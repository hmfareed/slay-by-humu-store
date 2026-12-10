# Slay by Humu store

The online store: shop pages, admin dashboard and API, all in one Next.js app written in TypeScript. The API lives in `app/api` and is served from the same address as the site, at `/api`. There is no separate backend to run (the old Express backend was removed).

## Running it locally

You need [Bun](https://bun.sh) installed.

1. Install dependencies (first time, or after they change):

   ```bash
   cd my-ecommerce-frontend
   bun install
   ```

2. Copy `.env.example` to `.env.local` and fill in the values: the MongoDB connection string, login secret, Cloudinary and Paystack keys. Each one is explained in `.env.example`. Leave `NEXT_PUBLIC_API_URL` unset so the site uses its own `/api`.

3. Start the dev server:

   ```bash
   bun dev
   ```

   Open [http://localhost:3000](http://localhost:3000). Stop it with Ctrl+C in the same terminal.

## Commands

| Command | What it does |
| --- | --- |
| `bun dev` | Start the dev server on port 3000 |
| `bun run build` | Build for production |
| `bun run start` | Serve the production build |
| `bun run lint` | Check the code with ESLint |
| `bun run make-admin <email>` | Give an existing account the admin role |
| `bun run test:db` | Start a local test MongoDB in Docker (once per session) |
| `bun run test` | Run the tests |

Use `bun run test`, not `bun test`. `bun test` starts Bun's own test runner instead of Vitest, and the tests won't run properly. See [tests/README.md](tests/README.md) for how the tests work.

## Deploying

The store is deployed on Vercel. Set the same variables as in `.env.local` under the Vercel project's Settings → Environment Variables.
