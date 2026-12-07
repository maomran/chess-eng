import { UNITS, LESSONS, SCENARIOS } from './lessons.js';
import { buildSystemPrompt, tutorTurn, friendlyError } from './tutor.js';

// ---------- Storage ----------
const STORE_KEY = 'masri-v1';
const defaults = {
  progress: {},          // lessonId -> { done: bool, best: 0..100 }
  srs: {},               // wordKey -> { box: 1..5, due: timestamp }
  xp: 0,
  streak: { count: 0, last: null },
  settings: { apiKey: '', level: 'beginner', showScript: true, rate: 0.85 },
};
let state = load();

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    return { ...defaults, ...s, settings: { ...defaults.settings, ...(s?.settings || {}) } };
  } catch {
    return structuredClone(defaults);
  }
}
function save() {
  localStorage.setItem(STORE_KEY, JSON.stringify(state));
  renderStats();
}

function today() { return new Date().toISOString().slice(0, 10); }
function addXp(n) {
  state.xp += n;
  const t = today();
  if (state.streak.last !== t) {
    const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    state.streak.count = state.streak.last === y ? state.streak.count + 1 : 1;
    state.streak.last = t;
  }
  save();
}

// ---------- Helpers ----------
const $view = document.getElementById('view');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const lessonById = (id) => LESSONS.find((l) => l.id === id);
const wordKey = (lessonId, i) => `${lessonId}:${i}`;
const ARABIC_RE = /[؀-ۿ]/;

function toast(msg, ms = 2600) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), ms);
}

function renderStats() {
  document.getElementById('streak').textContent = `🔥 ${state.streak.count}`;
  document.getElementById('xp').textContent = `⭐ ${state.xp}`;
}

// ---------- Speech ----------
let arabicVoice = null;
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  arabicVoice = voices.find((v) => /^ar[-_]EG/i.test(v.lang))
    || voices.find((v) => /^ar/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}
let warnedVoice = false;
function speak(text) {
  if (!('speechSynthesis' in window)) { toast('Speech is not supported in this browser.'); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = arabicVoice?.lang || 'ar-EG';
  if (arabicVoice) u.voice = arabicVoice;
  u.rate = state.settings.rate;
  if (!arabicVoice && !warnedVoice) {
    warnedVoice = true;
    toast('No Arabic voice found on this device; add one in your system language settings for audio.', 4500);
  }
  speechSynthesis.speak(u);
}
// Arabic-script words usually come out of TTS better than the slash-variants.
const speakable = (ar) => ar.replace(/…/g, '').replace(/[؟?]/g, '؟');

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-say]');
  if (b) { e.preventDefault(); speak(b.dataset.say); }
});

