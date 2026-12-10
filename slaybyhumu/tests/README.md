# API tests

These tests call the route handlers in `app/api` directly, against a real MongoDB. Each test file gets its own throwaway database, which is dropped afterwards. Cloudinary uploads and Paystack calls are faked, so no images are uploaded and no payments are made.

## Running them

```bash
bun run test:db   # once: start a local MongoDB in Docker on port 27099
bun run test      # run all tests
bun run test:watch
```

Set `MONGO_TEST_URI` to use a different MongoDB. The tests refuse to run against a hosted (Atlas) database so they can never touch real data.

GitHub Actions runs the same tests, plus a type check, on every pull request (`.github/workflows/test.yml`).

## Writing tests

- `call(handler, method, path, options)` in `helpers.ts` sends a request to a route handler and returns `{ status, data }`. Pass `token` to log in, `body` for JSON, `form` for multipart uploads and `params` for dynamic route segments.
- `createUser({ role })` creates an account directly in the database and returns it with a login token.
- Each request comes from a random IP unless you pass `ip`, so rate limits don't carry over between tests.
