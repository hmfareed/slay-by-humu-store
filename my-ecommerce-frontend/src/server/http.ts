import type { NextRequest } from 'next/server';
import { connectDB } from './db';
import { recordError } from './errorLog';

// An error whose message is safe to show to the client, with its HTTP status.
export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const json = (data: unknown, status = 200, headers?: HeadersInit) =>
  Response.json(data, { status, headers });

export const fail = (status: number, message: string, headers?: HeadersInit) =>
  json({ message }, status, headers);

// A parsed JSON body is untrusted input of any shape; every route checks the
// fields it reads before using them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Body = Record<string, any>;

// Parses a JSON request body. An empty body is {} (as Express's json() gave);
// malformed JSON is a 400.
export async function readJson(req: Request): Promise<Body> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
}

// Reads a multipart form: string fields, plus the files sent under `fileField`.
export async function readForm(
  req: Request,
  fileField: string,
  maxFiles: number,
): Promise<{ fields: Record<string, string>; files: File[] }> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, 'Invalid form data');
  }
  const fields: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string' && !(key in fields)) fields[key] = value;
  }
  const files = form
    .getAll(fileField)
    .filter((value): value is File => typeof value !== 'string' && value.size > 0);
  if (files.length > maxFiles) {
    throw new HttpError(400, `You can upload at most ${maxFiles} image${maxFiles === 1 ? '' : 's'}`);
  }
  return { fields, files };
}

export const isObjectId = (id: unknown) => /^[a-f\d]{24}$/i.test(String(id ?? ''));

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

type RouteContext<P> = { params: Promise<P> };

// Wraps a route handler: connects to MongoDB first, resolves the route params,
// and turns thrown errors into JSON responses. HttpErrors keep their status;
// anything else is a 500 with the error's message, as the Express controllers did.
export function handler<P extends Record<string, string> = Record<string, string>>(
  fn: (req: NextRequest, params: P) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>): Promise<Response> => {
    try {
      await connectDB();
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await fn(req, params);
    } catch (error) {
      if (error instanceof HttpError) return fail(error.status, error.message);
      console.error(`${req.method} ${req.nextUrl.pathname} failed:`, error);
      await recordError({ source: 'api', error, path: req.nextUrl.pathname, method: req.method });
      return fail(500, errorMessage(error));
    }
  };
}