// ---------- Router ----------
const routes = [
  [/^#?\/?$/, renderHome],
  [/^#\/lesson\/([\w-]+)$/, (m) => renderLesson(m[1])],
  [/^#\/quiz\/([\w-]+)$/, (m) => renderQuiz(m[1])],
  [/^#\/review$/, renderReview],
  [/^#\/tutor(?:\/([\w-]+)(?:\/([\w-]+))?)?$/, (m) => renderTutor(m[1], m[2])],
  [/^#\/settings$/, renderSettings],
];

function route() {
  if (abortCtl) { abortCtl.abort(); abortCtl = null; }
  const hash = location.hash || '#/';
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (m) { fn(m); break; }
  }
  const tab = hash.startsWith('#/review') ? 'review' : hash.startsWith('#/tutor') ? 'tutor' : hash.startsWith('#/settings') ? 'settings' : 'learn';
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
  window.scrollTo(0, 0);
  $view.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);

// ---------- Home ----------
function renderHome() {
  const done = LESSONS.filter((l) => state.progress[l.id]?.done).length;
  const pct = Math.round((done / LESSONS.length) * 100);
  const next = LESSONS.find((l) => !state.progress[l.id]?.done);
  const due = dueCards().length;

  let html = `
    <section class="hero">
      <div>
        <h1>Ahlan! <span class="ar-inline">أهلاً</span></h1>
        <p>Learn the Arabic of Cairo, step by step — then practise speaking with your AI tutor.</p>
      </div>
      <div class="ring" style="--p:${pct}"><span>${done}/${LESSONS.length}</span><small>lessons</small></div>
    </section>
    <div class="quick">
      ${next ? `<a class="card quick-card" href="#/lesson/${next.id}"><span class="qi">${next.icon}</span><div><small>${done ? 'Continue' : 'Start here'}</small><b>${esc(next.title)}</b></div></a>` : `<div class="card quick-card"><span class="qi">🏆</span><div><small>All lessons done!</small><b>Mabrook! مبروك</b></div></div>`}
      <a class="card quick-card" href="#/review"><span class="qi">🃏</span><div><small>Flashcards</small><b>${due ? `${due} due` : 'Review'}</b></div></a>
      <a class="card quick-card" href="#/tutor"><span class="qi">💬</span><div><small>Conversation</small><b>Talk to Ustaz Karim</b></div></a>
    </div>`;

  for (const unit of UNITS) {
    const lessons = LESSONS.filter((l) => l.unit === unit.id);
    html += `<h2 class="unit-title">${unit.icon} ${esc(unit.title)}</h2><div class="grid">`;
    for (const l of lessons) {
      const p = state.progress[l.id];
      html += `<a class="card lesson-card ${p?.done ? 'done' : ''}" href="#/lesson/${l.id}">
        <span class="li">${l.icon}</span>
        <b>${esc(l.title)}</b>
        <small>${l.words.length} words${p?.best != null ? ` · best ${p.best}%` : ''}</small>
        ${p?.done ? '<span class="check">✓</span>' : ''}
      </a>`;
    }
    html += '</div>';
  }
  $view.innerHTML = html;
}

// ---------- Lesson ----------
function renderLesson(id) {
  const l = lessonById(id);
  if (!l) { location.hash = '#/'; return; }
  const showAr = state.settings.showScript;
  const idx = LESSONS.indexOf(l);
  const nextL = LESSONS[idx + 1];

  $view.innerHTML = `
    <a class="back" href="#/">← All lessons</a>
    <header class="lesson-head">
      <span class="big-icon">${l.icon}</span>
      <div><small>${esc(UNITS.find((u) => u.id === l.unit).title)}</small><h1>${esc(l.title)}</h1></div>
    </header>
    <p class="intro">${l.intro}</p>
    ${l.notes?.length ? `<div class="notes">${l.notes.map(([t, b]) => `<details class="card note" open><summary>${esc(t)}</summary><p>${b}</p></details>`).join('')}</div>` : ''}

    <div class="section-head">
      <h2>Vocabulary</h2>
      <label class="switch"><input type="checkbox" id="scriptToggle" ${showAr ? 'checked' : ''}> Arabic script</label>
    </div>
    <ul class="words ${showAr ? '' : 'hide-ar'}">
      ${l.words.map((w) => `
        <li class="card word">
          <button class="say" data-say="${esc(speakable(w[0]))}" aria-label="Listen">🔊</button>
          <div class="w-main">
            <span class="ar" dir="rtl" lang="ar">${esc(w[0])}</span>
            <span class="tr">${esc(w[1])}</span>
          </div>
          <span class="en">${esc(w[2])}</span>
        </li>`).join('')}
    </ul>

    ${l.dialogue ? `
      <h2>Dialogue</h2>
      <div class="dialogue ${showAr ? '' : 'hide-ar'}">
        ${l.dialogue.map(([who, ar, tr, en]) => `
          <div class="line ${who === 'A' ? 'a' : 'b'}">
            <span class="who">${who}</span>
            <div class="bubble">
              <span class="ar" dir="rtl" lang="ar">${esc(ar)}</span>
              <span class="tr">${esc(tr)}</span>
              <span class="en">${esc(en)}</span>
            </div>
            <button class="say" data-say="${esc(ar)}" aria-label="Listen">🔊</button>
          </div>`).join('')}
        <button class="btn ghost" id="playAll">▶ Play whole dialogue</button>
      </div>` : ''}

    <div class="actions">
      <a class="btn primary" href="#/quiz/${l.id}">📝 Take the quiz</a>
      <a class="btn" href="#/tutor/lesson/${l.id}">💬 Practise with AI tutor</a>
      ${nextL ? `<a class="btn ghost" href="#/lesson/${nextL.id}">Next: ${esc(nextL.title)} →</a>` : ''}
    </div>`;

  document.getElementById('scriptToggle').addEventListener('change', (e) => {
    state.settings.showScript = e.target.checked;
    save();
    document.querySelectorAll('.words, .dialogue').forEach((el) => el.classList.toggle('hide-ar', !e.target.checked));
  });
  document.getElementById('playAll')?.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    for (const [, ar] of l.dialogue) {
      const u = new SpeechSynthesisUtterance(ar);
      u.lang = arabicVoice?.lang || 'ar-EG';
      if (arabicVoice) u.voice = arabicVoice;
      u.rate = state.settings.rate;
      speechSynthesis.speak(u);
    }
  });
}

// ---------- Quiz ----------
function buildQuestions(l) {
  const n = Math.min(10, l.words.length);
  const picks = shuffle(l.words.map((w, i) => i)).slice(0, n);
  const canListen = 'speechSynthesis' in window;
  return picks.map((i, k) => {
    const w = l.words[i];
    const others = shuffle(l.words.map((_, j) => j).filter((j) => j !== i && l.words[j][2] !== w[2])).slice(0, 3);
    const options = shuffle([i, ...others]);
    let type = ['toEn', 'toMasri', 'listen'][k % 3];
    if (l.noReverseQuiz && type === 'toMasri') type = 'toEn';
    if (type === 'listen' && !canListen) type = 'toEn';
    return { i, type, options };
  });
}

function renderQuiz(id) {
  const l = lessonById(id);
  if (!l) { location.hash = '#/'; return; }
  const qs = buildQuestions(l);
  let at = 0;
  let correct = 0;
  const missed = [];

  const show = () => {
    if (at >= qs.length) return finish();
    const q = qs[at];
    const w = l.words[q.i];
    let prompt;
    if (q.type === 'toEn') {
      prompt = `<p class="q-label">What does this mean?</p>
        <div class="q-word"><span class="ar" dir="rtl" lang="ar">${esc(w[0])}</span><span class="tr">${esc(w[1])}</span>
        <button class="say big" data-say="${esc(speakable(w[0]))}">🔊</button></div>`;
    } else if (q.type === 'toMasri') {
      prompt = `<p class="q-label">How do you say this in Masri?</p><div class="q-word"><span class="en big">${esc(w[2])}</span></div>`;
    } else {
      prompt = `<p class="q-label">Listen and choose the meaning</p>
        <div class="q-word"><button class="say huge" data-say="${esc(speakable(w[0]))}">🔊</button><small>Tap to listen again</small></div>`;
    }
    const opts = q.options.map((j) => {
      const o = l.words[j];
      const label = q.type === 'toMasri'
        ? `<span class="tr">${esc(o[1])}</span>${state.settings.showScript ? `<span class="ar small" dir="rtl" lang="ar">${esc(o[0])}</span>` : ''}`
        : `<span>${esc(o[2])}</span>`;
      return `<button class="opt" data-j="${j}">${label}</button>`;
    }).join('');

    $view.innerHTML = `
      <a class="back" href="#/lesson/${l.id}">← ${esc(l.title)}</a>
      <div class="progress"><div style="width:${(at / qs.length) * 100}%"></div></div>
      <div class="card quiz">${prompt}<div class="opts">${opts}</div><div id="feedback"></div></div>`;
    if (q.type === 'listen') setTimeout(() => speak(speakable(w[0])), 250);

    $view.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
      const j = Number(b.dataset.j);
      const ok = j === q.i;
      $view.querySelectorAll('.opt').forEach((x) => {
        x.disabled = true;
        if (Number(x.dataset.j) === q.i) x.classList.add('right');
      });
      if (!ok) { b.classList.add('wrong'); missed.push(q.i); } else correct++;
      if (q.type !== 'listen') speak(speakable(w[0]));
      document.getElementById('feedback').innerHTML = `
        <p class="fb ${ok ? 'ok' : 'no'}">${ok ? ['Shaater! شاطر 👏', 'Tamaam! تمام ✨', 'Momtaaz! ممتاز 🎉'][Math.floor(Math.random() * 3)] : `Not quite — <b>${esc(w[1])}</b> = ${esc(w[2])}`}</p>
        <button class="btn primary" id="nextQ">${at + 1 < qs.length ? 'Next →' : 'See results'}</button>`;
      document.getElementById('nextQ').addEventListener('click', () => { at++; show(); });
      document.getElementById('nextQ').focus();
    }));
  };

  const finish = () => {
    const pct = Math.round((correct / qs.length) * 100);
    const prev = state.progress[l.id] || {};
    const passed = pct >= 70;
    state.progress[l.id] = { done: prev.done || passed, best: Math.max(prev.best || 0, pct) };
    // Add the lesson's words to flashcards; missed ones are due now.
    l.words.forEach((_, i) => {
      const k = wordKey(l.id, i);
      if (!state.srs[k]) state.srs[k] = { box: 1, due: Date.now() + 864e5 };
      if (missed.includes(i)) state.srs[k] = { box: 1, due: Date.now() };
    });
    addXp(correct * 10 + (passed ? 20 : 0));
    const idx = LESSONS.indexOf(l);
    const nextL = LESSONS[idx + 1];
    $view.innerHTML = `
      <div class="card result">
        <div class="ring big" style="--p:${pct}"><span>${pct}%</span></div>
        <h1>${passed ? 'Mabrook! مبروك 🎉' : 'Kammel! Keep going 💪'}</h1>
        <p>You got ${correct} of ${qs.length} right${passed ? ' — lesson complete.' : '. Score 70% or more to complete the lesson.'}</p>
        ${missed.length ? `<h3>Words to review</h3><ul class="missed">${[...new Set(missed)].map((i) => `<li><button class="say" data-say="${esc(speakable(l.words[i][0]))}">🔊</button><b>${esc(l.words[i][1])}</b> — ${esc(l.words[i][2])}</li>`).join('')}</ul>` : ''}
        <div class="actions">
          <a class="btn" href="#/quiz/${l.id}" id="retry">↻ Try again</a>
          ${nextL ? `<a class="btn primary" href="#/lesson/${nextL.id}">Next lesson →</a>` : ''}
          <a class="btn ghost" href="#/tutor/lesson/${l.id}">💬 Practise with AI tutor</a>
        </div>
      </div>`;
    document.getElementById('retry').addEventListener('click', (e) => { e.preventDefault(); renderQuiz(l.id); });
  };

  show();
}

