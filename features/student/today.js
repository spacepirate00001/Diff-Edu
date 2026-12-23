// The student's "আজ": sky header, then the student's own day in student voice. Real sources: rpc today_student (homework left, next exam, stars),
// attendance + class_ratings (today, week, 7-day trend). A teacher note and "next class" are drawn only when the server sends them (today_student.preview).
import { h } from '../../ui/dom.js';
import { skyHeader, skyButtons, firstName } from '../today/today.js';
import { stateCard, loading, offlineState, errorState, staleBanner } from '../../ui/states.js';
import { sel, rpc, request, rows } from '../../core/api.js';
import { toast } from '../../ui/toast.js';
import { cache, MAX_AGE } from '../../core/cache.js';
import { session } from '../../core/session.js';
import { sky } from '../../core/sky.js';
import { self } from '../../core/student-self.js';
import { bn, dhakaDay, clockText } from '../../core/bn.js';
import { loadPreviewInputs } from '../study/data.js';
import { derivePreview, addDays } from '../study/calc.js';
import { deriveNudges } from '../today/extras.js';
import { me, noRecState } from './common.js';
import { progressLine } from './logic.js';
import { heroCard, nextClassCard, homeworkCard, examCard, weekCard, trendCard, starsCard, nudgeCard, askButton } from './cards.js';

const dueLabel = (d, today) => (!d ? 'দিনের মধ্যে' : d === today ? 'আজ জমা' : d === addDays(today, 1) ? 'কাল জমা' : 'জমা দিতে হবে');
// Pure: the server's answers -> what the cards draw. `att` rows may be empty. Tested.
export function buildToday({ t, att, ratings, now = Date.now() }) {
  const today = dhakaDay(now), pv = derivePreview(att, ratings, now), row = att.find(r => r.date === today);
  const status = row ? (row.check_in ? 'present' : 'absent') : 'none';
  const sv = t?.preview || {};
  const tasks = (t?.tasks || []).slice(0, 3).map(x => ({ title: x.title, due_label: dueLabel(x.due_date, today) }));
  const streak = t?.rewards?.streak_days ?? pv.streak_days;
  const exam = t?.next_exam || null;
  return {
    today: { status, arrived_at: status === 'present' ? clockText(row.check_in) : null, score: pv.score ?? sv.score ?? null, score_max: pv.score_max, note: sv.teacher_note || null },
    week: pv.week, trend: pv.trend, streak, tasks, exam, next_class: sv.next_class || null, stars: t?.rewards?.stars ?? 0,
    nudges: deriveNudges({ homework: (t?.tasks || []).map(x => ({ title: x.title, due_date: x.due_date, done: false })), streak, exams: exam ? [{ exam_date: exam.exam_date }] : [], today }),
  };
}

