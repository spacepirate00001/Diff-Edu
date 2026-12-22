// Step 5 reads and writes (teacher). Every loader returns { kind, data }: 'ok' | 'offline' | 'error' | 'forbidden' ... Nothing throws.
// Marks and new exams go through the outbox (they survive a lost connection); approvals and uploads need the net (they say so).
import { sel, rpc, rows, request, upload, fn } from '../../core/api.js';
import { outbox } from '../../core/outbox-app.js';
import { session } from '../../core/session.js';
import { dhakaDay, uuid } from '../../core/bn.js';
import { loadRoutine, studentView } from '../teacher/data.js';
import { examRow, marksPlan, splitText, storagePath, extOf, kindOfFile, planRanges, PDF_KEEP, classReadiness, reportWeek, subjectName } from './logic.js';

const fail = r => ({ kind: r.kind === 'ok' ? 'error' : r.kind });
const list = ids => `in.(${ids.join(',')})`;
const coaching = () => session.me()?.coaching_id, uid = () => session.uid();
export const today = () => dhakaDay();
const ST = 'id,class_level,roll,profile:profiles!students_profile_id_fkey(full_name,login_id)';
const sortRoster = l => l.slice().sort((a, b) => (parseInt(a.roll, 10) || 999) - (parseInt(b.roll, 10) || 999));
const outcome = r => (r.kind === 'ok' ? 'ok' : r.kind === 'offline' ? 'offline' : 'failed');

// ---- which classes this teacher teaches (their periods); null = all classes ----
export async function myLevels() {
  const r = await loadRoutine(uid());
  if (r.kind !== 'ok') return { kind: r.kind, data: null };
  if (!r.data.periods.length || r.data.periods.some(p => !p.levels)) return { kind: 'ok', data: null };
  return { kind: 'ok', data: [...new Set(r.data.periods.flatMap(p => p.levels))].sort((a, b) => a - b) };
}
export async function loadSubjects(level) {
  const r = await sel('subjects', `select=id,name,name_bn&class_level=eq.${level}&order=name`);
  return r.kind === 'ok' ? { kind: 'ok', data: rows(r) } : fail(r);
}

// ---- exams and marks ----
// -> { exams: [exam + subject], marksCount: {examId: n}, classSize: {level: n} }
export async function loadExams() {
  const e = await sel('exams', 'select=id,title,class_level,exam_date,full_marks,created_at,subject:subjects(name,name_bn)&order=exam_date.desc&limit=60');
  if (e.kind !== 'ok') return fail(e);
  const exams = rows(e).map(x => ({ ...x, subject_name: subjectName(x.subject) }));
  if (!exams.length) return { kind: 'ok', data: { exams, marksCount: {}, classSize: {} } };
  const [m, s] = await Promise.all([sel('marks', `select=exam_id&exam_id=${list(exams.map(x => x.id))}&obtained=not.is.null&limit=20000`), sel('students', 'select=class_level&active=is.true&limit=3000')]);
  const marksCount = {}; for (const x of rows(m)) marksCount[x.exam_id] = (marksCount[x.exam_id] || 0) + 1;
  const classSize = {}; for (const x of rows(s)) classSize[x.class_level] = (classSize[x.class_level] || 0) + 1;
  return { kind: 'ok', data: { exams, marksCount, classSize, partial: m.kind !== 'ok' || s.kind !== 'ok' } };
}
export async function loadExam(id) {
  const e = await sel('exams', `select=id,title,class_level,exam_date,full_marks,subject:subjects(name,name_bn)&id=eq.${id}`);
  if (e.kind !== 'ok') return fail(e);
  const exam = rows(e)[0];
  if (!exam) return { kind: 'missing' };
  const [st, mk] = await Promise.all([sel('students', `select=${ST}&class_level=eq.${exam.class_level}&active=is.true&order=roll&limit=500`), sel('marks', `select=student_id,obtained&exam_id=eq.${id}&limit=1000`)]);
  if (st.kind !== 'ok') return fail(st);
  if (mk.kind !== 'ok') return fail(mk);
  const saved = {}; for (const x of rows(mk)) saved[x.student_id] = { obtained: x.obtained == null ? null : Number(x.obtained) };
  return { kind: 'ok', data: { exam: { ...exam, subject_name: subjectName(exam.subject) }, roster: sortRoster(rows(st)).map(studentView), saved } };
}
// a new exam: one insert with a client id, so a repeat is the same exam. -> { state, id }
export async function createExam(value) {
  const id = uuid();
  const r = await outbox.submit({ uid: uid(), method: 'POST', path: '/rest/v1/exams', body: examRow({ id, coaching_id: coaching(), uid: uid(), value }), prefer: 'return=minimal', label: 'নতুন পরীক্ষা' });
  return { state: r.state, id };
}
// -> 'saved' | 'queued' | 'failed' | 'rejected'
export async function saveMarks({ exam_id, rows: list }) {
  const op = marksPlan({ coaching_id: coaching(), exam_id, rows: list });
  if (!op) return 'saved';
  return (await outbox.submit({ uid: uid(), ...op })).state;
}

