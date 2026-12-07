# أهلًا! Ahlan! — Egyptian Arabic with Noah & Amen

A colourful, kid-friendly web app for learning **Egyptian Arabic (Masri)**, starring Noah 🧒 and his cousin Amen 👦.

No install or build step. Open `index.html` in a browser, or host the folder anywhere (e.g. GitHub Pages).

## What's inside

| Section | What kids do |
|---|---|
| 🔤 **Alphabet** (الحروف) | All 28 letters, with their start/middle/end forms, an Egyptian word and picture for each, read aloud |
| 💛 **Noah & Amen stories** (حكاياتنا) | Personal stories: Noah's birthday, a visit to Teta's, a trip to the pyramids, the beach in Alexandria, a rainy day |
| 📚 **Story books** (الحواديت) | Classic short stories: Meshmesh the cat, the hungry elephant, the sun and the moon |
| 💬 **Conversations** (الكلام) | Chat bubbles between Noah and Amen: hello, football, snack time, feelings, colours, bedtime. "Play the whole chat" reads it aloud |
| 🧩 **Words** (الكلمات) | Flip cards: numbers, colours, family, animals, food, magic words |
| 🎮 **Games** | First Letter, Picture Match, and Listen & Tap. Right answers earn ⭐ |
| ✍️ **Make a Story** | Parents write new personal stories (saved on the device). Type `{N}` / `{A}` for the kids' names |
| ⚙️ **Settings** | Change the names (English and Arabic) and emoji, and read a guide to the transliteration |

Every page shows Arabic, an optional **"sounds" line** in Franco-Arabic (3 = ع, 7 = ح, 2 = ء/ق), and an optional English line.

## Read-aloud
The app uses the browser's built-in speech (Web Speech API). It picks an Egyptian voice (`ar-EG`) when the device has one, and any Arabic voice otherwise.
- **iPhone/iPad:** Settings → Accessibility → Spoken Content → Voices → Arabic
- **Android:** Settings → Text-to-speech → install Arabic
- **Windows/Mac:** add an Arabic language/voice in system settings

## Customising
- All content lives in **`data.js`**: alphabet words, stories, conversations and word cards. Edit or add entries there.
- `{N}` and `{A}` in any text become the names set in Settings. The defaults are Noah / نوح and Amen / أمين.
- Progress (stars), names and custom stories are saved in the browser's `localStorage`.

## Files
```
index.html            app shell
style.css             styles
data.js               all learning content
app.js                router, views, speech, games
manifest.webmanifest  "Add to Home Screen" support
```