// ---------- Review (flashcards, Leitner boxes) ----------
const BOX_DAYS = [0, 1, 3, 7, 16, 35];
function dueCards() {
  const now = Date.now();
  return Object.entries(state.srs).filter(([, c]) => c.due <= now).map(([k]) => k);
}
function wordFromKey(k) {
  const [lid, i] = k.split(':');
  const l = lessonById(lid);
  return l ? { l, w: l.words[Number(i)] } : null;
}

function renderReview() {
  let queue = shuffle(dueCards().filter(wordFromKey));
  const total = Object.keys(state.srs).length;

  if (!total) {
    $view.innerHTML = `<div class="card empty"><span class="big-icon">🃏</span><h1>Flashcards</h1>
      <p>Finish a lesson quiz and its words will appear here for spaced review.</p>
      <a class="btn primary" href="#/">Go to lessons</a></div>`;
    return;
  }
  if (!queue.length) {
    $view.innerHTML = `<div class="card empty"><span class="big-icon">✅</span><h1>All caught up!</h1>
      <p>You have ${total} words in your deck. Nothing is due right now — come back tomorrow.</p>
      <button class="btn" id="cram">Review all ${total} anyway</button></div>`;
    document.getElementById('cram').addEventListener('click', () => { queue = shuffle(Object.keys(state.srs).filter(wordFromKey)); show(); });
    return;
  }

  let reviewed = 0;
  const show = () => {
    if (!queue.length) {
      addXp(reviewed * 2);
      $view.innerHTML = `<div class="card empty"><span class="big-icon">🎉</span><h1>Khalaas! خلاص</h1><p>You reviewed ${reviewed} cards.</p><a class="btn primary" href="#/">Back to lessons</a></div>`;
      return;
    }
    const k = queue[0];
    const { l, w } = wordFromKey(k);
    const front = Math.random() < 0.5 ? 'en' : 'masri';
    $view.innerHTML = `
      <div class="section-head"><h1>Review</h1><small>${queue.length} left · ${esc(l.title)}</small></div>
      <div class="flash" id="flash" tabindex="0" role="button" aria-label="Flip card">
        <div class="face front">${front === 'en'
          ? `<span class="en big">${esc(w[2])}</span><small>Say it in Masri, then tap to check</small>`
          : `<span class="ar" dir="rtl" lang="ar">${esc(w[0])}</span><span class="tr">${esc(w[1])}</span><small>What does it mean? Tap to check</small>`}</div>
        <div class="face rear">
          <span class="ar" dir="rtl" lang="ar">${esc(w[0])}</span><span class="tr">${esc(w[1])}</span><span class="en">${esc(w[2])}</span>
          <button class="say" data-say="${esc(speakable(w[0]))}">🔊</button>
        </div>
      </div>
      <div class="grade hidden" id="grade">
        <button class="btn again" data-g="0">Again</button>
        <button class="btn good" data-g="1">Good</button>
        <button class="btn easy" data-g="2">Easy</button>
      </div>`;
    const flash = document.getElementById('flash');
    const flip = () => {
      if (flash.classList.contains('flipped')) return;
      flash.classList.add('flipped');
      document.getElementById('grade').classList.remove('hidden');
      speak(speakable(w[0]));
    };
    flash.addEventListener('click', (e) => { if (!e.target.closest('.say')) flip(); });
    flash.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
    document.querySelectorAll('#grade button').forEach((b) => b.addEventListener('click', () => {
      const g = Number(b.dataset.g);
      const c = state.srs[k];
      c.box = g === 0 ? 1 : Math.min(5, c.box + g);
      c.due = Date.now() + BOX_DAYS[g === 0 ? 0 : c.box] * 864e5;
      queue.shift();
      if (g === 0) queue.push(k);
      reviewed++;
      save();
      show();
    }));
  };
  show();
}

