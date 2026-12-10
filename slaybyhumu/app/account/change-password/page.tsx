import { redirect } from 'next/navigation';

// Merged into /account/settings so password changes live in one place.
// Keeps old links and bookmarks working seamlessly.
export default function ChangePasswordRedirectPage() {
  redirect('/account/settings#password');
}
