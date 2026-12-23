// "রিপোর্ট কার্ড" (admin): inspect weekly report cards per class (draft/published/seen), publish drafts, and configure reminder settings (report_settings).
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, request, rows } from '../../core/api.js';
import { session } from '../../core/session.js';
import { bn, shortDate } from '../../core/bn.js';
import { LEVELS } from './logic.js';
import { reportWeek, shiftWeek } from '../exams/logic.js';
import { today } from '../exams/data.js';

const DAYS = [[6, 'শনি'], [0, 'রবি'], [1, 'সোম'], [2, 'মঙ্গল'], [3, 'বুধ'], [4, 'বৃহঃ'], [5, 'শুক্র']];
const dayBn = iso => shortDate(iso + 'T00:00:00+06:00');
const timeBn = t => {
  const [hh, mm] = String(t || '17:00').split(':').map(Number);
  const part = hh < 12 ? 'সকাল' : hh < 15 ? 'দুপুর' : hh < 18 ? 'বিকেল' : hh < 20 ? 'সন্ধ্যা' : 'রাত';
  return `${part} ${bn(hh % 12 || 12)}:${bn(String(mm || 0).padStart(2, '0'))}`;
};

export function reportsAdminPage(ctx) {
  let cls = 6, back = 0;

  return dataPage({
    key: null,
    load: async () => {
      const w = shiftWeek(reportWeek(today()), -back);
      const [cRes, sRes, stRes] = await Promise.all([
        sel('report_cards', `select=id,student_id,kind,title,period_from,period_to,class_level,rank,class_size,award,data,status,published_at,seen_at&kind=eq.weekly&class_level=eq.${cls}&period_from=eq.${w.from}&period_to=eq.${w.to}&limit=500`),
        sel('report_settings', 'select=due_dow,reminder_time,due_time,enabled&limit=1'),
        sel('students', `select=id,roll,profile:profiles!students_profile_id_fkey(full_name)&class_level=eq.${cls}&active=is.true&order=roll&limit=500`),
      ]);
      if (cRes.kind !== 'ok') return { kind: cRes.kind === 'offline' ? 'offline' : 'error' };
      const byStu = Object.fromEntries((stRes.kind === 'ok' ? rows(stRes) : []).map(s => [s.id, s]));
      const rs = (sRes.kind === 'ok' && rows(sRes)[0]) || { due_dow: 5, reminder_time: '17:00', due_time: '21:00', enabled: true };
      return { kind: 'ok', data: { week: w, cards: rows(cRes), byStu, settings: rs } };
    },
    isEmpty: () => false,
    draw: (d, reload) => {
      const clsChips = chipRow('ক্লাস', LEVELS.map(l => chip('ক্লাস ' + bn(l), cls === l, () => { cls = l; reload(); })));
      const wkChips = chipRow('কোন সপ্তাহ (শনি – শুক্র)', [0, 1, 2, 3].map(n => chip(n === 0 ? 'এই সপ্তাহ' : n === 1 ? 'গত সপ্তাহ' : `${bn(n)} সপ্তাহ আগে`, back === n, () => { back = n; reload(); })));

      const drafts = d.cards.filter(c => c.status !== 'published');
      const published = d.cards.filter(c => c.status === 'published');
      const seenCount = published.filter(c => !!c.seen_at).length;

      const pubBtn = drafts.length ? h('button', {
        class: 'de-btn de-btn--primary', type: 'button', text: `অভিভাবকদের অ্যাপে প্রকাশ করুন (${bn(drafts.length)}টি খসড়া)`,
        onclick: async () => {
          pubBtn.disabled = true;
          const nowIso = new Date().toISOString();
          const ids = drafts.map(x => x.id).join(',');
          const r = await request('PATCH', `/rest/v1/report_cards?id=in.(${ids})&select=id`, { status: 'published', published_at: nowIso, published_by: session.uid() }, { prefer: 'return=representation' });
          pubBtn.disabled = false;
          if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই।' : 'প্রকাশ করা যায়নি।');
          toast('প্রকাশ হয়ে গেছে। অভিভাবকরা কার্ড দেখে "দেখেছি" চাপবেন।'); reload();
        },
      }) : null;

      // Reminder Settings Card
      let open = false;
      let st = { due_dow: Number(d.settings.due_dow ?? 5), reminder_time: String(d.settings.reminder_time || '17:00').slice(0, 5), due_time: String(d.settings.due_time || '21:00').slice(0, 5), enabled: d.settings.enabled !== false };
      const remWrap = h('section', { class: 'de-card tc-card', style: 'background:var(--de-accent-soft)' });
      const drawRem = () => {
        const dowBox = h('div');
        const drawDow = () => dowBox.replaceChildren(chipRow('দিন', DAYS.map(([k, l]) => chip(l, st.due_dow === k, () => { st = { ...st, due_dow: k }; drawDow(); }))));
        drawDow();
        const remTime = field({ label: 'মনে করানো', type: 'time', value: st.reminder_time });
        const dueTime = field({ label: 'শেষ সময়', type: 'time', value: st.due_time });
        const toggleBtn = h('button', {
          class: 'de-btn de-btn--secondary', type: 'button',
          text: st.enabled ? 'মনে করানো বন্ধ করুন' : 'মনে করানো চালু করুন',
          onclick: () => { st = { ...st, enabled: !st.enabled }; drawRem(); },
        });
        const saveBtn = h('button', {
          class: 'de-btn de-btn--primary', type: 'button', text: 'সংরক্ষণ',
          onclick: async () => {
            const rt = remTime.input.value || st.reminder_time;
            const dt = (dueTime.input.value || st.due_time) < rt ? rt : (dueTime.input.value || st.due_time);
            saveBtn.disabled = true;
            const r = await request('POST', '/rest/v1/report_settings?on_conflict=coaching_id&select=coaching_id', {
              coaching_id: ctx.me.coaching_id, due_dow: st.due_dow, reminder_time: rt, due_time: dt, enabled: st.enabled,
            }, { prefer: 'return=representation,resolution=merge-duplicates' });
            saveBtn.disabled = false;
            if (r.kind !== 'ok') return toast('সংরক্ষণ হয়নি।');
            st = { ...st, reminder_time: rt, due_time: dt };
            open = false; toast('সংরক্ষণ হয়ে গেছে।'); drawRem();
          },
        });
        const summary = !st.enabled ? 'বন্ধ আছে' : `প্রতি ${DAYS.find(x => x[0] === st.due_dow)?.[1] || ''}বার: ${timeBn(st.reminder_time)}-এ শিক্ষকদের মনে করানো, ${timeBn(st.due_time)}-এ আপনার কাছে ফল`;
        remWrap.replaceChildren(
          h('div', { class: 'tc-row' },
            h('div', { class: 'tc-grow' }, h('b', { text: 'নম্বর জমার সময় ও মনে করানো' }), h('p', { class: 'tc-cap', text: summary })),
            h('button', { class: 'de-btn de-btn--text', type: 'button', text: open ? '▴' : 'বদলান ▾', onclick: () => { open = !open; drawRem(); } })),
          open ? [dowBox, remTime.el, dueTime.el, h('div', { class: 'tc-wrap' }, toggleBtn, saveBtn)] : null);
      };
      drawRem();

      const cards = d.cards.slice().sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));

      return h('div', { class: 'tc-page' },
        clsChips, wkChips,
        h('p', { class: 'tc-sub', text: `${dayBn(d.week.from)} – ${dayBn(d.week.to)} · নিয়ম: নম্বর ৬০% + রেটিং ৪০%` }),
        pubBtn,
        drafts.length ? h('section', { class: 'de-card tc-card', style: 'background:var(--de-warn-soft)' },
          h('p', { class: 'tc-cap', text: `খসড়া কার্ড ${bn(drafts.length)}টি এখনো প্রকাশ হয়নি।` })) : null,
        published.length ? h('section', { class: 'de-card tc-card' },
          h('b', { text: `অভিভাবক দেখেছেন: ${bn(seenCount)} / ${bn(published.length)} জন` })) : null,
        remWrap,
        cards.length ? cards.map(c => {
          const s = d.byStu[c.student_id];
          const name = s?.profile?.full_name || c.data?.name || 'শিক্ষার্থী';
          const score = c.data?.score;
          return h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('b', { style: 'min-width:28px', text: c.rank ? `${bn(c.rank)}.` : '—' }),
              h('div', { class: 'tc-grow' },
                h('b', { text: name }),
                h('p', { class: 'tc-cap', text: `${c.status === 'published' ? 'প্রকাশিত' : 'খসড়া'}${c.seen_at ? ' · দেখেছেন ✓' : ''}` })),
              score != null ? h('b', { style: 'color:var(--de-brand-text)', text: bn(score) }) : null));
        }) : stateCard({ kind: 'empty', title: 'এই সপ্তাহে কোনো কার্ড নেই', text: 'নম্বর ও রেটিং জমা হলে কার্ড তৈরি হবে।', mascot: false }));
    },
  });
}
