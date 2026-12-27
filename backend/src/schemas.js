const { z } = require('zod');

const text = (max, what) => z.string({ required_error: `Enter ${what}.` }).trim().min(1, `Enter ${what}.`).max(max, `Keep ${what} under ${max} characters.`);
const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id.');
const roomType = z.number().int().min(0).max(4);
const email = z.string({ required_error: 'Enter your email.' }).trim().toLowerCase().email('Enter a valid email address.').max(200);
// bcrypt ignores anything past 72 bytes, so refuse it rather than silently truncate.
const password = z.string().min(8, 'Use at least 8 characters for the password.')
  .refine((s) => Buffer.byteLength(s) <= 72, 'Use a password shorter than 72 characters.');
const phone = z.string().trim().regex(/^[+\d][\d\s-]{7,16}$/, 'Enter a valid phone number.');
const category = z.enum(['General', 'OBC', 'SC/ST'], { message: 'Choose a category.' });
const gender = z.enum(['male', 'female'], { message: 'Choose which hostels you can live in.' });
const step = z.union([z.literal(0), z.literal(0.5), z.literal(1)]);
const w = z.number().min(0).max(1);
const image = (what) => z.string({ message: `Add a photo of ${what}.` }).min(1, `Add a photo of ${what}.`).max(2_100_000, 'That image is too large. Use one under 1.5 MB.');
const note = z.string().trim().max(500).default('');
const rupees = z.number().min(0).max(1e6);
const line = (max) => z.string().trim().max(max);
const lines = z.array(line(120).min(1)).max(40);

const SPORTS = ['cricket', 'badminton', 'football', 'kabaddi', 'volleyball', 'table tennis', 'chess', 'gym', 'yoga', 'running', 'music', 'reading', 'gaming', 'movies', 'art', 'cooking'];

module.exports = {
  z, id, SPORTS,
  register: z.object({ name: text(80, 'your name'), email, password, gender, phone: phone.optional().or(z.literal('')) }),
  login: z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) }),
  changePassword: z.object({ current: z.string().max(200), next: password }),
  eligibility: z.object({ gender, category, distanceKm: z.number({ message: 'Enter the distance in km.' }).min(0).max(5000) }),
  enquiry: z.object({ name: text(80, 'your name'), email, phone: phone.optional().or(z.literal('')), topic: text(60, 'a topic'), message: text(2000, 'a message') }),
  application: z.object({
    hostelId: id, roomType, category, distanceKm: z.number().min(0).max(5000),
    idProof: image('your university ID or admission letter'), addressProof: image('your address proof'),
  }),
  profile: z.object({
    smokes: z.boolean(), acceptsSmoker: z.boolean(), drinks: z.boolean(), acceptsDrinker: z.boolean(),
    sleep: step, shift: step, noise: step, hours: z.number().int().min(4).max(14), cleanliness: z.number().int().min(1).max(5),
    sports: z.array(z.enum(SPORTS)).max(8, 'Pick up to 8.'), bio: z.string().trim().max(400, 'Keep this under 400 characters.'),
    roomType,
  }),
  ticket: z.object({ category: z.enum(['maintenance', 'cleaning', 'internet', 'mess', 'roommate', 'other']), subject: text(120, 'a short title'), body: text(2000, 'some details'), aboutId: id.nullish() }),
  swap: z.object({ aboutId: id.nullish(), reason: z.enum(['roommate', 'room', 'medical', 'other']), details: text(1000, 'some details') }),
  rating: z.object({ userId: id, rating: z.number().int().min(1).max(5) }),
  payment: z.object({ paymentRef: text(60, 'the payment reference') }),
  bio: z.object({ text: text(400, 'something about yourself') }),
  decision: z.object({ approve: z.boolean(), note }),
  swapDecision: z.object({ approve: z.boolean(), roomId: id.optional(), exchangeWith: id.optional(), note }),
  exchange: z.object({ userA: id, userB: id }),
  checkout: z.object({ userIds: z.array(id).min(1).max(500) }),
  importRows: z.object({ rows: z.array(z.unknown()).min(1).max(50) }),
  importRow: z.object({
    name: text(80, 'a name'), email, phone: phone.optional().or(z.literal('')), course: line(80).default(''), room: line(12).default(''), gender: gender.optional(),
  }),
  billAction: z.object({ action: z.enum(['paid', 'due', 'cancelled', 'refunded']), note, paymentRef: line(60).default('') })
    .refine((o) => o.action === 'paid' || o.note, { message: 'Say why. The student will see it.', path: ['note'] }),
  bills: z.object({ status: z.enum(['due', 'submitted', 'paid', 'cancelled', 'refunded']), page: z.coerce.number().int().min(0).max(10000).default(0), q: line(80).default('') }),
  accountReset: z.object({ email }),
  newWarden: z.object({ name: text(80, "the warden's name"), email }),
  ticketUpdate: z.object({ status: z.enum(['open', 'in_progress', 'resolved']), reply: z.string().trim().max(1000).optional() }),
  room: z.object({ number: text(12, 'a room number'), floor: z.number().int().min(0).max(30), capacity: z.number().int().min(1).max(4), gender: gender.optional() }),
  roomPatch: z.object({ number: text(12, 'a room number').optional(), floor: z.number().int().min(0).max(30).optional(), status: z.enum(['available', 'maintenance']).optional(), capacity: z.number().int().min(1).max(4).optional() }),
  assign: z.object({ userId: id, roomId: id }),
  plan: z.object({ assignments: z.array(z.object({ userId: id, roomId: id })).min(1).max(400) }),
  weights: z.object({ sleep: w, workShift: w, workHours: w, cleanliness: w, noise: w, sports: w })
    .refine((o) => Object.values(o).some((v) => v > 0), 'At least one trait must count.'),
  invoice: z.object({ userId: id.optional(), title: text(100, 'a title'), amount: z.number().positive('Enter an amount.').max(1e6), dueOn: z.coerce.date({ message: 'Choose a due date.' }) }),
  notice: z.object({
    title: text(140, 'a title'), body: text(3000, 'the notice'), important: z.boolean().default(false),
    type: z.enum(['announcement', 'admission', 'mess', 'payment', 'event', 'maintenance']),
  }),
  hostel: z.object({
    name: text(100, 'the hostel name'), type: z.enum(['boys', 'girls', 'mixed']), city: text(60, 'the city'),
    description: z.string().trim().max(1000).default(''), annualFee: z.number().min(0).max(1e6), deposit: z.number().min(0).max(1e6),
    floors: z.number().int().min(1).max(10), roomsPerFloor: z.number().int().min(1).max(60), capacity: z.number().int().min(1).max(4),
    wardenName: text(80, "the warden's name"), wardenEmail: email, wardenPassword: password,
  }),
  // Strict: a field this does not know is an error, never a change that silently did not happen.
  hostelPatch: z.object({
    status: z.enum(['active', 'closed']), plan: z.enum(['basic', 'pro']), name: text(100, 'the hostel name'), description: line(1000),
    annualFee: rupees, deposit: rupees, minDistanceKm: z.number().min(0).max(5000), facilities: lines, rules: lines,
    wardenName: line(80), wardenPhone: line(20), wardenEmail: line(200),
    messFee: rupees, messIncharge: line(80), messPhone: line(20), breakfast: line(40), lunch: line(40), dinner: line(40),
  }).partial().strict(),
};
