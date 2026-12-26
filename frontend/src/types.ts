export type Role = 'resident' | 'warden' | 'super_admin';
export type Status = 'applicant' | 'seeking_room' | 'allocated' | 'inactive';
export interface Me {
  id: string; name: string; email: string; role: Role; gender: 'male' | 'female' | null; status: Status; profileDone: boolean; mustChangePassword?: boolean;
  hostel: { id: string; name: string; slug: string; plan: string; type: string } | null;
}
export interface Occupancy { rooms: number; beds: number; taken: number; free: number; promised: number; types: { capacity: number; rooms: number; beds: number; free: number }[] }
export interface Hostel {
  id: string; slug: string; name: string; nameHi?: string; type: 'boys' | 'girls' | 'mixed'; city: string; status: 'active' | 'closed';
  reservedFor: string | null; established?: string; description?: string; photos: string[]; facilities: string[];
  fees: { annual: number; deposit: number }; occupancy: Occupancy;
  mess?: { name?: string; incharge?: string; phone?: string; monthlyFee?: number; mealTypes?: string[]; timings?: { breakfast?: string; lunch?: string; dinner?: string }; photos?: string[] };
}
export interface HostelDetail extends Hostel {
  address?: string; rules: string[]; landmarks: string[]; minDistanceKm: number; warden?: { name?: string; phone?: string; email?: string };
}
export interface Notice { _id: string; title: string; body: string; type: string; important: boolean; createdAt: string }
export interface Pair { a: string; b: string; score: number; tags: string[]; cautions: string[]; clash?: boolean; risk?: number | null }
export interface Room {
  id: string; number: string; floor: number; capacity: number; gender: string; status: 'available' | 'maintenance';
  occupants: { id: string; name: string; course?: string }[]; score: number | null; risk: number | null; pairs: Pair[]; clash: boolean; unanswered: number;
}
export interface Weights { sleep: number; workShift: number; workHours: number; cleanliness: number; noise: number; sports: number }
export interface Answers {
  smokes: boolean; acceptsSmoker: boolean; drinks: boolean; acceptsDrinker: boolean; sleep: number; shift: number; hours: number;
  cleanliness: number; noise: number; sports: string[]; bio: string; roomType: number;
}
export type BillStatus = 'due' | 'submitted' | 'paid' | 'cancelled' | 'refunded';
export interface Invoice { _id: string; id?: string; title: string; amount: number; dueOn: string; kind: 'fee' | 'deposit'; status: BillStatus; paymentRef?: string; paidAt?: string; note?: string; student?: { _id: string; name: string } | null }
export interface Ticket { _id: string; id: string; category: string; subject: string; body: string; roomNumber?: string; status: 'open' | 'in_progress' | 'resolved'; reply?: string; createdAt: string; student?: { _id: string; name: string; phone?: string } | null }
export interface Swap { _id: string; id: string; reason: string; details: string; fromRoom?: string; toRoom?: string; status: 'pending' | 'approved' | 'declined' | 'cancelled'; note?: string; createdAt: string; student?: { _id: string; name: string; phone?: string } | null }
