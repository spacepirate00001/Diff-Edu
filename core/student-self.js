// The signed-in student's own record: id, class, first name, stars, streak, owned shop items. One read (+ one for rewards), kept on the phone.
// The record is also set as the account's only "child" (core/children.js), so the study pages reused from the guardian side show the student's own data.
import { sel, rows } from './api.js';
import { cache, MAX_AGE } from './cache.js';
import { session } from './session.js';
import { kids } from './children.js';

let rec = null, pending = null, coreWait = null, coreRes = null;
const WTABLES = ['students', 'student_rewards'];
export const self = {
  get: () => rec,
  reset() { rec = null; pending = null; coreWait = null; },
  // The saved record from the last visit (3 days at most), at once. The fresh one (load) follows.
  hydrate() {
    const c = cache.get(session.uid(), 'self', { maxAge: MAX_AGE, fresh: true });
    if (c?.v?.id && !rec) { rec = c.v; kids.setSelf(rec); }
  },
  patch(p) { if (rec) { rec = { ...rec, ...p }; cache.set(session.uid(), 'self', rec, WTABLES); } },
  // The student's id and class as soon as the first read has answered (the rewards read is not waited for): other reads that need the id can start then.
  core() { if (rec) return Promise.resolve(rec); if (!pending) self.load(); return coreWait || Promise.resolve(null); },
  // -> { kind: 'ok' | 'offline' | 'missing' | ..., data, stale }. A student with no linked record (office has not linked the account) gets kind 'missing'.
  load() { return pending ||= run().finally(() => { pending = null; }); },
};
async function run() {
  const uid = session.uid();
  coreWait = new Promise(r => { coreRes = r; });
  const done = v => { coreRes?.(v); coreRes = null; };
  const guess = cache.get(uid, 'self')?.v?.id;   // the last known id lets the rewards read start together with the first one
  const rewards = id => sel('student_rewards', `select=stars,streak_days,owned,avatar,theme&student_id=eq.${id}`);
  const guessed = guess ? rewards(guess) : null;
  const st = await sel('students', `select=id,class_level,roll,batch:batches(shift),profile:profiles!students_profile_id_fkey(full_name)&active=is.true&profile_id=eq.${uid}&limit=1`);
  if (st.kind === 'ok') {
    const s = rows(st)[0];
    if (!s) { rec = null; kids.setSelf(null); done(null); return { kind: 'missing' }; }
    done({ id: s.id, class_level: s.class_level, roll: s.roll, name: String(s.profile?.full_name || 'শিক্ষার্থী').trim() });
    const rr = guessed && guess === s.id ? await guessed : await rewards(s.id);
    const w = (rr.kind === 'ok' && rows(rr)[0]) || {};
    rec = { id: s.id, name: String(s.profile?.full_name || 'শিক্ষার্থী').trim(), class_level: s.class_level, roll: s.roll, shift: s.batch?.shift || null,
      stars: w.stars || 0, streak_days: w.streak_days || 0, owned: w.owned || [], avatar: w.avatar || null, theme: w.theme || null };
    cache.set(uid, 'self', rec, WTABLES); kids.setSelf(rec);
    return { kind: 'ok', data: rec };
  }
  done(null);
  const old = cache.get(uid, 'self');
  if (old) { rec = old.v; kids.setSelf(rec); return { kind: st.kind, data: rec, stale: true }; }
  return { kind: st.kind };
}
export const firstName = full => String(full || '').trim().split(/\s+/)[0] || '';