// ---- upload ----
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async blobOrText => hex(await crypto.subtle.digest('SHA-256', typeof blobOrText === 'string' ? new TextEncoder().encode(blobOrText) : await blobOrText.arrayBuffer()));
// pdf-lib (vendor/, MIT) loads the first time a PDF is chosen; it is not in the service-worker shell.
let libP = null;
function pdfLib() {
  if (globalThis.PDFLib) return Promise.resolve(globalThis.PDFLib);
  return libP ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'vendor/pdf-lib.min.js';
    s.onload = () => globalThis.PDFLib ? ok(globalThis.PDFLib) : (libP = null, no(new Error('lib')));
    s.onerror = () => { libP = null; s.remove(); no(new Error('lib')); };
    document.head.appendChild(s);
  });
}
const tick = () => new Promise(r => setTimeout(r, 0));
async function pdfBytes(L, doc, a, b) {
  const out = await L.PDFDocument.create(), idx = []; for (let p = a; p <= b; p++) idx.push(p - 1);
  (await out.copyPages(doc, idx)).forEach(pg => out.addPage(pg));
  return out.save({ useObjectStreams: true });
}
// One range as a piece; over PDF_KEEP -> 2-page pieces, then 1-page pieces. One piece in memory at a time.
async function* pdfPieces(L, doc, r, level = 0) {
  await tick();
  const bytes = await pdfBytes(L, doc, r.a, r.b);
  if (bytes.byteLength <= PDF_KEEP) { yield { a: r.a, b: r.b, bytes }; return; }
  if (level >= 2) throw new Error('bigpage');
  for (const s of planRanges(r.a, r.b, level === 0 ? 2 : 1)) yield* pdfPieces(L, doc, s, level + 1);
}
// Retry a flaky step a few times with a short wait before giving up.
async function again(fnc, tries = 3) {
  let r;
  for (let i = 0; i < tries; i++) { r = await fnc(); if (r.kind === 'ok' || r.kind === 'offline' && i === tries - 1 || r.status === 409) return r; await new Promise(x => setTimeout(x, 800 * (i + 1))); }
  return r;
}
// One source = one sources row, then each part (storage object first, then its job row), then "queued". Needs the net.
// A PDF is cut in the browser into pieces of 3 pages (1 page overlap) and goes up piece by piece. If it stops half way, giving the same file again carries on from where it stopped.
// -> { state: 'ok' } | { state: 'offline' | 'duplicate' | 'failed' | 'nolib' | 'bigpage', why? }   progress(done, total) is called after each part
export async function submitSource({ kind, title, class_level, subject_id, text, file, resumeId }, progress = () => {}) {
  const hash = await sha256(kind === 'text' ? text : file);
  let L = null, doc = null, pages = 0;
  if (kind === 'pdf') {
    try { L = await pdfLib(); doc = await L.PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }); pages = doc.getPageCount(); } catch { return { state: 'nolib' }; }
  }
  const textParts = kind === 'text' ? splitText(text) : null;
  const plan = kind === 'pdf' ? planRanges(1, pages) : null;
  let total = kind === 'text' ? textParts.length : kind === 'pdf' ? plan.length : 1;
  let id = uuid(), have = new Set();
  let ins;
  if (resumeId) {
    // Carry on a source that stopped: the file was picked again from its card, so only the page plan has to fit, not the bytes.
    const old = rows(await sel('sources', `select=id,status,parts_total&id=eq.${resumeId}&limit=1`))[0];
    if (!old || old.status !== 'uploading') return { state: 'duplicate' };
    if (kind !== 'pdf' || old.parts_total !== total) return { state: 'mismatch' };
    id = resumeId;
    for (const j of rows(await sel('source_jobs', `select=part_no&source_id=eq.${id}&limit=1000`))) have.add(j.part_no);
    ins = { kind: 'ok' };
  } else ins = await request('POST', '/rest/v1/sources', { id, coaching_id: coaching(), created_by: uid(), kind, title: title.trim(), class_level, subject_id: subject_id || null, file_hash: hash, parts_total: total, pii_ack: true, status: 'uploading' }, { prefer: 'return=minimal' });
  if (ins.kind === 'conflict' || ins.status === 409) {
    // Same file again: only a source that never finished uploading is carried on; a finished one is a real duplicate.
    const old = rows(await sel('sources', `select=id,status&file_hash=eq.${hash}&coaching_id=eq.${coaching()}&limit=1`))[0];
    if (!old || old.status !== 'uploading') return { state: 'duplicate' };
    id = old.id;
    for (const j of rows(await sel('source_jobs', `select=part_no&source_id=eq.${id}&limit=1000`))) have.add(j.part_no);
  } else if (ins.kind !== 'ok') return { state: outcome(ins), why: 'sources' };
  let no = 0;
  const addPart = async (extra, put) => {
    no++;
    if (have.has(no)) return null;
    const row = { coaching_id: coaching(), source_id: id, part_no: no, status: 'queued', ...extra };
    if (put) {
      const path = storagePath(coaching(), id, no, put.ext);
      const up = await again(() => upload('sources', path, put.blob, put.type));
      if (up.kind !== 'ok') return { state: outcome(up), why: 'upload', id };
      row.storage_path = path;
    }
    const j = await again(() => request('POST', '/rest/v1/source_jobs', row, { prefer: 'return=minimal' }));
    if (j.kind !== 'ok' && j.status !== 409) return { state: outcome(j), why: 'job', id };
    progress(no, total);
    return null;
  };
  let bad = null;
  try {
    if (kind === 'text') { for (const t of textParts) if ((bad = await addPart({ text_body: t }))) break; }
    else if (kind === 'pdf') {
      outer: for (const r of plan) {
        for await (const p of pdfPieces(L, doc, r)) {
          if (have.has(no + 1)) { no++; continue; }
          if ((bad = await addPart({ page_from: p.a, page_to: p.b }, { ext: 'pdf', blob: new Blob([p.bytes], { type: 'application/pdf' }), type: 'application/pdf' }))) break outer;
        }
      }
      total = no;
    } else bad = await addPart({}, { ext: extOf(file), blob: file, type: file.type || 'image/jpeg' });
  } catch (e) { return { state: e.message === 'bigpage' ? 'bigpage' : 'failed', why: 'split', id }; }
  if (bad) return bad;
  const done = await request('PATCH', `/rest/v1/sources?id=eq.${id}`, { parts_total: total, status: 'queued' }, { prefer: 'return=minimal' });
  return done.kind === 'ok' ? { state: 'ok', id } : { state: outcome(done), why: 'queued', id };
}
// The worker does one job per call. -> { state: 'idle' | 'processed' | 'offline' | 'failed', due, waiting }
export async function pokeWorker() {
  const r = await fn('extract-source', { action: 'process' }, true);
  if (r.kind === 'offline') return { state: 'offline' };
  if (r.kind !== 'ok' || !r.data) return { state: 'failed' };
  return { state: r.data.state === 'idle' ? 'idle' : 'processed', due: r.data.due_jobs || 0, waiting: r.data.waiting_jobs || 0 };
}
// Recent sources with their question counts. -> [{...source, pending, approved, jobsFailed}]
export async function loadSources() {
  const s = await sel('sources', 'select=id,title,kind,class_level,subject_id,status,parts_total,created_at,subject:subjects(name,name_bn)&order=created_at.desc&limit=30');
  if (s.kind !== 'ok') return fail(s);
  const src = rows(s);
  if (!src.length) return { kind: 'ok', data: [] };
  const ids = list(src.map(x => x.id));
  const [it, jb] = await Promise.all([sel('source_items', `select=source_id,status&source_id=${ids}&limit=10000`), sel('source_jobs', `select=source_id,status,created_at&source_id=${ids}&order=created_at.desc&limit=3000`)]);
  const pend = {}, appr = {}, bad = {}, have = {}, fin = {}, last = {};
  for (const x of rows(it)) { const m = x.status === 'pending' ? pend : x.status === 'approved' ? appr : null; if (m) m[x.source_id] = (m[x.source_id] || 0) + 1; }
  for (const x of rows(jb)) {
    have[x.source_id] = (have[x.source_id] || 0) + 1;
    if (!last[x.source_id]) last[x.source_id] = x.created_at;
    if (x.status === 'failed') bad[x.source_id] = (bad[x.source_id] || 0) + 1;
    if (x.status === 'done') fin[x.source_id] = (fin[x.source_id] || 0) + 1;
  }
  const out = src.map(x => ({ ...x, subject_name: subjectName(x.subject), pending: pend[x.id] || 0, approved: appr[x.id] || 0, jobsFailed: bad[x.id] || 0, partsHave: have[x.id] || 0, partsDone: fin[x.id] || 0, lastPartAt: last[x.id] || null }));
  freeSpace(out, rows(jb));   // quietly, in the background
  return { kind: 'ok', data: out };
}
// Once every question of a source is decided and every part was read, its uploaded file pieces are no use any more: delete them to free space (questions stay).
// A source with a pending question, a part still waiting or one that failed keeps its pieces (a retry needs them).
const CLEANED = 'de.sources.cleaned';
const cleanedSet = () => { try { return new Set(JSON.parse(localStorage.getItem(CLEANED) || '[]')); } catch { return new Set(); } };
async function freeSpace(srcs, jobs) {
  try {
    const done = cleanedSet();
    const ready = srcs.filter(x => x.kind !== 'text' && x.status === 'done' && !x.pending && !done.has(x.id) && jobs.some(j => j.source_id === x.id) && jobs.filter(j => j.source_id === x.id).every(j => j.status === 'done'));
    for (const x of ready) {
      const jr = rows(await sel('source_jobs', `select=storage_path&source_id=eq.${x.id}&storage_path=not.is.null&limit=1000`));
      const paths = jr.map(j => j.storage_path).filter(Boolean);
      const r = paths.length ? await request('DELETE', '/storage/v1/object/sources', { prefixes: paths }) : { kind: 'ok' };
      if (r.kind !== 'ok') continue;
      done.add(x.id);
    }
    if (ready.length) localStorage.setItem(CLEANED, JSON.stringify([...done].slice(-500)));
  } catch { /* try again next time */ }
}
// failed parts go back in the line (up to 3 tries each are the server's rule)
export async function retryFailed(sourceId) {
  const r = await request('PATCH', `/rest/v1/source_jobs?source_id=eq.${sourceId}&status=eq.failed`, { status: 'queued', attempts: 0, next_run_at: new Date().toISOString(), error_code: null }, { prefer: 'return=minimal' });
  return outcome(r);
}

