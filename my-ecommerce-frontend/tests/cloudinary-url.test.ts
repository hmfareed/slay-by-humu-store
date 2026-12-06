import { describe, expect, it } from 'vitest';
import { publicIdFromUrl } from '@/src/server/cloudinary';

describe('publicIdFromUrl', () => {
  it('finds the public ID in our own upload URLs', () => {
    expect(publicIdFromUrl('https://res.cloudinary.com/shop/image/upload/v1700000000/reviews/abc.jpg', 'shop')).toBe('reviews/abc');
    expect(publicIdFromUrl('https://res.cloudinary.com/shop/image/upload/slaybyhumu_avatars/a%20b.png', 'shop')).toBe('slaybyhumu_avatars/a b');
  });

  it('ignores anything that is not one of our uploads', () => {
    expect(publicIdFromUrl('https://res.cloudinary.com/someone-else/image/upload/v1/x.jpg', 'shop')).toBeNull();
    expect(publicIdFromUrl('https://lh3.googleusercontent.com/a/photo.jpg', 'shop')).toBeNull();
    expect(publicIdFromUrl('', 'shop')).toBeNull();
    expect(publicIdFromUrl(undefined, 'shop')).toBeNull();
    expect(publicIdFromUrl('not a url', 'shop')).toBeNull();
  });
});
