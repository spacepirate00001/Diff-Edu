// "ছুটি ও বদলি" (teacher + admin): request leave, withdraw pending, admin approves/rejects + assigns substitute + notifies guardians.
import { h } from '../../ui/dom.js';
import { chip, chipRow } from '../../ui/chip.js';
import { field } from '../../ui/field.js';
import { openSheet } from '../../ui/sheet.js';
import { confirmBox } from '../../ui/dialog.js';
import { toast } from '../../ui/toast.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, request, rows } from '../../core/api.js';
import { session } from '../../core/session.js';
import { bn, dhakaDay, shortDate } from '../../core/bn.js';
import { sendNotice } from '../teacher/data.js';

const COLS = 'id,teacher_id,day_from,day_to,reason,status,substitute_id,admin_note,teacher:profiles!leave_requests_teacher_id_fkey(full_name),substitute:profiles!leave_requests_substitute_id_fkey(full_name)';
const STATUS = { pending: ['অপেক্ষমাণ', 'warn'], approved: ['অনুমোদিত', 'good'], rejected: ['বাতিল', 'bad'] };
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const rangeText = (a, b) => (a === b ? shortDate(a + 'T00:00:00+06:00') : `${shortDate(a + 'T00:00:00+06:00')} – ${shortDate(b + 'T00:00:00+06:00')}`);