// ---------- AI Tutor ----------
let chat = null;       // { mode, scenarioId, lessonId, history: [], view: [] }
let abortCtl = null;

function renderAI(text) {
  // Escapes the reply, then lays out Arabic-script lines right-to-left.
  const lines = text.split('\n');
  let out = '';
  for (let raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    let h = esc(line)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, '$1<i>$2</i>')
      .replace(/(^|\s)_(.+?)_(?=\s|$)/g, '$1<i>$2</i>');
    let cls = 'p';
    if (/^[-•]\s/.test(line)) { h = h.replace(/^[-•]\s/, ''); cls = 'li'; }
    if (/^✏️/.test(line)) cls += ' fix';
    else if (/^💡/.test(line)) cls += ' tip';
    const arCount = (line.match(/[؀-ۿ]/g) || []).length;
    const latin = (line.match(/[A-Za-z]/g) || []).length;
    if (/fix|tip/.test(cls)) out += `<div class="${cls}" dir="auto">${h}</div>`;
    else if (arCount > latin) out +=`<div class="ar-line" dir="rtl" lang="ar">${h}</div>`;
    else if (/^\(.*\)$/.test(line)) out += `<div class="en-line">${h}</div>`;
    else out += `<div class="${cls}">${h}</div>`;
  }
  return out;
}

