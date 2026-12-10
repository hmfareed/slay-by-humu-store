import { rateLimit } from './rateLimit';

// Shared by both guest tracking routes so they count against one limit
export const trackLimiter = rateLimit({ name: 'order-track', windowMs: 15 * 60 * 1000, max: 30, message: 'Too many lookup attempts. Please try again later.' });
