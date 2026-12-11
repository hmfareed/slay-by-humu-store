import Image from 'next/image';

export type BrandLogoVariant = 'compact' | 'full';
export type BrandLogoSize = 'nav' | 'drawer' | 'footer' | 'banner' | 'showcase';

const ASSETS = {
  compact: {
    light: '/logo-nav-light.png',
    dark: '/logo-nav-dark.png',
    width: 1131,
    height: 659,
    defaultAlt: 'Slay By Humu',
  },
  full: {
    light: '/logo-light-v2.png',
    dark: '/logo-dark-v2.png',
    width: 1167,
    height: 829,
    defaultAlt: 'Slay By Humu — Premium Wigs',
  },
} as const;

const SIZE_CLASSES: Record<BrandLogoSize, { image: string; sizes: string }> = {
  nav: {
    image: 'h-11 sm:h-12 md:h-14 w-auto',
    sizes: '(max-width: 640px) 84px, (max-width: 768px) 92px, 108px',
  },
  drawer: {
    image: 'h-11 sm:h-12 w-auto',
    sizes: '96px',
  },
  footer: {
    image: 'h-24 sm:h-28 w-auto',
    sizes: '(max-width: 640px) 150px, 176px',
  },
  banner: {
    image: 'w-56 sm:w-64 md:w-72 h-auto',
    sizes: '(max-width: 640px) 224px, (max-width: 768px) 256px, 288px',
  },
  showcase: {
    image: 'w-full h-auto',
    sizes: '(max-width: 1024px) 85vw, 42vw',
  },
};

export interface BrandLogoProps {
  /**
   * 'compact' omits the tiny tagline rows ("PREMIUM WIGS / SLAY EVERYDAY")
   * so the portrait and "SLAY BY Humu" stay crisp at navbar sizes.
   * 'full' renders the complete official lockup for larger brand moments.
   */
  variant?: BrandLogoVariant;
  /** Preset responsive sizing tuned to each placement. */
  size?: BrandLogoSize;
  /** Wrapper classes (inline-flex by default so it drops cleanly into links/headers). */
  className?: string;
  /** Override or extend the rendered image classes. */
  imageClassName?: string;
  /** Custom accessible alt text. */
  alt?: string;
  /** Override responsive `sizes` hint for next/image. */
  sizes?: string;
  /** Marks the visible theme variant with `fetchPriority="high"` for above-the-fold logos. */
  highPriority?: boolean;
}

/**
 * Theme-aware official Slay By Humu logo.
 * Uses CSS `dark:` visibility with zero React hooks so it works identically in
 * Server Components, Client Components, and error boundaries without hydration flicker.
 */
export default function BrandLogo({
  variant = 'compact',
  size = variant === 'full' ? 'footer' : 'nav',
  className = '',
  imageClassName,
  alt,
  sizes,
  highPriority = false,
}: BrandLogoProps) {
  const asset = ASSETS[variant];
  const preset = SIZE_CLASSES[size];
  const resolvedAlt = alt ?? asset.defaultAlt;
  const resolvedSizes = sizes ?? preset.sizes;
  const resolvedImageClass = imageClassName ?? preset.image;
  const fetchPriority = highPriority ? 'high' : undefined;

  return (
    <span className={`inline-flex items-center shrink-0 ${className}`.trim()}>
      <Image
        src={asset.light}
        alt={resolvedAlt}
        width={asset.width}
        height={asset.height}
        sizes={resolvedSizes}
        fetchPriority={fetchPriority}
        className={`${resolvedImageClass} select-none object-contain block dark:hidden`}
      />
      <Image
        src={asset.dark}
        alt={resolvedAlt}
        width={asset.width}
        height={asset.height}
        sizes={resolvedSizes}
        fetchPriority={fetchPriority}
        className={`${resolvedImageClass} select-none object-contain hidden dark:block`}
      />
    </span>
  );
}
