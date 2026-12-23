// Student class/batch change requests (student_change_requests) & Profile change requests (profile_requests).
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { openSheet } from '../../ui/sheet.js';
import { confirmBox } from '../../ui/dialog.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, rpc, request, rows } from '../../core/api.js';
import { session } from '../../core/session.js';
import { bn, shortDate } from '../../core/bn.js';
import { LEVELS, SHIFT_IDS } from './logic.js';

const REQ_STATUS = { pending: ['অপেক্ষমাণ', 'warn'], approved: ['অনুমোদিত', 'good'], rejected: ['বাতিল', 'bad'], done: ['সম্পন্ন', 'good'] };
const KIND_BN = { name: 'নাম', phone: 'মোবাইল', class: 'ক্লাস', shift: 'ব্যাচ', other: 'অন্যান্য' };

export function studentRequestsPage(ctx) {
  const isAdmin = ctx.me?.role === 'admin', uid = session.uid();
  return dataPage({
    key: 'office.sreqs',
    load: async () => {
      const [rRes, sRes] = await Promise.all([
        sel('student_change_requests', 'select=id,student_id,new_class_level,new_shifts,note,status,admin_note,created_at,student:students(class_level,roll,profile:profiles!students_profile_id_fkey(full_name)),requester:profiles!student_change_requests_requested_by_fkey(full_name)&order=status.desc,created_at.desc&limit=200'),
        isAdmin ? { kind: 'ok', data: [] } : sel('students', 'select=id,class_level,roll,profile:profiles!students_profile_id_fkey(full_name)&active=is.true&order=class_level,roll&limit=500'),
      ]);
      if (rRes.kind !== 'ok') return { kind: rRes.kind === 'offline' ? 'offline' : 'error' };
      return { kind: 'ok', data: { list: rows(rRes), students: sRes.kind === 'ok' ? rows(sRes) : [] } };
    },
    isEmpty: () => false,
    draw: ({ list, students }, reload) => {
      const addSheet = () => {
        let sid = students[0]?.id || '', newCls = null, shifts = [];
        const selEl = h('select', { class: 'de-field__input', 'aria-label': 'শিক্ষার্থী' },
          ...students.map(s => h('option', { value: s.id, text: `${s.profile?.full_name || '—'} · ক্লাস ${bn(s.class_level)} · রোল ${bn(s.roll || '')}` })));
        selEl.onchange = () => { sid = selEl.value; };
        const clsBox = h('div'), shBox = h('div'), note = field({ label: 'কারণ বা কী বদলাবেন', maxlength: 300, multiline: true, rows: 3 });
        const drawPick = () => {
          clsBox.replaceChildren(chipRow('নতুন ক্লাস', [chip('ক্লাস বদল নেই', newCls == null, () => { newCls = null; drawPick(); }), ...LEVELS.map(l => chip(bn(l), newCls === l, () => { newCls = l; drawPick(); }))]));
          shBox.replaceChildren(chipRow('ব্যাচ', [chip('ব্যাচ বদল নেই', !shifts.length, () => { shifts = []; drawPick(); }), ...SHIFT_IDS.map(([k, l]) => chip(l, shifts.includes(k), () => { shifts = shifts.includes(k) ? shifts.filter(x => x !== k) : [...shifts, k]; drawPick(); }))]));
        };
        drawPick();
        const go = h('button', {
          class: 'de-btn de-btn--primary', type: 'button', text: 'অ্যাডমিনকে পাঠান',
          onclick: async () => {
            const t = note.input.value.trim();
            if (!sid) return toast('শিক্ষার্থী বেছে নিন।');
            if (!t && newCls == null && !shifts.length) return note.error('কী বদলাতে চান লিখুন বা বাছুন।');
            go.disabled = true;
            const r = await request('POST', '/rest/v1/student_change_requests?select=id', {
              coaching_id: ctx.me.coaching_id, student_id: sid, requested_by: uid,
              new_class_level: newCls, new_shifts: shifts.length ? shifts : null, note: t || null,
            }, { prefer: 'return=representation' });
            go.disabled = false;
            if (r.kind !== 'ok') return toast('পাঠানো যায়নি।');
            sheet.close(); toast('অনুরোধ পাঠানো হয়েছে।'); reload();
          },
        });
        const sheet = openSheet({ title: 'পরিবর্তনের অনুরোধ', content: h('div', { class: 'sheet-col' }, selEl, clsBox, shBox, note.el, go) });
      };

      const decide = req => {
        const note = field({ label: 'মন্তব্য (ঐচ্ছিক)', maxlength: 150 });
        const ok = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'অনুমোদন ও বদলান' });
        const no = h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'বাতিল' });
        const sheet = openSheet({
          title: req.student?.profile?.full_name || 'শিক্ষার্থী',
          content: h('div', { class: 'sheet-col' },
            req.new_class_level ? h('p', { class: 'tc-body', text: `নতুন ক্লাস: ${bn(req.new_class_level)}` }) : null,
            req.new_shifts?.length ? h('p', { class: 'tc-body', text: `নতুন ব্যাচ: ${req.new_shifts.map(s => SHIFT_IDS.find(x => x[0] === s)?.[1] || s).join(', ')}` }) : null,
            req.note ? h('p', { class: 'tc-body', text: req.note }) : null,
            note.el, ok, no),
        });
        const act = async app => {
          ok.disabled = no.disabled = true;
          const r = await rpc('decide_student_request', { p_id: req.id, p_approve: app, p_note: note.input.value.trim() || null });
          ok.disabled = no.disabled = false;
          if (r.kind !== 'ok') return toast('হয়নি, আবার চেষ্টা করুন।');
          sheet.close(); toast(app ? 'অনুমোদন হয়েছে' : 'বাতিল হয়েছে'); reload();
        };
        ok.onclick = () => act(true);
        no.onclick = () => act(false);
      };

      return h('div', { class: 'tc-page' },
        !isAdmin ? h('button', { class: 'de-btn de-btn--primary', type: 'button', text: '+ পরিবর্তনের অনুরোধ পাঠান', onclick: addSheet }) : null,
        list.length ? list.map(r => {
          const [stLabel, stTone] = REQ_STATUS[r.status] || REQ_STATUS.pending;
          return h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('div', { class: 'tc-grow' },
                h('b', { text: r.student?.profile?.full_name || 'শিক্ষার্থী' }),
                h('p', { class: 'tc-cap', text: `ক্লাস ${bn(r.student?.class_level || '')} · অনুরোধ করেছেন ${r.requester?.full_name || '—'}` })),
              h('span', { class: `de-chip de-chip--${stTone}`, text: stLabel })),
            r.new_class_level ? h('p', { class: 'tc-sub', text: `নতুন ক্লাস: ${bn(r.new_class_level)}` }) : null,
            r.new_shifts?.length ? h('p', { class: 'tc-sub', text: `নতুন ব্যাচ: ${r.new_shifts.map(s => SHIFT_IDS.find(x => x[0] === s)?.[1] || s).join(', ')}` }) : null,
            r.note ? h('p', { class: 'tc-body', text: r.note }) : null,
            r.admin_note ? h('p', { class: 'tc-cap', text: `মন্তব্য: ${r.admin_note}` }) : null,
            r.status === 'pending' ? (isAdmin
              ? h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সিদ্ধান্ত নিন', onclick: () => decide(r) })
              : h('button', {
                class: 'de-btn de-btn--secondary', type: 'button', text: 'অনুরোধ তুলে নিন',
                onclick: async () => {
                  if (!await confirmBox({ title: 'অনুরোধ তুলে নেবেন?', text: r.student?.profile?.full_name || '', ok: 'হ্যাঁ' })) return;
                  const d = await request('DELETE', `/rest/v1/student_change_requests?id=eq.${r.id}&status=eq.pending`, undefined, { prefer: 'return=minimal' });
                  if (d.kind !== 'ok') return toast('তোলা যায়নি।');
                  toast('তুলে নেওয়া হয়েছে।'); reload();
                },
              })) : null);
        }) : stateCard({ kind: 'empty', title: 'কোনো পরিবর্তনের অনুরোধ নেই', text: 'শিক্ষক কোনো শিক্ষার্থীর ক্লাস বা ব্যাচ বদলানোর অনুরোধ করলে এখানে আসবে।' }));
    },
  });
}

