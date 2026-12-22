// "পরীক্ষার রুটিন" (admin + teacher): every class's exams by date.
// Admin changes date, title (time), full marks and subject, moves a whole day (postponed exams), deletes (warns when marks exist), adds new exams,
// and sends the updated routine to everyone as a notice. Teachers can view and add. Server: exam-routine.sql.
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { openSheet } from '../../ui/sheet.js';
import { confirmBox } from '../../ui/dialog.js';
import { toast } from '../../ui/toast.js';
import { saveBar } from '../../ui/savebar.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { icon } from '../../ui/icons.js';
import { session } from '../../core/session.js';
import { bn, ascii, DAYS, dhakaParts, shortDate } from '../../core/bn.js';
import { sendNotice } from '../teacher/data.js';
import { LEVELS, TITLE_MAX, validateExam } from './logic.js';
import { loadRoutineExams, loadSubjects, createExam, moveExams, updateExam, deleteExam, today } from './data.js';

const num = v => bn(Number.isInteger(+v) ? String(+v) : String(+v));
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekdayBn = iso => DAYS[dhakaParts(iso + 'T00:00:00+06:00').wd] || '';
const dateLabel = iso => shortDate(iso + 'T00:00:00+06:00');

function examError(res) {
  const m = String(res?.data?.message || res?.data?.error || '');
  if (/full marks below given marks/i.test(m)) return 'দেওয়া নম্বরের চেয়ে পূর্ণমান কম রাখা যাবে না।';
  if (/bad full marks/i.test(m)) return 'পূর্ণমান ১ থেকে ১০০০ এর মধ্যে দিন।';
  if (/title required/i.test(m)) return 'পরীক্ষার নাম লিখুন।';
  if (/admin only/i.test(m)) return 'শুধু অ্যাডমিন পরীক্ষা বদলাতে পারেন।';
  if (res?.kind === 'offline') return 'ইন্টারনেট সংযোগ পাওয়া যায়নি।';
  return 'সংরক্ষণ হয়নি। আবার চেষ্টা করুন।';
}

function buildRoutineNoticeBody(exams) {
  const byDate = new Map();
  for (const e of exams) {
    if (!e.exam_date) continue;
    (byDate.get(e.exam_date) || byDate.set(e.exam_date, []).get(e.exam_date)).push(e);
  }
  const lines = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, list]) => {
    const groups = new Map();
    for (const e of list) {
      const k = `${e.subject_name || ''}\u0000${e.title}`;
      (groups.get(k) || groups.set(k, []).get(k)).push(e);
    }
    const items = [...groups.entries()].map(([k, rows]) => {
      const [subj, title] = k.split('\u0000');
      const cls = [...new Set(rows.map(r => r.class_level))].sort((a, b) => a - b).map(bn).join(', ');
      const m = /\((.+)\)/.exec(title);
      return `ক্লাস ${cls} ${subj}${m ? ` (${m[1]})` : ''}`.trim();
    }).join('; ');
    return `${dateLabel(d)} (${weekdayBn(d)}): ${items}`;
  });
  return `${lines.join('\n')}\n\nআদেশক্রমে - পরিচালক`;
}

