import type { Metadata } from 'next';
import Link from 'next/link';
import { formatPhoneDisplay, whatsappLink } from '@/src/lib/contact';
import { SITE_NAME } from '@/src/lib/site';
import { getPublicStoreSettings } from '@/src/server/storeSettings';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getPublicStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  return {
    title: `Privacy Policy | ${brand}`,
    description: `What personal information ${brand} collects, why, who it is shared with, and your rights.`,
  };
}

// Update this date whenever the policy's content changes
const LAST_UPDATED = '14 December 2026';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-2xl font-serif mb-4 text-brand-text">{title}</h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc pl-6 space-y-2">{children}</ul>;
}

export default async function PrivacyPolicyPage() {
  const settings = await getPublicStoreSettings();
  const brand = settings.storeName || SITE_NAME;
  const phone = formatPhoneDisplay(settings.contactPhone);
  const contact = (
    <a href={whatsappLink(undefined, settings.contactPhone)} target="_blank" rel="noopener noreferrer" className="text-brand-accent hover:underline">
      WhatsApp ({phone})
    </a>
  );

  return (
    <div className="bg-brand-bg min-h-screen text-brand-text pt-32 pb-24 font-sans">
      <div className="max-w-4xl mx-auto px-6 lg:px-8">
        <h1 className="text-4xl md:text-5xl font-serif mb-8 text-center">Privacy Policy</h1>
        <p className="text-brand-text/60 mb-12 text-center text-sm">Last updated: {LAST_UPDATED}</p>

        <div className="space-y-10 text-brand-text/80 leading-relaxed">
          <Section title="1. Who we are">
            <p>
              {brand} sells hair and wigs online from Ghana. This policy explains what personal information we collect when you use
              our website, why we collect it, who we share it with, and the choices and rights you have. We handle your information in
              line with Ghana&apos;s Data Protection Act, 2012 (Act 843).
            </p>
            <p>If you have any question about your information, message us on {contact}.</p>
          </Section>

          <Section title="2. What we collect">
            <p>We only collect what we need to run the store:</p>
            <List>
              <li>
                <strong>Your account:</strong> your name, email address, phone number and password, and a profile photo if you add one.
                We never store your password itself, only a scrambled version of it that can&apos;t be turned back into the password.
              </li>
              <li>
                <strong>Your orders:</strong> the name, phone number and (if you give one) email address you check out with, your
                delivery address, Ghana Post GPS code and any delivery instructions, what you bought, what you paid, and the order&apos;s
                status. You can check out as a guest without an account.
              </li>
              <li>
                <strong>Saved details:</strong> delivery addresses you save, and your cart, wishlist and notifications if you have an
                account.
              </li>
              <li>
                <strong>Reviews:</strong> the rating, comment and any photos you post.
              </li>
              <li>
                <strong>Payments:</strong> you pay through Paystack. Your card or mobile money details go straight to Paystack and
                never reach us. We receive the payment&apos;s result and a reference number.
              </li>
              <li>
                <strong>Messages:</strong> if you contact us on WhatsApp or by phone, we see what you send us there.
              </li>
              <li>
                <strong>Technical information:</strong> your device&apos;s IP address, which we use to block abuse (such as repeated
                password guessing), the basic records our hosting provider keeps of requests to the site, and reports of errors that
                happen while you use it (which page and what went wrong, with no name, contact details or IP address) so we can fix
                them.
              </li>
              <li>
                <strong>Visits:</strong> when you browse the site, we record which pages you open and when, your type of device (for
                example &ldquo;Apple iPhone&rdquo;) with its operating system and browser, the site or app that sent you to us, and your
                approximate city and country. Our hosting provider works out the location from your IP address; we don&apos;t store the
                address itself. If you&apos;re signed in, or once you place an order from that device (with or without an account),
                your visits from it are linked to your account or to the name and contact details you checked out with.
              </li>
            </List>
          </Section>

          <Section title="3. How we use it">
            <List>
              <li>To take, deliver and support your orders, and to let you track them.</li>
              <li>To run your account: signing you in, saving your details, and sending you updates about your orders and account.</li>
              <li>To process payments and refunds, and to keep the records the law requires for sales.</li>
              <li>To show your reviews to other shoppers.</li>
              <li>To keep the store and your account secure and to prevent fraud and abuse.</li>
              <li>To find and fix problems on the site.</li>
              <li>To see how many people visit the store and which pages they use, so we can improve it.</li>
            </List>
            <p>
              We don&apos;t sell your information, we don&apos;t show ads, and we don&apos;t use advertising trackers. Our visit records
              are only seen by store staff and aren&apos;t shared with advertisers. We don&apos;t send marketing messages unless you ask us
              to.
            </p>
          </Section>

          <Section title="4. Who we share it with">
            <p>We share information only with the services that help us run the store, and only what each one needs:</p>
            <List>
              <li><strong>Paystack</strong>, to take payments: your name, email address (if you gave one), the amount and the order number.</li>
              <li><strong>Vercel</strong>, which hosts the website.</li>
              <li><strong>MongoDB Atlas</strong>, where our database is kept.</li>
              <li><strong>Cloudinary</strong>, which stores profile photos and review photos.</li>
              <li><strong>Upstash</strong>, which we use to count requests per IP address to block abuse.</li>
              <li>The rider or courier delivering your order, who gets your name, phone number and delivery address.</li>
              <li><strong>WhatsApp</strong> (Meta), when you choose to message us there.</li>
            </List>
            <p>
              Some of these providers store data on servers outside Ghana. We also share information when the law requires it, or to
              protect our customers or the store from fraud.
            </p>
          </Section>

          <Section title="5. Cookies and storage on your device">
            <p>
              We use one cookie and some storage in your browser. Apart from the visit code below, all of it is there to make the site
              work. None of it is used for ads:
            </p>
            <List>
              <li><strong>Sign-in cookie:</strong> keeps you signed in for up to 30 days. Page scripts can&apos;t read it.</li>
              <li><strong>Your account&apos;s name and email,</strong> so the site can show who is signed in straight away.</li>
              <li><strong>Guest orders:</strong> links to orders you placed as a guest on this device, so you can pay for and track them.</li>
              <li><strong>Preferences:</strong> recently viewed products, language, light or dark theme, and whether you dismissed the &ldquo;install app&rdquo; banner.</li>
              <li><strong>An offline page and the site&apos;s icons,</strong> so you see a proper message instead of an error when you&apos;re offline.</li>
              <li><strong>Visit code:</strong> a random code and the time of your last page, so we can count the pages you open as one visit and tell a returning visitor from a new one. It contains nothing about you.</li>
            </List>
            <p>You can clear all of this from your browser&apos;s settings at any time. Signing out removes the sign-in cookie.</p>
          </Section>

          <Section title="6. How long we keep it">
            <List>
              <li>Account details, saved addresses, cart and wishlist: for as long as you have an account.</li>
              <li>Orders: for as long as we need them for accounting, tax and legal reasons, even if you delete your account.</li>
              <li>IP addresses used to block abuse: for up to one hour.</li>
              <li>Error reports: deleted 30 days after the error last happened.</li>
              <li>Visit records: deleted 90 days after the visit.</li>
              <li>Messages on WhatsApp: in our WhatsApp chats until we delete them.</li>
            </List>
          </Section>

          <Section title="7. Keeping it safe">
            <p>
              The site only works over an encrypted (HTTPS) connection. Passwords are stored scrambled, the sign-in cookie can&apos;t be
              read by page scripts, changing your password signs out your other devices, and only store staff can see orders and
              customer details. No system is perfectly secure, but we work to protect your information and will tell you if a problem
              affects it.
            </p>
          </Section>

          <Section title="8. Your rights">
            <p>You can ask us to:</p>
            <List>
              <li>tell you what information we hold about you, and give you a copy;</li>
              <li>correct anything that&apos;s wrong (you can also edit your details yourself under Account);</li>
              <li>delete your account and the details linked to it (we keep order records as explained above);</li>
              <li>stop using your information for a particular purpose.</li>
            </List>
            <p>
              To make a request, message us on {contact}. We may ask you to confirm it&apos;s you before acting on it. If you&apos;re not
              happy with how we handle your information, you can complain to Ghana&apos;s Data Protection Commission.
            </p>
          </Section>

          <Section title="9. Children">
            <p>The store is meant for adults. We don&apos;t knowingly collect information from anyone under 18.</p>
          </Section>

          <Section title="10. Changes to this policy">
            <p>
              If we change this policy, we&apos;ll update it here and change the date at the top. If a change matters, we&apos;ll also let
              you know on the site.
            </p>
          </Section>

          <Section title="11. Contact us">
            <p>
              Questions or requests about your information: {contact}. See also our{' '}
              <Link href="/terms" className="text-brand-accent hover:underline">Terms of Service</Link> and{' '}
              <Link href="/refund-policy" className="text-brand-accent hover:underline">Refund Policy</Link>.
            </p>
          </Section>
        </div>
      </div>
    </div>
  );
}
