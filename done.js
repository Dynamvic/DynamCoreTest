'use strict';
/* DynamCore – completing sessions: date, RPE 1–10, actual duration and remark, editable afterwards,
   and sending the completed session to Intervals.icu (one way: app → Intervals.icu).
   Intervals.icu: first look for a strength activity from a watch on that day and add RPE + remark to it;
   otherwise create a completed (manual) activity, linked to the planned workout when possible.
   Uses globals from app.js (P, S, UI, t, esc, $, saveAll, rerender, sheet, closeSheet, weekPlan, mondayOfWeek, ...). */

function findLog(w, key) { const m = S.logs.filter(l => l.w === w && l.key === key); return m[m.length - 1] || null; }
function slotDay(w, key) {
  const pl = weekPlan(P, S, w), s = pl.slots.find(x => x.key === key);
  return s ? pl.monday + s.day : null;
}
const typeLabel = ty => t('type_' + ty);

/* v2.6.0 (coach 16-12-2026): "Te licht voor mijn benen" when a leg session is marked done: the next leg sessions go up one step
   (engine legTooLight), the other sessions stay. Not in a recovery or easy restart week (light is the point there) and not
   together with RPE 8 or more. One step per session; it then replaces the RPE rule for this session. */
/* v2.7.0 (coach 16-12-2026): an honest log. part = { d, n, sk: [[id, times]] } when not everything was done; pain = exercises with
   pain above 3 out of 10; sw = [[from, to]] swapped because of pain. noUp: less than half done or pain never makes the plan harder. */
const noUpOf = c => !!((c.pain && c.pain.length) || (c.part && c.part.d < c.part.n / 2));
const exNm = id => (EXMAP[id] ? exName(id) : id);
function partText(o) {
  const L = [];
  if (o.part) {
    const sk = o.part.sk, more = sk.length - 4, nm = sk.slice(0, 4).map(([id, n]) => esc(exNm(id)) + (n > 1 ? ` (${t('dn_times', { n })})` : ''));
    L.push(t('dn_part', { a: o.part.d, b: o.part.n }) + (sk.length ? ` ${t('dn_notdone')}: ${nm.join(', ')}${more > 0 ? ' ' + t(more === 1 ? 'dn_more1' : 'dn_more', { n: more }) : ''}.` : ''));
  }
  if (o.sw) o.sw.forEach(([a, b]) => L.push(t('dn_swapped', { a: esc(exNm(a)), b: esc(exNm(b)) })));
  return L.join(' ');
}
const painNote = ids => ids.map(id => t('dn_pain', { x: exNm(id) })).join('\n');
/* the same exercise hurt before in the last 4 weeks (first estimate) and is still planned → offer to stop planning it */
const painAgain = ids => (ids || []).filter(id => !(P.blocked || []).includes(id) && S.logs.some(l => l.pain && l.pain.includes(id) && today() - l.d <= 28));
/* v2.8.0 (Vic 16-12-2026, D7): log.kg = { exercise: kg } for the weighted exercises of a leg or core session, filled in when saving
   (last time's value is proposed, may stay empty). The weight on ONE dumbbell or kettlebell; barbell or machine: the total.
   The app only shows it ("Vorige keer 16 kg"); it never calculates a new weight. */
const KG_MIN = 0.5, KG_MAX = 300;
const kgOk = v => Number.isFinite(v) && v >= KG_MIN && v <= KG_MAX;
const kgTxt = v => String(v).replace('.', ',');
function lastKg(id, not) {
  let best = null; (S.logs || []).forEach(l => { if (l !== not && l.kg && kgOk(l.kg[id]) && (!best || l.d >= best.d)) best = l; });
  return best ? best.kg[id] : null;
}
/* cue of a weighted exercise with last time's weight in front; without a stored weight the text stays as it was, and also in a
   recovery week ("same weight as in week 1": last time was the heavier week 3) */
