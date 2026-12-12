'use client';

import { useEffect, useRef } from 'react';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useStoreSettings } from '@/src/context/StoreSettingsContext';
import {
  isValidGaMeasurementId,
  isValidMetaPixelId,
  isValidTikTokPixelId,
} from '@/src/lib/storeSettings';
import { trackPageView } from '@/src/lib/analytics';

export default function MarketingPixels() {
  const pathname = usePathname();
  const { settings } = useStoreSettings();
  const isFirstPath = useRef(true);

  const isAdminRoute = Boolean(pathname?.startsWith('/admin'));

  const rawMeta = settings.analytics?.metaPixelId?.trim() || '';
  const rawTikTok = settings.analytics?.tiktokPixelId?.trim().toUpperCase() || '';
  const rawGa = settings.analytics?.gaMeasurementId?.trim().toUpperCase() || '';

  const metaPixelId = rawMeta && isValidMetaPixelId(rawMeta) ? rawMeta : '';
  const tiktokPixelId = rawTikTok && isValidTikTokPixelId(rawTikTok) ? rawTikTok : '';
  const gaMeasurementId = rawGa && isValidGaMeasurementId(rawGa) ? rawGa : '';

  const hasAnyPixel = Boolean(metaPixelId || tiktokPixelId || gaMeasurementId);

  // Track client-side route transitions after initial page load
  useEffect(() => {
    if (isAdminRoute || !hasAnyPixel) return;
    if (isFirstPath.current) {
      isFirstPath.current = false;
      return;
    }
    trackPageView();
  }, [pathname, isAdminRoute, hasAnyPixel]);

  // Never load marketing scripts inside the admin dashboard
  if (isAdminRoute || !hasAnyPixel) return null;

  return (
    <>
      {metaPixelId && (
        <Script id="sbh-meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init',${JSON.stringify(metaPixelId)});fbq('track','PageView');`}
        </Script>
      )}

      {tiktokPixelId && (
        <Script id="sbh-tiktok-pixel" strategy="afterInteractive">
          {`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var i="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=i;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=document.createElement("script");o.type="text/javascript";o.async=!0;o.src=i+"?sdkid="+e+"&lib="+t;var a=document.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load(${JSON.stringify(tiktokPixelId)});ttq.page();}(window,document,'ttq');`}
        </Script>
      )}

      {gaMeasurementId && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`}
            strategy="afterInteractive"
          />
          <Script id="sbh-ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('config',${JSON.stringify(gaMeasurementId)});`}
          </Script>
        </>
      )}
    </>
  );
}
