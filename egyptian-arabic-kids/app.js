/* Ahlan! Egyptian Arabic with Noah & Amen — app logic (no build step) */
(() => {
  "use strict";

  // ---------------- State (saved on this device) ----------------
  const KEY = "ahlan-noah-amen-v1";
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { /* storage unavailable */ }
  const state = Object.assign({ stars: 0, done: {}, names: null, custom: [], showTr: true, showEn: true }, saved);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* not saved */ } };
  const names = () => ({
    noah: Object.assign({}, DEFAULT_NAMES.noah, state.names && state.names.noah),
    amen: Object.assign({}, DEFAULT_NAMES.amen, state.names && state.names.amen),
  });

  // ---------------- Helpers ----------------
  const $ = (s, el = document) => el.querySelector(s);
  const app = $("#app");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Replace {N}/{A} with the kids' names. lang "ar" → Arabic names.
  const fill = (s, lang) => {
    const n = names();
    const k = lang === "ar" ? "ar" : "en";
    return String(s ?? "").replaceAll("{N}", n.noah[k]).replaceAll("{A}", n.amen[k]);
  };
  const F = (s, lang) => esc(fill(s, lang));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function toast(msg, ms = 1800) {
    const t = $("#toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
  }
  function confetti() {
    const bits = ["⭐", "🎉", "🌟", "💛", "🎈"];
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("span");
      s.className = "confetti"; s.textContent = bits[i % bits.length];
      s.style.left = Math.random() * 100 + "vw"; s.style.animationDelay = Math.random() * 0.5 + "s";
      document.body.appendChild(s); setTimeout(() => s.remove(), 2400);
    }
  }
  function award(key, n = 1) {
    if (key && state.done[key]) return;
    if (key) state.done[key] = true;
    state.stars += n; save(); renderStars();
  }
  const renderStars = () => { $("#starCount").textContent = state.stars; };

  // ---------------- Speech (Arabic text-to-speech) ----------------
  let voices = [];
  const loadVoices = () => { voices = (window.speechSynthesis && speechSynthesis.getVoices()) || []; };
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = () => { loadVoices(); fillVoicePicker(); }; }
  const isEg = (v) => /ar[-_]EG/i.test(v.lang) || /egypt|salma|shakir/i.test(v.name);
  const arVoices = () => voices.filter((v) => /^ar/i.test(v.lang))
    .sort((a, b) => (isEg(b) - isEg(a)) || (/natural|online|neural/i.test(b.name) - /natural|online|neural/i.test(a.name)));
  // Chosen voice from Settings, else best Egyptian voice (Edge's "Salma"/"Shakir" natural voices are best), else any Arabic
  const arVoice = () => voices.find((v) => v.voiceURI === state.voice) || arVoices()[0] || null;
  function fillVoicePicker() {
    const sel = document.getElementById("voicePick");
    if (!sel) return;
    const list = arVoices(), cur = arVoice();
    sel.innerHTML = list.length
      ? list.map((v) => `<option value="${esc(v.voiceURI)}" ${cur && v.voiceURI === cur.voiceURI ? "selected" : ""}>${isEg(v) ? "🇪🇬 " : ""}${esc(v.name)} (${esc(v.lang)})</option>`).join("")
      : "<option>No Arabic voice on this device</option>";
    const eg = document.getElementById("egStatus");
    if (eg) eg.innerHTML = list.some(isEg)
      ? "✅ This device has an Egyptian voice (marked 🇪🇬)."
      : "⚠️ No Egyptian voice found on this device — see the tips below.";
  }
  let warned = false;
  function speak(text, { rate = 0.8, onend } = {}) {
    if (!window.speechSynthesis) { toast("Read-aloud isn't supported on this device"); onend && onend(); return; }
    speechSynthesis.cancel();
    const clean = String(text).replace(/[\p{Extended_Pictographic}️‍]/gu, "").trim();
    const u = new SpeechSynthesisUtterance(clean);
    const v = arVoice();
    if (v) u.voice = v; else if (!warned) { warned = true; toast("Tip: see ⚙️ Settings to get an Arabic voice 🔊", 3500); }
    u.lang = v ? v.lang : "ar-EG";
    u.rate = rate;
    if (onend) { u.onend = onend; u.onerror = onend; }
    speechSynthesis.speak(u);
  }
  const stopSpeaking = () => window.speechSynthesis && speechSynthesis.cancel();

  // Arabic letter forms using zero-width joiners
  const ZWJ = "‍";
  const forms = (l, joins) => joins === false
    ? [["isolated", l], ["end", ZWJ + l]]
    : [["isolated", l], ["start", l + ZWJ], ["middle", ZWJ + l + ZWJ], ["end", ZWJ + l]];

  // ---------------- Views ----------------
  const views = {};

  views.home = () => {
    const n = names();
    return `
      <section class="hero">
        <div class="kids">${n.noah.emoji}${n.amen.emoji}</div>
        <div>
          <h1>Ahlan ${esc(n.noah.en)} & ${esc(n.amen.en)}! <span lang="ar">أهلًا!</span></h1>
          <p>Let's learn Egyptian Arabic together — tap anything to hear it 🔊</p>
        </div>
      </section>
      <nav class="tiles">
        ${tile("#/alphabet", "🔤", "Alphabet", "الحروف", "28 letters & words", "#219ebc")}
        ${tile("#/mystories", "💛", `${esc(n.noah.en)} & ${esc(n.amen.en)}`, "حكاياتنا", "Your own stories", "#ff8fab")}
        ${tile("#/books", "📚", "Story Books", "الحواديت", "Read & listen", "#9b5de5")}
        ${tile("#/convos", "💬", "Conversations", "الكلام", `Chat like ${esc(n.noah.en)} & ${esc(n.amen.en)}`, "#43aa8b")}
        ${tile("#/words/numbers", "🧩", "Words", "الكلمات", "Numbers, colors, family…", "#fb8500")}
        ${tile("#/games", "🎮", "Games", "ألعاب", "Win stars ⭐", "#ef476f")}
        ${tile("#/create", "✍️", "Make a Story", "اعمل حكاية", "Write a new story", "#06d6a0")}
        ${tile("#/settings", "⚙️", "Settings", "الإعدادات", "Names & help", "#8d99ae")}
      </nav>`;
  };
  const tile = (href, e, en, ar, desc, bg) =>
    `<a class="tile" href="${href}" style="background:${bg}"><span class="big">${e}</span><span class="t-en">${en}</span><span class="t-ar" lang="ar">${ar}</span><span class="t-desc">${desc}</span></a>`;

  // ----- Alphabet -----
  views.alphabet = () => `
    <h1>Alphabet <span lang="ar">الحروف</span></h1>
    <p class="sub">Arabic is read from right to left ⬅️. Tap a letter!</p>
    <div class="grid" dir="rtl">
      ${ALPHABET.map((a, i) => `
        <a class="card letter-btn" href="#/alphabet/${i}" style="text-decoration:none">
          ${state.done["letter-" + i] ? '<span class="done">⭐</span>' : ""}
          <div class="glyph">${a.l}</div>
          <div class="lname" dir="ltr">${a.name} · ${a.e}</div>
        </a>`).join("")}
    </div>`;

  views.letter = (i) => {
    i = Math.max(0, Math.min(ALPHABET.length - 1, +i || 0));
    const a = ALPHABET[i];
    award("letter-" + i);
    setTimeout(() => speak(`${a.ar}. ${a.word}`), 250);
    return `
      <div class="card letter-detail">
        <div class="glyph">${a.l}</div>
        <div><b>${a.name}</b> · <span lang="ar">${a.ar}</span></div>
        <div class="forms">${forms(a.l, a.joins).map(([n, f]) => `<div><div class="f">${f}</div><div class="fl">${n}</div></div>`).join("")}</div>
        <div class="word-show"><span class="em">${a.e}</span><span><span class="w" lang="ar">${a.word}</span><br><span class="tr">${a.tr}</span> · <span class="en">${a.en}</span></span></div>
        ${a.note ? `<div><span class="note">🇪🇬 ${a.note}</span></div>` : ""}
        <div class="nav-row">
          <a class="btn ghost" href="#/alphabet/${(i + 1) % ALPHABET.length}" style="text-decoration:none">⬅️ Next</a>
          <button class="btn blue speak" data-say="${esc(a.ar + ". " + a.word)}">🔊</button>
          <a class="btn ghost" href="#/alphabet/${(i - 1 + ALPHABET.length) % ALPHABET.length}" style="text-decoration:none">Back ➡️</a>
        </div>
      </div>`;
  };

  // ----- Books -----
  const allStories = () => STORIES.concat(state.custom.map((c) => Object.assign({ personal: true, custom: true }, c)));
  const bookCard = (s) => `
    <a class="book" href="#/story/${esc(s.id)}/0" style="border-left-color:${esc(s.color || "#ffd166")}">
      ${state.done["story-" + s.id] ? '<span class="done">⭐</span>' : ""}
      ${s.custom ? `<button class="del" data-del="${esc(s.id)}" title="Delete story">🗑️</button>` : ""}
      <div class="cover" style="background:${esc(s.color || "#ffd166")}33">${esc(s.cover || "📖")}</div>
      <div class="meta"><div class="b-ar">${F(s.title.ar, "ar")}</div><div class="b-en">${F(s.title.en)}</div></div>
    </a>`;

  views.books = () => `
    <h1>Story Books <span lang="ar">الحواديت</span></h1>
    <p class="sub">Classic little stories in Egyptian Arabic.</p>
    <div class="books">${allStories().filter((s) => !s.personal).map(bookCard).join("")}</div>`;

  views.mystories = () => {
    const n = names();
    return `
      <h1>${esc(n.noah.en)} & ${esc(n.amen.en)}'s Stories <span lang="ar">حكاياتنا</span></h1>
      <p class="sub">Stories starring ${esc(n.noah.en)} ${n.noah.emoji} and ${esc(n.amen.en)} ${n.amen.emoji}.</p>
      <div class="books">${allStories().filter((s) => s.personal).map(bookCard).join("")}</div>
      <p style="margin-top:20px"><a class="btn green" href="#/create" style="text-decoration:none">✍️ Write a new story</a></p>`;
  };

  views.story = (id, p) => {
    const s = allStories().find((x) => x.id === id);
    if (!s) return views.notFound();
    p = +p || 0;
    if (p >= s.pages.length) {
      award("story-" + s.id, 3);
      setTimeout(confetti, 100);
      return `
        <div class="reader">
          <div class="scene">🎉</div>
          <div class="the-end" lang="ar">خلصت الحدوتة!</div>
          <p class="tr">Khelset el-7addoota!</p><p class="en">The end! You earned ⭐⭐⭐</p>
          <div class="nav-row" style="justify-content:center">
            <a class="btn ghost" href="#/story/${esc(s.id)}/0" style="text-decoration:none">🔁 Read again</a>
            <a class="btn" href="${s.personal ? "#/mystories" : "#/books"}" style="text-decoration:none">📚 More stories</a>
          </div>
        </div>`;
    }
    const pg = s.pages[p];
    const ar = fill(pg.ar, "ar");
    return `
      <h2 style="text-align:center"><span lang="ar">${F(s.title.ar, "ar")}</span> · ${F(s.title.en)}</h2>
      <div class="toggles">
        <button class="chip ${state.showTr ? "on" : ""}" data-toggle="showTr">abc Sounds</button>
        <button class="chip ${state.showEn ? "on" : ""}" data-toggle="showEn">🇬🇧 English</button>
      </div>
      <div class="reader">
        <div class="scene" style="background:${esc(s.color || "#ffd166")}22;border-radius:18px">${esc(pg.e || "📖")}</div>
        <div class="p-ar" lang="ar">${esc(ar)}</div>
        ${state.showTr && pg.tr ? `<div class="p-tr tr">${F(pg.tr)}</div>` : ""}
        ${state.showEn && pg.en ? `<div class="p-en en">${F(pg.en)}</div>` : ""}
        <div class="nav-row">
          <a class="btn ghost" href="#/story/${esc(s.id)}/${p + 1}" style="text-decoration:none">${p + 1 === s.pages.length ? "The end 🎉" : "Next ⬅️"}</a>
          <button class="btn blue speak" data-say="${esc(ar)}">🔊</button>
          ${p > 0 ? `<a class="btn ghost" href="#/story/${esc(s.id)}/${p - 1}" style="text-decoration:none">➡️ Back</a>` : '<span style="width:90px"></span>'}
        </div>
        <div class="dots">${s.pages.map((_, i) => `<span class="${i === p ? "on" : ""}"></span>`).join("")}</div>
      </div>`;
  };

  // ----- Conversations -----
  views.convos = () => `
    <h1>Conversations <span lang="ar">الكلام</span></h1>
    <p class="sub">Listen to ${esc(names().noah.en)} and ${esc(names().amen.en)} talk. Then act it out together! 🎭</p>
    <div class="convo-list">
      ${CONVOS.map((c) => `
        <a class="card convo-card" href="#/convo/${c.id}">
          <span class="big">${c.e}</span>
          <span><b>${c.title}</b> ${state.done["convo-" + c.id] ? "⭐" : ""}<br><span lang="ar" style="font-size:1.2rem">${c.tAr}</span></span>
        </a>`).join("")}
    </div>`;

  views.convo = (id) => {
    const c = CONVOS.find((x) => x.id === id);
    if (!c) return views.notFound();
    const n = names();
    const who = { N: n.noah, A: n.amen };
    return `
      <h1>${c.e} ${c.title} <span lang="ar">${c.tAr}</span></h1>
      <div class="toggles">
        <button class="chip ${state.showTr ? "on" : ""}" data-toggle="showTr">abc Sounds</button>
        <button class="chip ${state.showEn ? "on" : ""}" data-toggle="showEn">🇬🇧 English</button>
      </div>
      <div class="convo">
        ${c.lines.map((l, i) => `
          <div class="bubble-row ${l.s}">
            <div class="avatar ${l.s}">${who[l.s].emoji}</div>
            <button class="bubble" data-line="${i}" data-say="${F(l.ar, "ar")}">
              <div class="who">${esc(who[l.s].en)}</div>
              <div class="b-ar">${F(l.ar, "ar")}</div>
              ${state.showTr ? `<div class="tr">${F(l.tr)}</div>` : ""}
              ${state.showEn ? `<div class="en">${F(l.en)}</div>` : ""}
            </button>
          </div>`).join("")}
      </div>
      <div class="nav-row" style="justify-content:center">
        <button class="btn green" id="playAll">▶️ Play the whole chat</button>
      </div>`;
  };
  function playConvo(id) {
    const c = CONVOS.find((x) => x.id === id);
    const bubbles = [...document.querySelectorAll(".bubble[data-line]")];
    let i = 0;
    const next = () => {
      bubbles.forEach((b) => b.classList.remove("playing"));
      if (i >= c.lines.length || !document.body.contains(bubbles[0])) {
        if (i >= c.lines.length) { award("convo-" + id, 2); toast("Yay! ⭐⭐"); }
        return;
      }
      const b = bubbles[i++];
      b.classList.add("playing"); b.scrollIntoView({ block: "center", behavior: "smooth" });
      speak(b.dataset.say, { onend: () => setTimeout(next, 350) });
    };
    next();
  }

  // ----- Words -----
  views.words = (cat) => {
    const c = WORDS.find((w) => w.id === cat) || WORDS[0];
    return `
      <h1>Words <span lang="ar">الكلمات</span></h1>
      <div class="tabs">${WORDS.map((w) => `<a class="chip ${w.id === c.id ? "on" : ""}" href="#/words/${w.id}" style="text-decoration:none">${w.e} ${w.title}</a>`).join("")}</div>
      <p class="sub">Tap a card to hear it and flip it over.</p>
      <div class="grid">
        ${c.items.map((it) => `
          <button class="flip" data-say="${esc(it.ar)}">
            <div class="flip-inner">
              <div class="flip-face"><span class="em">${it.e}</span><span class="w" lang="ar">${esc(it.ar)}</span></div>
              <div class="flip-face back"><span class="tr">${esc(it.tr)}</span><span class="en">${esc(it.en)}</span></div>
            </div>
          </button>`).join("")}
      </div>`;
  };

  // ----- Games -----
  views.games = () => `
    <h1>Games <span lang="ar">ألعاب</span></h1>
    <p class="sub">Every right answer = ⭐</p>
    <div class="tiles">
      ${tile("#/game/letter", "🔤", "First Letter", "أول حرف", "Which letter does it start with?", "#219ebc")}
      ${tile("#/game/word", "🖼️", "Picture Match", "الصورة", "Find the right word", "#ef476f")}
      ${tile("#/game/listen", "👂", "Listen & Tap", "اسمع", "Hear a word, tap the picture", "#43aa8b")}
    </div>`;

  let game = null;
  const ROUNDS = 8;
  function newGame(kind) {
    const pool = kind === "letter"
      ? ALPHABET.map((a) => ({ e: a.e, ar: a.word, tr: a.tr, en: a.en, answer: a.l }))
      : WORDS.filter((w) => w.id !== "numbers" && w.id !== "phrases").flatMap((w) => w.items)
          .concat(ALPHABET.map((a) => ({ e: a.e, ar: a.word, tr: a.tr, en: a.en })));
    // unique by Arabic word
    const uniq = [...new Map(pool.map((p) => [p.ar, p])).values()];
    game = { kind, pool: uniq, qs: shuffle(uniq).slice(0, ROUNDS), i: 0, score: 0, locked: false };
  }
  views.game = (kind) => {
    if (!game || game.kind !== kind || game.i >= ROUNDS && game.finished) newGame(kind);
    if (game.i >= game.qs.length) {
      game.finished = true;
      setTimeout(confetti, 100);
      return `
        <div class="card game">
          <div class="q">🏆</div>
          <h1>${game.score} / ${game.qs.length}</h1>
          <p lang="ar" style="font-size:2rem;margin:0">${game.score >= 6 ? "برافو عليك!" : "شاطر! جرب تاني"}</p>
          <p class="tr">${game.score >= 6 ? "Bravo 3aleik!" : "Shater! Garrab tani"}</p>
          <div class="nav-row" style="justify-content:center">
            <button class="btn" id="again">🔁 Play again</button>
            <a class="btn ghost" href="#/games" style="text-decoration:none">🎮 Games</a>
          </div>
        </div>`;
    }
    const q = game.qs[game.i];
    let opts, prompt;
    if (kind === "letter") {
      opts = shuffle([q.answer, ...shuffle(ALPHABET.map((a) => a.l).filter((l) => l !== q.answer)).slice(0, 3)]);
      prompt = `<div class="q">${q.e}</div><p><span lang="ar" style="font-size:1.6rem">${q.ar}</span> · <span class="tr">${q.tr}</span></p><p>Which letter does it start with?</p>`;
      game.correct = q.answer;
      return gameShell(prompt, opts.map((o) => `<button class="choice" data-choice="${o}">${o}</button>`));
    }
    const wrong = shuffle(game.pool.filter((p) => p.ar !== q.ar && p.e !== q.e)).slice(0, 3);
    opts = shuffle([q, ...wrong]);
    game.correct = q.ar;
    if (kind === "word") {
      prompt = `<div class="q">${q.e}</div><p>Which word is <b>${esc(q.en)}</b>?</p>`;
      return gameShell(prompt, opts.map((o) => `<button class="choice" data-choice="${esc(o.ar)}" style="font-size:1.8rem">${esc(o.ar)}</button>`));
    }
    // listen
    setTimeout(() => speak(q.ar), 300);
    prompt = `<div class="q"><button class="btn blue" data-say="${esc(q.ar)}" style="font-size:2.5rem;padding:16px 28px">🔊</button></div><p>Listen… which picture is it?</p>`;
    return gameShell(prompt, opts.map((o) => `<button class="choice" data-choice="${esc(o.ar)}" style="font-size:3rem">${o.e}</button>`));
  };
  const gameShell = (prompt, buttons) => `
    <div class="game">
      <div class="progress"><div style="width:${(game.i / game.qs.length) * 100}%"></div></div>
      <p class="sub">Question ${game.i + 1} of ${game.qs.length} · Score ${game.score}</p>
      ${prompt}
      <div class="choices">${buttons.join("")}</div>
    </div>`;
  function answer(btn) {
    if (game.locked) return;
    const ok = btn.dataset.choice === game.correct;
    btn.classList.add(ok ? "right" : "wrong");
    if (!ok) { speak("لأ، جرب تاني"); return; }
    game.locked = true;
    game.score += 1; award(null, 1);
    speak(["برافو!", "شاطر!", "هايل!", "جميل أوي!"][(Math.random() * 4) | 0]);
    setTimeout(() => { game.i++; game.locked = false; render(); }, 1100);
  }

  // ----- Make a story -----
  views.create = () => `
    <h1>Make a Story <span lang="ar">اعمل حكاية</span></h1>
    <p class="sub">Write a story about ${esc(names().noah.en)} & ${esc(names().amen.en)} — a trip, a holiday, a funny day. It's saved on this device.</p>
    <form class="form" id="storyForm">
      <div class="row">
        <label style="flex:0 0 90px">Cover<input name="cover" value="🦁" maxlength="4"></label>
        <label style="flex:1">Title (English)<input name="titleEn" required placeholder="Our day at the zoo"></label>
      </div>
      <label>Title (Arabic)<input name="titleAr" class="ar" dir="rtl" required placeholder="يوم في جنينة الحيوانات"></label>
      <p class="help">Tip: type <b>{N}</b> for ${esc(names().noah.en)} and <b>{A}</b> for ${esc(names().amen.en)}. Transliteration is optional.</p>
      <div id="pages"></div>
      <div class="row">
        <button type="button" class="btn ghost" id="addPage">➕ Add page</button>
        <button type="submit" class="btn green">💾 Save story</button>
      </div>
    </form>`;
  const pageEditor = (n) => `
    <div class="page-edit">
      <b>Page ${n}</b>
      <div class="row">
        <label style="flex:0 0 90px">Picture<input name="e" value="${["🦁", "🐒", "🦒", "🍦", "😴"][(n - 1) % 5]}" maxlength="8"></label>
        <label style="flex:1">Arabic<input name="ar" class="ar" dir="rtl" placeholder="{N} و{A} شافوا أسد كبير!"></label>
      </div>
      <label>Sounds (optional)<input name="tr" placeholder="{N} w {A} shafu asad kebeer!"></label>
      <label>English<input name="en" placeholder="{N} and {A} saw a big lion!"></label>
    </div>`;

  // ----- Settings -----
  views.settings = () => {
    const n = names();
    return `
      <h1>Settings <span lang="ar">الإعدادات</span></h1>
      <form class="form" id="namesForm">
        <h2 style="margin:0">Kids' names</h2>
        <div class="row">
          <label style="flex:0 0 80px">Emoji<input name="nE" value="${esc(n.noah.emoji)}" maxlength="8"></label>
          <label style="flex:1">Name 1 (English)<input name="nEn" value="${esc(n.noah.en)}" required></label>
          <label style="flex:1">Name 1 (Arabic)<input name="nAr" class="ar" dir="rtl" value="${esc(n.noah.ar)}" required></label>
        </div>
        <div class="row">
          <label style="flex:0 0 80px">Emoji<input name="aE" value="${esc(n.amen.emoji)}" maxlength="8"></label>
          <label style="flex:1">Name 2 (English)<input name="aEn" value="${esc(n.amen.en)}" required></label>
          <label style="flex:1">Name 2 (Arabic)<input name="aAr" class="ar" dir="rtl" value="${esc(n.amen.ar)}" required></label>
        </div>
        <div class="row">
          <button class="btn green" type="submit">💾 Save names</button>
          <button class="btn ghost" type="button" data-say="${esc(n.noah.ar + " و " + n.amen.ar)}">🔊 Hear names</button>
        </div>
      </form>
      <h2>How to read the "sounds"</h2>
      <div class="card" style="text-align:left">
        <p>The sounds line uses <b>Franco</b> — the way Egyptians type Arabic on their phones:</p>
        <p><b>3</b> = ع (a deep "a" from the throat) · <b>7</b> = ح (a breathy h) · <b>2</b> = ء / ق (a tiny stop, like the middle of "uh-oh")<br>
        <b>kh</b> = خ (like Scottish "loch") · <b>gh</b> = غ (a gargly r) · <b>g</b> = ج (hard g, like "go")</p>
      </div>
      <h2>Voice 🔊</h2>
      <div class="form">
        <label>Read-aloud voice<select id="voicePick" style="font:inherit;padding:10px;border-radius:12px;border:2px solid #eee"></select></label>
        <p id="egStatus" style="margin:0"></p>
        <div class="row"><button class="btn blue" type="button" data-say="أهلًا يا حبايبي! إزيكم النهارده؟ يلا نلعب!">🔊 Test voice</button></div>
        <div class="help">
          <b>Getting a real Egyptian voice:</b>
          <ul>
            <li><b>Best &amp; free: open this app in Microsoft Edge</b> (Windows, Mac, or Android). Edge includes the natural Egyptian voices <b>Salma</b> and <b>Shakir</b> — pick one above.</li>
            <li><b>Windows:</b> Settings → Time &amp; language → Speech → Add voices → <i>Arabic (Egypt)</i>.</li>
            <li>iPhone, iPad, Android and Chrome only have standard (Gulf/MSA-style) Arabic voices for now — they work, but won't sound Egyptian.</li>
          </ul>
        </div>
      </div>
      <h2>Progress</h2>
      <div class="row">
        <span>⭐ ${state.stars} stars · ${Object.keys(state.done).length} things finished</span>
        <button class="btn ghost" id="resetProgress">↩️ Reset stars</button>
      </div>`;
  };

  views.notFound = () => `<div class="card"><h1>🙈 Oops!</h1><p><a href="#/">Go home</a></p></div>`;

  // ---------------- Router ----------------
  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    const [a, b, c] = parts;
    switch (a) {
      case undefined: return views.home();
      case "alphabet": return b !== undefined ? views.letter(b) : views.alphabet();
      case "books": return views.books();
      case "mystories": return views.mystories();
      case "story": return views.story(b, c);
      case "convos": return views.convos();
      case "convo": return views.convo(b);
      case "words": return views.words(b);
      case "games": return views.games();
      case "game": return views.game(b);
      case "create": return views.create();
      case "settings": return views.settings();
      default: return views.notFound();
    }
  }
  function render() {
    stopSpeaking();
    app.innerHTML = route();
    $("#backBtn").hidden = !location.hash || location.hash === "#/";
    const n = names();
    $("#brandNames").textContent = `${n.noah.en} & ${n.amen.en}`;
    renderStars();
    if (location.hash.startsWith("#/create")) { const p = $("#pages"); p.insertAdjacentHTML("beforeend", pageEditor(1) + pageEditor(2)); }
    fillVoicePicker();
    window.scrollTo(0, 0);
  }

  // ---------------- Events ----------------
  // In-page "tap again to confirm" (browser dialogs are blocked in some viewers)
  let armed = null;
  const confirmTap = (key, msg) => {
    if (armed === key) { armed = null; return true; }
    armed = key; toast(msg); setTimeout(() => { if (armed === key) armed = null; }, 3000);
    return false;
  };

  document.addEventListener("click", (ev) => {
    const t = ev.target.closest("button, a");
    if (!t) return;
    if (t.id === "backBtn") { history.length > 1 ? history.back() : (location.hash = "#/"); return; }
    if (t.dataset.del) {
      ev.preventDefault();
      if (confirmTap("del-" + t.dataset.del, "Tap 🗑️ again to delete")) { state.custom = state.custom.filter((s) => s.id !== t.dataset.del); save(); render(); }
      return;
    }
    if (t.dataset.toggle) { state[t.dataset.toggle] = !state[t.dataset.toggle]; save(); render(); return; }
    if (t.dataset.choice !== undefined) { answer(t); return; }
    if (t.classList.contains("flip")) { t.classList.toggle("flipped"); speak(t.dataset.say); award("word-" + t.dataset.say); return; }
    if (t.id === "playAll") { playConvo(location.hash.split("/")[2]); return; }
    if (t.id === "again") { game = null; render(); return; }
    if (t.id === "addPage") { const p = $("#pages"); p.insertAdjacentHTML("beforeend", pageEditor(p.children.length + 1)); return; }
    if (t.id === "resetProgress") { if (confirmTap("reset", "Tap again to reset stars")) { state.stars = 0; state.done = {}; save(); render(); } return; }
    if (t.dataset.say) { speak(t.dataset.say); }
  });

  document.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = ev.target;
    if (f.id === "namesForm") {
      const v = (k) => f.elements[k].value.trim();
      state.names = {
        noah: { en: v("nEn"), ar: v("nAr"), emoji: v("nE") || "🧒" },
        amen: { en: v("aEn"), ar: v("aAr"), emoji: v("aE") || "👦" },
      };
      save(); render(); toast("Names saved! 💛");
    }
    if (f.id === "storyForm") {
      const pages = [...f.querySelectorAll(".page-edit")].map((pe) => ({
        e: pe.querySelector('[name="e"]').value.trim(),
        ar: pe.querySelector('[name="ar"]').value.trim(),
        tr: pe.querySelector('[name="tr"]').value.trim(),
        en: pe.querySelector('[name="en"]').value.trim(),
      })).filter((p) => p.ar);
      if (!pages.length) { toast("Add at least one page in Arabic ✍️"); return; }
      const colors = ["#ff8fab", "#ffd166", "#4cc9f0", "#80ed99", "#9b5de5", "#f4a261"];
      const story = {
        id: "my-" + Date.now().toString(36),
        cover: f.elements.cover.value.trim() || "📖",
        color: colors[state.custom.length % colors.length],
        title: { ar: f.elements.titleAr.value.trim(), en: f.elements.titleEn.value.trim() },
        pages,
      };
      state.custom.push(story); save();
      toast("Story saved! 📚");
      location.hash = `#/story/${story.id}/0`;
    }
  });

  document.addEventListener("change", (ev) => {
    if (ev.target.id === "voicePick") { state.voice = ev.target.value; save(); fillVoicePicker(); speak("أهلًا! أنا هقرالكم الحواديت."); }
  });

  window.addEventListener("hashchange", render);
  render();
})();
