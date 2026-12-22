// Admin "মুখ চেনা" (Diff Gate v2):
//   Tab 1: "অচেনা মুখ" — private signed thumbnail + role chips + ID picker for student/teacher/guardian (+ manual name fallback)
//   Tab 2: "সবাই কখন এলো" — unified gate_entry_log with role filter chips + thumbnail photos
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { icon } from '../../ui/icons.js';
import { sel, rpc, rows } from '../../core/api.js';
import { bn, shortDate, dhakaParts } from '../../core/bn.js';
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
    const p = dhakaParts(iso);
    const h12 = p.hh % 12 || 12;
    const ampm = p.hh < 12 ? 'AM' : 'PM';
    return `${shortDate(iso)} · ${bn(h12)}:${bn(String(p.mm).padStart(2, '0'))} ${ampm}`;
  } catch { return String(iso); }
};

async function signedThumbUrl(path) {
  if (!path) return '';
  try {
    await session.ensureFresh?.();
    const token = session.token() || '';
    if (!token) return '';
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

const thumbBox = (url, size = 88) => url
  ? h('img', {
    src: url,
    alt: 'মুখের ছবি',
    style: `width:${size}px;height:${size}px;min-width:${size}px;max-width:${size}px;min-height:${size}px;max-height:${size}px;object-fit:cover;border-radius:${Math.round(size * 0.18)}px;border:1.5px solid var(--de-line);flex:0 0 ${size}px;background:var(--de-surface)`,
  })
  : h('div', {
    style: `width:${size}px;height:${size}px;min-width:${size}px;max-width:${size}px;border-radius:${Math.round(size * 0.18)}px;border:1.5px dashed var(--de-line);background:var(--de-surface);` +
      `display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;flex:0 0 ${size}px;color:var(--de-muted);font-size:${size < 60 ? 10 : 12}px`,
  }, icon('user'), size >= 60 ? h('span', { text: 'ছবি নেই' }) : null);

export function visitorsPage() {
  let tab = 'unknown';
  let filter = 'all';

  const load = async () => {
    if (tab === 'unknown') {
      const [uRes, sRes, pRes] = await Promise.all([
        sel('gate_unknown_faces', 'select=id,camera,seen_at,thumb_path&status=eq.pending&order=seen_at.desc&limit=30'),
        sel('students', 'select=id,roll,class_level,profile:profiles!students_profile_id_fkey(full_name,login_id)&active=is.true&order=class_level,roll&limit=3000'),
        sel('profiles', 'select=id,role,full_name,login_id&role=in.(teacher,guardian)&order=full_name&limit=1000'),
      ]);
      if (uRes.kind !== 'ok') return { kind: uRes.kind === 'offline' ? 'offline' : 'error' };
      const unknowns = rows(uRes);
      const students = sRes.kind === 'ok' ? rows(sRes) : [];
      const profiles = pRes.kind === 'ok' ? rows(pRes) : [];
      const teachers = profiles.filter(p => p.role === 'teacher');
      const guardians = profiles.filter(p => p.role === 'guardian');
      const urls = await Promise.all(unknowns.map(u => signedThumbUrl(u.thumb_path)));
      return { kind: 'ok', data: { tab: 'unknown', unknowns, students, teachers, guardians, urls } };
    }

    const q = 'select=person_type,student_id,person_id,display_name,camera,seen_at,confidence,thumb_path&order=seen_at.desc&limit=100'
      + (filter === 'all' ? '' : `&person_type=eq.${filter}`);
    const [logRes, labeledRes] = await Promise.all([
      sel('gate_entry_log', q),
      sel('gate_unknown_faces', 'select=label_student_id,label_person_id,thumb_path&status=eq.labeled&thumb_path=not.is.null&order=seen_at.desc&limit=300'),
    ]);
    if (logRes.kind !== 'ok') return { kind: logRes.kind === 'offline' ? 'offline' : 'error' };

    const entries = rows(logRes);
    const thumbMap = new Map();
    for (const row of (labeledRes.kind === 'ok' ? rows(labeledRes) : [])) {
      if (row.label_student_id && !thumbMap.has('s:' + row.label_student_id)) thumbMap.set('s:' + row.label_student_id, row.thumb_path);
      if (row.label_person_id && !thumbMap.has('p:' + row.label_person_id)) thumbMap.set('p:' + row.label_person_id, row.thumb_path);
    }
    const resolvedPaths = entries.map(r =>
      r.thumb_path
      || (r.student_id ? thumbMap.get('s:' + r.student_id) : (r.person_id ? thumbMap.get('p:' + r.person_id) : null))
      || null
    );
    const uniquePaths = [...new Set(resolvedPaths.filter(Boolean))].slice(0, 80);
    const signedEntries = await Promise.all(uniquePaths.map(async p => [p, await signedThumbUrl(p)]));
    const urlByPath = new Map(signedEntries);
    const entryUrls = resolvedPaths.map(p => (p ? (urlByPath.get(p) || '') : ''));
    return { kind: 'ok', data: { tab: 'log', entries, entryUrls } };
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
            label: 'নাম লিখুন (তালিকায় না থাকলে)',
            value: '',
            autocomplete: 'off',
            maxlength: 80,
          });

          // Class-wise student ID picker
          const classes = [...new Set(d.students.map(s => Number(s.class_level)).filter(Boolean))].sort((a, b) => a - b);
          let selectedClass = classes[0] ?? null;
          const clsRow = h('div', { style: 'margin-bottom:8px' });
          const stuSel = h('select', { style: selectStyle, 'aria-label': 'শিক্ষার্থী বেছে নিন' });
          const fillStudents = () => {
            const list = selectedClass == null ? d.students : d.students.filter(s => Number(s.class_level) === selectedClass);
            stuSel.replaceChildren(
              h('option', { value: '', text: list.length ? 'শিক্ষার্থীর আইডি ও নাম বেছে নিন…' : 'এই ক্লাসে কোনো শিক্ষার্থী নেই' }),
              ...list.map(s => {
                const prof = s.profile || s.profiles || null;
                const login = prof?.login_id ? `${prof.login_id} · ` : '';
                const name = prof?.full_name || `রোল ${bn(s.roll || '')}`;
                return h('option', { value: s.id, text: `${login}রোল ${bn(s.roll || '')} · ${name}` });
              }),
            );
            clsRow.replaceChildren(chipRow('ক্লাস বাছুন', classes.map(c =>
              chip(`ক্লাস ${bn(c)}`, selectedClass === c, () => { selectedClass = c; fillStudents(); }))));
          };
          fillStudents();
          const stuWrap = h('div', { style: 'margin-top:10px', hidden: true }, clsRow, stuSel);

          // Profile ID picker for Teacher / Guardian (optional: if not found, type manual name below)
          const profSel = h('select', { style: selectStyle, 'aria-label': 'আইডি বেছে নিন' });
          const profWrap = h('div', { style: 'margin-top:10px', hidden: true }, profSel);
          const fillProfiles = list => {
            profSel.replaceChildren(
              h('option', { value: '', text: 'তালিকা থেকে আইডি বাছুন (না থাকলে নিচে নাম লিখুন)…' }),
              ...list.map(p => h('option', {
                value: p.id,
                'data-name': p.full_name || p.login_id || '',
                text: `${p.login_id ? p.login_id + ' · ' : ''}${p.full_name || ''}`,
              })),
            );
          };

          const roleBox = h('div', { style: 'margin-top:10px' });
          const syncInputs = () => {
            const isStu = personType === 'student';
            const hasProfList = personType === 'teacher' || personType === 'guardian';
            stuWrap.hidden = !isStu;
            profWrap.hidden = !hasProfList;
            nameField.el.hidden = isStu;
            if (personType === 'teacher') fillProfiles(d.teachers);
            else if (personType === 'guardian') fillProfiles(d.guardians);
            roleBox.replaceChildren(chipRow('ইনি কে?', ROLE_OPTIONS.map(([k, label]) =>
              chip(label, personType === k, () => { personType = k; syncInputs(); }))));
          };
          syncInputs();

          const saveBtn = h('button', {
            class: 'de-btn de-btn--primary',
            type: 'button',
            text: 'সংরক্ষণ করুন',
            style: 'flex:1',
            onclick: async () => {
              const isStu = personType === 'student';
              let dName = '';
              let profileId = null;
              let studentId = null;
              if (isStu) {
                if (!stuSel.value) { toast('একজন শিক্ষার্থী বেছে নিন'); return; }
                studentId = stuSel.value;
                dName = stuSel.selectedOptions[0]?.textContent || '';
              } else {
                const pickedProf = (personType === 'teacher' || personType === 'guardian') ? profSel.value : '';
                if (pickedProf) {
                  profileId = pickedProf;
                  dName = profSel.selectedOptions[0]?.getAttribute('data-name') || profSel.selectedOptions[0]?.textContent || '';
                } else {
                  dName = nameField.input.value.trim();
                }
                if (!dName) { nameField.error('আইডি বাছুন অথবা নাম লিখুন'); return; }
              }
              saveBtn.disabled = true;
              const res = await rpc('admin_label_unknown_face', {
                p_unknown_id: u.id,
                p_action: 'label',
                p_person_type: personType,
                p_display_name: dName,
                p_student_id: studentId,
                p_profile_id: profileId,
              });
              saveBtn.disabled = false;
              if (res.kind === 'ok') { toast('সংরক্ষণ হয়েছে — পরেরবার অটো-চিনবে'); reload(); }
              else {
                const msg = String(res.error?.message || res.message || res.body || '');
                if (/consent off/i.test(msg)) {
                  toast('এই শিক্ষার্থীর ফেস গেট সম্মতি বন্ধ আছে — আগে সম্মতি চালু করুন');
                } else {
                  toast('সংরক্ষণ হয়নি, আবার চেষ্টা করুন');
                }
              }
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
              thumbBox(d.urls[idx], 88),
              h('div', { style: 'flex:1;min-width:0' },
                h('div', { class: 'de-row__title', style: 'font-size:16px', text: u.camera || 'Office Gate' }),
                h('div', { class: 'de-row__sub', style: 'margin-top:3px', text: fmtTime(u.seen_at) }),
                h('div', { class: 'de-row__sub', style: 'margin-top:4px;opacity:.85', text: 'হাজিরা শুধু শিক্ষার্থী ও শিক্ষকের চালু থাকবে।' }))),
            roleBox,
            stuWrap,
            profWrap,
            h('div', { style: 'margin-top:10px' }, nameField.el),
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
            ...d.entries.map((r, i) => h('li', {},
              h('div', { class: 'de-row more-row', style: 'gap:12px;align-items:center' },
                thumbBox(d.entryUrls[i], 52),
                h('span', { class: 'de-row__main' },
                  h('span', { class: 'de-row__title', text: r.display_name }),
                  h('span', { class: 'de-row__sub', text: `${TYPE_BN[r.person_type] || r.person_type} · ${r.camera}` })),
                h('span', { class: 'de-row__sub', style: 'white-space:nowrap;font-size:12px', text: fmtTime(r.seen_at) })))))));
    },
  });
}
