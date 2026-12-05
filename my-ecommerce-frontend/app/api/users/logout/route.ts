import { NextResponse } from 'next/server';
import { clearSession } from '@/src/server/auth';

// POST /api/users/logout — end the login session
export function POST() {
  return clearSession(NextResponse.json({ message: 'Logged out' }));
}
