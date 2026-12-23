// Which page /class/*, /contact/(guardians|doubts|notice) and /more/(automation|me) shows (teacher only; router.js guards the roles). Loaded when one of these pages is first opened.
// -> { tab, title, back, result } | null
import { ready } from './css.js';

export async function teacherPage(segs, ctx, query = {}) {
  await ready;
  const [area, name, arg] = segs;
  if (area === 'class') {
    if (name === 'attend') return { tab: 'class', title: 'হাজিরা নিন', back: true, result: (await import('./attend.js')).attendPage(ctx, query) };
    if (name === 'rate') return { tab: 'class', title: 'ক্লাস রেটিং', back: true, result: (await import('./rate.js')).ratePage(ctx, query) };
    if (name === 'homework') return { tab: 'class', title: 'বাড়ির কাজ', back: true, result: (await import('./homework.js')).homeworkPage(ctx) };
    if (name === 'all') return { tab: 'class', title: 'সবাই আজ', back: true, result: (await import('./everyone.js')).everyonePage(ctx, query, '/class/all') };
    if (name === 'students') return { tab: 'class', title: 'শিক্ষার্থী ও ফোন', back: true, result: (await import('./students.js')).studentsPage(ctx) };
    if (name === 'board') return { tab: 'class', title: 'আজ কার হাজিরা', back: true, result: (await import('./board.js')).boardPage(ctx) };
    if (name === 'review') return { tab: 'class', title: 'CCTV যাচাই', back: true, result: (await import('./review.js')).reviewPage(ctx) };
    if (name === 'signals') return { tab: 'class', title: 'শিক্ষার্থীদের সংকেত', back: true, result: (await import('./signals.js')).signalsPage(ctx) };
    if (name === 'leave') return { tab: 'class', title: 'ছুটি ও বদলি', back: true, result: (await import('../office/leave.js')).leavePage(ctx) };
    if (name === 'request-change') return { tab: 'class', title: 'পরিবর্তনের অনুরোধ', back: true, result: (await import('../office/requests.js')).studentRequestsPage(ctx) };
  }
  if (area === 'contact') {
    if (name === 'guardians') { const G = await import('./guardians.js'); return arg ? { tab: 'inbox', title: 'অভিভাবকের সাথে বার্তা', back: true, result: G.threadPage(ctx, arg) } : { tab: 'inbox', title: 'অভিভাবকদের সাথে বার্তা', back: true, result: G.guardiansPage(ctx) }; }
    if (name === 'doubts') return { tab: 'inbox', title: 'শিক্ষার্থীদের প্রশ্ন', back: true, result: (await import('./doubts.js')).doubtsPage(ctx) };
    if (name === 'notice') return { tab: 'inbox', title: 'নোটিশ পাঠান', back: true, result: (await import('./notice.js')).noticePage(ctx) };
  }
  if (area === 'more') {
    if (name === 'automation') return { tab: 'more', title: 'অটোমেশনের নিয়ম', back: true, result: (await import('./automation.js')).automationPage(ctx) };
    if (name === 'me') return { tab: 'more', title: 'আমার প্রোফাইল ও সময়সূচি', back: true, result: (await import('./me.js')).mePage(ctx) };
    if (name === 'risk') return { tab: 'more', title: 'ঝুঁকিতে থাকা শিক্ষার্থী', back: true, result: (await import('./progress.js')).riskPage(ctx) };
    if (name === 'batch') return { tab: 'more', title: 'ব্যাচ তুলনা', back: true, result: (await import('./progress.js')).batchPage(ctx) };
    if (name === 'leave') return { tab: 'more', title: 'ছুটি ও বদলি', back: true, result: (await import('../office/leave.js')).leavePage(ctx) };
    if (name === 'meetings') return { tab: 'more', title: 'অভিভাবক মিটিং', back: true, result: (await import('../office/meetings.js')).meetingsPage(ctx) };
  }
  return null;
}