export function profileRequestsPage() {
  let onlyPending = true;
  return dataPage({
    key: 'office.preqs',
    load: async () => {
      const f = onlyPending ? '&status=eq.pending' : '';
      const r = await sel('profile_requests', `select=id,profile_id,about_student_id,kind,message,status,admin_note,created_at&order=created_at.desc&limit=200${f}`);
      if (r.kind !== 'ok') return { kind: r.kind === 'offline' ? 'offline' : 'error' };
      const list = rows(r);
      const pIds = [...new Set(list.map(x => x.profile_id).filter(Boolean))];
      const sIds = [...new Set(list.map(x => x.about_student_id).filter(Boolean))];
      const [pRes, sRes] = await Promise.all([
        pIds.length ? sel('profiles', `select=id,full_name,role&id=in.(${pIds.join(',')})`) : { kind: 'ok', data: [] },
        sIds.length ? sel('students', `select=id,profile:profiles!students_profile_id_fkey(full_name)&id=in.(${sIds.join(',')})`) : { kind: 'ok', data: [] },
      ]);
      const pMap = Object.fromEntries(rows(pRes).map(x => [x.id, x]));
      const sMap = Object.fromEntries(rows(sRes).map(x => [x.id, x.profile?.full_name]));
      return { kind: 'ok', data: list.map(x => ({ ...x, requester: pMap[x.profile_id], aboutName: sMap[x.about_student_id] || '' })) };
    },
    isEmpty: () => false,
    draw: (list, reload) => {
      const decide = req => {
        const note = field({ label: 'মন্তব্য (ঐচ্ছিক)', maxlength: 150 });
        const ok = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সম্পন্ন' });
        const no = h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'বাতিল' });
        const sheet = openSheet({
          title: req.requester?.full_name || 'অনুরোধ',
          content: h('div', { class: 'sheet-col' }, h('p', { class: 'tc-body', text: req.message }), note.el, ok, no),
        });
        const act = async status => {
          ok.disabled = no.disabled = true;
          const r = await rpc('decide_profile_request', { p_id: req.id, p_status: status, p_note: note.input.value.trim() || null });
          ok.disabled = no.disabled = false;
          if (r.kind !== 'ok') return toast('হয়নি, আবার চেষ্টা করুন।');
          sheet.close(); toast('সংরক্ষিত হয়েছে।'); reload();
        };
        ok.onclick = () => act('done');
        no.onclick = () => act('rejected');
      };

      return h('div', { class: 'tc-page' },
        chipRow('অবস্থা', [
          chip('অপেক্ষমাণ', onlyPending, () => { onlyPending = true; reload(); }),
          chip('সবগুলো', !onlyPending, () => { onlyPending = false; reload(); }),
        ]),
        list.length ? list.map(r => {
          const [stLabel, stTone] = REQ_STATUS[r.status] || REQ_STATUS.pending;
          return h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('div', { class: 'tc-grow' },
                h('b', { text: `${r.requester?.full_name || '—'} · ${KIND_BN[r.kind] || r.kind}` }),
                h('p', { class: 'tc-cap', text: `${r.aboutName ? r.aboutName + ' · ' : ''}${shortDate(r.created_at)}` })),
              h('span', { class: `de-chip de-chip--${stTone}`, text: stLabel })),
            h('p', { class: 'tc-body', text: r.message }),
            r.admin_note ? h('p', { class: 'tc-cap', text: `মন্তব্য: ${r.admin_note}` }) : null,
            r.status === 'pending' ? h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সিদ্ধান্ত নিন', onclick: () => decide(r) }) : null);
        }) : stateCard({ kind: 'empty', title: 'কোনো প্রোফাইল অনুরোধ নেই', text: 'কেউ নাম/নম্বর/ক্লাস বদলের অনুরোধ করলে এখানে আসবে।' }));
    },
  });
}