export function studentToday(ctx) {
  const cards = h('div', { class: 'v6-cards', id: 'st-cards', 'aria-live': 'polite' });
  const root = h('div', { class: 'today-root' }, skyHeader({ child: false, actions: skyButtons(ctx) }), cards);
  const uid = session.uid();
  let dead = false, run = 0, ask = null, shown = null;
  const paint = () => { if (!ctx.me) return; window.TodayV7?.paintSky?.(firstName(ctx.me.full_name)); };
  const off = sky.subscribe(paint);
  import('../diffy/diffy-chat.js').then(m => { if (m.diffyAvailable() && !dead) { ask = () => m.openDiffy({ ctx, kid: self.get(), student: true }); shown = null; go(true); } });

  async function load() {
    // today_student does not need the student's id: it starts now, together with the first read of the record; the week and trend reads start the moment the id is known
    const tP = rpc('today_student');
    const core = await self.core();
    if (!core && !await me()) return { kind: 'noself' };
    const rec = core || self.get();
    const [t, pv, md] = await Promise.all([tP, loadPreviewInputs(rec.id), sel('mood_checkins', `select=mood&student_id=eq.${rec.id}&day=eq.${dhakaDay()}`)]);
    if (t.kind !== 'ok' && pv.kind !== 'ok') return { kind: t.kind === 'offline' || pv.kind === 'offline' ? 'offline' : 'error' };
    const moodSaved = md.kind === 'ok' ? (rows(md)[0]?.mood ?? null) : null;
    const data = buildToday({ t: t.kind === 'ok' ? t.data : null, att: pv.kind === 'ok' ? pv.data.att : [], ratings: pv.kind === 'ok' ? pv.data.ratings : [] });
    data.mood = moodSaved;
    data.studentId = rec.id;
    cache.set(uid, 'stoday', data, ['attendance', 'class_ratings', 'homework', 'homework_done', 'exams', 'student_rewards']);
    return { kind: 'ok', data };
  }
  function moodCard(d) {
    if (!d.studentId) return null;
    const EMOJI = ['😢', '😟', '😐', '🙂', '😄'];
    const BN = ['খুব খারাপ', 'মন খারাপ', 'মোটামুটি', 'ভালো', 'দারুণ'];
    let picked = d.mood ?? null, sentNote = false;
    const box = h('section', { class: 'v6-card', style: 'background:var(--de-brand-soft)' });
    const saveMood = async (m, note) => {
      await request('POST', '/rest/v1/mood_checkins?on_conflict=student_id,day&select=mood', {
        coaching_id: ctx.me.coaching_id, student_id: d.studentId, day: dhakaDay(), mood: m, note: note || null,
      }, { prefer: 'return=representation,resolution=merge-duplicates' });
    };
    const paintMood = () => {
      if (picked == null) {
        box.replaceChildren(
          h('span', { class: 'de-row__title', text: 'আজ তোমার মন কেমন?' }),
          h('div', { style: 'display:flex;justify-content:space-between;gap:4px;margin-top:8px' }, ...EMOJI.map((e, i) => h('button', {
            type: 'button', class: 'de-btn de-btn--text', style: 'flex:1;min-width:0;padding:6px 2px;flex-direction:column;gap:2px',
            onclick: () => { picked = i + 1; d.mood = picked; paintMood(); saveMood(picked, ''); },
          }, h('span', { style: 'font-size:26px;line-height:1.1', text: e }), h('span', { style: 'font-size:10px;color:var(--de-ink-muted)', text: BN[i] })))));
      } else {
        const ta = picked <= 2 && !sentNote ? h('textarea', { class: 'de-field__input', rows: '2', maxlength: '200', placeholder: 'চাইলে লিখো কী হয়েছে (শুধু তোমার শিক্ষক ও পরিচালক দেখবেন)', style: 'margin-top:8px' }) : null;
        const btn = ta ? h('button', {
          class: 'de-btn de-btn--primary', type: 'button', text: 'পাঠাও', style: 'margin-top:8px',
          onclick: async () => { const v = ta.value.trim(); if (!v) return; sentNote = true; paintMood(); await saveMood(picked, v); toast('শিক্ষককে জানানো হয়েছে'); },
        }) : null;
        box.replaceChildren(
          h('div', { style: 'display:flex;align-items:center;gap:10px' },
            h('span', { style: 'font-size:28px', text: EMOJI[picked - 1] || '🙂' }),
            h('span', { class: 'de-row__title', text: picked <= 2 ? 'মন খারাপ লাগছে? শিক্ষকরা তোমার পাশে আছেন।' : 'জানানোর জন্য ধন্যবাদ!' })),
          ta, btn);
      }
    };
    paintMood();
    return box;
  }
  function draw(d, stale) {
    const askFn = ask ? () => ask() : null;
    cards.replaceChildren(...[stale ? staleBanner(stale, cache.get(uid, 'stoday')?.at) : null, heroCard(d.today, d.streak, { onAsk: askFn }),
      moodCard(d),
      d.next_class ? nextClassCard(d.next_class) : null, homeworkCard(d.tasks, () => ctx.go('/learn/homework')), d.exam ? examCard(d.exam, () => ctx.go('/learn/revision')) : null,
      weekCard(d.week, d.streak), d.trend.some(x => x.score != null) ? trendCard(d.trend) : null, starsCard(d.stars, progressLine(d.stars), () => ctx.go('/play')),
      d.nudges.length ? nudgeCard(d.nudges) : null, askFn ? askButton(askFn) : null].filter(Boolean));
  }
  async function go(quiet) {
    const me0 = ++run;
    const hit = cache.get(uid, 'stoday', { maxAge: MAX_AGE, fresh: true, sameDay: true });   // saved today, and never older than this phone's own last write
    if (!quiet && !(quiet === undefined && hit)) cards.replaceChildren(loading(3));
    const old = (hit || cache.get(uid, 'stoday'))?.v;
    if (quiet === undefined && hit) { shown = JSON.stringify(hit.v); draw(hit.v); }   // the last copy shows at once, the fresh one replaces it
    const r = await load();
    if (dead || me0 !== run) return;
    if (r.kind === 'ok') { const sig = JSON.stringify(r.data); if (sig !== shown) { shown = sig; draw(r.data); } return; }   // the same answer: nothing is redrawn
    shown = null;
    if (r.kind === 'noself') return cards.replaceChildren(noRecState(() => go()));
    if (old) return draw(old, r.kind === 'offline' ? 'offline' : 'error');
    cards.replaceChildren(r.kind === 'offline' ? offlineState(() => go()) : errorState(() => go()));
  }
  go();
  return { node: root, chrome: 'sky', onMount: paint, destroy() { dead = true; off(); } };
}
export { stateCard };
