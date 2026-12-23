// Admin: আজ · ক্লাস · অফিস · আরও.
import { h } from '../ui/dom.js';
import { navRow } from '../ui/navrow.js';
import { features } from '../core/features.js';
import { staffToday } from '../features/today/today.js';
import { moreTab } from '../features/more/more.js';
import { officeTab } from '../features/office/hub.js';

function adminClassTab(ctx) {
  const f = features;
  const g = (title, rows) => {
    const items = rows.filter(Boolean);
    return items.length ? h('section', { class: 'more-group' }, h('h2', { class: 'inbox-group__h', text: title }), h('div', { class: 'de-card more-card' }, ...items)) : null;
  };
  const r = (ic, text, sub, path) => navRow({ ic, text, sub, onclick: () => ctx.go(path) });
  return {
    node: h('div', { class: 'more' },
      g('ক্লাসের কাজ', [
        f.has('attendance') ? r('check', 'উপস্থিতি গ্রহণ', 'ক্লাস বা পরীক্ষার হাজিরা', '/class/attend') : null,
        f.has('attendance') ? r('clock', 'আজ কার হাজিরা', 'কোন ক্লাসের উপস্থিতি কে নিয়েছেন', '/class/board') : null,
        f.has('ratings') ? r('star', 'ক্লাস রেটিং', 'উপস্থিতদের আচরণ ও কাজ', '/class/rate') : null,
        r('alert', 'শিক্ষার্থীদের সংকেত', '"বুঝিনি" ও মনের অবস্থা', '/class/signals'),
        r('help', 'প্রশ্ন বক্স', 'শিক্ষার্থীদের প্রশ্নের উত্তর', '/contact/doubts'),
        f.has('classroom_face') ? r('user', 'CCTV যাচাই', 'ক্যামেরার শনাক্ত দেখুন', '/class/review') : null,
      ]),
      g('শিক্ষার্থী ও অগ্রগতি', [
        r('alert', 'ঝুঁকিতে থাকা শিক্ষার্থী', 'যাদের দিকে খেয়াল রাখা দরকার', '/more/risk'),
        r('chart', 'ব্যাচ তুলনা', 'একই ক্লাসের ব্যাচগুলোর ফল', '/more/batch'),
      ]),
      g('পরীক্ষা ও যোগাযোগ', [
        f.has('reports') ? r('exam', 'নম্বর এন্ট্রি', 'পরীক্ষার নম্বর বসান', '/more/marks') : null,
        r('book', 'প্রশ্ন ব্যাংক', 'অধ্যায়ভিত্তিক প্রশ্ন', '/more/qbank'),
        f.has('notices') ? r('bell', 'নোটিশ পাঠান', 'অভিভাবক, শিক্ষার্থী বা শিক্ষকদের জানান', '/contact/notice') : null,
        f.has('chat') ? r('chat', 'অভিভাবকদের বার্তা', 'শিক্ষার্থী বেছে কথা বলুন', '/contact/guardians') : null,
        r('user', 'পরিচালকের বার্তা', 'ইনবক্সে নোটিশ দেখুন', '/inbox?kind=notice'),
        r('clock', 'অভিভাবক মিটিং', 'মিটিংয়ের সময় খুলুন ও দেখুন', '/more/meetings'),
      ]),
      g('অনুরোধ ও ছুটি', [
        r('clock', 'ছুটি ও বদলি', 'অনুরোধ দেখুন, বদলি ঠিক করুন', '/class/leave'),
        r('people', 'পরিবর্তনের অনুরোধ', 'শিক্ষকের ক্লাস/ব্যাচ পরিবর্তনের অনুরোধ', '/office/requests'),
        r('user', 'প্রোফাইল পরিবর্তনের অনুরোধ', 'নাম, নম্বর বা ক্লাস বদলের অনুরোধ', '/office/profile-requests'),
      ])),
  };
}

export function adminTab(id, ctx) {
  if (id === 'today') return staffToday(ctx);
  if (id === 'class') return adminClassTab(ctx);
  if (id === 'more') return moreTab(ctx);
  if (id === 'office') return officeTab(ctx);
  return null;
}