function cueText(id, cue) {
  const n = /^cue_load_/.test(cue) && cue !== 'cue_load_rec' ? lastKg(id) : null; if (n == null) return t(cue);
  return cue === 'cue_load_up' ? t('kg_up', { n: kgTxt(n) }) : cue === 'cue_load_rir' ? t('kg_rir', { n: kgTxt(n) }) : `${t('kg_last', { n: kgTxt(n) })}. ${t(cue)}`;
}
/* the weighted exercises that were (partly) done in this session */
function kgIds(c, log) {
  if (!['LEG', 'CORE'].includes(c.type)) return [];
  const ses = log && log.ses && !c.finished ? log.ses : sessionSnapshot(c); if (!ses || !Array.isArray(ses.blocks)) return [];
  const n = {}, part = c.finished || !log ? c.part : log.part; ses.blocks.forEach(b => b.items.forEach(([id]) => { n[id] = (n[id] || 0) + (+b.rounds || 1); }));
  ((part && part.sk) || []).forEach(([id, k]) => { if (n[id]) n[id] -= k; });
  return Object.keys(n).filter(id => n[id] > 0 && EXMAP[id] && isLoaded(EXMAP[id]));
}
function kgFields(c, log) {
  const L = kgIds(c, log); if (!L.length) return '';
  return `<div class="fld" id="dn-kg"><span class="lbl">${t('kg_hdr')}</span><small class="muted">${t('kg_hint')}${(P.eq || []).includes('gym') ? ' ' + t('kg_hint_gym') : ''}</small>${L.map(id => {
    const own = log && log.kg && kgOk(log.kg[id]) ? log.kg[id] : null, prev = lastKg(id, log), v = own != null ? own : log && !c.finished ? null : prev;
    return `<label class="kgr"><span>${esc(exNm(id))}${prev != null ? `<small class="muted">${t('kg_last', { n: kgTxt(prev) })}</small>` : ''}</span><input inputmode="decimal" autocomplete="off" data-kg="${id}" value="${v != null ? kgTxt(v) : ''}" aria-label="${esc(exNm(id))}, kg"><span>kg</span></label>`; }).join('')}</div>`;
}
/* null = a field holds something that is not a weight */
function kgRead() {
  const o = {}; let bad = false;
  document.querySelectorAll('#sheet [data-kg]').forEach(x => { const s = x.value.trim(); if (!s) return; const v = /^\d{1,3}([.,]\d{1,2})?$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN; if (kgOk(v)) o[x.dataset.kg] = v; else bad = true; });
  return bad ? null : o;
}
function canLight(ctx, log) {
  if (log || ctx.type !== 'LEG' || noUpOf(ctx)) return false;
  const pl = weekPlan(P, S, Math.max(1, ctx.w || 1)); return !pl.rec && !pl.light;
}

