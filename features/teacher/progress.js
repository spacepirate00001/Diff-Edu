// "ঝুঁকিতে থাকা শিক্ষার্থী" (progress_risk) & "ব্যাচ তুলনা" (batch_stats) for Teacher + Admin.
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { rpc } from '../../core/api.js';
import { bn } from '../../core/bn.js';
import { loadStudents } from './data.js';
import { shiftName } from './logic.js';

const round1 = v => (v == null ? null : Math.round(Number(v) * 10) / 10);

function riskReasons(r) {
  const out = [];
  const absences = Math.max(0, (Number(r.class_days) || 0) - (Number(r.present_days) || 0));
  if (Number(r.class_days) > 0 && absences >= 3) out.push(`গত ১৪ দিনে ${bn(absences)} দিন অনুপস্থিত`);
  const rec = r.recent_avg == null ? null : Number(r.recent_avg);
  const prev = r.prev_avg == null ? null : Number(r.prev_avg);
  if (rec != null && rec < 5.0) out.push(`গড় রেটিং কম: ${bn(round1(rec))}/১০`);
  if (rec != null && prev != null && prev - rec >= 1.5) out.push(`রেটিং কমছে: ${bn(round1(prev))} থেকে ${bn(round1(rec))}`);
  if (Number(r.homework_misses) >= 3) out.push(`শেষ ৬ ক্লাসে ${bn(r.homework_misses)} বার হোমওয়ার্ক করেনি`);
  if (Number(r.low_mood_days) >= 2) out.push(`৭ দিনে ${bn(r.low_mood_days)} দিন মন খারাপ জানিয়েছে`);
  return out;
}

export function riskPage(ctx) {
  return dataPage({
    key: 't.risk',
    load: async () => {
      const [rRes, sRes] = await Promise.all([rpc('progress_risk', { p_days: 14 }), loadStudents()]);
      if (rRes.kind !== 'ok') return { kind: rRes.kind === 'offline' ? 'offline' : 'error' };
      const byId = Object.fromEntries((sRes.kind === 'ok' ? sRes.data : []).map(s => [s.id, s]));
      const list = (Array.isArray(rRes.data) ? rRes.data : [])
        .map(r => ({ ...r, student: byId[r.student_id], reasons: riskReasons(r) }))
        .filter(r => r.student && r.reasons.length)
        .sort((a, b) => b.reasons.length - a.reasons.length);
      return { kind: 'ok', data: list };
    },
    isEmpty: () => false,
    draw: list => h('div', { class: 'tc-page' },
      h('section', { class: 'de-card tc-card' }, h('p', { class: 'tc-sub', text: 'অনুপস্থিতি, রেটিং, হোমওয়ার্ক আর মনের অবস্থা দেখে এই তালিকা নিজে থেকেই তৈরি হয়। যার যত বেশি কারণ, সে তত উপরে।' })),
      !list.length ? stateCard({ kind: 'empty', title: 'এখন কেউ ঝুঁকিতে নেই', text: 'ভালো খবর।', mascot: false }) : [
        h('h2', { class: 'tc-h', text: `${bn(list.length)} জন শিক্ষার্থীর দিকে খেয়াল রাখুন` }),
        ...list.map(r => {
          const severe = r.reasons.length >= 2;
          return h('button', {
            class: 'de-card tc-card', type: 'button', style: `text-align:left;width:100%;background:${severe ? 'var(--de-bad-soft)' : 'var(--de-warn-soft)'}`,
            onclick: () => ctx.go('/class/students'),
          },
          h('div', { class: 'tc-row' },
            h('div', { class: 'tc-grow' },
              h('b', { text: r.student.profile?.full_name || 'শিক্ষার্থী' }),
              h('p', { class: 'tc-cap', text: `ক্লাস ${bn(r.student.class_level)} · রোল ${bn(r.student.roll ?? '')}` })),
            h('span', { class: 'de-chip ' + (severe ? 'de-chip--bad' : 'de-chip--warn'), text: severe ? 'বেশি জরুরি' : 'খেয়াল রাখুন' })),
          ...r.reasons.map(msg => h('p', { class: 'tc-body', text: '• ' + msg })));
        }),
      ]),
  });
}

function statBar(label, value, max, unit) {
  const pct = value == null ? 0 : Math.min(100, Math.max(0, Math.round(Number(value) / max * 100)));
  const color = pct >= 80 ? 'var(--de-good)' : pct >= 50 ? 'var(--de-warn)' : 'var(--de-bad)';
  return h('div', { style: 'margin-top:8px' },
    h('div', { class: 'tc-row' },
      h('span', { class: 'tc-cap', style: 'flex:1', text: label }),
      h('b', { class: 'tc-cap', text: value == null ? 'তথ্য নেই' : `${bn(round1(value))}${unit}` })),
    h('span', { class: 'gx-bar', role: 'presentation', style: 'display:block;margin-top:4px' },
      h('i', { class: 'gx-bar__fill', style: { width: pct + '%', background: color } })));
}

export function batchPage() {
  return dataPage({
    key: 't.batch',
    load: async () => {
      const r = await rpc('batch_stats', { p_days: 30 });
      if (r.kind !== 'ok') return { kind: r.kind === 'offline' ? 'offline' : 'error' };
      return { kind: 'ok', data: Array.isArray(r.data) ? r.data : [] };
    },
    isEmpty: d => !d.length,
    empty: () => stateCard({ kind: 'empty', title: 'তুলনা করার মতো তথ্য এখনো জমেনি', text: 'হাজিরা, রেটিং ও পরীক্ষার পর এখানে তুলনা দেখাবে।' }),
    draw: list => {
      const bestRating = Math.max(...list.map(b => (b.avg_rating == null ? -1 : Number(b.avg_rating))));
      const byClass = new Map();
      for (const b of list) {
        const k = b.class_level;
        (byClass.get(k) || byClass.set(k, []).get(k)).push(b);
      }
      const out = [];
      for (const [lvl, batches] of [...byClass.entries()].sort(([a], [b]) => a - b)) {
        out.push(h('h2', { class: 'tc-h', text: `ক্লাস ${bn(lvl)}` }));
        for (const b of batches) {
          const isBest = b.avg_rating != null && Number(b.avg_rating) === bestRating && bestRating >= 0;
          out.push(h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('b', { class: 'tc-grow', text: `${shiftName(b.shift) || b.shift} ব্যাচ` }),
              isBest ? h('span', { class: 'de-chip de-chip--now', text: 'সেরা রেটিং' }) : null,
              h('span', { class: 'de-chip de-chip--good', text: `${bn(b.students || 0)} জন` })),
            statBar('উপস্থিতি', b.attendance_rate, 100, '%'),
            statBar('গড় রেটিং', b.avg_rating, 10, '/১০'),
            statBar('পরীক্ষার গড়', b.avg_exam, 100, '%')));
        }
      }
      out.push(h('p', { class: 'tc-cap', style: 'text-align:center', text: 'একই ক্লাসের ব্যাচগুলো পাশাপাশি দেখলে বোঝা যায়, কোন সময়ে বা কোন পড়ানোয় ফল ভালো হচ্ছে।' }));
      return h('div', { class: 'tc-page' }, ...out);
    },
  });
}
