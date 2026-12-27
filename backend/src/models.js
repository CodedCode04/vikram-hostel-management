const mongoose = require('mongoose');

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;
const ref = (name, extra = {}) => ({ type: ObjectId, ref: name, ...extra });
const tenant = ref('Hostel', { required: true, index: true });
const unit = { type: Number, min: 0, max: 1 };
const model = (name, shape, build) => {
  const schema = new Schema(shape, { timestamps: true });
  build?.(schema);
  return mongoose.models[name] || mongoose.model(name, schema);
};

const DEFAULT_WEIGHTS = { sleep: 0.3, workShift: 0.25, workHours: 0.15, cleanliness: 0.2, noise: 0.2, sports: 0.1 };
const weight = (d) => ({ type: Number, min: 0, max: 1, default: d });

const Hostel = model('Hostel', {
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  nameHi: String,
  type: { type: String, enum: ['boys', 'girls', 'mixed'], required: true },
  city: { type: String, default: 'Ujjain' },
  address: String,
  established: String,
  description: String,
  facilities: [String],
  rules: [String],
  landmarks: [String],
  photos: [String],
  status: { type: String, enum: ['active', 'closed'], default: 'active' },
  plan: { type: String, enum: ['basic', 'pro'], default: 'pro' },
  reservedFor: { type: String, enum: ['SC/ST', null], default: null },
  minDistanceKm: { type: Number, default: 20 },
  fees: { annual: { type: Number, default: 0 }, deposit: { type: Number, default: 0 } },
  warden: { name: String, phone: String, email: String },
  mess: {
    name: String, incharge: String, phone: String, monthlyFee: Number, mealTypes: [String],
    timings: { breakfast: String, lunch: String, dinner: String }, photos: [String],
  },
  matchingConfig: {
    weights: Object.fromEntries(Object.entries(DEFAULT_WEIGHTS).map(([k, v]) => [k, weight(v)])),
    source: { type: String, enum: ['default', 'manual', 'learned'], default: 'default' },
  },
  conflictModel: { type: Schema.Types.Mixed, default: null },
});

const User = model('User', {
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  tokenVersion: { type: Number, default: 0 },
  mustChangePassword: { type: Boolean, default: false }, // set when someone else chose the password
  role: { type: String, enum: ['resident', 'warden', 'super_admin'], default: 'resident' },
  hostelId: ref('Hostel', { default: null }),
  gender: { type: String, enum: ['male', 'female', null], default: null },
  phone: String,
  course: String,
  status: { type: String, enum: ['applicant', 'seeking_room', 'allocated', 'inactive'], default: 'applicant' },
  roomId: ref('Room', { default: null }),
  roomType: { type: Number, min: 0, max: 4, default: 0 },
  partnerId: ref('User', { default: null }),
  hardConstraints: { smokes: Boolean, acceptsSmoker: Boolean, drinks: Boolean, acceptsDrinker: Boolean },
  softProfile: {
    sleepScore: unit, shiftScore: unit, workHoursNorm: unit, cleanlinessNorm: unit, noiseScore: unit,
    sports: [String], bio: String,
  },
  profileCompletedAt: Date,
  dealbreakersOpen: { type: Boolean, default: false }, // a warden allowed one change after approval
  demo: Boolean,
}, (s) => s.index({ hostelId: 1, role: 1, status: 1 }));

const Room = model('Room', {
  hostelId: tenant,
  number: { type: String, required: true },
  floor: { type: Number, default: 0 },
  capacity: { type: Number, min: 1, max: 12, required: true },
  gender: { type: String, enum: ['male', 'female'], required: true },
  occupants: [ref('User')],
  status: { type: String, enum: ['available', 'maintenance'], default: 'available' },
}, (s) => s.index({ hostelId: 1, number: 1 }, { unique: true }));

const Application = model('Application', {
  userId: ref('User', { required: true }),
  hostelId: tenant,
  roomType: { type: Number, default: 0 },
  category: String,
  distanceKm: Number,
  idProofId: ref('Upload', { default: null }), // both files are deleted once the warden decides
  addressProofId: ref('Upload', { default: null }),
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'closed'], default: 'pending' },
  active: { type: Boolean, default: true }, // pending or approved: one per person, enforced below
  note: String,
  decidedBy: ref('User'),
  decidedAt: Date,
}, (s) => s.index({ userId: 1 }, { unique: true, partialFilterExpression: { active: true } }));

