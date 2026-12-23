// "অভিভাবক মিটিং" / "শিক্ষকের সাথে মিটিং": Staff opens 10-30 min slots; Guardians book up to 3 active slots for a child.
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
import { kids } from '../../core/children.js';
import { bn, dhakaDay, dhakaParts, shortDate } from '../../core/bn.js';

const COLS = 'id,teacher_id,starts_at,minutes,place,booked_by,student_id,note,student:students(roll,profile:profiles!students_profile_id_fkey(full_name))';
const fmtTime = iso => {
  const p = dhakaParts(iso);
  const h12 = p.hh % 12 || 12;
  return `${shortDate(iso)} · ${bn(h12)}:${bn(String(p.mm).padStart(2, '0'))} ${p.hh < 12 ? 'AM' : 'PM'}`;
};
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function meetingsPage(ctx) {
  const role = ctx.me?.role, isStaff = role === 'teacher' || role === 'admin', uid = session.uid();
  let scopeAll = false;

  return dataPage({
    key: 'office.meetings',
    load: async () => {
      const today = dhakaDay();
      const [sRes, stRes] = await Promise.all([
        sel('meeting_slots', `select=${COLS}&starts_at=gte.${today}T00:00:00%2B06:00&order=starts_at&limit=100`),
        sel('staff_public', 'select=id,full_name,role&order=full_name'),
      ]);
      if (sRes.kind !== 'ok') return { kind: sRes.kind === 'offline' ? 'offline' : 'error' };
      const names = Object.fromEntries((stRes.kind === 'ok' ? rows(stRes) : []).map(x => [x.id, x.full_name]));
      if (role === 'guardian' && !kids.list().length) await kids.load({ maxAge: 15000 });
      return { kind: 'ok', data: { slots: rows(sRes).map(s => ({ ...s, teacherName: names[s.teacher_id] || 'শিক্ষক' })), kids: kids.list() } };
    },
    isEmpty: () => false,
    draw: (d, reload) => {
      if (isStaff) {
        const today = dhakaDay();
        let day = today, hour = 16, min = 0, dur = 15;
        const dBox = h('div'), hBox = h('div'), durBox = h('div');
        const drawPick = () => {
          dBox.replaceChildren(chipRow('দিন', [0, 1, 2, 3, 4, 5].map(o => { const v = addDays(today, o); return chip(o === 0 ? 'আজ' : o === 1 ? 'কাল' : shortDate(v + 'T00:00:00+06:00'), day === v, () => { day = v; drawPick(); }); })));
          hBox.replaceChildren(chipRow('সময়', [15, 16, 17, 18, 19, 20].flatMap(hh => [0, 30].filter(mm => hh < 20 || mm === 30 || mm === 0).map(mm => {
            const h12 = hh % 12 || 12;
            return chip(`${bn(h12)}:${bn(String(mm).padStart(2, '0'))}`, hour === hh && min === mm, () => { hour = hh; min = mm; drawPick(); });
          }))));
          durBox.replaceChildren(chipRow('সময়কাল', [10, 15, 20, 30].map(m => chip(`${bn(m)} মি.`, dur === m, () => { dur = m; drawPick(); }))));
        };
        drawPick();
        const addBtn = h('button', {
          class: 'de-btn de-btn--primary', type: 'button', text: 'মিটিংয়ের সময় খুলুন',
          onclick: async () => {
            const startsAt = `${day}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+06:00`;
            addBtn.disabled = true;
            const r = await request('POST', '/rest/v1/meeting_slots?select=id', { coaching_id: ctx.me.coaching_id, teacher_id: uid, starts_at: startsAt, minutes: dur, place: 'কোচিং অফিস' }, { prefer: 'return=representation' });
            addBtn.disabled = false;
            if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই' : 'খোলা যায়নি');
            toast('সময় খোলা হয়েছে।'); reload();
          },
        });
        const shown = role === 'admin' && scopeAll ? d.slots : d.slots.filter(s => s.teacher_id === uid);
        return h('div', { class: 'tc-page' },
          h('section', { class: 'de-card tc-card' }, h('h2', { class: 'tc-h', text: 'নতুন সময় খুলুন' }), dBox, hBox, durBox, addBtn),
          role === 'admin' ? chipRow('কার সময়', [chip('আমার সময়', !scopeAll, () => { scopeAll = false; reload(); }), chip('সব শিক্ষকের', scopeAll, () => { scopeAll = true; reload(); })]) : null,
          shown.length ? shown.map(s => h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('div', { class: 'tc-grow' },
                h('b', { text: fmtTime(s.starts_at) }),
                h('p', { class: 'tc-cap', text: `${s.teacherName} · ${bn(s.minutes)} মিনিট · ${s.place || 'কোচিং অফিস'}` })),
              h('span', { class: 'de-chip ' + (s.booked_by ? 'de-chip--good' : 'de-chip--plain'), text: s.booked_by ? 'বুকড' : 'খালি' })),
            s.booked_by ? h('p', { class: 'tc-body', text: `শিক্ষার্থী: ${s.student?.profile?.full_name || '—'}${s.note ? ' · ' + s.note : ''}` }) : null,
            h('button', {
              class: 'de-btn de-btn--secondary', type: 'button', text: s.booked_by ? 'বুকিং বাতিল করুন' : 'সময় মুছুন',
              onclick: async () => {
                if (!await confirmBox({ title: s.booked_by ? 'বুকিং বাতিল করবেন?' : 'সময় মুছবেন?', text: fmtTime(s.starts_at), ok: 'হ্যাঁ' })) return;
                const r = s.booked_by ? await rpc('cancel_meeting', { p_slot_id: s.id }) : await request('DELETE', `/rest/v1/meeting_slots?id=eq.${s.id}`, undefined, { prefer: 'return=minimal' });
                if (r.kind !== 'ok') return toast('করা যায়নি।');
                toast('হয়ে গেছে।'); reload();
              },
            }))) : stateCard({ kind: 'empty', title: 'কোনো মিটিং স্লট নেই', text: 'উপর থেকে সময় খুলুন।' }));
      }

      // Guardian view
      const kidList = d.kids || [];
      let kidId = kids.current()?.id || kidList[0]?.id || null;
      const openSlots = d.slots.filter(s => !s.booked_by);
      const mine = d.slots.filter(s => s.booked_by === uid);

      const book = slot => {
        if (!kidId) return toast('কোনো সন্তান যুক্ত নেই।');
        const note = field({ label: 'কী বিষয়ে কথা বলবেন (ঐচ্ছিক)', maxlength: 200 });
        const kidBox = h('div');
        const drawKids = () => kidBox.replaceChildren(kidList.length > 1 ? chipRow('কোন সন্তান', kidList.map(k => chip(k.name, kidId === k.id, () => { kidId = k.id; drawKids(); }))) : '');
        drawKids();
        const go = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'বুক করুন' });
        const sheet = openSheet({ title: `${slot.teacherName} · ${fmtTime(slot.starts_at)}`, content: h('div', { class: 'sheet-col' }, kidBox, note.el, go) });
        go.onclick = async () => {
          go.disabled = true;
          const r = await rpc('book_meeting', { p_slot_id: slot.id, p_student_id: kidId, p_note: note.input.value.trim() || null });
          go.disabled = false;
          if (r.kind === 'ok') { sheet.close(); toast('মিটিং বুক হয়েছে।'); reload(); return; }
          const msg = JSON.stringify(r.data || '');
          if (/slot taken/i.test(msg)) toast('এই সময়টা আরেকজন বুক করেছেন। অন্য সময় নিন।');
          else if (/too many bookings/i.test(msg)) toast('একসঙ্গে সর্বোচ্চ ৩টা মিটিং বুক করা যায়।');
          else toast('বুক করা যায়নি।');
        };
      };

      return h('div', { class: 'tc-page' },
        mine.length ? [
          h('h2', { class: 'tc-h', text: 'আমার বুক করা মিটিং' }),
          ...mine.map(s => h('section', { class: 'de-card tc-card' },
            h('b', { text: `${s.teacherName} · ${fmtTime(s.starts_at)}` }),
            h('p', { class: 'tc-cap', text: `${s.student?.profile?.full_name || ''} · ${s.place || 'কোচিং অফিস'}` }),
            s.note ? h('p', { class: 'tc-body', text: s.note }) : null,
            h('button', {
              class: 'de-btn de-btn--secondary', type: 'button', text: 'বাতিল করুন',
              onclick: async () => {
                if (!await confirmBox({ title: 'মিটিং বাতিল করবেন?', text: fmtTime(s.starts_at), ok: 'হ্যাঁ, বাতিল' })) return;
                const r = await rpc('cancel_meeting', { p_slot_id: s.id });
                if (r.kind !== 'ok') return toast('বাতিল করা যায়নি।');
                toast('বাতিল হয়েছে।'); reload();
              },
            }))),
        ] : null,
        h('h2', { class: 'tc-h', text: 'খালি সময়' }),
        openSlots.length ? openSlots.map(s => h('section', { class: 'de-card tc-card' },
          h('div', { class: 'tc-row' },
            h('div', { class: 'tc-grow' }, h('b', { text: s.teacherName }), h('p', { class: 'tc-cap', text: `${fmtTime(s.starts_at)} · ${bn(s.minutes)} মিনিট · ${s.place || 'কোচিং অফিস'}` })),
            h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'বুক করুন', onclick: () => book(s) }))))
          : stateCard({ kind: 'empty', title: 'এখন কোনো খালি সময় নেই', text: 'শিক্ষক সময় খুললে এখানে দেখাবে।' }));
    },
  });
}