// ---- approval ----
export async function loadItems(sourceId) {
  const [s, it] = await Promise.all([
    sel('sources', `select=id,title,kind,class_level,subject:subjects(id,name,name_bn)&id=eq.${sourceId}`),
    sel('source_items', `select=id,qtype,body,options,answer,marks,needs_figure,has_table,review_note,chapter_hint,topic_suggestion,source_ref,difficulty,chapter_id&source_id=eq.${sourceId}&status=eq.pending&order=item_idx&limit=500`)]);
  if (s.kind !== 'ok') return fail(s);
  if (it.kind !== 'ok') return fail(it);
  const source = rows(s)[0];
  if (!source) return { kind: 'missing' };
  return { kind: 'ok', data: { source: { ...source, subject_name: subjectName(source.subject) }, items: rows(it) } };
}
export async function loadChapters(level) {
  const r = await sel('chapters', `select=id,subject,number,title&class_level=eq.${level}&order=subject,number&limit=400`);
  return r.kind === 'ok' ? { kind: 'ok', data: rows(r) } : fail(r);
}
// -> { state: 'ok', result } | { state: 'offline' | 'failed' }
export async function callApprove(call) {
  const r = await rpc(call.name, call.args);
  return r.kind === 'ok' ? { state: 'ok', result: r.data } : { state: outcome(r) };
}
// After an upload: the AI names the chapter of questions that have no usable one (new function; any failure just leaves the old label). -> true when something changed
export async function classifyChapters(sourceId) {
  try { const r = await fn('classify-chapters', { source_id: sourceId }, true); return r.kind === 'ok' && Number(r.data?.updated) > 0; } catch { return false; }
}
export async function patchItem(id, patch) {
  const r = await request('PATCH', `/rest/v1/source_items?id=eq.${id}&status=eq.pending&select=id`, patch, { prefer: 'return=representation' });
  return r.kind === 'ok' && Array.isArray(r.data) && r.data.length ? 'ok' : outcome(r);
}

