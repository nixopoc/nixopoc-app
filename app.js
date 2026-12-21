/* ني خوروس — واجهة الطالب (نموذج تجريبي) — بدون أي مكتبات */
(function () {
  'use strict';
  var C = {
    school: {}, levels: [], subjects: [], terms: [],
    lessons: {}, lessons2: {}, lessons3: {}, sets: {}, shared: {}, hymns: [], bodies: {},
    quiz: { title: '', seconds: 30, questions: [] },
    game: { title: '', rounds: [] }
  };
  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var AR = '٠١٢٣٤٥٦٧٨٩';
  var audio = null;

  function d(n) { return String(n).replace(/[0-9]/g, function (x) { return AR[+x]; }); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(s) { s = Math.max(0, Math.round(s || 0)); return d(Math.floor(s / 60)) + ':' + d(pad(s % 60)); }

  /* ---------------- البيانات والجلسة والتقدّم — كله محلي، مفيش أي سيرفر ---------------- */
  var DATA = window.NK_DATA || { levels: [], subjects: [], terms: [], lessons: [], hymns: [], hymn_rows: [], extras: [], students: [], staff: [] };
  var SESSION_KEY = 'nk_session_v2', PROG_KEY = 'nk_progress_v1', COVER_KEY = 'nk_covered_v1', ADMIN_KEY = 'nk_admin_v1';
  var ROLE = { student: 'طالب', servant: 'خادم', manager: 'مدير' };
  var AUTH = null, READY = false;
  var loginMode = 'code', loginErr = '', loginCode = '', loginEmail = '';
  var ALL_LESSONS = [], ALL_HYMNS = [];
  var STAFF = { students: [], progress: [], covered: {}, servants: [], adminStudents: [] };
  var SCHOOL_FALLBACK = { name: 'ني خوروس', latin: 'NIXOPOC', tagline: 'مدرسة الألحان والتسبحة', greeting: 'سلام ونعمة', sub: 'اختار مستواك وابدأ النهارده', pointsLabel: 'نقطة', sample: 'بيانات تجريبية', source: '' };

  function readJSON(k, def) { try { var r = localStorage.getItem(k); return r ? JSON.parse(r) : def; } catch (e) { return def; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function normCode(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (ch) { return String(ch.charCodeAt(0) - 1632); })
      .replace(/[\s\-_.]/g, '').toUpperCase();
  }
  function codeEmail(code) { return normCode(code).toLowerCase() + '@students.nixopoc.app'; }
  function codePassword(code) { return 'NK-' + normCode(code).slice(2); }
  function homeFor() { return !AUTH ? '#/login' : AUTH.role === 'servant' ? '#/servant' : AUTH.role === 'manager' ? '#/admin' : '#/'; }

  /* ---------------- local ui state ---------------- */
  var KEY = 'nk_ui_v1';
  var S = { level: 'l1', year: 'y1', term: 't1', done: {}, points: 0, quizBest: null, gameBest: null };
  function loadState() {
    var saved = readJSON(KEY, {});
    S.term = saved.term || 't1';
    S.quizBest = saved.quizBest == null ? null : saved.quizBest;
    S.gameBest = saved.gameBest == null ? null : saved.gameBest;
    if (AUTH && AUTH.level) S.level = AUTH.level;
  }
  function save() { writeJSON(KEY, { term: S.term, quizBest: S.quizBest, gameBest: S.gameBest }); }
  function doneAll() { var n = 0; for (var k in S.done) if (S.done[k]) n++; return n; }

  var levels = [], subjects = [], terms = [];
  function levelById(id) { for (var i = 0; i < levels.length; i++) if (levels[i].id === id) return levels[i]; return levels[0] || { id: id, name: '' }; }
  function hymnsFor(term) { return C.hymns.filter(function (h) { return h.term === term && (h.level || 'l1') === S.level; }); }
  function doneCount() { return C.hymns.filter(function (h) { return S.done[h.id]; }).length; }
  function hymnById(id) { for (var i = 0; i < C.hymns.length; i++) if (C.hymns[i].id === id) return C.hymns[i]; return null; }

  /* ---------------- content: from the bundled data, no network ---------------- */
  function groupLessons(rows) {
    var out = {};
    rows.forEach(function (l) {
      var o = { id: l.id, t: l.title, pg: l.page, sub: l.sub_note, text: l.body || null };
      if (!out[l.subject]) out[l.subject] = {};
      if (!out[l.subject][l.term]) out[l.subject][l.term] = [];
      out[l.subject][l.term].push(o);
    });
    return out;
  }
  function mergeSets(a, b) {
    var out = {};
    [a, b].forEach(function (set) {
      for (var s in set) { out[s] = out[s] || {}; for (var t in set[s]) out[s][t] = (out[s][t] || []).concat(set[s][t]); }
    });
    return out;
  }
  function byPos(a, b) { return (a.position || 0) - (b.position || 0); }
  function buildContent() {
    var ex = DATA.extras || [];
    function extra(k) { for (var i = 0; i < ex.length; i++) if (ex[i].key === k && ex[i].published !== false) return ex[i].data; return null; }
    C.school = extra('school') || SCHOOL_FALLBACK;
    C.quiz = extra('quiz') || { title: '', seconds: 30, questions: [] };
    C.game = extra('game') || { title: '', rounds: [] };
    levels = DATA.levels.slice().sort(byPos).map(function (l) { return { id: l.id, name: l.name, sub: l.sub }; });
    subjects = DATA.subjects.slice().sort(byPos).map(function (s) { return { id: s.id, name: s.name, desc: s.descr, icon: s.icon, kind: s.kind, sample: s.is_sample }; });
    terms = DATA.terms.slice().sort(byPos).map(function (t) { return { id: t.id, name: t.name }; });
    C.levels = levels; C.subjects = subjects; C.terms = terms;
    ALL_LESSONS = DATA.lessons.filter(function (l) { return l.published !== false; }).slice().sort(byPos);
    ALL_HYMNS = DATA.hymns.filter(function (h) { return h.published !== false; }).slice().sort(byPos);
    var shared = [], per = {};
    ALL_LESSONS.forEach(function (l) {
      if (l.level === null || l.level === undefined) shared.push(l);
      else (per[l.level] = per[l.level] || []).push(l);
    });
    C.shared = groupLessons(shared);
    C.sets = {};
    for (var lv in per) C.sets[lv] = groupLessons(per[lv]);
    C.lessons = mergeSets(C.shared, C.sets.l1 || {});
    C.lessons2 = C.sets.l2 || {};
    C.lessons3 = C.sets.l3 || {};
    C.bodies = {};
    C.hymns = ALL_HYMNS.map(function (h) {
      C.bodies[h.id] = { ar: [], tr: [], cop: [] };
      return { id: h.id, level: h.level || 'l1', term: h.term, name: h.name, dur: h.dur, secs: h.secs, pg: h.page, audio: h.audio, body: h.id };
    });
    (DATA.hymn_rows || []).slice().sort(function (a, b) { return (a.position || 0) - (b.position || 0); }).forEach(function (r) {
      var b = C.bodies[r.hymn_id];
      if (!b) return;
      b.ar.push(r.arabic || '');
      b.tr.push(r.coptic_translit || '');
      b.cop.push(r.coptic || '');
    });
  }

  /* ---------------- progress (على الجهاز، لكل طالب لوحده) ---------------- */
  function progressAll() { return readJSON(PROG_KEY, {}); }
  function progressOf(id) { var all = progressAll(); return all[id] || {}; }
  function progressSave(id, mine) { var all = progressAll(); all[id] = mine; writeJSON(PROG_KEY, all); }
  function loadProgress() {
    S.done = {}; S.points = 0;
    if (!AUTH || AUTH.role !== 'student') return;
    var mine = progressOf(AUTH.id);
    for (var k in mine) {
      if (k.charAt(0) === '@') { if (k === '@extra') S.points += (mine[k] || 0); continue; }
      if (mine[k]) { S.done[k] = true; S.points += (mine[k] || 0); }
    }
  }
  function markDone(kind, itemId, pts) {
    if (!AUTH || AUTH.role !== 'student') return false;
    if (S.done[itemId]) return false;
    var mine = progressOf(AUTH.id);
    mine[itemId] = pts; mine['@at'] = new Date().toISOString();
    progressSave(AUTH.id, mine);
    S.done[itemId] = true; S.points += pts;
    return true;
  }
  function addSessionPoints(kind, pts) {
    if (!AUTH || AUTH.role !== 'student' || !pts) return;
    var mine = progressOf(AUTH.id);
    mine['@extra'] = (mine['@extra'] || 0) + pts;
    mine['@at'] = new Date().toISOString();
    progressSave(AUTH.id, mine);
    S.points += pts;
  }

  /* ---------------- staff data ---------------- */
  function loadServantData() {
    var lvl = AUTH && AUTH.level ? AUTH.level : null;
    STAFF.students = DATA.students.filter(function (s) { return !lvl || s.level === lvl; })
      .map(function (s) { return { id: s.id, name: s.name, level: s.level }; });
    STAFF.progress = [];
    var all = progressAll();
    for (var sid in all) {
      var m = all[sid] || {};
      for (var k in m) {
        if (k.charAt(0) === '@') continue;
        STAFF.progress.push({ student_id: sid, item_id: k, points: m[k], updated_at: m['@at'] || null });
      }
    }
    STAFF.covered = readJSON(COVER_KEY, {});
  }
  function adminOverrides() { return readJSON(ADMIN_KEY, { servants: [], removed: [], codes: {} }); }
  function adminSave(o) { writeJSON(ADMIN_KEY, o); }
  function loadAdminData() {
    var ov = adminOverrides();
    STAFF.servants = DATA.staff.filter(function (s) { return s.role === 'servant' && (ov.removed || []).indexOf(s.id) < 0; })
      .map(function (s) { return { id: s.id, name: s.name, email: s.email, level: s.level }; })
      .concat((ov.servants || []).map(function (s) { return { id: s.id, name: s.name, email: s.email, level: s.level }; }));
    STAFF.adminStudents = DATA.students.map(function (s) {
      return { id: s.id, name: s.name, level: s.level, code: (ov.codes || {})[s.id] || s.code };
    });
  }
  function levelTotals(lv) {
    var n = 0;
    ALL_LESSONS.forEach(function (l) { if (l.level === lv || l.level === null) n++; });
    ALL_HYMNS.forEach(function (h) { if (h.level === lv) n++; });
    return n;
  }
  function studentProgress(id) {
    var done = 0, last = null;
    STAFF.progress.forEach(function (p) {
      if (p.student_id !== id) return;
      if (p.kind === 'quiz' || p.kind === 'game') return;
      done++;
      if (!last || p.updated_at > last) last = p.updated_at;
    });
    return { done: done, last: last };
  }
  function relDate(iso) {
    if (!iso) return '—';
    var days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (days <= 0) return 'النهارده';
    if (days === 1) return 'امبارح';
    return 'من ' + d(days) + ' أيام';
  }
  /* ---------------- icons ---------------- */
  var IC = {
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>',
    chev: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>',
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>',
    play: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 001.53.85l10-6.5a1 1 0 000-1.7l-10-6.5A1 1 0 008 5.5z"/></svg>',
    pause: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="5" width="3.6" height="14" rx="1.4"/><rect x="13.4" y="5" width="3.6" height="14" rx="1.4"/></svg>',
    note: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="16.5" cy="16" r="2.6"/></svg>',
    alpha: '<span aria-hidden="true">Ⲁ</span>',
    censer: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4"/><path d="M6 10h12l-1.4 7.4A3 3 0 0113.6 20h-3.2a3 3 0 01-3-2.6L6 10z"/><path d="M9 6.5c1-1 5-1 6 0"/></svg>',
    book: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5.5A2.5 2.5 0 016.5 3H19v15H6.5A2.5 2.5 0 004 20.5z"/><path d="M19 18v3H6.5"/></svg>',
    quiz: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.9 2.9 0 015.5 1.2c0 1.9-2.7 2.2-2.7 4"/><circle cx="12" cy="17.6" r=".9" fill="currentColor" stroke="none"/></svg>',
    game: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="12" rx="4"/><path d="M8 11v4M6 13h4"/><circle cx="16" cy="12.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="18.4" cy="15" r="1.1" fill="currentColor" stroke="none"/></svg>',
    users: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 20c0-3 2.5-5.2 5.5-5.2s5.5 2.2 5.5 5.2"/><path d="M16 5.2a3 3 0 010 5.6M17.5 14.6c1.8.6 3 2.3 3 4.4"/></svg>',
    star: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5 6.1 20.6l1.2-6.5L2.5 9.5l6.6-.9z"/></svg>',
    logo: '<svg class="logo" viewBox="0 0 96 96" aria-hidden="true"><rect x="1.5" y="1.5" width="93" height="93" rx="27" fill="#16233A"/><circle cx="48" cy="48" r="31" fill="none" stroke="#FFFFFF" stroke-opacity=".10" stroke-width="1.5"/><path d="M48 22v52M22 48h52" stroke="#FD7E14" stroke-width="6.5" stroke-linecap="round"/><circle cx="48" cy="19" r="3.4" fill="#FD7E14"/><circle cx="48" cy="77" r="3.4" fill="#FD7E14"/><circle cx="19" cy="48" r="3.4" fill="#FD7E14"/><circle cx="77" cy="48" r="3.4" fill="#FD7E14"/></svg>'
  };

  /* ---------------- chrome ---------------- */
  function topbar(title, back, opts) {
    opts = opts || {};
    return '<div class="topbar">' +
      (back ? '<button class="iconbtn" data-nav="' + back + '" aria-label="رجوع">' + IC.back + '</button>' : '') +
      '<h2>' + esc(title) + '</h2>' +
      (opts.hidePoints ? '' : '<div class="pts">' + IC.star + '<b>' + d(S.points) + '</b> ' + esc(C.school.pointsLabel) + '</div>') +
      '</div>';
  }
  function sampleBadge() { return '<span class="pill ghost">' + esc(C.school.sample) + '</span>'; }

  var toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1900);
  }

  /* ---------------- screens ---------------- */
  function screenHome() {
    var sel = levelById(S.level);
    var cards = levels.map(function (l, i) {
      return '<button class="lvl" data-nav="#/level" data-level="' + l.id + '" aria-current="' + (l.id === sel.id) + '">' +
        '<span class="n">' + d(i) + '</span><span class="t">' + esc(l.name) + '</span><span class="s">' + esc(l.sub) + '</span></button>';
    }).join('');
    return '<div class="hero">' + IC.logo +
      '<h1 class="brandname">' + esc(C.school.name) + '</h1>' +
      '<p class="brandlatin">' + esc(C.school.latin) + '</p>' +
      '<p class="tagline">' + esc(C.school.tagline) + '</p>' +
      '<div class="greet"><span class="em"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M12 4.5v15M5.8 10.2h12.4"/></svg></span><div><b>' + esc(C.school.greeting) + '</b><span>' + esc(C.school.sub) + '</span></div></div>' +
      '</div>' +
      '<div class="wrap"><div class="sec-title"><h3>المستويات</h3><span>' + d(levels.length) + ' مستويات</span></div>' +
      '<div class="levels">' + cards + '</div>' +
      '<p class="footnote">نموذج تجريبي للشكل والتنقّل — المحتوى الحقيقي هو اللي هيتبني عليه بعد كده.</p></div>';
  }

  function subjectById(id) { for (var i = 0; i < subjects.length; i++) if (subjects[i].id === id) return subjects[i]; return null; }
  function termName(id) { for (var i = 0; i < terms.length; i++) if (terms[i].id === id) return terms[i].name; return ''; }
  // كل مستوى ليه دروسه في C.sets[المستوى]. المستويات اللي لسه ملهاش محتوى بتظهر
  // "قيد الإعداد" ومبتستعيرش دروس مستوى تاني. مادة النموذج (الأجبية) بس هي اللي
  // بتاخد الدروس المشتركة في أي مستوى.
  function lessonsOf(subId, term) {
    var sub = subjectById(subId);
    var sample = !!(sub && sub.sample);
    var set = C.sets[S.level] || null;
    var g = null;
    if (set && set[subId]) g = set[subId];
    else if (sample) g = C.shared[subId] || null;
    else if (S.level === 'l1') g = C.lessons[subId] || null;
    if (!g) return []; return g[term] || [];
  }
  function findLesson(id) {
    var sets = [C.lessons];
    for (var k in C.sets) if (k !== 'l1' && C.sets[k]) sets.push(C.sets[k]);
    for (var si = 0; si < sets.length; si++) {
      var set = sets[si];
      for (var s in set) for (var t in set[s]) {
        var arr = set[s][t];
        for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return { lesson: arr[i], subject: s, term: t, index: i, list: arr };
      }
    }
    return null;
  }

  function screenLevel() {
    var lv = levelById(S.level);
    var tabs = terms.map(function (t) {
      return '<button data-term="' + t.id + '" aria-pressed="' + (t.id === S.term) + '">' + esc(t.name) + '</button>';
    }).join('');
    var subs = subjects.map(function (s) {
      var n = s.kind === 'hymns' ? hymnsFor(S.term).length : lessonsOf(s.id, S.term).length;
      var unit = n ? (s.kind === 'hymns' ? ' ترانيم' : ' دروس') : ' · قيد الإعداد';
      return '<button class="card" data-nav="' + (s.kind === 'hymns' ? '#/hymns' : '#/lessons/' + s.id) + '">' +
        '<span class="ico">' + (IC[s.icon] || IC.note) + '</span>' +
        '<span class="nm">' + esc(s.name) + '</span><span class="ds">' + d(n) + unit + '</span><span class="chev">' + IC.chev + '</span></button>';
    }).join('');
    var hello = AUTH && AUTH.role === 'student'
      ? '<div class="card stuhello"><span class="av">' + esc(AUTH.name.trim().charAt(0)) + '</span>' +
        '<span class="tx"><b>' + esc(C.school.greeting) + ' يا ' + esc(AUTH.name.split(' ')[0]) + '</b>' +
        '<span>' + esc(lv.name) + ' · خلصت ' + d(doneAll()) + ' حاجة</span></span></div>'
      : '';
    var staffRow = AUTH && AUTH.role !== 'student'
      ? '<button class="card rowlink" data-nav="#/servant"><span class="ico">' + IC.users + '</span>' +
        '<span class="tx"><b>عرض الخادم</b><span>متابعة تقدّم الطلبة</span></span><span class="chev">' + IC.chev + '</span></button>'
      : '';
    var adminRow = AUTH && AUTH.role === 'manager'
      ? '<button class="card rowlink" data-nav="#/admin"><span class="ico">' + IC.users + '</span>' +
        '<span class="tx"><b>الإدارة</b><span>الخدام والطلبة والأكواد</span></span><span class="chev">' + IC.chev + '</span></button>'
      : '';
    return topbar(lv.name, AUTH && AUTH.role === 'manager' ? '#/' : '') +
      '<div class="wrap">' +
      hello +
      '<div class="seg" role="group" aria-label="الترم">' + tabs + '</div>' +
      '<div class="sec-title"><h3>المواد</h3><span>' + esc(termName(S.term)) + '</span></div>' +
      '<div class="subj">' + subs + '</div>' +
      '<div class="rows">' +
      '<button class="card rowlink" data-nav="#/quiz"><span class="ico">' + IC.quiz + '</span>' +
      '<span class="tx"><b>اختبارات</b><span>' + d(C.quiz.questions.length) + ' أسئلة · مؤقّت</span></span><span class="chev">' + IC.chev + '</span></button>' +
      '<button class="card rowlink" data-nav="#/game"><span class="ico">' + IC.game + '</span>' +
      '<span class="tx"><b>أنشطة</b><span>لعبة «مين الترتيلة دي؟»</span></span><span class="chev">' + IC.chev + '</span></button>' +
      staffRow + adminRow +
      '</div></div>';
  }

  function screenLessons(subId) {
    var sub = subjectById(subId);
    if (!sub) return topbar('الدروس', '#/level') + '<div class="wrap"><p class="note">المادة مش موجودة.</p></div>';
    var lv = levelById(S.level);
    var list = lessonsOf(subId, S.term);
    var done = list.filter(function (l) { return S.done[l.id]; }).length;
    var tabs = terms.map(function (t) {
      return '<button data-term="' + t.id + '" aria-pressed="' + (t.id === S.term) + '">' + esc(t.name) + '</button>';
    }).join('');
    var rows = list.map(function (l, i) {
      return '<button class="hymn card" data-nav="#/lesson/' + l.id + '" data-done="' + !!S.done[l.id] + '">' +
        '<span class="idx">' + d(i + 1) + '</span>' +
        '<span class="tx"><b>' + esc(l.t) + '</b><span>' + (l.pg ? 'صفحة ' + esc(l.pg) : esc(l.sub || '')) + (l.text ? ' <i class="dot"></i> النص كامل' : '') + '</span></span>' +
        '<span class="tick">' + IC.check + '</span></button>';
    }).join('');
    return topbar(sub.name + ' — ' + lv.name, '#/level') +
      '<div class="wrap">' +
      '<div class="seg" role="group" aria-label="الترم">' + tabs + '</div>' +
      '<div class="card progline" style="margin-top:12px">' +
      '<span class="tx">' + d(done) + ' من ' + d(list.length) + ' خلصتهم</span>' +
      '<span class="bar"><i style="width:' + (list.length ? (done / list.length * 100) : 0) + '%"></i></span></div>' +
      (list.length ? '' : '<div class="card lesson-body empty"><p>' + esc(sub.name) + ' — قيد الإعداد</p><span>دروس ' + esc(sub.name) + ' في ' + esc(lv.name) + ' لسه بتتجمّع من الكتاب، ومش هتظهر غير لما تكون متقابلة صفحة بصفحة.</span></div>') +
      '<div class="hymns">' + rows + '</div>' +
      (sub.sample ? '<p class="note" style="text-align:center;margin-top:16px">' + sampleBadge() + ' دروس الأجبية هنا للشكل بس.</p>' : '') +
      '</div>';
  }

  function screenLesson(id) {
    var f = findLesson(id);
    if (!f) return topbar('الدرس', '#/level') + '<div class="wrap"><p class="note">الدرس مش موجود.</p></div>';
    var l = f.lesson, sub = subjectById(f.subject);
    var back = '#/lessons/' + f.subject;
    var body = l.text
      ? '<div class="card lesson-body">' + l.text.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>'
      : '<div class="card lesson-body empty"><p>النص الكامل للدرس لسه بيتحط هنا من الكتاب.</p><span>العنوان والصفحة من كتاب المستوى الأول — النص والصورة هيتضافوا في الخطوة الجاية.</span></div>';
    var ex = l.ex ? '<div class="sec-title"><h3>تمرين الدرس</h3><span>' + d(3) + ' اختيارات</span></div>' +
      '<div class="card excard" data-ex="' + l.ex.a + '"><p class="q">' + esc(l.ex.q) + '</p><div class="opts">' +
      l.ex.o.map(function (o, i) { return '<button class="opt" data-exopt="' + i + '"><span class="lt">' + ['أ', 'ب', 'ج'][i] + '</span><span>' + esc(o) + '</span></button>'; }).join('') +
      '</div></div>' : '';
    return topbar(sub.name + ' — ' + termName(f.term), back) +
      '<div class="hymn-head">' +
      '<div class="kicker"><span class="pill">درس ' + d(f.index + 1) + ' من ' + d(f.list.length) + '</span>' +
      (l.pg ? '<span class="pill ghost">صفحة ' + esc(l.pg) + '</span>' : '') + '</div>' +
      '<h1>' + esc(l.t) + '</h1>' +
      '<div class="meta">' + esc(sub.name) + ' · ' + esc(termName(f.term)) + '</div>' +
      '</div>' +
      '<div class="wrap" style="margin-top:14px">' + body + ex +
      '<div class="actions">' +
      '<button class="btn ' + (S.done[l.id] ? 'btn-done' : 'btn-primary') + '" data-finish="' + l.id + '">' +
      (S.done[l.id] ? IC.check + ' خلصت الدرس · +' + d(10) + ' نقطة' : 'خلصت الدرس · +' + d(10) + ' نقطة') + '</button>' +
      '</div></div>';
  }

  function screenHymns() {
    var lv = levelById(S.level);
    var list = hymnsFor(S.term);
    var done = list.filter(function (h) { return S.done[h.id]; }).length;
    var tabs = terms.map(function (t) {
      return '<button data-term="' + t.id + '" aria-pressed="' + (t.id === S.term) + '">' + esc(t.name) + '</button>';
    }).join('');
    var rows = list.map(function (h, i) {
      return '<button class="hymn card" data-nav="#/hymn/' + h.id + '" data-done="' + !!S.done[h.id] + '">' +
        '<span class="idx">' + d(i + 1) + '</span>' +
        '<span class="tx"><b>' + esc(h.name) + '</b><span>' + (h.dur && h.dur !== '—' ? esc(h.dur) + ' دقيقة <i class="dot"></i> ' : '') + 'عربي · معرّب · قبطي</span></span>' +
        '<span class="tick">' + IC.check + '</span></button>';
    }).join('');
    return topbar('الألحان — ' + lv.name, '#/level') +
      '<div class="wrap">' +
      '<div class="seg" role="group" aria-label="الترم">' + tabs + '</div>' +
      '<div class="card progline" style="margin-top:12px">' +
      '<span class="tx">' + d(done) + ' من ' + d(list.length) + ' خلصتهم</span>' +
      '<span class="bar"><i style="width:' + (list.length ? (done / list.length * 100) : 0) + '%"></i></span></div>' +
      (list.length ? '' : '<div class="card lesson-body empty"><p>الألحان — قيد الإعداد</p><span>ترانيم ' + esc(lv.name) + ' لسه بتتجمّع من الكتاب، ومش هتظهر غير لما تكون متقابلة صفحة بصفحة.</span></div>') +
      '<div class="hymns">' + rows + '</div>' +
      (list.length && !list.some(function (h) { return h.pg; }) ? '<p class="note" style="text-align:center;margin-top:16px">' + sampleBadge() + ' الترانيم دي للشكل بس — النصوص والأصوات الحقيقية هي اللي هتتحط مكانها.</p>' : '') +
      '</div>';
  }

  /* ---------------- hymn detail ---------------- */
  var view = { ar: true, tr: true, cop: true, fs: 1 };
  var FS = [17, 19, 22];
  var LABEL = { ar: 'عربي', tr: 'قبطي معرّب', cop: 'قبطي' };
  var SCRIPT = { ar: 'ar', tr: 'ar', cop: 'cop' };

  function screenHymn(id) {
    var h = hymnById(id); if (!h) return topbar('الترتيلة', '#/hymns') + '<div class="wrap"><p class="note">الترتيلة مش موجودة.</p></div>';
    var list = hymnsFor(h.term);
    var pos = 1; for (var i = 0; i < list.length; i++) if (list[i].id === h.id) pos = i + 1;
    var body = C.bodies[h.body] || C.bodies.A;
    var chips = ['ar', 'tr', 'cop'].map(function (k) {
      return '<button class="chip" data-chip="' + k + '" aria-pressed="' + view[k] + '"><span class="bx">' + IC.check + '</span>' + LABEL[k] + '</button>';
    }).join('');
    var panels = ['ar', 'tr', 'cop'].map(function (k) {
      var lines = (body[k] || []).map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('');
      return '<section class="panel" data-script="' + SCRIPT[k] + '" data-panel="' + k + '"' + (view[k] ? '' : ' hidden') + '>' +
        '<h4>' + LABEL[k] + '</h4>' + lines + '</section>';
    }).join('');
    return topbar('الترتيلة', '#/hymns') +
      '<div class="hymn-head">' +
      '<div class="kicker"><span class="pill">' + d(pos) + ' من ' + d(list.length) + '</span>' + (h.pg ? '<span class="pill ghost">صفحة ' + esc(h.pg) + '</span>' : sampleBadge()) + '</div>' +
      '<h1>' + esc(h.name) + '</h1>' +
      '<div class="meta">' + (h.dur && h.dur !== '—' ? esc(h.dur) + ' دقيقة · ' : '') + 'ثلاثة نصوص' + (h.audio ? ' · صوت تجريبي' : '') + '</div>' +
      '</div>' +
      '<div class="wrap">' +
      '<div class="chips">' + chips +
      '<span class="fs"><button data-fs="-1" aria-label="تصغير الخط">أ-</button><button data-fs="1" aria-label="تكبير الخط">أ+</button></span>' +
      '</div>' +
      '<div class="panels' + (view.ar && view.tr && view.cop ? ' three' : '') + '" id="panels" style="--fs:' + FS[view.fs] + 'px">' + panels + '</div>' +
      (h.audio ? '<div class="card player">' +
      '<button class="pbtn" data-play aria-label="تشغيل">' + IC.play + '</button>' +
      '<div class="pbody">' +
      '<input class="seek" type="range" min="0" max="100" value="0" step="0.5" aria-label="موضع التشغيل">' +
      '<div class="ptime"><span data-cur>٠:٠٠</span><span data-dur>' + esc(h.dur) + '</span></div>' +
      '</div></div>' : '') +
      '<div class="actions">' +
      '<button class="btn ' + (S.done[h.id] ? 'btn-done' : 'btn-primary') + '" data-finish="' + h.id + '">' +
      (S.done[h.id] ? IC.check + ' خلصتها · +' + d(10) + ' نقطة' : 'خلصتها · +' + d(10) + ' نقطة') + '</button>' +
      '</div>' +
      (h.audio ? '<p class="note">الصوت اللي في النموذج صامت — مكان الصوت الحقيقي. جرّب تشغيله عشان تشوف المشغّل شغال.</p>' : '<p class="note">النص ده منقول من الكتاب. اللحن الصوتي لسه مش متسجل.</p>') +
      '</div>';
  }

  function setupAudio(h) {
    audio = new Audio(h.audio);
    audio.preload = 'metadata';
    var btn = app.querySelector('[data-play]');
    var seek = app.querySelector('.seek');
    var cur = app.querySelector('[data-cur]');
    var dur = app.querySelector('[data-dur]');
    function icon(playing) { if (btn) btn.innerHTML = playing ? IC.pause : IC.play; }
    audio.addEventListener('loadedmetadata', function () { if (dur && isFinite(audio.duration)) dur.textContent = clock(audio.duration); });
    audio.addEventListener('timeupdate', function () {
      var p = audio.duration ? (audio.currentTime / audio.duration * 100) : 0;
      if (seek) { seek.value = p; seek.style.setProperty('--p', p + '%'); }
      if (cur) cur.textContent = clock(audio.currentTime);
    });
    audio.addEventListener('play', function () { icon(true); });
    audio.addEventListener('pause', function () { icon(false); });
    audio.addEventListener('ended', function () { icon(false); if (seek) { seek.value = 0; seek.style.setProperty('--p', '0%'); } if (cur) cur.textContent = '٠:٠٠'; });
    if (seek) seek.addEventListener('input', function () {
      if (audio.duration) audio.currentTime = (seek.value / 100) * audio.duration;
      seek.style.setProperty('--p', seek.value + '%');
    });
    var pbtn = app.querySelector('[data-play]');
    if (pbtn) pbtn.addEventListener('click', function () {
      if (audio.paused) { audio.play().catch(function () { toast('الصوت التجريبي مش متاح'); }); } else audio.pause();
    });
  }
  function stopAudio() { if (audio) { try { audio.pause(); } catch (e) {} audio = null; } }

  /* ---------------- quiz ---------------- */
  var Q = null;
  function startQuiz() {
    Q = { i: 0, score: 0, left: C.quiz.seconds, total: C.quiz.seconds, locked: false, timer: null, startedAt: Date.now() };
    app.innerHTML = renderQuiz();
    Q.timer = setInterval(quizTick, 1000);
  }
  function renderQuiz() {
    var qs = C.quiz.questions, n = qs.length;
    var q = qs[Q.i];
    var opts = q.options.map(function (o, i) {
      return '<button class="opt" data-opt="' + i + '"><span class="lt">' + ['أ', 'ب', 'ج', 'د'][i] + '</span><span>' + esc(o) + '</span></button>';
    }).join('');
    var C2 = 2 * Math.PI * 23;
    return topbar('الاختبار', '#/level') +
      '<div class="wrap">' +
      '<div class="card quizbar">' +
      '<div class="ring" id="ring"><svg width="52" height="52" viewBox="0 0 52 52">' +
      '<circle class="bg" cx="26" cy="26" r="23"></circle>' +
      '<circle class="fg" cx="26" cy="26" r="23" stroke-dasharray="' + C2.toFixed(1) + '" stroke-dashoffset="0"></circle></svg>' +
      '<b data-left>' + d(Q.left) + '</b></div>' +
      '<div class="qcount"><b>سؤال ' + d(Q.i + 1) + ' من ' + d(n) + '</b><span>' + esc(C.quiz.title) + '</span></div>' +
      '<div class="score"><b data-score>' + d(Q.score) + '</b><span>نقطة</span></div>' +
      '</div>' +
      '<div class="card qcard"><h2>' + esc(q.q) + '</h2></div>' +
      '<div class="opts" id="opts">' + opts + '</div>' +
      '<div class="qbar"><i style="width:' + ((Q.i) / n * 100) + '%"></i></div>' +
      '<p class="note" style="text-align:center;margin-top:12px">أسئلة من دروس المستوى الأول.</p>' +
      '</div>';
  }
  function ringUpdate() {
    var C2 = 2 * Math.PI * 23;
    var fg = app.querySelector('.ring .fg'); var ring = app.querySelector('.ring');
    if (!fg) return;
    var frac = Math.max(0, Q.left / Q.total);
    fg.style.strokeDashoffset = (C2 * (1 - frac)).toFixed(1);
    if (ring) ring.classList.toggle('low', Q.left <= 8);
    var el = app.querySelector('[data-left]'); if (el) el.textContent = d(Q.left);
  }
  function quizTick() {
    Q.left--;
    ringUpdate();
    if (Q.left <= 0) { quizAnswer(-1); }
  }
  function quizAnswer(idx) {
    if (!Q || Q.locked) return;
    Q.locked = true;
    var q = C.quiz.questions[Q.i];
    var opts = app.querySelectorAll('[data-opt]');
    for (var i = 0; i < opts.length; i++) {
      opts[i].disabled = true;
      if (+opts[i].getAttribute('data-opt') === q.answer) opts[i].classList.add('correct');
      else if (+opts[i].getAttribute('data-opt') === idx) opts[i].classList.add('wrong');
    }
    if (idx === q.answer) { Q.score++; addSessionPoints('quiz', 2); var sc = app.querySelector('[data-score]'); if (sc) sc.textContent = d(Q.score); }
    setTimeout(function () {
      Q.i++;
      if (Q.i >= C.quiz.questions.length) return quizDone();
      Q.left = Q.total; Q.locked = false;
      app.innerHTML = renderQuiz();
      clearInterval(Q.timer); Q.timer = setInterval(quizTick, 1000);
    }, 1000);
  }
  function quizDone() {
    clearInterval(Q.timer);
    var n = C.quiz.questions.length, score = Q.score;
    var best = S.quizBest == null ? score : Math.max(S.quizBest, score);
    S.quizBest = best; save();
    var pct = Math.round(score / n * 100);
    var msg = pct >= 80 ? 'ممتاز — حفظك ثابت.' : pct >= 50 ? 'كويس، ناقص شوية مراجعة.' : 'محتاج ترجع للترانيم تاني.';
    app.innerHTML = topbar('نتيجة الاختبار', '#/level') +
      '<div class="wrap"><div class="card result">' +
      '<div class="big">' + d(score) + '<small>من أصل ' + d(n) + ' أسئلة</small></div>' +
      '<h2>' + msg + '</h2><p>وقتك في الاختبار ' + clock((Date.now() - Q.startedAt) / 1000) + '</p>' +
      '<div class="stats"><div class="stat"><b>' + d(pct) + '٪</b><span>النسبة</span></div>' +
      '<div class="stat"><b>' + d(best) + '</b><span>أفضل نتيجة</span></div>' +
      '<div class="stat"><b>+' + d(score * 2) + '</b><span>نقطة</span></div></div>' +
      '</div>' +
      '<div class="actions" style="margin-top:14px">' +
      '<button class="btn btn-primary" data-action="quiz-again">أعد الاختبار</button>' +
      '<button class="btn btn-ghost" data-nav="#/level">رجوع للمستوى</button></div></div>';
    Q = null;
  }

  /* ---------------- game ---------------- */
  var G = null;
  function startGame() { G = { i: 0, score: 0, locked: false }; app.innerHTML = renderGame(); }
  function renderGame() {
    var r = C.game.rounds[G.i], n = C.game.rounds.length;
    var opts = r.options.map(function (o, i) {
      return '<button class="opt" data-gopt="' + i + '"><span class="lt nm">' + ['أ', 'ب', 'ج', 'د'][i] + '</span><span>' + esc(o) + '</span></button>';
    }).join('');
    return topbar(C.game.title, '#/level') +
      '<div class="wrap">' +
      '<div class="gamehead"><span class="rnd">الجولة ' + d(G.i + 1) + ' من ' + d(n) + '</span>' +
      '<span class="pill">' + d(G.score) + ' صح</span></div>' +
      '<div class="qbar" style="margin:0 0 12px"><i style="width:' + (G.i / n * 100) + '%"></i></div>' +
      '<div class="excerpt"><p class="q">' + esc(r.excerpt) + '</p><p class="who">من أي ترتيلة السطر ده؟</p></div>' +
      '<div class="opts" id="gopts">' + opts + '</div>' +
      '<p class="note" style="text-align:center;margin-top:12px">' + sampleBadge() + ' اللعبة على الترانيم التجريبية لحد ما الترانيم الحقيقية تدخل.</p>' +
      '</div>';
  }
  function gameAnswer(idx) {
    if (!G || G.locked) return;
    G.locked = true;
    var r = C.game.rounds[G.i];
    var opts = app.querySelectorAll('[data-gopt]');
    for (var i = 0; i < opts.length; i++) {
      opts[i].disabled = true;
      if (+opts[i].getAttribute('data-gopt') === r.answer) opts[i].classList.add('correct');
      else if (+opts[i].getAttribute('data-gopt') === idx) opts[i].classList.add('wrong');
    }
    if (idx === r.answer) { G.score++; addSessionPoints('game', 4); }
    setTimeout(function () {
      G.i++; G.locked = false;
      if (G.i >= C.game.rounds.length) return gameDone();
      app.innerHTML = renderGame();
    }, 900);
  }
  function gameDone() {
    var n = C.game.rounds.length, score = G.score;
    var best = S.gameBest == null ? score : Math.max(S.gameBest, score);
    S.gameBest = best; save();
    app.innerHTML = topbar('نتيجة اللعبة', '#/level') +
      '<div class="wrap"><div class="card result">' +
      '<div class="big">' + d(score) + '<small>من أصل ' + d(n) + ' جولات</small></div>' +
      '<h2>' + (score === n ? 'كلهم صح — جامد!' : score >= 3 ? 'حلو أوي، كمّل.' : 'جرّب تاني بعد المراجعة.') + '</h2>' +
      '<p>' + C.game.title + '</p>' +
      '<div class="stats"><div class="stat"><b>' + d(score) + '</b><span>صح</span></div>' +
      '<div class="stat"><b>' + d(best) + '</b><span>أفضل نتيجة</span></div>' +
      '<div class="stat"><b>+' + d(score * 4) + '</b><span>نقطة</span></div></div>' +
      '</div><div class="actions" style="margin-top:14px">' +
      '<button class="btn btn-primary" data-action="game-again">العب تاني</button>' +
      '<button class="btn btn-ghost" data-nav="#/level">رجوع للمستوى</button></div></div>';
    G = null;
  }

  /* ---------------- login ---------------- */
  function screenLoading(msg) {
    return '<div class="hero">' + IC.logo +
      '<h1 class="brandname">' + esc((C.school && C.school.name) || SCHOOL_FALLBACK.name) + '</h1>' +
      '<p class="brandlatin">' + esc((C.school && C.school.latin) || SCHOOL_FALLBACK.latin) + '</p>' +
      '<p class="tagline">' + esc((C.school && C.school.tagline) || SCHOOL_FALLBACK.tagline) + '</p></div>' +
      '<div class="wrap"><div class="card lesson-body"><p>' + esc(msg || 'لحظة واحدة…') + '</p></div></div>';
  }
  function screenLogin() {
    var codeForm = '<label class="fld"><span>كود الطالب</span>' +
      '<input class="inp" id="f-code" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="NK-1234" dir="ltr" value="' + esc(loginCode) + '"></label>' +
      '<button class="btn btn-primary" data-login="code">تسجيل الدخول</button>' +
      '<button class="lnk" data-mode="staff">أنا خادم</button>';
    var staffForm = '<label class="fld"><span>البريد الإلكتروني</span>' +
      '<input class="inp" id="f-email" type="email" autocomplete="username" spellcheck="false" dir="ltr" value="' + esc(loginEmail) + '"></label>' +
      '<label class="fld"><span>كلمة السر</span>' +
      '<input class="inp" id="f-pass" type="password" autocomplete="current-password" dir="ltr"></label>' +
      '<button class="btn btn-primary" data-login="staff">تسجيل الدخول</button>' +
      '<button class="lnk" data-mode="code">رجوع لدخول الطالب</button>';
    return '<div class="hero login-hero">' + IC.logo +
      '<h1 class="brandname">' + esc((C.school && C.school.name) || SCHOOL_FALLBACK.name) + '</h1>' +
      '<p class="brandlatin">' + esc((C.school && C.school.latin) || SCHOOL_FALLBACK.latin) + '</p>' +
      '<p class="tagline">' + esc((C.school && C.school.tagline) || SCHOOL_FALLBACK.tagline) + '</p></div>' +
      '<div class="wrap"><div class="card login-card">' +
      '<h2 class="login-title">تسجيل الدخول</h2>' +
      (loginMode === 'code' ? codeForm : staffForm) +
      (loginErr ? '<p class="err" role="alert">' + esc(loginErr) + '</p>' : '') +
      '</div>' +
      '<p class="demo-note">الدروس والترانيم جوّه التطبيق نفسه — بيشتغل من غير نت بعد أول فتح.</p>' +
      '</div>';
  }
  /* ---------------- servant ---------------- */
  function screenServant() {
    var lv = levelById(AUTH && AUTH.level ? AUTH.level : S.level);
    var st = STAFF.students.map(function (s) {
      var pr = studentProgress(s.id);
      return { id: s.id, name: s.name, level: s.level, done: pr.done, total: levelTotals(s.level || lv.id), last: relDate(pr.last) };
    });
    var full = st.filter(function (s) { return s.done >= s.total; }).length;
    var avg = st.length ? Math.round(st.reduce(function (a, s) { return a + s.done / (s.total || 1); }, 0) / st.length * 100) : 0;
    var rows = st.map(function (s) {
      var pct = Math.round(s.done / (s.total || 1) * 100);
      return '<div class="card stu" data-full="' + (s.done >= s.total) + '">' +
        '<div class="top"><span class="av">' + esc(s.name.trim().charAt(0)) + '</span>' +
        '<span class="nm"><b>' + esc(s.name) + '</b><span>آخر نشاط: ' + esc(s.last) + '</span></span>' +
        '<span class="cnt">' + d(s.done) + ' من ' + d(s.total) + '</span></div>' +
        '<div class="bar"><i style="width:' + pct + '%"></i></div></div>';
    }).join('');
    var tabs = terms.map(function (t) {
      return '<button data-term="' + t.id + '" aria-pressed="' + (t.id === S.term) + '">' + esc(t.name) + '</button>';
    }).join('');
    var coverBlocks = subjects.filter(function (s) { return s.kind !== 'hymns'; }).map(function (sub) {
      var list = lessonsOf(sub.id, S.term);
      if (!list.length) return '';
      var cr = list.map(function (l) {
        var cv = STAFF.covered[l.id];
        return '<div class="card cov" data-covered="' + !!cv + '">' +
          '<span class="tx"><b>' + esc(l.t) + '</b><span>' + (cv ? 'اتغطّى · ' + esc(cv.by) + ' · ' + esc(cv.at) : 'لسه متغطّاش') + '</span></span>' +
          '<button class="chip" data-cover="' + l.id + '" aria-pressed="' + !!cv + '"><span class="bx">' + IC.check + '</span>' + (cv ? 'متغطّي' : 'علّمه') + '</button></div>';
      }).join('');
      return '<div class="sec-title"><h3>' + esc(sub.name) + '</h3><span>' + d(list.length) + ' دروس</span></div>' +
        '<div class="hymns">' + cr + '</div>';
    }).join('');
    return topbar('عرض الخادم', '', { hidePoints: true }) +
      '<div class="wrap">' +
      '<p class="note" style="margin:2px 0 12px">' + esc(lv.name) + ' — ' + esc(AUTH ? AUTH.name : '') + '</p>' +
      '<p class="note" style="margin:0 0 12px">التقدّم بيتسجّل على جهاز كل طالب، فاللي هنا هو اللي اتسجّل على الجهاز ده.</p>' +
      '<div class="summary">' +
      '<div class="stat"><b>' + d(st.length) + '</b><span>طالب</span></div>' +
      '<div class="stat"><b>' + d(full) + '</b><span>خلّصوا المنهج</span></div>' +
      '<div class="stat"><b>' + d(avg) + '٪</b><span>متوسط التقدّم</span></div></div>' +
      '<div class="hymns">' + rows + '</div>' +
      '<div class="sec-title"><h3>الدروس</h3><span>علّم اللي اتشرح</span></div>' +
      '<div class="seg" role="group" aria-label="الترم">' + tabs + '</div>' +
      coverBlocks +
      '</div>';
  }
  /* ---------------- manager ---------------- */
  function screenAdmin() {
    var sv = STAFF.servants, st = STAFF.adminStudents;
    var lvCards = levels.map(function (l, i) {
      var n = st.filter(function (s) { return s.level === l.id; }).length;
      return '<button class="lvl" data-nav="#/level" data-level="' + l.id + '"><span class="n">' + d(i) + '</span>' +
        '<span class="t">' + esc(l.name) + '</span><span class="s">' + d(n) + ' طالب</span></button>';
    }).join('');
    var lvOpts = levels.map(function (l) { return '<option value="' + l.id + '">' + esc(l.name) + '</option>'; }).join('');
    var svRows = sv.map(function (s) {
      return '<div class="card stu"><div class="top"><span class="av">' + esc((s.name || '?').trim().charAt(0)) + '</span>' +
        '<span class="nm"><b>' + esc(s.name) + '</b><span dir="ltr">' + esc(s.email) + '</span></span>' +
        '<button class="chip danger" data-rmsv="' + esc(s.id) + '">شيله</button></div>' +
        '<div class="row2"><span class="pill ghost">' + esc(levelById(s.level).name) + '</span></div></div>';
    }).join('');
    var stRows = st.map(function (s) {
      return '<div class="card stu"><div class="top"><span class="av">' + esc(s.name.trim().charAt(0)) + '</span>' +
        '<span class="nm"><b>' + esc(s.name) + '</b><span>' + esc(levelById(s.level).name) + '</span></span>' +
        '<span class="cnt code" dir="ltr">' + esc(s.code) + '</span></div>' +
        '<div class="row2"><button class="chip" data-reset="' + esc(s.id) + '">كود جديد</button></div></div>';
    }).join('');
    return topbar('الإدارة', '', { hidePoints: true }) +
      '<div class="wrap">' +
      '<div class="summary"><div class="stat"><b>' + d(levels.length) + '</b><span>مستوى</span></div>' +
      '<div class="stat"><b>' + d(sv.length) + '</b><span>خادم</span></div>' +
      '<div class="stat"><b>' + d(st.length) + '</b><span>طالب</span></div></div>' +
      '<div class="sec-title"><h3>المستويات</h3><span>افتح أي مستوى</span></div>' +
      '<div class="levels">' + lvCards + '</div>' +
      '<div class="sec-title"><h3>الخدام</h3><span>' + d(sv.length) + '</span></div>' +
      '<div class="hymns">' + svRows + '</div>' +
      '<div class="sec-title"><h3>إضافة خادم</h3><span>بريد وكلمة سر</span></div>' +
      '<div class="card form">' +
      '<label class="fld"><span>الاسم</span><input class="inp" id="f-svname" type="text"></label>' +
      '<label class="fld"><span>البريد الإلكتروني</span><input class="inp" id="f-svemail" type="email" dir="ltr" spellcheck="false"></label>' +
      '<label class="fld"><span>كلمة السر</span><input class="inp" id="f-svpass" type="text" dir="ltr" spellcheck="false"></label>' +
      '<label class="fld"><span>المستوى</span><select class="inp" id="f-svlevel">' + lvOpts + '</select></label>' +
      '<button class="btn btn-primary" data-addsv>إضافة</button></div>' +
      '<div class="sec-title"><h3>الطلبة وأكوادهم</h3><span>' + d(st.length) + '</span></div>' +
      '<div class="hymns">' + stRows + '</div>' +
      '<p class="note" style="text-align:center;margin-top:16px">التعديلات هنا بتتحفظ على الجهاز ده.</p>' +
      '</div>';
  }
  /* ---------------- router ---------------- */
  function paintWho() {
    var w = document.getElementById('who');
    if (!w) return;
    if (!AUTH) { w.hidden = true; w.innerHTML = ''; return; }
    var lv = AUTH.level ? levelById(AUTH.level) : null;
    w.hidden = false;
    w.innerHTML = '<span class="av sm">' + esc(AUTH.name.trim().charAt(0)) + '</span>' +
      '<span class="who-tx"><b>' + esc(AUTH.name) + '</b><span>' + esc(ROLE[AUTH.role] || '') + (lv ? ' · ' + esc(lv.name) : '') + '</span></span>' +
      '<button class="lnk who-out" data-logout>خروج</button>';
  }

  var ROLE_ROUTES = {
    student: ['level', 'lessons', 'lesson', 'hymns', 'hymn', 'quiz', 'game'],
    servant: ['level', 'lessons', 'lesson', 'hymns', 'hymn', 'quiz', 'game', 'servant']
  };

  function render() {
    stopAudio();
    if (Q) { clearInterval(Q.timer); Q = null; }
    paintWho();
    var h = (location.hash || '#/').replace(/^#\/?/, '');
    var p = h.split('/').filter(Boolean);
    var name = p[0] || '';
    var arg = p[1] || '';
    if (!AUTH) {
      if (name !== 'login') location.hash = '#/login';
      app.innerHTML = screenLogin();
      window.scrollTo(0, 0);
      return;
    }
    if (!READY) { app.innerHTML = screenLoading(); window.scrollTo(0, 0); return; }
    if (AUTH.role !== 'manager' && AUTH.level) S.level = AUTH.level;
    if (name === '' || name === 'login') {
      if (AUTH.role === 'student') app.innerHTML = screenLevel();
      else if (AUTH.role === 'servant') app.innerHTML = screenServant();
      else app.innerHTML = screenAdmin();
      window.scrollTo(0, 0);
      return;
    }
    if (AUTH.role !== 'manager' && ROLE_ROUTES[AUTH.role].indexOf(name) < 0) {
      toast('الصفحة دي مش متاحة لحسابك');
      app.innerHTML = AUTH.role === 'student' ? screenLevel() : screenServant();
      window.scrollTo(0, 0);
      return;
    }
    if (name === 'level') app.innerHTML = screenLevel();
    else if (name === 'lessons') app.innerHTML = screenLessons(arg);
    else if (name === 'lesson') app.innerHTML = screenLesson(arg);
    else if (name === 'hymns') app.innerHTML = screenHymns();
    else if (name === 'hymn') { app.innerHTML = screenHymn(arg); var hh = hymnById(arg); if (hh && hh.audio) setupAudio(hh); }
    else if (name === 'quiz') startQuiz();
    else if (name === 'game') startGame();
    else if (name === 'servant') app.innerHTML = screenServant();
    else if (name === 'admin') app.innerHTML = screenAdmin();
    else if (name === 'levels') app.innerHTML = screenHome();
    else app.innerHTML = AUTH.role === 'student' ? screenLevel() : AUTH.role === 'servant' ? screenServant() : screenAdmin();
    window.scrollTo(0, 0);
  }

  function refreshPoints() {
    var b = app.querySelector('.pts b');
    if (b) b.textContent = d(S.points);
  }

  document.addEventListener('click', async function (e) {
    var el = e.target.closest('[data-nav],[data-term],[data-chip],[data-fs],[data-finish],[data-action],[data-exopt],[data-opt],[data-gopt]');
    if (!el) return;

    if (el.hasAttribute('data-nav')) {
      var to = el.getAttribute('data-nav');
      if (el.hasAttribute('data-level')) S.level = el.getAttribute('data-level');
      save();
      if (location.hash === to) render(); else location.hash = to;
      return;
    }
    if (el.hasAttribute('data-term')) { S.term = el.getAttribute('data-term'); save(); render(); return; }

    if (el.hasAttribute('data-chip')) {
      var k = el.getAttribute('data-chip');
      view[k] = !view[k];
      el.setAttribute('aria-pressed', String(view[k]));
      var panel = app.querySelector('[data-panel="' + k + '"]');
      if (panel) panel.hidden = !view[k];
      var panels = app.querySelector('#panels');
      if (panels) panels.classList.toggle('three', view.ar && view.tr && view.cop);
      return;
    }
    if (el.hasAttribute('data-fs')) {
      view.fs = Math.max(0, Math.min(FS.length - 1, view.fs + (+el.getAttribute('data-fs'))));
      var pn = app.querySelector('#panels');
      if (pn) pn.style.setProperty('--fs', FS[view.fs] + 'px');
      return;
    }
    if (el.hasAttribute('data-finish')) {
      var id = el.getAttribute('data-finish');
      if (!S.done[id]) {
        var kind = (hymnById(id) ? 'hymn' : 'lesson');
        var okd = await markDone(kind, id, 10);
        if (!okd) { toast('مش قادر يسجّل — جرّب تاني'); return; }
        el.className = 'btn btn-done';
        el.innerHTML = IC.check + ' خلصت · +' + d(10) + ' نقطة';
        refreshPoints();
        toast('+' + d(10) + ' نقطة — سجّلناها');
      } else { toast('ده متسجّل خلاص'); }
      return;
    }
    if (el.hasAttribute('data-exopt')) {
      var box = el.closest('[data-ex]');
      if (!box || box.getAttribute('data-answered')) return;
      box.setAttribute('data-answered', '1');
      var opts = box.querySelectorAll('[data-exopt]');
      var pick = +el.getAttribute('data-exopt');
      var ans = +box.getAttribute('data-ex');
      for (var i = 0; i < opts.length; i++) {
        opts[i].disabled = true;
        if (+opts[i].getAttribute('data-exopt') === ans) opts[i].classList.add('correct');
        else if (+opts[i].getAttribute('data-exopt') === pick) opts[i].classList.add('wrong');
      }
      if (pick === ans) { addSessionPoints('lesson', 5); refreshPoints(); toast('إجابة صح · +' + d(5) + ' نقطة'); }
      return;
    }
    if (el.hasAttribute('data-opt')) { quizAnswer(+el.getAttribute('data-opt')); return; }
    if (el.hasAttribute('data-gopt')) { gameAnswer(+el.getAttribute('data-gopt')); return; }
    if (el.hasAttribute('data-action')) {
      var a = el.getAttribute('data-action');
      if (a === 'quiz-again') startQuiz();
      if (a === 'game-again') startGame();
      return;
    }
  });

  /* ---------------- auth + admin actions (محلي) ---------------- */
  function allStaff() {
    var ov = adminOverrides();
    var base = DATA.staff.filter(function (s) { return (ov.removed || []).indexOf(s.id) < 0; });
    return base.concat(ov.servants || []);
  }
  function findStudent(code) {
    var ov = adminOverrides();
    var n = normCode(code);
    for (var i = 0; i < DATA.students.length; i++) {
      var c = (ov.codes || {})[DATA.students[i].id] || DATA.students[i].code;
      if (normCode(c) === n) return DATA.students[i];
    }
    return null;
  }
  async function sha256Hex(str) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  async function checkStaff(email, pass) {
    var e = String(email || '').trim().toLowerCase();
    var list = allStaff();
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].email || '').toLowerCase() !== e) continue;
      if (!list[i].salt || !list[i].hash) return null;
      var h = await sha256Hex(list[i].salt + ':' + pass);
      return h === list[i].hash ? list[i] : null;
    }
    return null;
  }
  function sessionRecord(sess) {
    if (!sess || !sess.role || !sess.id) return null;
    if (sess.role === 'student') {
      for (var i = 0; i < DATA.students.length; i++) {
        if (DATA.students[i].id === sess.id) return { role: 'student', id: DATA.students[i].id, name: DATA.students[i].name, level: DATA.students[i].level };
      }
      return null;
    }
    var stf = allStaff();
    for (var j = 0; j < stf.length; j++) {
      if (stf[j].id === sess.id) return { role: stf[j].role, id: stf[j].id, name: stf[j].name, level: stf[j].level };
    }
    return null;
  }
  function afterSignIn(rec) {
    AUTH = { role: rec.role, id: rec.id, name: rec.name, level: rec.level || null };
    loginErr = ''; loginCode = ''; loginEmail = '';
    app.innerHTML = screenLoading('بنجهّز محتوى ' + AUTH.name + '…');
    try {
      buildContent();
      if (AUTH.role === 'student') loadProgress();
      else if (AUTH.role === 'servant') loadServantData();
      else loadAdminData();
    } catch (e) {
      loginErr = 'في مشكلة في تحميل المحتوى — جرّب تاني.';
      AUTH = null; READY = false; render(); return;
    }
    writeJSON(SESSION_KEY, { role: AUTH.role, id: AUTH.id });
    loadState();
    if (AUTH.level) S.level = AUTH.level;
    READY = true;
    if (location.hash === '#/login' || !location.hash) location.hash = homeFor();
    render();
  }

  function setBusy(on) {
    var b = app.querySelector('[data-login]');
    if (b) { b.disabled = !!on; if (on) b.textContent = 'لحظة…'; }
  }

  async function doLogin(mode) {
    setBusy(true);
    loginErr = '';
    if (mode === 'code') {
      var cv = (document.getElementById('f-code') || {}).value || '';
      loginCode = cv;
      var n = normCode(cv);
      if (!/^NK\d{4}$/.test(n)) {
        loginErr = cv.trim() ? 'الكود ده مش مظبوط. راجع الكود مع الخادم.' : 'اكتب كود الطالب الأول.';
        setBusy(false); render(); return;
      }
      var stu = findStudent(cv);
      if (!stu) { loginErr = 'الكود ده مش معروف. راجع الكود مع الخادم.'; setBusy(false); render(); return; }
      afterSignIn({ role: 'student', id: stu.id, name: stu.name, level: stu.level });
      return;
    }
    var ev = (document.getElementById('f-email') || {}).value || '';
    var pv = (document.getElementById('f-pass') || {}).value || '';
    loginEmail = ev;
    if (!ev.trim() || !pv) { loginErr = 'اكتب البريد وكلمة السر.'; setBusy(false); render(); return; }
    var who = await checkStaff(ev, pv);
    if (!who) { loginErr = 'البريد أو كلمة السر مش مظبوطين.'; setBusy(false); render(); return; }
    afterSignIn({ role: who.role, id: who.id, name: who.name, level: who.level });
  }

  function signOut() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    AUTH = null; READY = false; S.done = {}; S.points = 0;
    STAFF = { students: [], progress: [], covered: {}, servants: [], adminStudents: [] };
    loginErr = ''; loginCode = ''; loginEmail = '';
    location.hash = '#/login'; render();
  }

  async function addServant() {
    var n = (document.getElementById('f-svname') || {}).value || '';
    var em = (document.getElementById('f-svemail') || {}).value || '';
    var pw = (document.getElementById('f-svpass') || {}).value || '';
    var lv = (document.getElementById('f-svlevel') || {}).value || 'l1';
    if (!n.trim() || !em.trim() || !pw.trim()) { toast('اكمل الاسم والبريد وكلمة السر'); return; }
    if (pw.length < 6) { toast('كلمة السر ٦ حروف على الأقل'); return; }
    var email = em.trim().toLowerCase();
    if (allStaff().some(function (s) { return String(s.email || '').toLowerCase() === email; })) { toast('البريد ده مستخدم بالفعل'); return; }
    var salt = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(8)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    var hash = await sha256Hex(salt + ':' + pw);
    var ov = adminOverrides();
    ov.servants = ov.servants || [];
    ov.servants.push({ id: 'local-' + Date.now().toString(36), role: 'servant', name: n.trim(), email: email, level: lv, salt: salt, hash: hash });
    adminSave(ov);
    loadAdminData(); render(); toast('اتضاف خادم على ' + levelById(lv).name);
  }
  function removeServant(id) {
    var ov = adminOverrides();
    ov.removed = ov.removed || [];
    if (id.indexOf('local-') === 0) ov.servants = (ov.servants || []).filter(function (s) { return s.id !== id; });
    else if (ov.removed.indexOf(id) < 0) ov.removed.push(id);
    adminSave(ov);
    loadAdminData(); render(); toast('اتشال من الخدام');
  }
  function resetCode(id) {
    var ov = adminOverrides();
    ov.codes = ov.codes || {};
    var code = 'NK-' + String(Math.floor(1000 + Math.random() * 9000));
    ov.codes[id] = code;
    adminSave(ov);
    loadAdminData(); render(); toast('الكود الجديد: ' + code);
  }

  document.addEventListener('click', async function (e) {
    var el = e.target.closest('[data-mode],[data-login],[data-logout],[data-cover],[data-addsv],[data-rmsv],[data-reset]');
    if (!el) return;
    if (el.hasAttribute('data-mode')) { loginMode = el.getAttribute('data-mode'); loginErr = ''; render(); return; }
    if (el.hasAttribute('data-login')) { await doLogin(el.getAttribute('data-login')); return; }
    if (el.hasAttribute('data-logout')) { await signOut(); return; }
    if (el.hasAttribute('data-cover')) {
      var cid = el.getAttribute('data-cover');
      var cov = readJSON(COVER_KEY, {});
      if (cov[cid]) delete cov[cid];
      else cov[cid] = { by: AUTH.name, at: new Date().toISOString().slice(0, 10) };
      writeJSON(COVER_KEY, cov);
      STAFF.covered = cov;
      render(); return;
    }
    if (el.hasAttribute('data-rmsv')) { await removeServant(el.getAttribute('data-rmsv')); return; }
    if (el.hasAttribute('data-addsv')) { await addServant(); return; }
    if (el.hasAttribute('data-reset')) { await resetCode(el.getAttribute('data-reset')); return; }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var id = e.target && e.target.id;
    if (id !== 'f-code' && id !== 'f-email' && id !== 'f-pass') return;
    var b = app.querySelector('[data-login]');
    if (b) { e.preventDefault(); b.click(); }
  });

  window.addEventListener('hashchange', render);
  (async function boot() {
    loadState();
    READY = false;
    render();
    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    /* الجلسة محفوظة على الجهاز — الدخول بيفضل مفتوح لحد ما يخرج. */
    var rec = sessionRecord(readJSON(SESSION_KEY, null));
    if (rec) afterSignIn(rec);
  })();
  window.NK = { go: function (h) { location.hash = h; }, state: S, view: view, render: render, startQuiz: startQuiz, startGame: startGame, auth: function () { return AUTH; } };
})();
