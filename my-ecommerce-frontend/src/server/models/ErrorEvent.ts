import { Schema, model, models, type Model, type Types } from 'mongoose';

export const ERROR_SOURCES = ['server', 'api', 'client'] as const;
export type ErrorSource = (typeof ERROR_SOURCES)[number];

// Days an error group is kept after it last happened
export const ERROR_RETENTION_DAYS = 30;

// One group of identical errors (same source, type, message and page), with
// how often and when it happened. Holds no customer details: messages and
// paths are scrubbed before they're saved (see src/server/errorLog.ts).
export interface IErrorEvent {
  _id: Types.ObjectId;
  fingerprint: string;
  source: ErrorSource;
  name: string;
  message: string;
  stack?: string;
  path?: string;
  method?: string;
  // Matches the entry in Vercel's logs for server errors
  digest?: string;
  count: number;
  firstSeen: Date;
  lastSeen: Date;
  resolved: boolean;
}

const errorEventSchema = new Schema<IErrorEvent>({
  fingerprint: { type: String, required: true, unique: true },
  source: { type: String, enum: ERROR_SOURCES, required: true },
  name: { type: String, default: 'Error' },
  message: { type: String, default: '' },
  stack: { type: String },
  path: { type: String },
  method: { type: String },
  digest: { type: String },
  count: { type: Number, default: 1 },
  firstSeen: { type: Date, required: true },
  // Deleted automatically once it hasn't happened for ERROR_RETENTION_DAYS
  lastSeen: { type: Date, required: true, index: { expireAfterSeconds: ERROR_RETENTION_DAYS * 24 * 60 * 60 } },
  resolved: { type: Boolean, default: false },
});

export const ErrorEvent: Model<IErrorEvent> =
  (models.ErrorEvent as Model<IErrorEvent>) || model<IErrorEvent>('ErrorEvent', errorEventSchema);