const Allocation = model('Allocation', {
  hostelId: tenant,
  userId: ref('User', { required: true, index: true }),
  roomId: ref('Room', { required: true }),
  roomNumber: String,
  from: { type: Date, default: Date.now },
  to: Date,
  score: Number,
  method: { type: String, enum: ['manual', 'batch', 'swap', 'exchange', 'import', 'seed'] },
  byId: ref('User'),
});

// One row per pair of roommates. lib/outcomes.js decides which rows are evidence, and of what.
const FeedbackLog = model('FeedbackLog', {
  hostelId: tenant,
  userA: ref('User', { required: true }),
  userB: ref('User', { required: true }),
  initialPredictedScore: Number,
  featureDeltas: { sleep: Number, workShift: Number, workHours: Number, cleanliness: Number, noise: Number, sports: Number },
  current: { type: Boolean, default: true }, // still sharing a room
  outcome: { type: String, enum: ['active', 'swap_requested', 'complaint_logged'], default: 'active' },
  ratingA: { type: Number, min: 1, max: 5 },
  ratingB: { type: Number, min: 1, max: 5 },
  startedAt: { type: Date, default: Date.now },
  endedAt: Date,
  demo: Boolean,
}, (s) => {
  s.index({ userA: 1, current: 1 });
  s.index({ userB: 1, current: 1 });
  s.index({ hostelId: 1, outcome: 1 });
});

const RoommateRequest = model('RoommateRequest', {
  hostelId: tenant,
  from: ref('User', { required: true, index: true }),
  to: ref('User', { required: true, index: true }),
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'cancelled'], default: 'pending' },
});

const Ticket = model('Ticket', {
  hostelId: tenant,
  userId: ref('User', { required: true, index: true }),
  category: { type: String, enum: ['maintenance', 'cleaning', 'internet', 'mess', 'roommate', 'other'], required: true },
  subject: String,
  body: String,
  roomNumber: String,
  status: { type: String, enum: ['open', 'in_progress', 'resolved'], default: 'open' },
  reply: String,
  resolvedAt: Date,
});

const SwapRequest = model('SwapRequest', {
  hostelId: tenant,
  userId: ref('User', { required: true, index: true }),
  fromRoomId: ref('Room'),
  fromRoom: String,
  toRoom: String,
  reason: { type: String, enum: ['roommate', 'room', 'medical', 'other'], required: true },
  details: String,
  status: { type: String, enum: ['pending', 'approved', 'declined', 'cancelled'], default: 'pending' },
  note: String,
});

const Invoice = model('Invoice', {
  hostelId: tenant,
  userId: ref('User', { required: true, index: true }),
  title: String,
  amount: { type: Number, min: 0 },
  dueOn: Date,
  kind: { type: String, enum: ['fee', 'deposit'], default: 'fee' },
  status: { type: String, enum: ['due', 'submitted', 'paid', 'cancelled', 'refunded'], default: 'due' },
  billKey: String, // one bill per person per key, so sending the same bills twice changes nothing
  paymentRef: String,
  paidAt: Date,
  note: String, // the latest thing the office said about it; the student sees this
  history: [{ _id: false, at: { type: Date, default: Date.now }, byId: ref('User'), action: String, note: String }],
}, (s) => {
  s.index({ hostelId: 1, userId: 1, billKey: 1 }, { unique: true, partialFilterExpression: { billKey: { $type: 'string' } } });
  s.index({ hostelId: 1, status: 1, dueOn: 1 });
});

const Notice = model('Notice', {
  hostelId: ref('Hostel', { default: null, index: true }), // null: every hostel, and the public site
  title: { type: String, required: true },
  body: String,
  type: { type: String, enum: ['announcement', 'admission', 'mess', 'payment', 'event', 'maintenance'], default: 'announcement' },
  important: { type: Boolean, default: false },
  createdBy: ref('User'),
});

const Enquiry = model('Enquiry', {
  name: String, email: String, phone: String, topic: String, message: String,
  handled: { type: Boolean, default: false },
});

const Upload = model('Upload', {
  ownerId: ref('User', { required: true, index: true }),
  hostelId: tenant,
  mime: String,
  data: Buffer,
});

module.exports = {
  DEFAULT_WEIGHTS, Hostel, User, Room, Application, Allocation, FeedbackLog,
  RoommateRequest, Ticket, SwapRequest, Invoice, Notice, Enquiry, Upload,
};