/* ---------- the "done" sheet ---------- */
function openDone(ctx) {
  // ctx: { w, key, type, est, routine?, guidedMin?, isNew? }
  const log = ctx.isNew ? null : findLog(ctx.w, ctx.key);
  const td = today();
  const planned = ctx.routine ? td : (slotDay(ctx.w, ctx.key) ?? td);
  const day = log ? log.d : Math.min(planned, td);
  const rpe = log ? log.rpe : null;
  const dur = log && log.dur ? log.dur : (ctx.guidedMin || ctx.est || 30);
  const src = ctx.finished || !log ? ctx : log, note0 = log && log.note || '', pn = ctx.finished && ctx.pain ? painNote(ctx.pain) : '', again = ctx.finished ? painAgain(ctx.pain) : [];
  const note = [note0, pn].filter(Boolean).join('\n');
  UI.doneCtx = { ...ctx, rpe, again };
  const hasKey = !!(P.icuKey && String(P.icuKey).trim());
  const linked = log && log.icu ? `<p class="small muted">${t('dn_linked', { d: DN.fmt(log.icu.at) })}${log.icu.mode === 'watch' ? ' ' + t('dn_linked_watch') : ''}</p>` : '';
  sheet(`${ctx.finished ? `<p class="eyebrow ok">${IC.check} ${t(ctx.early ? 'g_stopped' : 'g_finished')}</p>` : ''}<h3>${log ? t('dn_edit') : t('dn_title')} · ${esc(typeLabel(ctx.type))}</h3>
    <div class="dn">
      <div class="fld"><span class="lbl" id="dn-dl">${t('dn_date')}</span><div class="dnd"><b id="dn-dtxt">${DN.fmtY(day)}</b>
        <label class="dnchg">${t('dn_change')}<input type="date" id="dn-date" value="${DN.iso(day)}" max="${DN.iso(td)}" aria-labelledby="dn-dl"></label></div></div>
      <div class="fld"><span class="lbl">${t('dn_rpe')}</span><small class="muted">${t('rpe_hint', { r: RPE_TARGET[ctx.type] || '' })}</small>
        <div class="rpe">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<button class="rpeb" data-act="dnrpe" data-v="${i}" aria-pressed="${rpe === i}"><b>${i}</b><small>${t('rpe_labels')[i]}</small></button>`).join('')}</div></div>
      ${canLight(ctx, log) ? `<div class="fld" id="dn-lightf"${rpe >= 8 ? ' hidden' : ''}><div class="chips"><button class="chip" data-act="dnlight" aria-pressed="false">${t('dn_light')}</button></div><small class="muted">${t('dn_light_d')}</small></div>` : ''}
      ${partText(src) ? `<div class="fld" id="dn-part"><span class="lbl">${t('dn_what')}</span><p>${partText(src)}</p></div>` : ''}
      ${kgFields({ ...ctx }, log)}
      ${again.map(id => `<div class="card warnc"><p class="small">${t('pn_again', { x: esc(exNm(id)) })}</p><label class="check"><input type="checkbox" data-again="${id}"><span>${t('pn_never', { x: esc(exNm(id)) })}</span></label></div>`).join('')}
      <label class="fld"><span class="lbl">${t('dn_dur')}</span><input id="dn-dur" inputmode="numeric" value="${dur}"><small class="warn" id="dn-durhint"${durOff(dur, ctx.est) ? '' : ' hidden'}>${t('dn_dur_check', { n: ctx.est || '' })}</small></label>
      <label class="fld"><span class="lbl">${t('dn_note')}</span><textarea id="dn-note" class="note" placeholder="${t('dn_note_ph')}">${esc(note)}</textarea></label>
      ${linked}
      <div class="sheetact">${ctx.finished ? `<div id="dn-unsaved" class="dnwarn" hidden><p class="msg bad">${t('dn_unsaved')}</p><button class="btn quiet" data-act="dndiscard">${t('dn_discard')}</button></div>` : ''}<p class="msg" id="dn-msg" aria-live="polite"></p><div class="row"><button class="btn big" data-act="dnsave" data-send="${hasKey && P.icuAuto ? 1 : 0}">${hasKey && P.icuAuto ? t('dn_save_send') : t('dn_save')}</button>
        ${hasKey && !P.icuAuto ? `<button class="btn ghost" data-act="dnsave" data-send="1">${t('dn_save_send')}</button>` : ''}</div></div>
    </div>`);
}
/* v2.2: the date is shown as DD-MM-YYYY text; the real date field lies invisibly over "wijzig" (opens the iPhone date picker) */
/* v2.3.1: the sheet of a finished guided session is not closed by ✕ / backdrop / Esc while it is not saved:
   it shows "nog niet bewaard" with [Niet bewaren]; Bewaar stays the main action. Returns true when it kept the sheet open. */
function doneGuard() {
  const c = UI.doneCtx; if (!c || !c.finished || !$('#sheet').open || !$('#dn-dur')) return false;
  const box = $('#dn-unsaved'); if (box) { box.hidden = false; box.scrollIntoView({ block: 'nearest' }); }
  return true;
}
/* v2.3.2: a duration far from the plan (less than half, more than double) gets a hint "Klopt dit?" – saving is never blocked */
function durOff(dur, est) { const d = parseInt(dur, 10); return !!(est && d > 0 && (d < est / 2 || d > est * 2)); }
document.addEventListener('input', ev => { if (ev.target && ev.target.id === 'dn-dur') { const h = $('#dn-durhint'); if (h) h.hidden = !durOff(ev.target.value, UI.doneCtx && UI.doneCtx.est); } });
document.addEventListener('input', ev => { if (ev.target && ev.target.id === 'dn-date') { const o = $('#dn-dtxt'); if (o && ev.target.value) o.textContent = DN.fmtY(DN.parse(ev.target.value)); } });
const undoAdj = log => { P.adj = P.adj || {}; P.adj[log.type] = log.prevAdj || 0; if (log.prevPlus !== undefined) P.legPlus = log.prevPlus; };
function setPart(log, c) {
  ['part', 'pain', 'sw', 'noUp'].forEach(k => { delete log[k]; });
  ['part', 'pain', 'sw'].forEach(k => { if (c[k]) log[k] = c[k]; }); if (noUpOf(c)) log.noUp = true;
}
async function saveDone(send) {
  const c = UI.doneCtx, m = $('#dn-msg');
  if (!c.rpe) { m.className = 'msg bad'; m.textContent = t('dn_need_rpe'); return; }
  const kg = kgRead(); if (!kg) { m.className = 'msg bad'; m.textContent = t('kg_bad'); return; }   // v2.8
  const d = $('#dn-date').value ? DN.parse($('#dn-date').value) : today();
  const dur = Math.max(1, Math.min(300, parseInt($('#dn-dur').value, 10) || c.est || 30));
  const note = $('#dn-note').value.trim();
  let log = c.isNew ? null : findLog(c.w, c.key), msg = '';
  const wasNew = !log;   // v2.3: first save of this session (not an edit) -> done feedback below
  if (!log) {
    log = { w: String(c.key).startsWith('R-') ? planWeekOf(P, d) : c.w, key: c.key, type: c.type, d, rpe: c.rpe, est: c.est, dur, note, prevAdj: (P.adj || {})[c.type] || 0 };
    const snap = sessionSnapshot(c); if (snap) log.ses = snap;   // v2.1: keep what was actually done
    if (c.type === 'LEG') log.prevPlus = legPlus(P);   // v2.6
    setPart(log, c);   // v2.7
    if (weekPlan(P, S, Math.max(1, log.w)).light) log.light = true;   // v2.6: an easy restart week does not count as "too light"
    S.logs.push(log);
    if (c.tooLight && c.rpe < 8) {
      log.tooLight = true;
      if (legTooLight(P)) { log.adjChanged = true; msg = t('adj_legup'); } else msg = t('adj_legmax');
    } else if (!String(c.key).startsWith('R-') && c.type !== 'GROUP') {
      const r = applyRpe(P, S.logs, c.type, c.rpe);
      if (r) { log.adjChanged = true; msg = t(r === 'harder' ? 'adj_harder' : 'adj_easier', { t: t('typeS_' + c.type).toLowerCase() }); }
    }
  } else {
    const rpeChanged = log.rpe !== c.rpe;
    Object.assign(log, { d, rpe: c.rpe, dur, note }); if (c.finished) setPart(log, c);
    if (String(log.key).startsWith('R-')) log.w = planWeekOf(P, d);   // v2.0.1: a routine belongs to the plan week of its date
    // recompute the RPE adjustment only when this is the latest session of its type
    const sameType = S.logs.filter(l => l.type === log.type);
    if (rpeChanged && !log.tooLight && sameType[sameType.length - 1] === log && log.type !== 'GROUP' && !String(log.key).startsWith('R-')) {
      if (log.adjChanged) { undoAdj(log); log.adjChanged = false; }
      log.prevAdj = (P.adj || {})[log.type] || 0; if (log.type === 'LEG') log.prevPlus = legPlus(P);
      const r = applyRpe(P, S.logs, log.type, log.rpe);
      if (r) { log.adjChanged = true; msg = t(r === 'harder' ? 'adj_harder' : 'adj_easier', { t: t('typeS_' + log.type).toLowerCase() }); }
    }
  }
  if (document.querySelector('#sheet [data-kg]')) { if (Object.keys(kg).length) log.kg = kg; else delete log.kg; }   // v2.8
  const nv = [...document.querySelectorAll('#sheet [data-again]')].filter(x => x.checked).map(x => x.dataset.again);   // v2.7: pain twice → no longer planned
  if (nv.length) { P.blocked = [...new Set([...(P.blocked || []), ...nv])]; if (UI.settingsD) UI.settingsD.blocked = [...P.blocked]; if (P.icuKey) S.icuResend = true; }
  if (c.finished) gsClear();
  saveAll();
  UI.doneCtx.isNew = false; UI.doneCtx.w = log.w; UI.doneCtx.key = log.key; UI.doneCtx.finished = false;   // v2.3.1: saved, the sheet may close
  // v2.0: close the sheet after saving; the result (and the Intervals.icu result) is shown at the bottom of the screen
  closeSheet(); rerenderBehindSheet();
  // v2.3: feedback for a newly done plan session: the check mark pops once and the message counts the week
  if (wasNew && !String(log.key).startsWith('R-')) {
    try {
      const plan = weekPlan(P, S, log.w), live = plan.slots.filter(s => !s.skipped);
      const a = live.filter(s => isDone(log.w, s.key)).length;
      if (a && live.length) msg = t('done_prog', { a, b: live.length }) + (msg ? ' ' + msg : '');
      const st = document.querySelector(`.slot [data-k="${log.key}"] .st.ok`);
      if (st) st.classList.add('pop');   // the pop animation is off with reduced motion (CSS)
    } catch (e) { /* feedback only; never block saving */ }
  }
  const pre = (msg || t('saved')) + ' ';
  if (send || (log.icu && P.icuKey)) {
    toast(pre + t('dn_sending'));
    try { const r = await icuDone(log); toast(pre + r); }
    catch (e) { toast(pre + icuError(e), true); }
    rerenderBehindSheet();
  } else toast(msg || t('saved'));
}
function rerenderBehindSheet() { const y = scrollY; route(); scrollTo(0, y); }

/* ---------- Intervals.icu: completed activity ---------- */
async function icuRaw(path, opts = {}) {
  const { key } = icuCreds(); if (!key) throw { code: 'nokey' };
  let res;
  try { res = await fetch(`https://intervals.icu/api/v1${path}`, { ...opts, headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), 'Content-Type': 'application/json' } }); }
  catch (e) { throw { code: 'blocked' }; }
  if (res.status === 401 || res.status === 403) throw { code: 'auth' };
  if (!res.ok) throw { code: 'http', status: res.status };
  return res.json().catch(() => ({}));
}
function doneDescription(log, base) {
  const head = `DynamCore · ${typeLabel(log.type)} · ${log.dur} min · RPE ${log.rpe}`;
  if (base !== undefined) return (base ? base + '\n\n' : '') + head + (log.note ? '\n' + log.note : '');
  return (log.note ? log.note + '\n\n' : '') + head;
}
async function icuDone(log) {
  const day = DN.iso(log.d), full = sessionLoad(P, log.type, log.est || log.dur), load = log.part ? Math.round(full * log.part.d / log.part.n) : full;   // v2.7 (coach 16-12-2026): planned load × share done
  if (log.icu && log.icu.id) {
    const body = { icu_rpe: log.rpe, description: doneDescription(log, log.icu.mode === 'watch' ? (log.icu.base || '') : undefined) };
    if (log.icu.mode === 'manual') Object.assign(body, { start_date_local: `${day}T${(P.icsTime || '19:00')}:00`, moving_time: log.dur * 60, elapsed_time: log.dur * 60, icu_training_load: load });
    await icuRaw(`/activity/${encodeURIComponent(log.icu.id)}`, { method: 'PUT', body: JSON.stringify(body) });
    log.icu.at = today(); saveAll(); return t('dn_updated');
  }
  const { id: ath } = icuCreds();
  // 1. a strength activity from a watch on that day?
  let list = [];
  try { list = await icuRaw(`/athlete/${encodeURIComponent(ath)}/activities?oldest=${day}&newest=${day}`); } catch (e) { if (e.code === 'auth' || e.code === 'nokey' || e.code === 'blocked') throw e; }
  const used = new Set(S.logs.filter(l => l.icu && l.icu.id).map(l => String(l.icu.id)));
  const watch = (Array.isArray(list) ? list : []).find(a => a && /weight|strength/i.test(a.type || '') && !String(a.external_id || '').startsWith('dynamcore') && !used.has(String(a.id)));
  if (watch) {
    const base = watch.description || '';
    await icuRaw(`/activity/${encodeURIComponent(watch.id)}`, { method: 'PUT', body: JSON.stringify({ icu_rpe: log.rpe, description: doneDescription(log, base) }) });
    log.icu = { id: watch.id, mode: 'watch', base, at: today() }; saveAll(); return t('dn_sent_watch');
  }
  // 2. otherwise: a completed (manual) activity, linked to the planned workout if we sent one
  const planned = S.icuSent && S.icuSent[icuExtId(log.w, log.key)];
  const body = {
    start_date_local: `${day}T${(P.icsTime || '19:00')}:00`, type: 'WeightTraining', name: `DynamCore · ${log.type === 'GROUP' ? t('type_GROUP') : typeLabel(log.type)}`,
    description: doneDescription(log), moving_time: log.dur * 60, elapsed_time: log.dur * 60, icu_rpe: log.rpe, icu_training_load: load,
    external_id: `dynamcore-done-${P.start}-w${log.w}-${log.key}-${log.d}`
  };
  let res;
  if (planned && typeof planned === 'object' && planned.id != null) {
    try { res = await icuRaw(`/athlete/${encodeURIComponent(ath)}/activities/manual`, { method: 'POST', body: JSON.stringify({ ...body, paired_event_id: planned.id }) }); }
    catch (e) { if (e.code !== 'http') throw e; }
  }
  if (!res) res = await icuRaw(`/athlete/${encodeURIComponent(ath)}/activities/manual`, { method: 'POST', body: JSON.stringify(body) });
  log.icu = { id: res && res.id, mode: 'manual', at: today() }; saveAll();
  return t('dn_sent');
}
async function icuUndo(log) {
  if (!log.icu || !log.icu.id) return '';
  if (log.icu.mode === 'manual') await icuRaw(`/activity/${encodeURIComponent(log.icu.id)}`, { method: 'DELETE' });
  else await icuRaw(`/activity/${encodeURIComponent(log.icu.id)}`, { method: 'PUT', body: JSON.stringify({ icu_rpe: null, description: log.icu.base || '' }) });
  return t('dn_deleted');
}

