// "CCTV যাচাই" (teacher + admin): low-confidence camera sightings waiting for confirmation (resolve_gate_review).
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { stateCard } from '../../ui/states.js';
import { confirmBox } from '../../ui/dialog.js';
import { saveBar } from '../../ui/savebar.js';
import { bn } from '../../core/bn.js';
import { loadReview, resolveReview } from './data.js';
import { reviewCall } from './logic.js';

export function reviewPage() {
  return dataPage({
    key: 't.review',
    load: loadReview,
    isEmpty: d => !d.length,
    empty: () => stateCard({ kind: 'empty', title: 'ক্যামেরা যাচাইয়ের কিছু নেই', text: 'সন্দেহজনক কোনো শনাক্ত থাকলে এখানে আসবে।' }),
    draw: (items, reload) => {
      const decide = async (it, accept) => {
        if (accept && !await confirmBox({ title: `${it.name}: ঠিক আছে?`, text: 'এসেছে বলে ধরা হবে। অফিস চুপ মোড বন্ধ করলে অভিভাবকের কাছে "এসেছে" খবর যাবে।', ok: 'হ্যাঁ, ঠিক আছে', cancel: 'না' })) return;
        const st = await resolveReview(reviewCall(it.id, accept));
        saveBar.show(st, { text: st === 'saved' ? (accept ? 'ঠিক আছে বলা হয়েছে' : 'ভুল বলা হয়েছে') : undefined });
        if (st === 'saved' || st === 'queued') reload();
      };
      return h('div', { class: 'tc-page' },
        h('p', { class: 'tc-cap', text: 'ক্যামেরা পুরোপুরি নিশ্চিত নয়। আপনি "ঠিক আছে" বা "ভুল" না চাপলে অভিভাবকের কাছে কোনো তথ্য যাবে না।' }),
        ...items.map(it => h('section', { class: 'de-card tc-card' },
          h('div', { class: 'tc-row' },
            h('div', { class: 'tc-grow' },
              h('b', { text: it.name }),
              h('p', { class: 'tc-cap', text: `${it.level ? 'ক্লাস ' + bn(it.level) + ' · ' : ''}${it.roll != null ? 'রোল ' + bn(it.roll) + ' · ' : ''}মিল ${bn(it.pct)}%` })),
            h('span', { class: 'de-chip de-chip--warn', text: 'যাচাই বাকি' })),
          h('div', { class: 'tc-wrap' },
            h('button', { class: 'de-btn de-btn--primary', type: 'button', text: 'ঠিক আছে', onclick: () => decide(it, true) }),
            h('button', { class: 'de-btn de-btn--secondary', type: 'button', text: 'ভুল', onclick: () => decide(it, false) })))));
    },
  });
}