function arabicOf(text) {
  return text.split('\n').filter((l) => {
    const ar = (l.match(/[؀-ۿ]/g) || []).length;
    return ar && ar >= (l.match(/[A-Za-z]/g) || []).length;
  }).join('. ');
}

function renderTutor(mode, arg) {
  const key = state.settings.apiKey;
  if (mode === 'lesson' && arg) startChat('lesson', { lessonId: arg });
  else if (mode === 'roleplay' && arg) startChat('roleplay', { scenarioId: arg });
  else if (mode === 'free' || mode === 'grammar') startChat(mode, {});
  else if (mode && !chat) location.hash = '#/tutor';

  if (!key) {
    $view.innerHTML = `
      <div class="card setup">
        <span class="big-icon">🧑‍🏫</span>
        <h1>Meet Ustaz Karim</h1>
        <p>Your AI tutor chats with you in Egyptian Arabic, corrects your mistakes kindly, role-plays real situations, and answers grammar questions. It is powered by Claude.</p>
        <ol>
          <li>Create a free account at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a> and add some credit.</li>
          <li>Create an API key (it starts with <code>sk-ant-</code>).</li>
          <li>Paste it here. It is saved only in this browser and sent only to Anthropic.</li>
        </ol>
        <form id="keyForm" class="row">
          <input id="keyInput" type="password" placeholder="sk-ant-…" autocomplete="off" required>
          <button class="btn primary">Save</button>
        </form>
        <p class="muted">The lessons, quizzes and flashcards work without a key.</p>
      </div>`;
    document.getElementById('keyForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.settings.apiKey = document.getElementById('keyInput').value.trim();
      save();
      toast('Key saved ✓');
      route();
    });
    return;
  }

  if (!chat || !mode) {
    if (!mode) chat = null;
    renderTutorHome();
    return;
  }
  renderChat();
}

