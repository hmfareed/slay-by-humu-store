import { handler, json } from '@/src/server/http';
import { requireAdmin } from '@/src/server/auth';
import { ErrorEvent } from '@/src/server/models';

// GET /api/admin/errors?status=open|resolved — recorded errors, most recent first (admin)
export const GET = handler(async (req) => {
  await requireAdmin(req);
  const status = req.nextUrl.searchParams.get('status') === 'resolved' ? 'resolved' : 'open';
  const [errors, open, resolved] = await Promise.all([
    ErrorEvent.find({ resolved: status === 'resolved' }).select('-fingerprint').sort({ lastSeen: -1 }).limit(200).lean(),
    ErrorEvent.countDocuments({ resolved: false }),
    ErrorEvent.countDocuments({ resolved: true }),
  ]);
  return json({ errors, counts: { open, resolved } });
});
