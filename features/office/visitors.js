// Admin "মুখ চেনা" (Diff Gate v2):
//   Tab 1: "অচেনা মুখ" — private signed thumbnail + role chips (অতিথি/অভিভাবক/শিক্ষক/শিক্ষার্থী) + save/ignore
//   Tab 2: "সবাই কখন এলো" — unified gate_entry_log with role filter chips
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { icon } from '../../ui/icons.js';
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

const ROLE_OPTIONS = [
  ['teacher', 'শিক্ষক'],
  ['guardian', 'অভিভাবক'],
  ['visitor', 'অতিথি'],
  ['student', 'শিক্ষার্থী'],
];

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
    await session.ensureFresh?.();
    const token = session.token() || '';
    if (!token) return '';
    // Keep path slashes intact so Supabase Storage resolves nested paths properly.
    const cleanPath = String(path).replace(/^\/+/, '').split('/').map(encodeURIComponent).join('/');
    const r = await fetch(`${CFG.url}/storage/v1/object/sign/gate-unknowns/${cleanPath}`, {
      method: 'POST',
      headers: {
        apikey: CFG.key,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 600 }),
    });
    if (!r.ok) return '';
    const d = await r.json();
    const signed = d.signedURL || d.signedUrl || '';
    if (!signed) return '';
    return `${CFG.url}/storage/v1${signed.startsWith('/') ? signed : '/' + signed}`;
  } catch { return ''; }
}

const selectStyle = 'width:100%;box-sizing:border-box;min-height:46px;padding:10px 12px;border-radius:14px;' +
  'border:1.5px solid var(--de-line);background:var(--de-surface);color:var(--de-ink);font:inherit;';

export function visitorsPage() {
  let tab = 'unknown';
  let filter = 'all';

  const load = async () => {
    if (tab === 'unknown') {
      const [uRes, sRes] = await Promise.all([
        sel('gate_unknown_faces', 'select=id,camera,seen_at,thumb_path&status=eq.pending&order=seen_at.desc&limit=30'),
        sel('students', 'select=id,roll,class_level,profiles(full_name,login_id)&active=is.true&order=class_level,roll'),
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
          let personType = 'teacher';

          const nameField = field({
            label: 'নাম লিখুন',
            value: '',
            autocomplete: 'off',
            maxlength: 80,
          });

          const classes = [...new Set(d.students.map(s => Number(s.class_level)).filter(Boolean))].sort((a, b) => a - b);
          let selectedClass = classes[0] ?? null;

          const clsRow = h('div', { style: 'margin-bottom:8px' });
          const stuSel = h('select', { style: selectStyle, 'aria-label': 'শিক্ষার্থী বেছে নিন' });
          const fillStudents = () => {
            const list = selectedClass == null ? d.students : d.students.filter(s => Number(s.class_level) === selectedClass);
            stuSel.replaceChildren(
              h('option', { value: '', text: list.length ? 'শিক্ষার্থীর আইডি ও নাম বেছে নিন…' : 'এই ক্লাসে কোনো শিক্ষার্থী নেই' }),
              ...list.map(s => {
                const login = s.profiles?.login_id ? `${s.profiles.login_id} · ` : '';
                const name = s.profiles?.full_name || `রোল ${bn(s.roll || '')}`;
                return h('option', {
                  value: s.id,
                  text: `${login}রোল ${bn(s.roll || '')} · ${name}`,
                });
              }),
            );
            clsRow.replaceChildren(chipRow('ক্লাস বাছুন', classes.map(c =>
              chip(`ক্লাস ${bn(c)}`, selectedClass === c, () => { selectedClass = c; fillStudents(); }))));
          };
          fillStudents();
          const stuWrap = h('div', { style: 'margin-top:10px', hidden: true }, clsRow, stuSel);

          const roleBox = h('div', { style: 'margin-top:10px' });
          const syncInputs = () => {
            const isStu = personType === 'student';
            nameField.el.hidden = isStu;
            stuWrap.hidden = !isStu;
            roleBox.replaceChildren(chipRow('ইনি কে?', ROLE_OPTIONS.map(([k, label]) =>
              chip(label, personType === k, () => { personType = k; syncInputs(); }))));
          };
          syncInputs();

          const thumb = d.urls[idx]
            ? h('img', {
              src: d.urls[idx],
              alt: 'মুখের ছবি',
              style: 'width:88px;height:88px;object-fit:cover;border-radius:16px;border:1.5px solid var(--de-line);flex:0 0 88px;background:var(--de-surface)',
            })
            : h('div', {
              style: 'width:88px;height:88px;border-radius:16px;border:1.5px dashed var(--de-line);background:var(--de-surface);' +
                'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;flex:0 0 88px;color:var(--de-muted);font-size:12px',
            }, icon('user'), h('span', { text: 'ছবি নেই' }));

          const saveBtn = h('button', {
            class: 'de-btn de-btn--primary',
            type: 'button',
            text: 'সংরক্ষণ করুন',
            style: 'flex:1',
            onclick: async () => {
              const isStu = personType === 'student';
              const dName = isStu
                ? (stuSel.selectedOptions[0]?.textContent || '')
                : nameField.input.value.trim();
              if (isStu && !stuSel.value) { toast('একজন শিক্ষার্থী বেছে নিন'); return; }
              if (!isStu && !dName) { nameField.error('নাম লিখুন'); return; }
              saveBtn.disabled = true;
              const res = await rpc('admin_label_unknown_face', {
                p_unknown_id: u.id,
                p_action: 'label',
                p_person_type: personType,
                p_display_name: dName,
                p_student_id: isStu ? stuSel.value : null,
              });
              saveBtn.disabled = false;
              if (res.kind === 'ok') { toast('সংরক্ষণ হয়েছে — পরেরবার অটো-চিনবে'); reload(); }
              else toast('সংরক্ষণ হয়নি, আবার চেষ্টা করুন');
            },
          });

          const ignoreBtn = h('button', {
            class: 'de-btn de-btn--secondary',
            type: 'button',
            text: 'বাদ দিন',
            style: 'flex:0 0 auto;min-width:96px',
            onclick: async () => {
              ignoreBtn.disabled = true;
              const res = await rpc('admin_label_unknown_face', { p_unknown_id: u.id, p_action: 'ignore' });
              ignoreBtn.disabled = false;
              if (res.kind === 'ok') reload(); else toast('বাদ দেওয়া যায়নি');
            },
          });

          return h('div', { class: 'de-card', style: 'padding:14px;margin-bottom:12px' },
            h('div', { style: 'display:flex;gap:14px;align-items:center' },
              thumb,
              h('div', { style: 'flex:1;min-width:0' },
                h('div', { class: 'de-row__title', style: 'font-size:16px', text: u.camera || 'Office Gate' }),
                h('div', { class: 'de-row__sub', style: 'margin-top:3px', text: fmtTime(u.seen_at) }),
                h('div', { class: 'de-row__sub', style: 'margin-top:4px;opacity:.85', text: 'হাজিরা শুধু শিক্ষার্থী ও শিক্ষকের চালু থাকবে।' }))),
            roleBox,
            h('div', { style: 'margin-top:10px' }, nameField.el),
            stuWrap,
            h('div', { style: 'display:flex;gap:10px;margin-top:14px;align-items:center' }, saveBtn, ignoreBtn));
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