function renderTutorHome() {
  const lvl = state.settings.level;
  $view.innerHTML = `
    <div class="section-head"><h1>AI Tutor</h1>
      <select id="level" aria-label="Level">
        ${['beginner', 'intermediate', 'advanced'].map((l) => `<option value="${l}" ${l === lvl ? 'selected' : ''}>${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}
      </select>
    </div>
    <div class="grid modes">
      <a class="card mode" href="#/tutor/free"><span class="li">🗣️</span><b>Free conversation</b><small>Chat about anything in Masri</small></a>
      <a class="card mode" href="#/tutor/grammar"><span class="li">🧠</span><b>Ask anything</b><small>Grammar, words, culture</small></a>
    </div>
    <h2>Role-play a situation</h2>
    <div class="grid">
      ${SCENARIOS.map((s) => `<a class="card mode" href="#/tutor/roleplay/${s.id}"><span class="li">${s.icon}</span><b>${esc(s.title)}</b></a>`).join('')}
    </div>
    <h2>Practise a lesson</h2>
    <div class="chips">
      ${LESSONS.filter((l) => l.id !== 'sounds').map((l) => `<a class="chip" href="#/tutor/lesson/${l.id}">${l.icon} ${esc(l.title)}</a>`).join('')}
    </div>`;
  document.getElementById('level').addEventListener('change', (e) => { state.settings.level = e.target.value; save(); toast(`Level: ${e.target.value}`); });
}

function chatTitle() {
  if (chat.mode === 'roleplay') { const s = SCENARIOS.find((x) => x.id === chat.scenarioId); return `${s.icon} ${s.title}`; }
  if (chat.mode === 'lesson') { const l = lessonById(chat.lessonId); return `${l.icon} Practise: ${l.title}`; }
  if (chat.mode === 'grammar') return '🧠 Ask anything';
  return '🗣️ Free conversation';
}

function startChat(mode, { lessonId, scenarioId }) {
  const same = chat && chat.mode === mode && chat.lessonId === lessonId && chat.scenarioId === scenarioId;
  if (same) return;
  if ((mode === 'lesson' && !lessonById(lessonId)) || (mode === 'roleplay' && !SCENARIOS.find((s) => s.id === scenarioId))) {
    chat = null;
    return;
  }
  chat = { mode, lessonId, scenarioId, level: state.settings.level, history: [], view: [], started: false };
}

function renderChat() {
  const canMic = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  $view.innerHTML = `
    <div class="chat-head">
      <a class="back" href="#/tutor">←</a>
      <b>${esc(chatTitle())}</b>
      <button class="btn small ghost" id="newChat" title="Start over">↻ New</button>
    </div>
    <div class="chat" id="chat" aria-live="polite"></div>
    <form class="composer" id="composer">
      ${canMic ? '<button type="button" class="icon-btn" id="mic" title="Speak (Arabic)">🎤</button>' : ''}
      <textarea id="msg" rows="1" placeholder="Write in English, Franco (izzayyak) or عربي…"></textarea>
      <button class="icon-btn send" id="send" title="Send">➤</button>
    </form>
    <p class="hint">Tip: type in English if you're stuck — Karim will show you how to say it.</p>`;

  const $chat = document.getElementById('chat');
  const $msg = document.getElementById('msg');
  for (const m of chat.view) $chat.appendChild(bubble(m.role, m.text));

  document.getElementById('newChat').addEventListener('click', () => {
    const { mode, lessonId, scenarioId } = chat;
    chat = null;
    startChat(mode, { lessonId, scenarioId });
    renderChat();
  });
  $msg.addEventListener('input', () => { $msg.style.height = 'auto'; $msg.style.height = Math.min($msg.scrollHeight, 140) + 'px'; });
  $msg.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); document.getElementById('composer').requestSubmit(); } });
  document.getElementById('composer').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $msg.value.trim();
    if (!text || abortCtl) return;
    $msg.value = '';
    $msg.style.height = 'auto';
    send(text);
  });
  if (canMic) setupMic(document.getElementById('mic'), $msg);

  if (!chat.started) {
    chat.started = true;
    // Opening turn: the tutor greets the learner first.
    send('(The learner has just opened this session. Begin.)', { hidden: true });
  }
  $chat.scrollTop = $chat.scrollHeight;
}

