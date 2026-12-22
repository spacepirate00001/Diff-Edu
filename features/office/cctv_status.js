// Live CCTV & Coaching PC Status Dashboard (viewable from Coaching PC, Home PC, or Phone).
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, rows } from '../../core/api.js';
import { bn } from '../../core/bn.js';

const load = async () => {
  const r = await sel('gate_health', 'select=updated_at,rss_mb,clock_synced,lan_ok,outbox_pending,outbox_rejected,cameras_json,tasks_json&order=updated_at.desc&limit=1');
  if (r.kind !== 'ok') return { kind: r.kind === 'offline' ? 'offline' : 'error' };
  return { kind: 'ok', data: rows(r)[0] || null };
};

export function cctvStatusPage() {
  const page = dataPage({
    key: 'office.cctvStatus',
    load,
    isEmpty: d => !d,
    empty: () => stateCard({
      kind: 'empty',
      title: 'এখনো কোনো স্ট্যাটাস আসেনি',
      text: 'এখনো কোচিং পিসি থেকে কোনো লাইভ স্ট্যাটাস আসেনি।',
    }),
    draw: (d, reload) => {
      const ms = d.updated_at ? new Date(d.updated_at).getTime() : NaN;
      const ageSec = Number.isFinite(ms) ? Math.max(0, Math.round((Date.now() - ms) / 1000)) : null;
      const online = ageSec !== null && ageSec < 180;
      const cams = Object.entries(d.cameras_json || {});
      const onlineCams = cams.filter(([, age]) => {
        const safeAge = age !== null && age !== undefined && age !== '' && Number.isFinite(Number(age)) ? Math.max(0, Number(age)) : null;
        return online && safeAge !== null && safeAge < 60;
      }).length;
      const tasks = Object.entries(d.tasks_json || {});

      const badge = (ok, yesTxt, noTxt) => h('span', {
        text: ok ? yesTxt : noTxt,
        style: `font-weight:600;color:${ok ? '#15803d' : '#b91c1c'}`,
      });

      const refreshBtn = h('button', {
        class: 'de-btn de-btn--primary',
        type: 'button',
        text: 'রিফ্রেশ করুন',
        style: 'margin-bottom:10px',
        onclick: () => reload(),
      });

      const pcCard = h('div', { class: 'de-card', style: 'padding:12px;margin-bottom:10px' },
        h('div', { style: 'display:flex;justify-content:space-between;align-items:center;margin-bottom:6px' },
          h('b', { text: online ? 'কোচিং পিসি অনলাইন' : 'কোচিং পিসি সাড়া দিচ্ছে না' }),
          badge(online, 'চালু ✅', 'বন্ধ ⚠️')),
        h('div', { class: 'de-row__sub', text: ageSec !== null ? `শেষ আপডেট: ${bn(ageSec)} সেকেন্ড আগে` : 'শেষ আপডেট: অজানা' }),
        h('div', { class: 'de-row__sub', text: online ? `RAM ব্যবহার: ${bn(Math.round(d.rss_mb || 0))} MB · ঘড়ি সিঙ্ক: ${d.clock_synced ? 'ঠিক আছে' : 'সমস্যা'}` : 'অজানা (PC বন্ধ)' }),
        h('div', { class: 'de-row__sub', text: `LAN / ক্যামেরা নেটওয়ার্ক: ${!online ? 'অজানা (PC বন্ধ)' : d.lan_ok ? 'ঠিক আছে' : 'বিচ্ছিন্ন'} · চালু ক্যামেরা: ${bn(onlineCams)} / ${bn(cams.length)}` }),
        h('div', { class: 'de-row__sub', text: `Outbox বাকি: ${bn(d.outbox_pending || 0)} · Outbox বাতিল: ${bn(d.outbox_rejected || 0)}` }));

      const camList = cams.length ? h('div', { class: 'de-card' },
        h('ul', { class: 'tc-list' },
          ...cams.map(([name, age]) => {
            const safeAge = age !== null && age !== undefined && age !== '' && Number.isFinite(Number(age)) ? Math.max(0, Number(age)) : null;
            const up = online && safeAge !== null && safeAge < 60;
            return h('li', {},
              h('div', { class: 'de-row more-row' },
                h('span', { class: 'de-row__main' },
                  h('span', { class: 'de-row__title', text: name }),
                  h('span', { class: 'de-row__sub', text: !online ? 'PC বন্ধ — লাইভ অবস্থা অজানা' : up ? `শেষ ফ্রেম: ${bn(Math.round(safeAge))} সেকেন্ড আগে` : 'এখনো ফ্রেম আসেনি' })),
                badge(up, 'চালু ✅', !online ? 'অজানা' : 'অফলাইন ❌')));
          }))) : h('p', { class: 'tc-sub', text: 'কোনো ক্যামেরার তথ্য পাওয়া যায়নি।' });

      const taskSection = tasks.length ? [
        h('h2', { class: 'inbox-group__h', text: 'অটোমেটেড টাস্ক' }),
        h('div', { class: 'de-card' },
          h('ul', { class: 'tc-list' },
            ...tasks.map(([name, state]) => {
              const ok = state === 'Running' || state === 'Ready';
              return h('li', {},
                h('div', { class: 'de-row more-row' },
                  h('span', { class: 'de-row__main' }, h('span', { class: 'de-row__title', text: name })),
                  badge(ok, String(state || '—'), String(state || '—'))));
            }))),
      ] : [];

      return h('div', { class: 'tc-page' }, refreshBtn, pcCard,
        h('h2', { class: 'inbox-group__h', text: `ক্যামেরাগুলো (${bn(cams.length)}টি)` }), camList, ...taskSection);
    },
  });
  const timer = setInterval(() => { if (!page.node.isConnected) clearInterval(timer); else if (!document.hidden) page.reload(); }, 30000);
  const origDestroy = page.destroy;
  return { ...page, destroy() { clearInterval(timer); origDestroy(); } };
}