export function examRoutinePage(ctx) {
  const isAdmin = ctx.me?.role === 'admin';
  let classFilter = null, showPast = false;
  const fromDate = () => (showPast ? addDays(today(), -60) : today());

  return dataPage({
    key: null,
    load: () => loadRoutineExams(fromDate()),
    isEmpty: () => false,
    draw: (all, reload) => {
      const box = h('div', { class: 'tc-page' });
      const clsChips = h('div'), rangeChips = h('div');

      const paint = () => {
        clsChips.replaceChildren(chipRow('কোন ক্লাস', [
          chip('সব ক্লাস', classFilter == null, () => { classFilter = null; paint(); }),
          ...LEVELS.map(l => chip('ক্লাস ' + bn(l), classFilter === l, () => { classFilter = l; paint(); })),
        ]));
        rangeChips.replaceChildren(chipRow('সময়', [
          chip('আজ থেকে সামনে', !showPast, () => { showPast = false; reload(); }),
          chip('গত ৬০ দিনসহ', showPast, () => { showPast = true; reload(); }),
        ]));

        const shown = all.filter(e => classFilter == null || e.class_level === classFilter);
        if (!shown.length) {
          box.replaceChildren(stateCard({ kind: 'empty', title: 'এই সময়ে কোনো পরীক্ষা নেই', text: 'দম নেওয়ার সময়।' }));
          return;
        }
        const byDate = new Map();
        for (const e of shown) {
          const d = e.exam_date || '';
          (byDate.get(d) || byDate.set(d, []).get(d)).push(e);
        }
        const sections = [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).flatMap(([date, list]) => {
          const head = h('div', { class: 'tc-row' },
            h('div', { class: 'tc-grow' },
              h('h2', { class: 'tc-h', text: date ? dateLabel(date) : 'তারিখ নেই' }),
              h('p', { class: 'tc-cap', text: `${date ? weekdayBn(date) + ' · ' : ''}${bn(list.length)}টি পরীক্ষা` })),
            isAdmin && date ? h('button', {
              class: 'de-btn de-btn--secondary', type: 'button', text: 'দিন বদলান',
              onclick: () => moveDaySheet(date, classFilter, reload),
            }) : null);
          const cards = h('div', { class: 'de-card' },
            h('ul', { class: 'tc-list' }, ...list.map(e => h('li', {},
              h('button', {
                class: 'de-row more-row', type: 'button', disabled: !isAdmin,
                onclick: () => isAdmin && editExamSheet(e, reload),
              },
                h('span', { class: 'de-row__main' },
                  h('span', { class: 'de-row__title', text: `ক্লাস ${bn(e.class_level)} · ${e.subject_name || 'বিষয় নেই'}` }),
                  h('span', { class: 'de-row__sub', text: `${e.title} · পূর্ণমান ${num(e.full_marks)}${e.marked > 0 ? ` · ${bn(e.marked)} জনের নম্বর দেওয়া` : ''}` })),
                isAdmin ? icon('chev') : null)))));
          return [head, cards];
        });
        box.replaceChildren(...sections);
      };

      const addBtn = h('button', {
        class: 'de-btn de-btn--primary', type: 'button',
        onclick: () => {
          if (classFilter == null) return toast('নতুন পরীক্ষা যোগ করতে উপরে একটি ক্লাস বাছুন।');
          newExamSheet(classFilter, reload);
        },
      }, icon('plus'), 'নতুন পরীক্ষা যোগ করুন');

      const noticeBtn = isAdmin ? h('button', {
        class: 'de-btn de-btn--secondary', type: 'button',
        text: 'হালনাগাদ রুটিন নোটিশে পাঠান',
        onclick: async () => {
          const upcoming = all.filter(e => e.exam_date && e.exam_date >= today());
          if (!upcoming.length) return toast('সামনে কোনো পরীক্ষা নেই, নোটিশ পাঠানো হয়নি।');
          if (!await confirmBox({ title: 'রুটিন নোটিশে পাঠাবেন?', text: 'সামনের সব পরীক্ষার রুটিন সবার ইনবক্সে নোটিশ হিসেবে চলে যাবে।', ok: 'হ্যাঁ, পাঠান' })) return;
          noticeBtn.disabled = true;
          const st = await sendNotice({ title: 'পরীক্ষার রুটিন (হালনাগাদ)', body: buildRoutineNoticeBody(upcoming), audience: 'all', class_level: null });
          noticeBtn.disabled = false;
          if (st === 'failed' || st === 'rejected') return saveBar.show(st);
          saveBar.show(st, { text: st === 'saved' ? 'নোটিশ গেছে। সবাই হোমের নোটিশ বোর্ডে দেখতে পাবেন।' : undefined });
        },
      }) : null;

      paint();
      return h('div', { class: 'tc-page' }, clsChips, rangeChips, addBtn, noticeBtn, box);
    },
  });
}

function newExamSheet(level, reload) {
  let subject = '', subjects = [];
  const title = field({ label: 'পরীক্ষার নাম ও সময়', maxlength: TITLE_MAX, help: 'যেমন: মডেল টেস্ট ২ (বিকাল ৩:৪৫)' });
  const full = field({ label: 'পূর্ণমান', inputmode: 'numeric', value: '100' });
  const date = field({ label: 'পরীক্ষার তারিখ', type: 'date', value: today() });
  const subBox = h('div'), go = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'পরীক্ষা যোগ করুন' });
  const drawSub = () => subBox.replaceChildren(subjects.length ? chipRow('বিষয় (ঐচ্ছিক)', subjects.map(s => chip(s.name_bn || s.name, s.id === subject, () => { subject = subject === s.id ? '' : s.id; drawSub(); }))) : '');
  loadSubjects(level).then(r => { if (r.kind === 'ok') { subjects = r.data; drawSub(); } });
  const sheet = openSheet({ title: `নতুন পরীক্ষা · ক্লাস ${bn(level)}`, content: h('div', { class: 'sheet-col' }, subBox, title.el, full.el, date.el, go) });
  go.addEventListener('click', async () => {
    const v = validateExam({ title: title.input.value, class_level: level, full_marks: full.input.value, exam_date: date.input.value, subject_id: subject }, today());
    title.error(v.errors.title || ''); full.error(v.errors.full_marks || ''); date.error(v.errors.exam_date || '');
    if (!v.ok) return;
    go.disabled = true; go.textContent = 'একটু অপেক্ষা…';
    const r = await createExam(v.value);
    go.disabled = false; go.textContent = 'পরীক্ষা যোগ করুন';
    if (r.state === 'failed' || r.state === 'rejected') return saveBar.show(r.state, { onRetry: () => go.click() });
    sheet.close(); toast('পরীক্ষা যোগ হয়েছে।'); reload();
  });
}

