import { Schema, model, models, type Model, type Types } from 'mongoose';

export const DEVICE_TYPES = ['mobile', 'tablet', 'desktop', 'other'] as const;
export type DeviceType = (typeof DEVICE_TYPES)[number];

// Days a visit is kept after it started
export const VISIT_RETENTION_DAYS = 90;
// The pages kept for one visit: the latest ones, if there were more
export const MAX_VISIT_PAGES = 30;

export interface IVisitPage {
  path: string;
  at: Date;
}

// One visit to the storefront: a browser that came to the site, and the pages
// it looked at until it left for 30 minutes or more (see src/lib/visits.ts).
// Holds no IP address; the location is the city and country Vercel works out
// from it. Admins' own visits aren't recorded.
export interface IVisit {
  _id: Types.ObjectId;
  // Random IDs made in the browser: one per visit, and one kept by that browser
  // so a returning visitor can be told from a new one
  sessionId: string;
  visitorId: string;
  returning: boolean;
  // Set when the visitor was signed in to a customer account
  user?: Types.ObjectId;
  startedAt: Date;
  lastSeenAt: Date;
  pageViews: number;
  pages: IVisitPage[];
  landingPage: string;
  // Where the visitor came from (e.g. instagram.com), or empty when they typed
  // the address or used a bookmark
  source?: string;
  deviceType: DeviceType;
  // e.g. "Apple iPhone", "Samsung SM-A515F", "Windows computer"
  deviceName: string;
  os?: string;
  browser?: string;
  country?: string;
  city?: string;
}

const visitSchema = new Schema<IVisit>({
  sessionId: { type: String, required: true, unique: true },
  visitorId: { type: String, required: true, index: true },
  returning: { type: Boolean, default: false },
  user: { type: Schema.Types.ObjectId, ref: 'User' },
  // Deleted automatically VISIT_RETENTION_DAYS after the visit started
  startedAt: { type: Date, required: true, index: { expireAfterSeconds: VISIT_RETENTION_DAYS * 24 * 60 * 60 } },
  lastSeenAt: { type: Date, required: true },
  pageViews: { type: Number, default: 0 },
  pages: {
    type: [{ _id: false, path: { type: String, required: true }, at: { type: Date, required: true } }],
    default: [],
  },
  landingPage: { type: String, required: true },
  source: { type: String },
  deviceType: { type: String, enum: DEVICE_TYPES, required: true },
  deviceName: { type: String, required: true },
  os: { type: String },
  browser: { type: String },
  country: { type: String },
  city: { type: String },
});

export const Visit: Model<IVisit> = (models.Visit as Model<IVisit>) || model<IVisit>('Visit', visitSchema);
