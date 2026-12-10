import crypto from 'crypto';
import { NextRequest } from 'next/server';
import { User } from '@/src/server/models';
import { SESSION_COOKIE, generateToken } from '@/src/server/auth';

type Handler = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;

export type CallOptions = {
  body?: unknown;
  form?: FormData;
  rawBody?: string;
  /** Sent as an Authorization: Bearer header (how API clients authenticate). */
  token?: string;
  /** Sent as the browser's session cookie. Writes also need a same-site `origin` header. */
  session?: string;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  /** Client IP for rate limiting; a random one by default so limits don't leak between tests. */
  ip?: string;
};

// Response bodies default to `any` so tests can read fields without a type for every route.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ApiResult<T = any> = { status: number; data: T; headers: Headers };

const randomIp = () => `10.${[0, 0, 0].map(() => crypto.randomInt(0, 256)).join('.')}`;

// Calls a route handler the way Next.js would, and parses its JSON response.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function call<T = any>(
  handler: Handler,
  method: string,
  path: string,
  options: CallOptions = {},
): Promise<ApiResult<T>> {
  const headers = new Headers(options.headers);
  headers.set('x-forwarded-for', options.ip ?? randomIp());
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);
  if (options.session) headers.set('cookie', `${SESSION_COOKIE}=${options.session}`);

  let body: BodyInit | undefined;
  if (options.form) {
    body = options.form;
  } else if (options.rawBody !== undefined) {
    body = options.rawBody;
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
  } else if (options.body !== undefined) {
    body = JSON.stringify(options.body);
    headers.set('content-type', 'application/json');
  }

  const req = new NextRequest(new URL(path, 'http://localhost:3000'), { method, headers, body });
  const res = await handler(req, { params: Promise.resolve(options.params ?? {}) });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: res.status, data: data as T, headers: res.headers };
}

// The session cookie a response set: its value and attributes (lower-cased names).
export function sessionCookie(res: ApiResult): { value: string; attributes: Record<string, string> } | null {
  const header = res.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!header) return null;
  const [pair, ...attrs] = header.split(';').map((p) => p.trim());
  const attributes: Record<string, string> = {};
  for (const attr of attrs) {
    const [key, ...rest] = attr.split('=');
    attributes[key.toLowerCase()] = rest.join('=') || 'true';
  }
  return { value: decodeURIComponent(pair.slice(SESSION_COOKIE.length + 1)), attributes };
}

let counter = 0;

// Creates an account directly in the database and returns it with a login token.
export async function createUser(overrides: { role?: 'user' | 'admin'; name?: string; isActive?: boolean } = {}) {
  counter += 1;
  const user = await User.create({
    name: overrides.name ?? `User ${counter}`,
    email: `user${counter}-${crypto.randomBytes(3).toString('hex')}@example.com`,
    password: 'not-used-in-these-tests',
    role: overrides.role ?? 'user',
    isActive: overrides.isActive ?? true,
  });
  return { user, id: user._id.toString(), token: generateToken(user) };
}

export const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  return data;
};

export const fakeImage = (name = 'photo.jpg') => new File([new Uint8Array([0xff, 0xd8, 0xff])], name, { type: 'image/jpeg' });
