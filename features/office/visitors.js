// Admin "মুখ চেনা ও সবাই কখন এলো" (Diff Gate v2):
//   Tab 1: "অচেনা মুখ" — private signed thumbnail + label as student/teacher/guardian/visitor or ignore
//   Tab 2: "সবাই কখন এলো" — unified gate_entry_log with role filter chips
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, rpc, rows } from '../../core/api.js';
import { bn, shortDate } from '../../core/bn.js';
import { CFG } from '../../core/config.js';
import { session } from '../../core/session.js';

const TYPE_BN = {
  all: 'সবাই',
  student: 'শিক্ষার্থী',
  teacher: 'শিক্ষক',
  guardian: 'অভিভাবক',
  visitor: 'অতিথি',
};

const fmtTime = iso => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${shortDate(iso)} · ${bn(String(d.getHours()).padStart(2, '0'))}:${bn(String(d.getMinutes()).padStart(2, '0'))}`;
  } catch { return String(iso); }
};

async function signedThumbUrl(path) {
  if (!path) return '';
  try {
    const token = session.get()?.access_token || '';
    const r = await fetch(`${CFG.url}/storage/v1/object/sign/gate-unknowns/${encodeURIComponent(path)}`, {
      method: 'POST',
      headers: {
        apikey: CFG.key,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 300 }),
    });
    if (!r.ok) return '';
    const d = await r.json();
    return d.signedURL ? `${CFG.url}/storage/v1${d.signedURL}` : '';
  } catch { return ''; }
}

export function visitorsPage() {
  let tab = 'unknown';
  let filter = 'all';

  const load = async () => {
    if (tab === 'unknown') {
      const [uRes, sRes] = await Promise.all([
        sel('gate_unknown_faces', 'select=id,camera,seen_at,thumb_path&status=eq.pending&order=seen_at.desc&limit=30'),
        sel('students', 'select=id,roll,class_level,profiles(full_name)&active=is.true&order=class_level,roll'),
      ]);
      if (uRes.kind !== 'ok') return { kind: uRes.kind === 'offline' ? 'offline' : 'error' };
      const unknowns = rows(uRes);
      const students = sRes.kind === 'ok' ? rows(sRes) : [];
      const urls = await Promise.all(unknowns.map(u => signedThumbUrl(u.thumb_path)));
      return { kind: 'ok', data: { tab: 'unknown', unknowns, students, urls } };
    }
    const q = 'select=person_type,display_name,camera,seen_at,confidence&order=seen_at.desc&limit=100'
      + (filter === 'all' ? '' : `&person_type=eq.${filter}`);
    const r = await sel('gate_entry_log', q);
    return r.kind === 'ok' ? { kind: 'ok', data: { tab: 'log', entries: rows(r) } } : { kind: r.kind === 'offline' ? 'offline' : 'error' };
  };

  return dataPage({
    key: 'office.visitors',
    load,
    isEmpty: () => false,
    draw: (d, reload) => {
      const tabs = chipRow('পাতা', [
        chip('অচেনা মুখ', tab === 'unknown', () => { tab = 'unknown'; reload(); }),
        chip('সবাই কখন এলো', tab === 'log', () => { tab = 'log'; reload(); }),
      ]);

      if (d.tab === 'unknown') {
        if (!d.unknowns.length) {
          return h('div', { class: 'tc-page' }, tabs,
            stateCard({ kind: 'empty', title: 'কোনো অচেনা মুখ নেই', text: 'অফিস গেটে নতুন কেউ এলে এখানে আসবে।' }));
        }
        const cards = d.unknowns.map((u, idx) => {
          const typeSel = h('select', { class: 'de-input', style: 'margin-top:6px' },
            h('option', { value: 'visitor', text: 'অতিথি' }),
            h('option', { value: 'guardian', text: 'অভিভাবক' }),
            h('option', { value: 'teacher', text: 'শিক্ষক' }),
            h('option', { value: 'student', text: 'শিক্ষার্থী' }));
          const nameInp = h('input', { class: 'de-input', placeholder: 'নাম লিখুন (শিক্ষক/অভিভাবক/অতিথি)', style: 'margin-top:8px' });
          const stuSel = h('select', { class: 'de-input', style: 'margin-top:8px;display:none' },
            ...d.students.map(s => h('option', {
              value: s.id,
              text: `ক্লাস ${bn(s.class_level)} · ${s.profiles?.full_name || s.roll}`,
            })));
          typeSel.onchange = () => {
            const isStu = typeSel.value === 'student';
            nameInp.style.display = isStu ? 'none' : '';
            stuSel.style.display = isStu ? '' : 'none';
          };
          const saveBtn = h('button', {
            class: 'de-btn de-btn--primary', type: 'button', text: 'সংরক্ষণ',
            onclick: async () => {
              const t = typeSel.value;
              const isStu = t === 'student';
              const dName = isStu ? (stuSel.selectedOptions[0]?.textContent || '') : nameInp.value.trim();
              if (!isStu && !dName) { toast('নাম লিখুন'); return; }
              const res = await rpc('admin_label_unknown_face', {
                p_unknown_id: u.id,
                p_action: 'label',
                p_person_type: t,
                p_display_name: dName,
                p_student_id: isStu ? stuSel.value : null,
              });
              if (res.kind === 'ok') { toast('সংরক্ষণ হয়েছে — পরেরবার অটো-চিনবে'); reload(); }
              else toast('সংরক্ষণ হয়নি');
            },
          });
          const ignoreBtn = h('button', {
            class: 'de-btn', type: 'button', text: 'বাদ দিন',
            onclick: async () => {
              const res = await rpc('admin_label_unknown_face', { p_unknown_id: u.id, p_action: 'ignore' });
              if (res.kind === 'ok') reload(); else toast('বাদ দেওয়া যায়নি');
            },
          });
          const thumb = d.urls[idx]
            ? h('img', { src: d.urls[idx], alt: 'face', style: 'width:72px;height:72px;object-fit:cover;border-radius:10px' })
            : h('div', { style: 'width:72px;height:72px;border-radius:10px;background:#eee;display:flex;align-items:center;justify-content:center;font-size:12px', text: 'ছবি নেই' });
          return h('div', { class: 'de-card', style: 'padding:12px;margin-bottom:10px' },
            h('div', { style: 'display:flex;gap:12px;align-items:center' }, thumb,
              h('div', { style: 'flex:1' },
                h('div', { class: 'de-row__sub', text: `${u.camera} · ${fmtTime(u.seen_at)}` }),
                typeSel)),
            nameInp, stuSel,
            h('div', { style: 'display:flex;gap:8px;margin-top:8px' }, saveBtn, ignoreBtn));
        });
        return h('div', { class: 'tc-page' }, tabs, ...cards);
      }

      const filters = chipRow('ধরন', Object.entries(TYPE_BN).map(([k, v]) =>
        chip(v, filter === k, () => { filter = k; reload(); })));
      if (!d.entries.length) {
        return h('div', { class: 'tc-page' }, tabs, filters,
          stateCard({ kind: 'empty', title: 'এখনো কোনো এন্ট্রি নেই', text: 'কেউ অফিস গেট দিয়ে ঢুকলে এখানে সময়সহ দেখাবে।' }));
      }
      return h('div', { class: 'tc-page' }, tabs, filters,
        h('div', { class: 'de-card' },
          h('ul', { class: 'tc-list' },
            ...d.entries.map(r => h('li', {},
              h('div', { class: 'de-row more-row' },
                h('span', { class: 'de-row__main' },
                  h('span', { class: 'de-row__title', text: r.display_name }),
                  h('span', { class: 'de-row__sub', text: `${TYPE_BN[r.person_type] || r.person_type} · ${r.camera}` })),
                h('span', { class: 'de-row__sub', text: fmtTime(r.seen_at) })))))));
    },
  });
}
