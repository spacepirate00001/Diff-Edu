// The admin's "অফিস" tab: what is live (fees, honorarium, admissions, notices) and, in words only, what is still to come.
import { h } from '../../ui/dom.js';
import { navRow } from '../../ui/navrow.js';
import { bn } from '../../core/bn.js';
import { features } from '../../core/features.js';
import { featuresFor, visible, routeOf, LIVE_ROUTES } from '../search/registry.js';

export function officeTab(ctx) {
  const list = featuresFor('admin', 'office').filter(f => visible(f, features));
  const live = list.filter(f => routeOf(f, 'admin')), soon = list.filter(f => !routeOf(f, 'admin'));
  const root = h('div', { class: 'more' });
  if (live.length) root.append(h('section', { class: 'more-group' }, h('h2', { class: 'inbox-group__h', text: 'অফিসের কাজ' }),
    h('div', { class: 'de-card more-card' },
      navRow({ ic: 'user', text: 'মুখ চেনা ও সবাই কখন এলো', sub: 'অচেনা মুখ ও সবার এন্ট্রি লগ', onclick: () => ctx.go('/office/visitors') }), ...live.map(f => navRow({ ic: LIVE_ROUTES[f.id][1], text: f.name, onclick: () => ctx.go(routeOf(f, 'admin')) })))));
      navRow({ ic: 'clock', text: 'CCTV ও PC লাইভ স্ট্যাটাস', sub: '৬ ক্যামেরা, Wi-Fi/LAN ও ওয়াচডগ অবস্থা', onclick: () => ctx.go('/office/cctv-status') }),
  if (soon.length) root.append(h('section', { class: 'more-group' }, h('h2', { class: 'inbox-group__h', text: 'আসছে' }),
    h('div', { class: 'de-card more-card' },
      navRow({ ic: 'user', text: 'মুখ চেনা ও সবাই কখন এলো', sub: 'অচেনা মুখ ও সবার এন্ট্রি লগ', onclick: () => ctx.go('/office/visitors') }), ...soon.map(f => navRow({ ic: 'file', text: f.name, sub: `ধাপ ${bn(f.step)}-এ আসছে`, disabled: true })))));
      navRow({ ic: 'clock', text: 'CCTV ও PC লাইভ স্ট্যাটাস', sub: '৬ ক্যামেরা, Wi-Fi/LAN ও ওয়াচডগ অবস্থা', onclick: () => ctx.go('/office/cctv-status') }),
  return { node: root };
}
