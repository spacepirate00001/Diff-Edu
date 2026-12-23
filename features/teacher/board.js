// "আজ কার হাজিরা" (teacher + admin): which classes had attendance taken today and by whom.
// Server: rpc attendance_board + class_periods (attendance-board.sql).
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { rpc, sel, rows } from '../../core/api.js';
import { bn, dhakaParts } from '../../core/bn.js';
import { SHIFTS, slotName, spanText } from './logic.js';
import { periodUrl } from './attend.js';

function takenAt(iso) {
  if (!iso) return '';
  try {
    const p = dhakaParts(iso);
    const part = p.hh >= 4 && p.hh <= 10 ? 'সকাল' : p.hh <= 14 ? 'দুপুর' : p.hh <= 16 ? 'বিকেল' : p.hh <= 18 ? 'সন্ধ্যা' : 'রাত';
    const h12 = p.hh % 12 || 12;
    return `${part} ${bn(h12)}:${bn(String(p.mm).padStart(2, '0'))}`;
  } catch { return ''; }
}
const rowTitle = (session, examTitle, cls) => (session === 'exam' ? 'পরীক্ষা · ' + (examTitle || 'নাম দেওয়া হয়নি') : cls == null ? 'সব ক্লাস' : `ক্লাস ${bn(cls)}`);
const periodLabel = slot => (Number(slot) === 0 ? 'পুরো শিফট' : `${slotName(Number(slot))} ক্লাস`);
const coversRoutine = (r, shift, slot, cls) => r.shift === shift && (Number(r.slot) === Number(slot) || Number(r.slot) === 0) && (cls == null || Number(r.class_level) === Number(cls));

export function boardPage(ctx) {
  return dataPage({
    key: 't.board',
    load: async () => {
      const [bRes, pRes] = await Promise.all([
        rpc('attendance_board', {}),
        sel('class_periods', 'select=shift,slot,class_level,teacher_id,teacher:teacher_id(full_name)&order=shift,slot'),
      ]);
      if (bRes.kind !== 'ok') {
        const msg = JSON.stringify(bRes.data || '');
        if (bRes.status === 404 || /PGRST202/.test(msg)) return { kind: 'ok', data: { notLive: true, items: [] } };
        return { kind: bRes.kind === 'offline' ? 'offline' : 'error' };
      }
      const bRows = Array.isArray(bRes.data) ? bRes.data : [];
      const pRows = pRes.kind === 'ok' ? rows(pRes) : [];
      const done = bRows.map(r => ({
        shift: r.shift, slot: Number(r.slot), classLevel: r.class_level ?? null,
        title: rowTitle(r.session || 'class', r.exam_title || '', r.class_level),
        done: true,
        lead: `${periodLabel(r.slot)}${r.session === 'exam' && r.class_level ? ` · ক্লাস ${bn(r.class_level)}` : ''} · ${r.teacher_names || 'শিক্ষক ঠিক করা হয়নি'}`,
        detail: `${takenAt(r.marked_at)} · ${bn(r.present_count || 0)} জন উপস্থিত, ${bn(r.absent_count || 0)} জন অনুপস্থিত`,
      }));
      const seen = new Set();
      const pending = [];
      for (const p of pRows) {
        if (![1, 2, 3].includes(Number(p.slot))) continue;
        if (bRows.some(r => coversRoutine(r, p.shift, p.slot, p.class_level))) continue;
        const k = `${p.shift}|${p.slot}|${p.class_level ?? 'all'}`;
        if (seen.has(k)) continue;
        seen.add(k);
        pending.push({
          shift: p.shift, slot: Number(p.slot), classLevel: p.class_level ?? null,
          title: rowTitle('class', '', p.class_level),
          done: false,
          lead: `${periodLabel(p.slot)} · দায়িত্বে: ${p.teacher?.full_name || 'শিক্ষক ঠিক করা হয়নি'}`,
          detail: null,
        });
      }
      return { kind: 'ok', data: { notLive: false, items: [...done, ...pending] } };
    },
    isEmpty: d => !d.notLive && !d.items.length,
    empty: () => stateCard({ kind: 'empty', title: 'আজ এখনো কেউ উপস্থিতি নেননি', text: 'হাজিরা নেওয়া শুরু হলে এখানে তালিকা দেখাবে।' }),
    draw: d => {
      if (d.notLive) return stateCard({ kind: 'empty', title: 'এই সুবিধা এখনো চালু হয়নি', text: 'অফিসে জানান।' });
      const out = [];
      for (const sh of SHIFTS) {
        const mine = d.items.filter(x => x.shift === sh.id).sort((a, b) => (a.done - b.done) || (a.slot - b.slot) || ((a.classLevel || 0) - (b.classLevel || 0)));
        if (!mine.length) continue;
        out.push(h('h2', { class: 'tc-h', text: `${sh.name} শিফট · ${spanText(sh.id, 1).split(' – ')[0]} – ${spanText(sh.id, 3).split(' – ')[1]}` }));
        for (const b of mine) {
          out.push(h('button', {
            class: 'de-card tc-period',
            type: 'button',
            style: 'text-align:left;width:100%',
            onclick: () => ctx.go(periodUrl('/class/attend', b.shift, b.slot || 1)),
          },
          h('div', { class: 'tc-period__top' },
            h('span', { class: 'tc-period__name', text: b.title }),
            h('span', { class: 'de-chip ' + (b.done ? 'de-chip--good' : 'de-chip--warn'), text: b.done ? 'নেওয়া হয়েছে' : 'এখনো নেওয়া হয়নি' })),
          h('p', { class: 'tc-sub', text: b.lead }),
          b.detail ? h('p', { class: 'tc-cap', text: b.detail }) : null));
        }
      }
      return h('div', { class: 'tc-page' }, ...out);
    },
  });
}
