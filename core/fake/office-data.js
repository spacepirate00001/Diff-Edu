// Fake tables for step 6 (fake mode only): fees (+ record_payment, generate_monthly_fees), teachers' class logs, pay rates, honorarium payments,
// admission inquiries (with the 69 status columns) and notices (archive / delete). Shapes follow the live tables (see features/office/data.js).
// URL switches: &office=empty (nothing anywhere). State lives in mem (per page load).
import { dhakaDay } from '../bn.js';
import { ROSTER } from './teacher-data.js';

const ok = (data, status = 200) => ({ status, data });
const eqv = (q, k) => { const v = q.get(k); return v && v.startsWith('eq.') ? v.slice(3) : null; };
const bound = (q, k, op) => { const g = q.getAll(k).find(x => x.startsWith(op + '.')); return g ? g.slice(op.length + 1) : null; };
const monthOf = (iso, back) => { const [y, m] = iso.split('-').map(Number); const t = y * 12 + (m - 1) - back; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}-01`; };
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const PEOPLE = [{ id: 'p1', full_name: 'তাসনিম আক্তার', login_id: 'tasnim6', role: 'student', phone: null, students: [{ id: 'k1', class_level: 6, roll: '5', active: true }] }, { id: 'p2', full_name: 'রুবিনা বেগম', login_id: '01711223344', role: 'guardian', phone: '01711223344', students: [] }, { id: 'p3', full_name: 'রহিম উদ্দিন', login_id: 'rahim', role: 'teacher', phone: '01811223344', students: [] }];
export const TEACHERS = [{ id: 'u-teacher', full_name: 'রহিম উদ্দিন' }, { id: 'u-t2', full_name: 'সালমা খাতুন' }, { id: 'u-t3', full_name: 'নাসির আহমেদ' }];

export function createOfficeData({ p, now, mem }) {
  const none = p('office') === 'empty';
  const today = () => dhakaDay(now());
  const stu = ROSTER.filter(s => s.class_level === 6 || s.class_level === 7);
  const mkFee = (s, back, i) => { const amount = s.class_level === 6 ? 800 : 1000, paid = back === 0 ? (i % 3 === 0 ? amount : i % 3 === 1 ? 0 : amount / 2) : (i % 4 === 0 ? 0 : amount); return { id: `f-${s.id}-${back}`, student_id: s.id, month: monthOf(today(), back), amount, paid_amount: paid, status: paid >= amount ? 'paid' : paid > 0 ? 'partial' : 'due' }; };
  const o = mem.of = {
    fees: none ? [] : stu.flatMap((s, i) => [0, 1, 2].map(b => mkFee(s, b, i))),
    ledger: new Set(),
    logs: none ? [] : [...Array(9).keys()].map(i => ({ id: 'cl-a' + i, teacher_id: 'u-teacher', day: addDays(today(), -i), label: i % 2 ? 'সকাল · ১ম ক্লাস · ক্লাস ৬' : 'বিকাল · ২য় ক্লাস · ক্লাস ৭' })).concat([...Array(12).keys()].map(i => ({ id: 'cl-b' + i, teacher_id: 'u-t2', day: addDays(today(), -i), label: 'সকাল · ১ম ক্লাস' }))),
    rates: none ? [] : [{ teacher_id: 'u-teacher', per_class: 150 }],
    paid: [],
    inquiries: none ? [] : [
      { id: 'ad1', child_name: 'সাদিয়া ইসলাম', class_level: 6, guardian_name: 'মোসা. রহিমা', phone: '01712345678', preferred_shift: 'morning', note: 'গণিতে দুর্বল, ভর্তি হতে চাই', status: 'new', staff_note: null, handled_at: null, created_at: new Date(now() - 3 * 3600e3).toISOString() },
      { id: 'ad2', child_name: 'আরিফ হোসেন', class_level: 8, guardian_name: null, phone: '01898765432', preferred_shift: 'afternoon', note: null, status: 'called', staff_note: 'রবিবার আসবে বলেছে', handled_at: new Date(now() - 86400e3).toISOString(), created_at: new Date(now() - 4 * 86400e3).toISOString() },
      { id: 'ad3', child_name: 'নূর জাহান', class_level: 5, guardian_name: 'আব্দুল করিম', phone: '017-12', preferred_shift: null, note: null, status: 'new', staff_note: null, handled_at: null, created_at: new Date(now() - 9 * 86400e3).toISOString() },
      { id: 'ad4', child_name: 'তামিম ইকবাল', class_level: 9, guardian_name: 'ইকবাল হোসেন', phone: '01611223344', preferred_shift: 'night', note: null, status: 'admitted', staff_note: null, handled_at: new Date(now() - 5 * 86400e3).toISOString(), created_at: new Date(now() - 12 * 86400e3).toISOString() }],
    periods: none ? [] : [
      { shift: 'afternoon', slot: 1, class_level: 8, teacher_id: 'u-teacher', teacher: { full_name: 'রহিম উদ্দিন' } },
      { shift: 'afternoon', slot: 1, class_level: 6, teacher_id: 'u-t2', teacher: { full_name: 'সালমা খাতুন' } },
      { shift: 'afternoon', slot: 2, class_level: 8, teacher_id: 'u-t2', teacher: { full_name: 'সালমা খাতুন' } },
      { shift: 'night', slot: 1, class_level: null, teacher_id: 'u-teacher', teacher: { full_name: 'রহিম উদ্দিন' } },
    ],
    phoneReqs: none ? [] : [
      { id: 'pr1', student_id: 'k1', guardian_id: 'g1', old_phone: '01711223344', new_phone: '01711223355', owner: 'মা', note: 'নম্বরটা বন্ধ বলছে', student: { roll: '5', profile: { full_name: 'তাসনিম আক্তার' } }, guardian: { full_name: 'রুবিনা বেগম' }, reporter: { full_name: 'রহিম উদ্দিন' }, status: 'pending' },
      { id: 'pr2', student_id: 'k2', guardian_id: 'g2', old_phone: '01811000000', new_phone: null, owner: '', note: null, student: { roll: '12', profile: { full_name: 'রাফি' } }, guardian: { full_name: 'আনোয়ার হোসেন' }, reporter: { full_name: 'সালমা খাতুন' }, status: 'pending' }],
    notices: none ? [] : [
      { id: 'nt1', title: 'শুক্রবার মডেল টেস্ট', body: 'সকাল ৯টায় সবাই সময়মতো আসবে।\nকলম ও প্রবেশপত্র আনবে।', audience: 'all', class_level: null, created_at: new Date(now() - 2 * 3600e3).toISOString(), archived_at: null },
      { id: 'nt2', title: 'বার্ষিক ক্রীড়া', body: 'ক্লাস ৮-এর শিক্ষার্থীদের জন্য।', audience: 'students', class_level: 8, created_at: new Date(now() - 6 * 86400e3).toISOString(), archived_at: null },
      { id: 'nt3', title: 'পুরোনো বিজ্ঞপ্তি', body: 'এটা আর দরকার নেই।', audience: 'guardians', class_level: null, created_at: new Date(now() - 40 * 86400e3).toISOString(), archived_at: new Date(now() - 20 * 86400e3).toISOString() }],
    unknowns: none ? [] : [
      { id: 'unk1', camera: 'Office Gate', seen_at: new Date(now() - 1800e3).toISOString(), thumb_path: 'demo-unk1.jpg', status: 'pending' },
      { id: 'unk2', camera: 'Office Gate', seen_at: new Date(now() - 3600e3).toISOString(), thumb_path: 'demo-unk2.jpg', status: 'pending' }],
    entryLog: none ? [] : [
      { id: 1, person_type: 'student', student_id: 's1', person_id: null, display_name: 'তাসনিম আক্তার', camera: 'Office Gate', seen_at: new Date(now() - 900e3).toISOString(), confidence: 0.94 },
      { id: 2, person_type: 'teacher', student_id: null, person_id: 'gp1', display_name: 'রহিম উদ্দিন', camera: 'Office Gate', seen_at: new Date(now() - 2400e3).toISOString(), confidence: 0.91 },
      { id: 3, person_type: 'guardian', student_id: null, person_id: 'gp2', display_name: 'রুবিনা বেগম', camera: 'Office Gate', seen_at: new Date(now() - 4200e3).toISOString(), confidence: null },
      { id: 4, person_type: 'visitor', student_id: null, person_id: 'gp3', display_name: 'ইলেকট্রিশিয়ান', camera: 'Office Gate', seen_at: new Date(now() - 7200e3).toISOString(), confidence: null }],
    health: none ? [] : [{
      updated_at: new Date(now() - 25e3).toISOString(),
      rss_mb: 312.4,
      clock_synced: true,
      lan_ok: true,
      outbox_pending: 0,
      outbox_rejected: 0,
      cameras_json: { 'Office Gate': 4, 'Classroom 103': 6, 'Classroom 104': 11, 'Classroom 105': 9, 'Classroom 106': 125, 'Classroom 107': 8 },
      tasks_json: { 'Diff Gate': 'Running', 'Sync Worker': 'Ready' },
    }],
    leaves: none ? [] : [
      { id: 'lv1', teacher_id: 'u-teacher', day_from: today(), day_to: addDays(today(), 1), reason: 'পারিবারিক কাজ', status: 'pending', substitute_id: null, admin_note: '', teacher: { full_name: 'রহিম উদ্দিন' }, substitute: null },
    ],
    meetings: none ? [] : [
      { id: 'ms1', teacher_id: 'u-teacher', starts_at: `${today()}T16:00:00+06:00`, minutes: 15, place: 'কোচিং অফিস', booked_by: null, student_id: null, note: null, student: null },
      { id: 'ms2', teacher_id: 'u-t2', starts_at: `${addDays(today(), 1)}T17:00:00+06:00`, minutes: 20, place: 'কোচিং অফিস', booked_by: 'u-guardian', student_id: 'k1', note: 'গণিত নিয়ে কথা', student: { roll: '5', profile: { full_name: 'তাসনিম আক্তার' } } },
    ],
    changeLog: none ? [] : [
      { id: 1, table_name: 'period_attendance', row_key: 's1', student_id: 's1', action: 'update', old_row: { present: false, shift: 'afternoon', slot: 1, day: today() }, new_row: { present: true, shift: 'afternoon', slot: 1, day: today() }, changed_by: 'u-teacher', reason: 'দেরিতে এসেছে', changed_at: new Date(now() - 1800e3).toISOString() },
    ],
    stuReqs: none ? [] : [
      { id: 'sr1', student_id: 's1', new_class_level: 7, new_shifts: ['morning'], note: 'অভিভাবক সকাল ব্যাচে দিতে চান', status: 'pending', admin_note: null, created_at: new Date(now() - 7200e3).toISOString(), student: { class_level: 6, roll: 5, profile: { full_name: 'তাসনিম আক্তার' } }, requester: { full_name: 'রহিম উদ্দিন' } },
    ],
    profReqs: none ? [] : [
      { id: 'pfr1', profile_id: 'p1', about_student_id: 's1', kind: 'phone', message: 'নতুন মোবাইল নম্বর ০১৭১১০০০০৯৯', status: 'pending', admin_note: null, created_at: new Date(now() - 5400e3).toISOString() },
    ],
    reportCards: none ? [] : [
      { id: 'rc1', student_id: 's1', kind: 'weekly', title: 'সাপ্তাহিক রিপোর্ট কার্ড', period_from: addDays(today(), -6), period_to: today(), class_level: 6, rank: 1, class_size: 10, award: 'topper', data: { name: 'তাসনিম আক্তার', score: 88 }, status: 'draft', published_at: null, seen_at: null },
    ],
    reportSettings: [{ due_dow: 5, reminder_time: '17:00', due_time: '21:00', enabled: true }],
  };
  const feeOut = f => { const s = ROSTER.find(x => x.id === f.student_id); return { ...f, student: { class_level: s.class_level, roll: s.roll, profile: { full_name: s.profile.full_name, login_id: s.profile.login_id || 'x' + s.roll, phone: null } } }; };
  const mine = (acc, rows) => (acc.role === 'admin' ? rows : rows.filter(r => r.teacher_id === acc.uid));
  return {
    table(t, q, method, body, acc) {
      switch (t) {
        case 'fees': {
          if (name === 'book_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (!m || m.booked_by) return ok({ message: 'slot taken' }, 400); m.booked_by = acc.uid; m.student_id = body.p_student_id; m.note = body.p_note; return ok(null); }
      if (name === 'cancel_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (m) { m.booked_by = null; m.student_id = null; m.note = null; } return ok(null); }
      if (acc.role !== 'admin') return null;
      if (name === 'pending_profile_requests') return ok(o.profReqs.filter(x => x.status === 'pending').length);
      if (name === 'decide_profile_request') { const r = o.profReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_status; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'decide_student_request') { const r = o.stuReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_approve ? 'approved' : 'rejected'; r.admin_note = body.p_note; } return ok(null); }
          let l = o.fees; const m = eqv(q, 'month'), lt = bound(q, 'month', 'lt');
          if (m) l = l.filter(f => f.month === m);
          if (lt) l = l.filter(f => f.month < lt);
          if ((q.get('status') || '').startsWith('in.')) l = l.filter(f => f.status !== 'paid');
          return ok(m ? l.map(feeOut) : l);
        }
        case 'profiles': if (method === 'PATCH') return ok(null, 204); if ((q.get('role') || '').startsWith('in.')) return ok(none ? [] : PEOPLE); return acc.role === 'admin' && eqv(q, 'role') === 'teacher' ? ok(none ? [] : TEACHERS) : null;
        case 'class_periods': return acc.role === 'admin' ? ok(o.periods) : null;
        case 'staff_public': return acc.role === 'admin' ? ok(TEACHERS.map(t => ({ ...t, role: 'teacher' }))) : null;
        case 'students': return method === 'PATCH' ? ok(null, 204) : null;
        case 'phone_change_requests': return acc.role === 'admin' ? ok(o.phoneReqs.filter(r => r.status === 'pending')) : null;
        case 'class_logs': {
          if (method === 'POST') { const r = body; if (!o.logs.some(x => x.teacher_id === acc.uid && x.day === r.day && x.label === r.label)) o.logs.push({ id: 'cl-' + o.logs.length + '-' + r.day, teacher_id: acc.uid, day: r.day, label: r.label }); return ok(null, 201); }
          if (method === 'DELETE') { o.logs = o.logs.filter(x => x.id !== eqv(q, 'id')); return ok(null, 204); }
          const a = bound(q, 'day', 'gte'), b = bound(q, 'day', 'lt');
          return ok(mine(acc, o.logs).filter(x => (!a || x.day >= a) && (!b || x.day < b) && (!eqv(q, 'teacher_id') || x.teacher_id === eqv(q, 'teacher_id'))).sort((x, y) => y.day.localeCompare(x.day)));
        }
        case 'pay_rates':
          if (method === 'POST') { const i = o.rates.findIndex(r => r.teacher_id === body.teacher_id); if (i >= 0) o.rates[i] = { ...o.rates[i], per_class: body.per_class }; else o.rates.push({ teacher_id: body.teacher_id, per_class: body.per_class }); return ok(null, 201); }
          return ok(mine(acc, o.rates).filter(r => !eqv(q, 'teacher_id') || r.teacher_id === eqv(q, 'teacher_id')));
        case 'honorarium_payments':
          if (method === 'POST') { if (!o.paid.some(x => x.teacher_id === body.teacher_id && x.month === body.month)) o.paid.push({ ...body, paid_at: new Date(now()).toISOString() }); return ok(null, 201); }
          return ok(mine(acc, o.paid).filter(x => (!eqv(q, 'month') || x.month === eqv(q, 'month')) && (!eqv(q, 'teacher_id') || x.teacher_id === eqv(q, 'teacher_id'))));
        case 'admission_inquiries': {
          if (name === 'book_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (!m || m.booked_by) return ok({ message: 'slot taken' }, 400); m.booked_by = acc.uid; m.student_id = body.p_student_id; m.note = body.p_note; return ok(null); }
      if (name === 'cancel_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (m) { m.booked_by = null; m.student_id = null; m.note = null; } return ok(null); }
      if (acc.role !== 'admin') return null;
      if (name === 'pending_profile_requests') return ok(o.profReqs.filter(x => x.status === 'pending').length);
      if (name === 'decide_profile_request') { const r = o.profReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_status; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'decide_student_request') { const r = o.stuReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_approve ? 'approved' : 'rejected'; r.admin_note = body.p_note; } return ok(null); }
          if (method === 'PATCH') { const x = o.inquiries.find(i => i.id === eqv(q, 'id')); if (x) Object.assign(x, body, { handled_at: new Date(now()).toISOString() }); return ok(null, 204); }
          return ok(o.inquiries.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)));
        }
        case 'notices': {
          if (name === 'book_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (!m || m.booked_by) return ok({ message: 'slot taken' }, 400); m.booked_by = acc.uid; m.student_id = body.p_student_id; m.note = body.p_note; return ok(null); }
      if (name === 'cancel_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (m) { m.booked_by = null; m.student_id = null; m.note = null; } return ok(null); }
      if (acc.role !== 'admin') return null;
      if (name === 'pending_profile_requests') return ok(o.profReqs.filter(x => x.status === 'pending').length);
      if (name === 'decide_profile_request') { const r = o.profReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_status; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'decide_student_request') { const r = o.stuReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_approve ? 'approved' : 'rejected'; r.admin_note = body.p_note; } return ok(null); }
          if (method === 'POST') { o.notices.unshift({ id: body.id, title: body.title, body: body.body, audience: body.audience, class_level: body.class_level, created_at: new Date(now()).toISOString(), archived_at: null }); return ok(null, 201); }
          if (method === 'PATCH') { const n = o.notices.find(x => x.id === eqv(q, 'id')); if (n) Object.assign(n, body); return ok(null, 204); }
          return ok(o.notices);
        }
        case 'gate_unknown_faces':
          return acc.role === 'admin' ? ok(o.unknowns.filter(u => !eqv(q, 'status') || u.status === eqv(q, 'status'))) : null;
        case 'gate_entry_log': {
          if (name === 'book_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (!m || m.booked_by) return ok({ message: 'slot taken' }, 400); m.booked_by = acc.uid; m.student_id = body.p_student_id; m.note = body.p_note; return ok(null); }
      if (name === 'cancel_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (m) { m.booked_by = null; m.student_id = null; m.note = null; } return ok(null); }
      if (acc.role !== 'admin') return null;
      if (name === 'pending_profile_requests') return ok(o.profReqs.filter(x => x.status === 'pending').length);
      if (name === 'decide_profile_request') { const r = o.profReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_status; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'decide_student_request') { const r = o.stuReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_approve ? 'approved' : 'rejected'; r.admin_note = body.p_note; } return ok(null); }
          const pt = eqv(q, 'person_type');
          return ok(o.entryLog.filter(e => !pt || e.person_type === pt));
        }
        case 'gate_health':
          return acc.role === 'admin' ? ok(o.health) : null;
        case 'leave_requests': {
          if (method === 'POST') { const row = { id: 'lv-' + Date.now(), ...body, status: 'pending', substitute_id: null, admin_note: '', teacher: { full_name: acc.full_name }, substitute: null }; o.leaves.unshift(row); return ok([row], 201); }
          if (method === 'PATCH') { const x = o.leaves.find(i => i.id === eqv(q, 'id')); if (x) Object.assign(x, body); return ok(x ? [x] : []); }
          if (method === 'DELETE') { o.leaves = o.leaves.filter(i => i.id !== eqv(q, 'id')); return ok(null, 204); }
          return ok(o.leaves.filter(x => (!eqv(q, 'teacher_id') || x.teacher_id === eqv(q, 'teacher_id')) && (!eqv(q, 'status') || x.status === eqv(q, 'status'))));
        }
        case 'meeting_slots': {
          if (method === 'POST') { const row = { id: 'ms-' + Date.now(), ...body, booked_by: null, student_id: null, note: null, student: null }; o.meetings.push(row); return ok([row], 201); }
          if (method === 'DELETE') { o.meetings = o.meetings.filter(i => i.id !== eqv(q, 'id')); return ok(null, 204); }
          return ok(o.meetings);
        }
        case 'change_log': return acc.role === 'admin' ? ok(o.changeLog) : null;
        case 'student_change_requests': {
          if (method === 'POST') { const row = { id: 'sr-' + Date.now(), ...body, status: 'pending', created_at: new Date(now()).toISOString(), student: { class_level: 6, roll: 5, profile: { full_name: 'তাসনিম আক্তার' } }, requester: { full_name: acc.full_name } }; o.stuReqs.unshift(row); return ok([row], 201); }
          if (method === 'DELETE') { o.stuReqs = o.stuReqs.filter(i => i.id !== eqv(q, 'id')); return ok(null, 204); }
          return ok(o.stuReqs.filter(x => !eqv(q, 'status') || x.status === eqv(q, 'status')));
        }
        case 'profile_requests': return acc.role === 'admin' ? ok(o.profReqs.filter(x => !eqv(q, 'status') || x.status === eqv(q, 'status'))) : null;
        case 'report_cards': {
          if (method === 'PATCH') { for (const x of o.reportCards) if ((q.get('id') || '').includes(x.id)) Object.assign(x, body); return ok(o.reportCards); }
          return ok(o.reportCards);
        }
        case 'report_settings':
          if (method === 'POST') { o.reportSettings = [body]; return ok([body], 201); }
          return ok(o.reportSettings);
        default: return null;
      }
    },
    rpc(name, body, acc) {
      if (name === 'book_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (!m || m.booked_by) return ok({ message: 'slot taken' }, 400); m.booked_by = acc.uid; m.student_id = body.p_student_id; m.note = body.p_note; return ok(null); }
      if (name === 'cancel_meeting') { const m = o.meetings.find(x => x.id === body.p_slot_id); if (m) { m.booked_by = null; m.student_id = null; m.note = null; } return ok(null); }
      if (acc.role !== 'admin') return null;
      if (name === 'pending_profile_requests') return ok(o.profReqs.filter(x => x.status === 'pending').length);
      if (name === 'decide_profile_request') { const r = o.profReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_status; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'decide_student_request') { const r = o.stuReqs.find(x => x.id === body.p_id); if (r) { r.status = body.p_approve ? 'approved' : 'rejected'; r.admin_note = body.p_note; } return ok(null); }
      if (name === 'record_payment') {
        const key = [body.p_method, body.p_trx_id, body.p_amount].join('|');
        if (o.ledger.has(key)) return ok('dup');
        for (const a of body.p_allocations) { const f = o.fees.find(x => x.id === a.fee_id); if (!f || f.paid_amount + a.amount > f.amount) return ok({ message: 'allocation is more than the fee due' }, 400); }
        for (const a of body.p_allocations) { const f = o.fees.find(x => x.id === a.fee_id); f.paid_amount += a.amount; f.status = f.paid_amount >= f.amount ? 'paid' : 'partial'; }
        o.ledger.add(key); mem.payments = (mem.payments || []).concat([body]);
        return ok('pay-1');
      }
      if (name === 'generate_monthly_fees') {
        let n = 0; mem.generated = (mem.generated || []).concat([body]);
        for (const s of ROSTER) { if (body.p_class_level && s.class_level !== body.p_class_level) continue; if (o.fees.some(f => f.student_id === s.id && f.month === body.p_month)) continue; o.fees.push({ id: `f-${s.id}-g`, student_id: s.id, month: body.p_month, amount: body.p_amount, paid_amount: 0, status: 'due' }); n++; }
        return ok(n);
      }
      if (name === 'decide_phone_change') { const r = o.phoneReqs.find(x => x.id === body.p_id); if (!r || r.status !== 'pending') return ok({ message: 'already decided' }, 400); if (body.p_approve && !/^01[3-9]\d{8}$/.test(body.p_phone || r.new_phone || '')) return ok({ message: 'no valid number' }, 400); r.status = body.p_approve ? 'approved' : 'rejected'; return ok(null, 204); }
      if (name === 'admin_set_period') {
        const t = body.p_teacher && TEACHERS.find(x => x.id === body.p_teacher); if (body.p_teacher && !t) return ok({ message: 'teacher not found' }, 400);
        o.periods = o.periods.filter(r => !(r.shift === body.p_shift && r.slot === body.p_slot && (r.class_level ?? 0) === (body.p_class ?? 0)));
        if (t) o.periods.push({ shift: body.p_shift, slot: body.p_slot, class_level: body.p_class, teacher_id: t.id, teacher: { full_name: t.full_name } });
        return ok(null, 204);
      }
      if (name === 'set_notice_archived') { const n = o.notices.find(x => x.id === body.p_id); if (!n) return ok({ message: 'not found' }, 400); n.archived_at = body.p_archived ? new Date(now()).toISOString() : null; return ok(null, 204); }
      if (name === 'delete_archived_notice') { const n = o.notices.find(x => x.id === body.p_id); if (!n || !n.archived_at) return ok({ message: 'not in archive' }, 400); o.notices = o.notices.filter(x => x !== n); return ok(null, 204); }
      if (name === 'admin_label_unknown_face') {
        const u = o.unknowns.find(x => x.id === body.p_unknown_id);
        if (!u) return ok({ message: 'unknown face not found' }, 404);
        if (body.p_action === 'ignore') { u.status = 'ignored'; return ok({ status: 'ignored' }); }
        u.status = 'labeled';
        u.label_type = body.p_person_type || 'visitor';
        u.label_student_id = body.p_student_id || null;
        o.entryLog.unshift({ id: o.entryLog.length + 10, person_type: u.label_type, student_id: u.label_student_id, person_id: null, display_name: body.p_display_name || 'অজ্ঞাত', camera: u.camera, seen_at: u.seen_at, confidence: null });
        return ok({ status: 'labeled' });
      }
      return null;
    },
  };
}