function moveDaySheet(from, classFilter, reload) {
  const to = field({ label: 'নতুন তারিখ', type: 'date', value: from });
  const go = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'দিন বদলান' });
  const sheet = openSheet({ title: `${dateLabel(from)} (${weekdayBn(from)})`, content: h('div', { class: 'sheet-col' },
    h('p', { class: 'tc-cap', text: classFilter ? `এই দিনের ক্লাস ${bn(classFilter)}-এর সব পরীক্ষা নতুন তারিখে সরবে।` : 'এই দিনের সব পরীক্ষা নতুন তারিখে সরবে।' }),
    to.el, go) });
  go.addEventListener('click', async () => {
    const target = to.input.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) return to.error('তারিখ ঠিক নেই');
    if (target === from) return sheet.close();
    go.disabled = true; go.textContent = 'একটু অপেক্ষা…';
    const r = await moveExams(from, target, classFilter ? [classFilter] : null);
    go.disabled = false; go.textContent = 'দিন বদলান';
    if (r.kind !== 'ok') return toast(examError(r));
    sheet.close();
    toast(`${bn(r.data)}টি পরীক্ষা ${dateLabel(target)} এ সরানো হয়েছে।`);
    reload();
  });
}

function editExamSheet(e, reload) {
  const date = field({ label: 'তারিখ', type: 'date', value: e.exam_date || today() });
  const title = field({ label: 'নাম ও সময়', value: e.title || '', maxlength: TITLE_MAX, help: 'যেমন: মডেল টেস্ট ২০২৬ (বিকাল ৩:৪৫)' });
  const subject = field({ label: 'বিষয়', value: e.subject_name || '', maxlength: 60 });
  const full = field({ label: 'পূর্ণমান', value: String(e.full_marks ?? ''), inputmode: 'decimal', maxlength: 6 });
  const save = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সংরক্ষণ' });
  const del = h('button', { class: 'de-btn de-btn--secondary', type: 'button' }, icon('trash'), 'মুছুন');
  const sheet = openSheet({ title: `ক্লাস ${bn(e.class_level)} · পরীক্ষা বদলান`, content: h('div', { class: 'sheet-col' }, date.el, title.el, subject.el, full.el, save, del) });

  save.addEventListener('click', async () => {
    const t = title.input.value.trim();
    const fVal = Number(ascii(full.input.value));
    title.error(!t ? 'পরীক্ষার নাম লিখুন।' : '');
    full.error(!(fVal >= 1 && fVal <= 1000) ? 'পূর্ণমান ১ থেকে ১০০০ এর মধ্যে দিন।' : '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date.input.value)) return date.error('তারিখ ঠিক নেই');
    date.error('');
    if (!t || !(fVal >= 1 && fVal <= 1000)) return;
    save.disabled = del.disabled = true;
    const r = await updateExam({ id: e.id, date: date.input.value, title: t, full_marks: fVal, subject: subject.input.value.trim() });
    save.disabled = del.disabled = false;
    if (r.kind !== 'ok') return toast(examError(r));
    sheet.close(); toast('সংরক্ষিত হয়েছে।'); reload();
  });

  del.addEventListener('click', async () => {
    const warn = e.marked > 0
      ? `সতর্কতা: এই পরীক্ষায় ${bn(e.marked)} জনের নম্বর দেওয়া আছে। মুছলে নম্বরগুলোও মুছে যাবে, আর ফেরত আনা যাবে না।`
      : 'পরীক্ষাটি মুছে যাবে, আর ফেরত আনা যাবে না।';
    if (!await confirmBox({ title: 'পরীক্ষা মুছবেন?', text: warn, ok: 'নিশ্চিত, মুছুন', cancel: 'না, থাক', danger: true })) return;
    save.disabled = del.disabled = true;
    const r = await deleteExam(e.id, e.marked > 0);
    save.disabled = del.disabled = false;
    if (r.kind !== 'ok') return toast(examError(r));
    sheet.close(); toast('পরীক্ষা মুছে ফেলা হয়েছে।'); reload();
  });
}
