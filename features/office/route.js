// Pages of step 6: admin /office/fees|admissions|notices|honorarium, teacher /more/honorarium. Loaded when one of them is first opened.
// -> { tab, title, back, result } | null
import { ready } from '../teacher/css.js';

export async function officePage(segs, ctx, query = {}) {
  await ready;
  const name = segs[segs.length - 1], teacher = segs[0] === 'more';
  if (teacher) return name === 'honorarium' ? { tab: 'more', back: true, title: 'ক্লাস সম্মানী', result: (await import('./honorarium.js')).teacherHonorPage(ctx) } : null;
  const base = { tab: 'office', back: true };
  if (name === 'all') return { ...base, title: 'সবাই আজ', result: (await import('../teacher/everyone.js')).everyonePage(ctx, query, '/office/all') };
  if (name === 'fees') return { ...base, title: 'ফি', result: (await import('./fees.js')).feesPage(ctx, query) };
  if (name === 'honorarium') return { ...base, title: 'সম্মানী', result: (await import('./honorarium.js')).adminHonorPage(ctx) };
  if (name === 'admissions') return { ...base, title: 'ভর্তির খোঁজ', result: (await import('./admissions.js')).admissionsPage(ctx) };
  if (name === 'family') return { ...base, title: 'নতুন ছাত্র যোগ', result: (await import('./family.js')).familyPage(ctx) };
  if (name === 'feedback') return { ...base, title: 'মতামত', result: (await import('./feedback.js')).feedbackPage(ctx) };
  if (name === 'people') return { ...base, title: 'মানুষ ও পিন', result: (await import('./people.js')).peoplePage(ctx) };
  if (name === 'corrections') return { ...base, title: 'নম্বর সংশোধন', result: (await import('./corrections.js')).correctionsPage(ctx) };
  if (name === 'routine') return { ...base, title: 'রুটিন', result: (await import('./routine.js')).routinePage(ctx) };
  if (name === 'notices') return { ...base, title: 'নোটিশ', result: (await import('./notices.js')).noticesPage(ctx) };
  if (name === 'visitors') return { ...base, title: 'মুখ চেনা', result: (await import('./visitors.js')).visitorsPage(ctx) };
  if (name === 'cctv-status') return { ...base, title: 'CCTV স্ট্যাটাস', result: (await import('./cctv_status.js')).cctvStatusPage(ctx) };
  if (name === 'exam-routine') return { ...base, title: 'পরীক্ষার রুটিন', result: (await import('../exams/exam-routine.js')).examRoutinePage(ctx) };
  if (name === 'history') return { ...base, title: 'পরিবর্তনের ইতিহাস', result: (await import('./history.js')).historyPage(ctx) };
  if (name === 'requests') return { ...base, title: 'পরিবর্তনের অনুরোধ', result: (await import('./requests.js')).studentRequestsPage(ctx) };
  if (name === 'profile-requests') return { ...base, title: 'প্রোফাইল পরিবর্তনের অনুরোধ', result: (await import('./requests.js')).profileRequestsPage(ctx) };
  if (name === 'reports') return { ...base, title: 'রিপোর্ট কার্ড', result: (await import('./reports.js')).reportsAdminPage(ctx) };
  return null;
}
