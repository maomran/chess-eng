# Masri — learn Egyptian Arabic

A web app that teaches Egyptian Arabic (Cairene, "Masri") from scratch, with an AI tutor for conversation practice.
It is a static site with no build step, served from this folder by GitHub Pages at `https://<user>.github.io/chess-eng/masri/`.

## What's inside

- **21 lessons in 5 units** (about 350 words and phrases): sounds and writing, greetings, essentials, numbers,
  introductions, family, feelings, food and cafés, shopping and haggling, getting around, time and days,
  home and routine, health, weather and colors, work and study, questions, verb tenses, negation, adjectives,
  everyday expressions, and making plans.
  Each lesson has grammar notes, vocabulary in Arabic script + transliteration + English, and a short dialogue.
- **Audio** for every word and dialogue line, using the device's Arabic text-to-speech voice.
- **Quizzes**: meaning, "say it in Masri" and listening questions. Score 70% to complete a lesson.
- **Flashcards** with spaced repetition: words from finished quizzes come back for review on a schedule.
- **AI tutor ("Ustaz Karim")**, powered by Claude: free conversation, 8 role-plays (café, taxi, haggling,
  pharmacy…), practice for any lesson, and grammar Q&A. It corrects mistakes and shows every sentence in
  Arabic script, transliteration and English. You can type in English, Franco (`izzayyak`) or Arabic, or speak
  into the mic in browsers that support speech recognition (Chrome, Edge).
- Progress, streak and points are saved in the browser.

## AI tutor setup

The tutor uses each learner's own Anthropic API key: open **AI Tutor** or **Settings** and paste a key from
[platform.claude.com](https://platform.claude.com/). The key is stored only in that browser's localStorage and is
sent only to `api.anthropic.com`. The lessons, quizzes and flashcards work without a key.

The model is set in `tutor.js` (`MODEL`); the tutor's behaviour is in `buildSystemPrompt`.

## Files

- `index.html`, `styles.css`, `app.js`: the app (hash routing, lessons, quizzes, flashcards, chat UI)
- `lessons.js`: all lesson content and role-play scenarios. Add a lesson by adding an entry to `LESSONS`.
- `tutor.js`: the Claude calls and the tutor's prompt
- `vendor/anthropic-sdk.js`: the Anthropic TypeScript SDK bundled for the browser. Rebuild with
  `npm i @anthropic-ai/sdk esbuild` and
  `npx esbuild masri/tools/anthropic-entry.js --bundle --format=esm --platform=browser --minify --outfile=masri/vendor/anthropic-sdk.js`.

## Run locally

From the repo root: `python3 -m http.server 8000`, then open `http://localhost:8000/masri/`.