export function leavePage(ctx) {
  const isAdmin = ctx.me?.role === 'admin', uid = session.uid();
  let tab = isAdmin ? 'all' : 'mine';

  return dataPage({
    key: 'office.leave',
    load: async () => {
      const myP = sel('leave_requests', `select=${COLS}&teacher_id=eq.${uid}&order=day_from.desc&limit=30`);
      if (!isAdmin) {
        const r = await myP;
        return r.kind === 'ok' ? { kind: 'ok', data: { mine: rows(r), all: [], staff: [] } } : { kind: r.kind === 'offline' ? 'offline' : 'error' };
      }
      const [mRes, pRes, dRes, sRes] = await Promise.all([
        myP,
        sel('leave_requests', `select=${COLS}&status=eq.pending&order=day_from&limit=200`),
        sel('leave_requests', `select=${COLS}&status=neq.pending&order=day_from.desc&limit=40`),
        sel('staff_public', 'select=id,full_name,role&order=full_name'),
      ]);
      if (pRes.kind !== 'ok') return { kind: pRes.kind === 'offline' ? 'offline' : 'error' };
      return {
        kind: 'ok',
        data: {
          mine: mRes.kind === 'ok' ? rows(mRes) : [],
          all: [...rows(pRes), ...(dRes.kind === 'ok' ? rows(dRes) : [])],
          staff: sRes.kind === 'ok' ? rows(sRes) : [],
        },
      };
    },
    isEmpty: () => false,
    draw: (d, reload) => {
      const tabs = isAdmin ? chipRow('ছুটি', [
        chip(`অনুরোধসমূহ (${bn(d.all.filter(x => x.status === 'pending').length)})`, tab === 'all', () => { tab = 'all'; reload(); }),
        chip('আমার ছুটি', tab === 'mine', () => { tab = 'mine'; reload(); }),
      ]) : null;

      if (isAdmin && tab === 'all') {
        const openDecide = req => {
          let subId = req.substitute_id || null;
          const subs = d.staff.filter(s => s.id !== req.teacher_id);
          const subBox = h('div'), note = field({ label: 'মন্তব্য (ঐচ্ছিক)', maxlength: 150 });
          const drawSub = () => subBox.replaceChildren(chipRow('বদলি শিক্ষক', [
            chip('কেউ না', !subId, () => { subId = null; drawSub(); }),
            ...subs.map(s => chip(s.full_name, subId === s.id, () => { subId = s.id; drawSub(); })),
          ]));
          drawSub();
          const approve = h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'অনুমোদন' });
          const reject = h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'বাতিল' });
          const sheet = openSheet({
            title: req.teacher?.full_name || 'শিক্ষক',
            content: h('div', { class: 'sheet-col' },
              h('p', { class: 'de-row__sub', text: `${rangeText(req.day_from, req.day_to)} · ${req.reason}` }),
              subBox, note.el,
              h('p', { class: 'tc-cap', text: 'অনুমোদন দিলে অভিভাবকদের কাছে নোটিশ যাবে।' }),
              approve, reject),
          });
          const act = async ok => {
            approve.disabled = reject.disabled = true;
            const r = await request('PATCH', `/rest/v1/leave_requests?id=eq.${req.id}&select=id`, {
              status: ok ? 'approved' : 'rejected',
              substitute_id: ok ? subId : null,
              admin_note: note.input.value.trim(),
              decided_at: new Date().toISOString(),
            }, { prefer: 'return=representation' });
            approve.disabled = reject.disabled = false;
            if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই। নেট এলে আবার চেষ্টা করুন।' : 'হয়নি, আবার চেষ্টা করুন।');
            if (ok) {
              const subName = subs.find(s => s.id === subId)?.full_name;
              const body = `${rangeText(req.day_from, req.day_to)} ${req.teacher?.full_name || 'শিক্ষক'} ছুটিতে থাকবেন। `
                + (subName ? `এই সময় ক্লাস নেবেন ${subName}। ক্লাসের সময় একই থাকবে।` : 'ক্লাসের বিষয়ে কোচিং থেকে জানানো হবে।');
              await sendNotice({ title: 'শিক্ষকের ছুটি', body, audience: 'guardians', class_level: null });
            }
            sheet.close(); toast(ok ? 'অনুমোদিত হয়েছে' : 'বাতিল হয়েছে'); reload();
          };
          approve.onclick = () => act(true);
          reject.onclick = () => act(false);
        };

        return h('div', { class: 'tc-page' }, tabs,
          d.all.length ? d.all.map(r => {
            const [stLabel, stTone] = STATUS[r.status] || STATUS.pending;
            return h('section', { class: 'de-card tc-card' },
              h('div', { class: 'tc-row' },
                h('div', { class: 'tc-grow' },
                  h('b', { text: r.teacher?.full_name || 'শিক্ষক' }),
                  h('p', { class: 'tc-cap', text: rangeText(r.day_from, r.day_to) })),
                h('span', { class: `de-chip de-chip--${stTone}`, text: stLabel })),
              h('p', { class: 'tc-body', text: r.reason }),
              r.substitute?.full_name ? h('p', { class: 'tc-cap', text: `বদলি: ${r.substitute.full_name}` }) : null,
              r.admin_note ? h('p', { class: 'tc-cap', text: `মন্তব্য: ${r.admin_note}` }) : null,
              r.status === 'pending' ? h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'সিদ্ধান্ত নিন', onclick: () => openDecide(r) }) : null);
          }) : stateCard({ kind: 'empty', title: 'কোনো ছুটির আবেদন নেই', text: 'কেউ আবেদন করলে এখানে আসবে।' }));
      }

      const today = dhakaDay();
      let from = today, days = 1;
      const reason = field({ label: 'কারণ (সংক্ষেপে)', maxlength: 200, multiline: true, rows: 2 });
      const fromBox = h('div'), daysBox = h('div');
      const drawForm = () => {
        fromBox.replaceChildren(chipRow('কবে থেকে', [0, 1, 2, 3, 5, 7].map(o => {
          const d0 = addDays(today, o);
          return chip(o === 0 ? 'আজ' : o === 1 ? 'কাল' : shortDate(d0 + 'T00:00:00+06:00'), from === d0, () => { from = d0; drawForm(); });
        })));
        daysBox.replaceChildren(chipRow('কত দিন', [1, 2, 3, 4, 5, 7].map(n => chip(`${bn(n)} দিন`, days === n, () => { days = n; drawForm(); }))));
      };
      drawForm();
      const sendBtn = h('button', {
        class: 'de-btn de-btn--primary', type: 'button', text: 'অনুরোধ পাঠান',
        onclick: async () => {
          const t = reason.input.value.trim();
          reason.error(t ? '' : 'কারণ লিখুন।');
          if (!t) return;
          sendBtn.disabled = true;
          const r = await request('POST', '/rest/v1/leave_requests?select=id', {
            coaching_id: ctx.me.coaching_id, teacher_id: uid,
            day_from: from, day_to: addDays(from, days - 1), reason: t,
          }, { prefer: 'return=representation' });
          sendBtn.disabled = false;
          if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই। নেট এলে আবার পাঠান।' : 'পাঠানো যায়নি।');
          toast('অনুরোধ পাঠানো হয়েছে।'); reload();
        },
      });

      return h('div', { class: 'tc-page' }, tabs,
        h('section', { class: 'de-card tc-card' },
          h('h2', { class: 'tc-h', text: 'নতুন অনুরোধ' }),
          fromBox, daysBox, reason.el, sendBtn),
        h('h2', { class: 'tc-h', text: 'আমার অনুরোধ' }),
        d.mine.length ? d.mine.map(r => {
          const [stLabel, stTone] = STATUS[r.status] || STATUS.pending;
          return h('section', { class: 'de-card tc-card' },
            h('div', { class: 'tc-row' },
              h('b', { class: 'tc-grow', text: rangeText(r.day_from, r.day_to) }),
              h('span', { class: `de-chip de-chip--${stTone}`, text: stLabel })),
            h('p', { class: 'tc-body', text: r.reason }),
            r.substitute?.full_name ? h('p', { class: 'tc-cap', text: `বদলি: ${r.substitute.full_name}` }) : null,
            r.admin_note ? h('p', { class: 'tc-cap', text: `মন্তব্য: ${r.admin_note}` }) : null,
            r.status === 'pending' ? h('button', {
              class: 'de-btn de-btn--secondary', type: 'button', text: 'অনুরোধ তুলে নিন',
              onclick: async () => {
                if (!await confirmBox({ title: 'অনুরোধ তুলে নেবেন?', text: rangeText(r.day_from, r.day_to), ok: 'হ্যাঁ, তুলে নিন' })) return;
                const res = await request('DELETE', `/rest/v1/leave_requests?id=eq.${r.id}`, undefined, { prefer: 'return=minimal' });
                if (res.kind !== 'ok') return toast('তোলা যায়নি।');
                toast('অনুরোধ তুলে নেওয়া হয়েছে।'); reload();
              },
            }) : null);
        }) : h('p', { class: 'tc-sub', text: 'এখনো কোনো ছুটির আবেদন নেই।' }));
    },
  });
}
