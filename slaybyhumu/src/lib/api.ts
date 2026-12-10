// The API is served by this Next.js app's own route handlers (app/api), so it
// lives at the same origin. NEXT_PUBLIC_API_URL can still point the frontend at
// another backend (for example, the old Express server during the switch-over).
export const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api';
