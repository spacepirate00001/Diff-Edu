// "শিক্ষার্থীদের সংকেত" (teacher + admin): unresolved "বুঝিনি" confusions + 7-day low-mood alerts (confusions, mood_checkins).
import { h } from '../../ui/dom.js';
import { dataPage } from '../../ui/datapage.js';
import { toast } from '../../ui/toast.js';
import { sel, request, rows } from '../../core/api.js';
import { bn, dhakaDay, shortDate } from '../../core/bn.js';
import { loadStudents } from './data.js';
import { avatar } from './ui.js';

const MOODS = ['😢', '😟', '😐', '🙂', '😄'];
function daysAgo(n) {
  const d = new Date(dhakaDay() + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export function signalsPage(ctx) {
  return dataPage({
    key: 't.signals',
    load: async () => {
      const [cRes, mRes, sRes] = await Promise.all([
        sel('confusions', 'select=id,student_id,topic,created_at&resolved=is.false&order=created_at.desc&limit=100'),
        sel('mood_checkins', `select=student_id,day,mood,note&day=gte.${daysAgo(7)}&order=day.desc&limit=500`),
        loadStudents(),
      ]);
      if (cRes.kind !== 'ok' && mRes.kind !== 'ok') return { kind: cRes.kind === 'offline' ? 'offline' : 'error' };
      const students = sRes.kind === 'ok' ? sRes.data : [];
      const byId = Object.fromEntries(students.map(s => [s.id, s]));
      const confusions = rows(cRes).map(c => ({ ...c, student: byId[c.student_id] }));
      const lowBy = new Map();
      for (const m of rows(mRes)) {
        if (Number(m.mood) > 2) continue;
        const arr = lowBy.get(m.student_id) || [];
        arr.push(m);
        lowBy.set(m.student_id, arr);
      }
      const alerts = [];
      for (const [sid, list] of lowBy.entries()) {
        if (list.length < 2) continue;
        list.sort((a, b) => String(b.day).localeCompare(String(a.day)));
        const s = byId[sid];
        alerts.push({
          studentId: sid,
          name: s?.profile?.full_name || 'শিক্ষার্থী',
          classLevel: s?.class_level || 0,
          lowDays: list.length,
          lastMood: Number(list[0].mood) || 1,
          lastNote: list[0].note || '',
        });
      }
      return { kind: 'ok', data: { confusions, alerts } };
    },
    isEmpty: () => false,
    draw: ({ confusions, alerts }, reload) => h('div', { class: 'tc-page' },
      h('h2', { class: 'tc-h', text: '"বুঝিনি"' }),
      confusions.length ? confusions.map(c => {
        const name = c.student?.profile?.full_name || 'শিক্ষার্থী';
        const cls = c.student?.class_level;
        const btn = h('button', {
          class: 'de-btn de-btn--primary', type: 'button', text: 'বুঝিয়ে দিয়েছি ✓',
          onclick: async () => {
            btn.disabled = true;
            const r = await request('PATCH', `/rest/v1/confusions?id=eq.${c.id}&select=id`, { resolved: true }, { prefer: 'return=representation' });
            btn.disabled = false;
            if (r.kind !== 'ok') return toast(r.kind === 'offline' ? 'নেট নেই। নেট এলে আবার চেষ্টা করুন।' : 'হয়নি, আবার চেষ্টা করুন।');
            toast('সমাধান হয়েছে।'); reload();
          },
        });
        return h('section', { class: 'de-card tc-card' },
          h('div', { class: 'tc-row' }, avatar(name),
            h('div', { class: 'tc-grow' },
              h('b', { text: name }),
              h('p', { class: 'tc-cap', text: `${cls ? 'ক্লাস ' + bn(cls) + ' · ' : ''}${shortDate(c.created_at)}` }))),
          h('p', { class: 'tc-body', text: `বোঝেনি: ${c.topic}` }),
          btn);
      }) : h('p', { class: 'tc-sub', text: 'কেউ এখন "বুঝিনি" চাপেনি।' }),

      h('h2', { class: 'tc-h', text: 'মনের অবস্থা: খেয়াল রাখুন' }),
      h('p', { class: 'tc-cap', text: 'গত ৭ দিনে অন্তত ২ দিন "মন খারাপ" জানিয়েছে এমন শিক্ষার্থী। এটা শুধু শিক্ষকরা দেখেন। অভিভাবককে জানানোর আগে শিক্ষার্থীর সঙ্গে নিজে কথা বলুন।' }),
      alerts.length ? alerts.map(a => h('button', {
        class: 'de-card tc-card', type: 'button', style: 'text-align:left;width:100%',
        onclick: () => ctx.go('/class/students'),
      },
      h('div', { class: 'tc-row' },
        h('span', { style: 'font-size:28px', text: MOODS[(a.lastMood - 1)] || '😟' }),
        h('div', { class: 'tc-grow' },
          h('b', { text: a.name }),
          h('p', { class: 'tc-cap', text: `${a.classLevel ? 'ক্লাস ' + bn(a.classLevel) + ' · ' : ''}৭ দিনে ${bn(a.lowDays)} দিন মন খারাপ` }),
          a.lastNote ? h('p', { class: 'tc-body', text: `"${a.lastNote}"` }) : null))))
        : h('p', { class: 'tc-sub', text: 'এখন কারও জন্য সতর্কতা নেই।' })),
  });
}