function bubble(role, text) {
  const el = document.createElement('div');
  el.className = `msg ${role}`;
  if (role === 'user') {
    el.innerHTML = `<div class="body">${esc(text)}</div>`;
  } else if (role === 'error') {
    el.innerHTML = `<div class="body">⚠️ ${esc(text)}</div>`;
  } else {
    el.innerHTML = `<div class="body">${text ? renderAI(text) : '<span class="typing"><i></i><i></i><i></i></span>'}</div>
      <div class="tools"><button class="say" title="Listen to the Arabic">🔊</button></div>`;
    el.querySelector('.say').addEventListener('click', () => {
      const ar = arabicOf(el.dataset.text || text);
      ar ? speak(ar) : toast('No Arabic in this message to read.');
    });
    el.dataset.text = text;
  }
  return el;
}

async function send(text, { hidden = false } = {}) {
  const $chat = document.getElementById('chat');
  const $send = document.getElementById('send');
  const current = chat;
  if (!hidden) {
    current.view.push({ role: 'user', text });
    $chat.appendChild(bubble('user', text));
  }
  current.history.push({ role: 'user', content: text });
  const ai = bubble('assistant', '');
  $chat.appendChild(ai);
  $chat.scrollTop = $chat.scrollHeight;
  $send.disabled = true;
  const ctl = new AbortController();
  abortCtl = ctl;

  const system = buildSystemPrompt({
    level: current.level,
    mode: current.mode,
    scenario: SCENARIOS.find((s) => s.id === current.scenarioId),
    lesson: lessonById(current.lessonId),
  });

  try {
    const reply = await tutorTurn({
      apiKey: state.settings.apiKey,
      system,
      history: current.history,
      signal: ctl.signal,
      onText: (t) => {
        ai.querySelector('.body').innerHTML = renderAI(t);
        ai.dataset.text = t;
        $chat.scrollTop = $chat.scrollHeight;
      },
    });
    ai.querySelector('.body').innerHTML = renderAI(reply);
    ai.dataset.text = reply;
    current.view.push({ role: 'assistant', text: reply });
    if (!hidden) addXp(5);
  } catch (err) {
    // Drop the unanswered user turn so the conversation can continue.
    if (current.history.at(-1)?.role === 'user') current.history.pop();
    if (hidden) current.started = false;
    ai.remove();
    const msg = friendlyError(err);
    if (msg && chat === current) $chat.appendChild(bubble('error', msg));
  } finally {
    if (abortCtl === ctl) abortCtl = null;
    if (document.getElementById('send')) document.getElementById('send').disabled = false;
    $chat.scrollTop = $chat.scrollHeight;
  }
}