/* ---------- summary block in the session view ---------- */
function doneBlock(w, key, type) {
  const log = findLog(w, key); if (!log) return '';
  const hasKey = !!(P.icuKey && String(P.icuKey).trim());
  return `<section class="card donebox"><div class="row between"><b>${IC.check} ${t('status_done')} · ${DN.fmt(log.d)}</b><span class="pill">RPE ${log.rpe ?? '–'}</span></div>
    <p class="small muted">${t('dn_dur_s')}: ${log.dur || log.est || '–'} ${t('min')}${log.icu ? ' · ' + t('dn_linked', { d: DN.fmt(log.icu.at) }) : ''}</p>
    ${partText(log) ? `<p class="small">${partText(log)}</p>` : ''}${log.kg ? `<p class="small">${t('kg_done')}: ${Object.keys(log.kg).map(id => `${esc(exNm(id))} ${kgTxt(log.kg[id])} kg`).join(' · ')}</p>` : ''}
    ${log.note ? `<p class="note-view">${esc(log.note)}</p>` : ''}
    <div class="row"><button class="btn quiet" data-act="dnedit" data-w="${w}" data-k="${esc(key)}" data-t="${type}">${t('dn_edit_btn')}</button>
      ${hasKey ? `<button class="btn ghost" data-act="dnsend" data-w="${w}" data-k="${esc(key)}">${log.icu ? t('dn_resend') : t('dn_send')}</button>` : ''}
      <button class="btn quiet" data-act="dnundo" data-w="${w}" data-k="${esc(key)}">${t('undo_done')}</button></div>
    <p class="msg" id="dnb-msg" aria-live="polite"></p></section>`;
}