// ---- question bank ----
export async function loadBank(level) {
  const r = await sel('question_bank', `select=id,class_level,subject,chapter_name,qtype,difficulty,body,options,answer,created_at&class_level=eq.${level}&order=created_at.desc&limit=1000`);
  return r.kind === 'ok' ? { kind: 'ok', data: rows(r) } : fail(r);
}
export async function loadBankCounts() {
  const r = await sel('question_bank', 'select=class_level,subject,qtype&limit=20000');
  return r.kind === 'ok' ? { kind: 'ok', data: rows(r) } : fail(r);
}
// ---- report cards (status of one class for one week) ----
// -> { weeks: ..., classes: [{ level, size, state, missing, ratingsLeft, exams }] } for the levels given
export async function loadCardStatus(levels, weekIso) {
  const w = reportWeek(weekIso);
  const [ex, st, cards] = await Promise.all([
    sel('exams', `select=id,title,class_level,full_marks&exam_date=gte.${w.from}&exam_date=lte.${w.to}&class_level=${list(levels)}&limit=200`),
    sel('students', `select=id,class_level&active=is.true&class_level=${list(levels)}&limit=3000`),
    sel('report_cards', `select=class_level,status&kind=eq.weekly&period_from=eq.${w.from}&period_to=eq.${w.to}&class_level=${list(levels)}&limit=3000`)]);
  if (ex.kind !== 'ok') return fail(ex);
  if (st.kind !== 'ok') return fail(st);
  const exams = rows(ex), students = rows(st);
  const sidq = list(students.map(x => x.id)), none = { kind: 'ok', data: [] };
  const [mk, rt, pa] = await Promise.all([
    exams.length ? sel('marks', `select=exam_id,student_id&exam_id=${list(exams.map(x => x.id))}&obtained=not.is.null&limit=20000`) : none,
    students.length ? sel('class_ratings', `select=student_id&day=gte.${w.from}&day=lte.${w.to}&student_id=${sidq}&limit=20000`) : none,
    students.length ? sel('period_attendance', `select=student_id&present=is.true&day=gte.${w.from}&day=lte.${w.to}&student_id=${sidq}&limit=20000`) : none]);
  const bad = [mk, rt, pa].find(x => x.kind !== 'ok'); if (bad) return fail(bad);
  const marksBy = {}; for (const x of rows(mk)) (marksBy[x.exam_id] ||= new Set()).add(x.student_id);
  const rated = new Set(rows(rt).map(x => x.student_id)), present = new Set(rows(pa).map(x => x.student_id));
  const published = {}; for (const c of rows(cards)) if (c.status === 'published') published[c.class_level] = (published[c.class_level] || 0) + 1;
  const classes = levels.map(level => {
    const sts = students.filter(s => s.class_level === level), es = exams.filter(e => e.class_level === level);
    const marks = Object.fromEntries(es.map(e => [e.id, marksBy[e.id]?.size || 0]));
    return { level, size: sts.length, exams: es.length, ...classReadiness({ exams: es, marks, size: sts.length, ratingsLeft: sts.filter(s => present.has(s.id) && !rated.has(s.id)).length, anyRated: sts.some(s => rated.has(s.id)), published: published[level] || 0 }) };
  });
  return { kind: 'ok', data: { week: w, classes } };
}

