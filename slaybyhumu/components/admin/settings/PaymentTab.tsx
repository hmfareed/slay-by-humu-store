import { CreditCard, CheckCircle2, XCircle, Lock } from 'lucide-react';
import type { PaystackStatus } from '@/src/lib/storeSettings';

/** Payments tab panel: read-only Paystack connection status. */
export default function PaymentTab({ paystackStatus }: { paystackStatus: PaystackStatus }) {
  return (
    <section
      id="settings-panel-payment"
      role="tabpanel"
      aria-labelledby="settings-tab-payment"
      className="p-5 sm:p-6 md:p-8 space-y-6"
    >
      <div>
        <h2 className="font-serif text-xl font-bold text-zinc-900 dark:text-white mb-1">
          Payment Gateway
        </h2>
        <p className="text-xs text-zinc-500">
          Checkout processes payments exclusively through Paystack in Ghanaian Cedis (GHS).
        </p>
      </div>

      <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/80 dark:bg-zinc-900/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#C5A059]/10 text-[#C5A059] flex items-center justify-center">
              <CreditCard size={20} />
            </div>
            <div>
              <p className="font-semibold text-zinc-900 dark:text-white text-sm">Paystack</p>
              <p className="text-xs text-zinc-500">Mobile Money &amp; Card payments via Paystack Checkout</p>
            </div>
          </div>

          {paystackStatus.connected ? (
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${
                paystackStatus.mode === 'live'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20'
                  : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20'
              }`}
            >
              <CheckCircle2 size={14} />
              {paystackStatus.mode === 'live' ? 'Connected · Live Mode' : 'Connected · Test Mode'}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20">
              <XCircle size={14} />
              Not Configured
            </span>
          )}
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-200/70 dark:border-zinc-800/70 text-xs">
          <div>
            <dt className="text-zinc-500 uppercase tracking-wider font-semibold text-[10px]">
              Settlement Currency
            </dt>
            <dd className="mt-1 font-mono font-semibold text-zinc-900 dark:text-white">
              GHS (₵) — Ghana Cedis
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500 uppercase tracking-wider font-semibold text-[10px]">
              Transaction Fee Pass-Through
            </dt>
            <dd className="mt-1 font-medium text-zinc-900 dark:text-white">
              1.95% added to checkout total
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex items-start gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/40 border border-zinc-200/60 dark:border-zinc-800/60 p-4 text-xs text-zinc-600 dark:text-zinc-400">
        <Lock size={15} className="shrink-0 mt-0.5 text-[#C5A059]" />
        <p>
          Paystack keys are managed securely through server environment variables (
          <code className="font-mono text-zinc-800 dark:text-zinc-200">PAYSTACK_SECRET_KEY</code>) and are
          never stored in the database or sent to the browser.
        </p>
      </div>
    </section>
  );
}
