import { redirect } from 'next/navigation';

export default function AdminErrorsRedirectPage() {
  redirect('/admin/settings?tab=diagnostics');
}