function setupMic(btn, input) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = 'ar-EG';
    rec.interimResults = true;
    rec.onresult = (e) => {
      input.value = Array.from(e.results).map((r) => r[0].transcript).join(' ');
    };
    rec.onerror = (e) => toast(`Mic: ${e.error}`);
    rec.onend = () => { btn.classList.remove('rec'); rec = null; };
    btn.classList.add('rec');
    rec.start();
  });
}

// ---------- Settings ----------
function renderSettings() {
  const s = state.settings;
  const masked = s.apiKey ? `${s.apiKey.slice(0, 10)}…${s.apiKey.slice(-4)}` : 'not set';
  $view.innerHTML = `
    <h1>Settings</h1>
    <div class="card form">
      <label>Anthropic API key <small>(for the AI tutor — currently: ${esc(masked)})</small></label>
      <form id="keyForm" class="row">
        <input id="keyInput" type="password" placeholder="sk-ant-…" autocomplete="off">
        <button class="btn primary">Save</button>
        ${s.apiKey ? '<button type="button" class="btn ghost" id="clearKey">Remove</button>' : ''}
      </form>
      <p class="muted">Stored only in this browser and sent only to Anthropic. Get one at <a href="https://platform.claude.com/" target="_blank" rel="noopener">platform.claude.com</a>.</p>

      <label for="level">Tutor level</label>
      <select id="level">
        ${['beginner', 'intermediate', 'advanced'].map((l) => `<option value="${l}" ${l === s.level ? 'selected' : ''}>${l[0].toUpperCase() + l.slice(1)}</option>`).join('')}
      </select>

      <label class="switch"><input type="checkbox" id="showScript" ${s.showScript ? 'checked' : ''}> Show Arabic script in lessons</label>

      <label for="rate">Speech speed <small id="rateVal">${s.rate}×</small></label>
      <div class="row"><input type="range" id="rate" min="0.5" max="1.2" step="0.05" value="${s.rate}"><button class="btn small" data-say="أهلاً وسهلاً، إزيك؟">🔊 Test</button></div>
      <p class="muted">Voice: ${arabicVoice ? esc(`${arabicVoice.name} (${arabicVoice.lang})`) : 'no Arabic voice found on this device — install one in your system settings to hear words.'}</p>
    </div>

    <div class="card form">
      <label>Progress</label>
      <p>${Object.values(state.progress).filter((p) => p.done).length} lessons complete · ${Object.keys(state.srs).length} flashcards · ${state.xp} points</p>
      <button class="btn danger" id="reset">Reset all progress</button>
    </div>

    <div class="card form">
      <label>How to write Masri in Latin letters</label>
      <p class="muted"><b>2</b> = ء / ق (glottal stop) · <b>3</b> = ع · <b>7</b> = ح · <b>kh</b> = خ · <b>gh</b> = غ · <b>sh</b> = ش · doubled vowels (aa, ee, oo) are long. Capital S, T, D mark the "heavy" letters ص ط ض.</p>
    </div>`;

  document.getElementById('keyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = document.getElementById('keyInput').value.trim();
    if (!v) return;
    state.settings.apiKey = v; save(); toast('Key saved ✓'); renderSettings();
  });
  document.getElementById('clearKey')?.addEventListener('click', () => { state.settings.apiKey = ''; save(); toast('Key removed'); renderSettings(); });
  document.getElementById('level').addEventListener('change', (e) => { state.settings.level = e.target.value; save(); });
  document.getElementById('showScript').addEventListener('change', (e) => { state.settings.showScript = e.target.checked; save(); });
  document.getElementById('rate').addEventListener('input', (e) => { state.settings.rate = Number(e.target.value); document.getElementById('rateVal').textContent = `${e.target.value}×`; save(); });
  document.getElementById('reset').addEventListener('click', () => {
    if (!confirm('Reset all lessons, flashcards and points? Your API key and settings are kept.')) return;
    state = { ...structuredClone(defaults), settings: state.settings };
    save(); toast('Progress reset'); renderSettings();
  });
}

renderStats();
route();