document.addEventListener('click', async ev => {
  const el = ev.target.closest('[data-act^="dn"]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'dnrpe') { UI.doneCtx.rpe = +el.dataset.v; document.querySelectorAll('.dn .rpeb').forEach(b => b.setAttribute('aria-pressed', String(b === el))); const lf = $('#dn-lightf'); if (lf) lf.hidden = UI.doneCtx.rpe >= 8; }
  if (a === 'dnlight') { UI.doneCtx.tooLight = !UI.doneCtx.tooLight; el.setAttribute('aria-pressed', String(UI.doneCtx.tooLight)); }
  if (a === 'dnsave') saveDone(el.dataset.send === '1');
  if (a === 'dndiscard') { if (UI.doneCtx) UI.doneCtx.finished = false; gsClear(); closeSheet(); rerenderBehindSheet(); }   // v2.3.1: the athlete chose not to save
  if (a === 'dnedit') { const w = +el.dataset.w, k = el.dataset.k, log = findLog(w, k); openDone({ w, key: k, type: el.dataset.t, est: log ? log.est : 30 }); }
  if (a === 'dnsend') {
    const log = findLog(+el.dataset.w, el.dataset.k), m = el.closest('#sheet') ? $('#sheet #dnb-msg') : $('#view #dnb-msg'); if (!log) return;
    if (m) { m.className = 'msg'; m.textContent = t('dn_sending'); }
    const inSheet = !!el.closest('#sheet');
    try { const r = await icuDone(log); rerenderBehindSheet(); if (inSheet) sheet(doneBlock(log.w, log.key, log.type)); const m2 = inSheet ? $('#sheet #dnb-msg') : $('#view #dnb-msg'); if (m2) { m2.className = 'msg'; m2.textContent = r; } }
    catch (e) { const m2 = (inSheet ? $('#sheet #dnb-msg') : $('#view #dnb-msg')) || m; if (m2) { m2.className = 'msg bad'; m2.textContent = icuError(e); } }
  }
  if (a === 'dnundo') {
    const w = +el.dataset.w, k = el.dataset.k, log = findLog(w, k); if (!log) return;
    if (log.icu && log.icu.id && P.icuKey) {
      UI.undoCtx = { w, k };
      sheet(`<h3>${t('undo_done')}</h3><p>${t('dn_undo_q')}</p><div class="chips col">${chip('dnundogo', 'data-icu="1"', false, t('dn_undo_yes'))}${chip('dnundogo', 'data-icu="0"', false, t('dn_undo_no'))}</div><p class="msg" id="dn-msg"></p>`);
    } else doUndo(w, k, false);
  }
  if (a === 'dnundogo') { const { w, k } = UI.undoCtx; await doUndo(w, k, el.dataset.icu === '1'); }
});
async function doUndo(w, k, alsoIcu) {
  const log = findLog(w, k);
  if (alsoIcu && log) {
    const m = $('#dn-msg'); if (m) { m.className = 'msg'; m.textContent = t('dn_sending'); }
    try { await icuUndo(log); } catch (e) { if (m) { m.className = 'msg bad'; m.textContent = icuError(e); } return; }
  }
  if (log && log.adjChanged) undoAdj(log);
  S.logs = S.logs.filter(l => !(l.w === w && l.key === k)); saveAll(); closeSheet(); rerenderBehindSheet();
}