// ---- exam routine (admin + teacher) ----
export async function loadRoutineExams(fromDate) {
  const e = await sel('exams', `select=id,title,exam_date,class_level,full_marks,subject:subjects(name,name_bn)&exam_date=gte.${fromDate}&order=exam_date,class_level&limit=600`);
  if (e.kind !== 'ok') return fail(e);
  const exams = rows(e).map(x => ({ ...x, subject_name: subjectName(x.subject), marked: 0 }));
  if (!exams.length) return { kind: 'ok', data: [] };
  const counts = {};
  for (let i = 0; i < exams.length; i += 100) {
    const chunk = exams.slice(i, i + 100).map(x => x.id);
    const m = await sel('marks', `select=exam_id&obtained=not.is.null&exam_id=${list(chunk)}&limit=10000`);
    if (m.kind === 'ok') for (const r of rows(m)) counts[r.exam_id] = (counts[r.exam_id] || 0) + 1;
  }
  return { kind: 'ok', data: exams.map(x => ({ ...x, marked: counts[x.id] || 0 })) };
}
export async function moveExams(from, to, classes = null) {
  const r = await rpc('admin_move_exams', { p_from: from, p_to: to, p_classes: classes });
  return r.kind === 'ok' ? { kind: 'ok', data: Number(r.data) || 0 } : r;
}
export async function updateExam({ id, date, title, full_marks, subject }) {
  return rpc('admin_update_exam', { p_id: id, p_date: date, p_title: title, p_full: full_marks, p_subject: subject });
}
export async function deleteExam(id, force = false) {
  return rpc('admin_delete_exam', { p_id: id, p_force: !!force });
}
