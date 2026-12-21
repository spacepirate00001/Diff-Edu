// Live CCTV & Coaching PC Status Dashboard (viewable from Coaching PC, Home PC, or Phone).
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { sel, rows } from '../../core/api.js';
import { bn } from '../../core/bn.js';

const load = async () => {
  const r = await sel('gate_health', 'select=updated_at,rss_mb,clock_synced,lan_ok,outbox_pending,outbox_rejected,cameras_json&order=updated_at.desc&limit=1');
  if (r.kind !== 'ok') return { kind: r.kind === 'offline' ? 'offline' : 'error' };
  return { kind: 'ok', data: rows(r)[0] || null };
};

export function cctvStatusPage() {
  return dataPage({
    key: 'office.cctvStatus',
    load,
    isEmpty: d => !d,
    empty: () => stateCard({
      kind: 'empty',
      title: 'এখনো কোনো স্ট্যাটাস আসেনি',
      text: 'কোচিং PC চালু থাকলে প্রতি ১ মিনিটে এখানে লাইভ অবস্থা দেখাবে।',
    }),
    draw: (d, reload) => {
      const ms = d.updated_at ? new Date(d.updated_at).getTime() : NaN;
      const ageSec = Number.isFinite(ms) ? Math.max(0, Math.round((Date.now() - ms) / 1000)) : null;
      const online = ageSec !== null && ageSec < 180;
      const cams = Object.entries(d.cameras_json || {});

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
          h('b', { text: 'কোচিং PC (DESKTOP-88QS15L)' }),
          badge(online, 'অনলাইন ✅', 'অফলাইন ⚠️')),
        h('div', { class: 'de-row__sub', text: ageSec !== null ? `শেষ আপডেট: ${bn(ageSec)} সেকেন্ড আগে` : 'শেষ আপডেট: অজানা' }),
        h('div', { class: 'de-row__sub', text: `RAM: ${bn(Math.round(d.rss_mb || 0))} MB · ঘড়ি সিঙ্ক: ${d.clock_synced ? 'ঠিক আছে' : 'সমস্যা'}` }),
        h('div', { class: 'de-row__sub', text: `লোকাল নেট (LAN): ${d.lan_ok ? 'চালু' : 'বন্ধ'} · Outbox বাকি: ${bn(d.outbox_pending || 0)} · বাদ: ${bn(d.outbox_rejected || 0)}` }));

      const camList = h('div', { class: 'de-card' },
        h('ul', { class: 'tc-list' },
          ...cams.map(([name, age]) => {
            const safeAge = age !== null && age !== undefined && Number.isFinite(Number(age)) ? Math.max(0, Number(age)) : null;
            const up = safeAge !== null && safeAge < 60;
            return h('li', {},
              h('div', { class: 'de-row more-row' },
                h('span', { class: 'de-row__main' },
                  h('span', { class: 'de-row__title', text: name }),
                  h('span', { class: 'de-row__sub', text: up ? `ফ্রেম বয়স: ${bn(Math.round(safeAge))} সেকেন্ড` : 'সিগন্যাল নেই' })),
                badge(up, 'চালু ✅', 'বন্ধ ❌')));
          })));

      return h('div', { class: 'tc-page' }, refreshBtn, pcCard,
        h('h2', { class: 'inbox-group__h', text: `ক্যামেরা (${bn(cams.length)}টি)` }), camList);
    },
  });
}
