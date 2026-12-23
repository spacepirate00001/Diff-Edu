// "পরিবর্তনের ইতিহাস" (admin): who changed attendance, ratings, or marks, when, and why (table change_log).
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, rows } from '../../core/api.js';
import { bn, dhakaParts, shortDate } from '../../core/bn.js';
import { shiftName, slotName } from '../teacher/logic.js';

const RATING_FIELDS = [['behavior', 'আচরণ'], ['homework', 'বাড়ির কাজ'], ['performance', 'পারফরম্যান্স'], ['total', 'মোট']];
const FILTERS = [[null, 'সব'], ['attendance', 'উপস্থিতি'], ['rating', 'রেটিং'], ['marks', 'নম্বর']];

function fmtWhen(raw) {
  if (!raw) return '';
  try {
    const p = dhakaParts(raw);
    const part = p.hh <= 5 ? 'ভোর' : p.hh <= 11 ? 'সকাল' : p.hh <= 14 ? 'দুপুর' : p.hh <= 17 ? 'বিকেল' : p.hh <= 19 ? 'সন্ধ্যা' : 'রাত';
    const h12 = p.hh % 12 || 12;
    return `${shortDate(raw)}, ${part} ${bn(h12)}:${bn(String(p.mm).padStart(2, '0'))}`;
  } catch { return String(raw); }
}
function kindOf(table) {
  if (table === 'period_attendance' || table === 'attendance') return 'attendance';
  if (table === 'class_ratings') return 'rating';
  if (table === 'marks') return 'marks';
  return table;
}
function whatText(table, row) {
  const day = row?.day || row?.date ? shortDate((row.day || row.date) + 'T00:00:00+06:00') : '';
  const period = [shiftName(row?.shift) ? `${shiftName(row.shift)} শিফট` : '', [1, 2, 3].includes(Number(row?.slot)) ? `${slotName(Number(row.slot))} পিরিয়ড` : ''].filter(Boolean).join(' ');
  if (table === 'period_attendance') return ['উপস্থিতি', row?.session === 'exam' ? `পরীক্ষা${row.exam_title ? ` (${row.exam_title})` : ''}` : 'ক্লাস', period, day].filter(Boolean).join(' · ');
  if (table === 'attendance') return ['উপস্থিতি', day].filter(Boolean).join(' · ');
  if (table === 'class_ratings') return ['ক্লাস রেটিং', day, period].filter(Boolean).join(' · ');
  if (table === 'marks') return 'পরীক্ষার নম্বর';
  return table;
}
function changeText(table, action, a, b) {
  const pres = v => (v ? 'উপস্থিত' : 'অনুপস্থিত');
  if (action === 'delete') return 'মুছে ফেলা হয়েছে';
  if (!a || !b) return 'বদলানো হয়েছে';
  if (table === 'period_attendance' && Boolean(a.present) !== Boolean(b.present)) return `${pres(a.present)} → ${pres(b.present)}`;
  if (table === 'class_ratings') {
    const d = RATING_FIELDS.filter(([k]) => Number(a[k]) !== Number(b[k])).map(([k, l]) => `${l} ${bn(a[k])} → ${bn(b[k])}`).join(', ');
    if (d) return d;
  }
  if (table === 'marks' && Number(a.obtained) !== Number(b.obtained)) return `নম্বর ${bn(a.obtained)} → ${bn(b.obtained)}`;
  return 'বদলানো হয়েছে';
}

export function historyPage() {
  let filter = null;
  return dataPage({
    key: 'office.history',
    load: async () => {
      const r = await sel('change_log', 'select=id,table_name,row_key,student_id,action,old_row,new_row,changed_by,reason,changed_at&order=changed_at.desc&limit=100');
      if (r.kind !== 'ok') return { kind: r.kind === 'offline' ? 'offline' : 'error' };
      const list = rows(r);
      const uIds = [...new Set(list.map(x => x.changed_by).filter(Boolean))];
      const sIds = [...new Set(list.map(x => x.student_id || x.new_row?.student_id || x.old_row?.student_id).filter(Boolean))];
      const [uRes, sRes] = await Promise.all([
        uIds.length ? sel('profiles', `select=id,full_name&id=in.(${uIds.join(',')})`) : { kind: 'ok', data: [] },
        sIds.length ? sel('students', `select=id,profile:profiles!students_profile_id_fkey(full_name)&id=in.(${sIds.join(',')})`) : { kind: 'ok', data: [] },
      ]);
      const uNames = Object.fromEntries(rows(uRes).map(x => [x.id, x.full_name]));
      const sNames = Object.fromEntries(rows(sRes).map(x => [x.id, x.profile?.full_name]));
      return {
        kind: 'ok',
        data: list.map(x => {
          const sid = x.student_id || x.new_row?.student_id || x.old_row?.student_id;
          const row = (x.action === 'delete' ? x.old_row : x.new_row || x.old_row) || {};
          return {
            id: x.id, kind: kindOf(x.table_name),
            student: sNames[sid] || 'অজানা',
            what: whatText(x.table_name, row),
            change: changeText(x.table_name, x.action, x.old_row, x.new_row),
            who: uNames[x.changed_by] || 'অজানা',
            when: fmtWhen(x.changed_at),
            reason: x.reason || '',
          };
        }),
      };
    },
    isEmpty: () => false,
    draw: (list, reload) => {
      const shown = list.filter(x => !filter || x.kind === filter);
      return h('div', { class: 'tc-page' },
        chipRow('ধরন', FILTERS.map(([k, l]) => chip(l, filter === k, () => { filter = k; reload(); }))),
        shown.length ? shown.map(e => h('section', { class: 'de-card tc-card' },
          h('b', { text: e.student }),
          h('p', { class: 'tc-sub', text: e.what }),
          h('p', { class: 'tc-body', style: 'color:var(--de-brand-text)', text: e.change }),
          h('p', { class: 'tc-cap', text: `পরিবর্তন করেছেন: ${e.who} · ${e.when}` }),
          e.reason ? h('p', { class: 'tc-cap', text: `কারণ: ${e.reason}` }) : null))
          : stateCard({ kind: 'empty', title: 'এখনো কোনো পরিবর্তন নেই', text: 'হাজিরা, রেটিং বা নম্বর বদলালে এখানে দেখাবে।' }));
    },
  });
}
