# Best Move – chess analyzer for iPhone

A web app (installable on the iPhone home screen) that shows the best move for any chess position.
The engine is **Stockfish 19** compiled to WebAssembly, and it runs entirely on your phone.

## Start page

The app opens on a start page with three choices: **Best move** (analysis), **Chess clock** and **Play vs computer**.
**⌂ Home** at the top of the app, or **⌂ Home** / **✕** in the clock, goes back to it. Links ending in
`#analyze`, `#play` or `#clock` skip the start page.

## Three ways to get a position on the board

1. **Start of the game.** Open the app and tap **Analyze**, or play moves by tapping a piece and then its target square.
2. **Set it up by hand.** In the **Set up** tab, pick a piece and tap squares to place it (the ⌫ button erases).
   Set whose move it is and the castling rights, or paste a FEN, then tap **Done**.
3. **From a screenshot.** In the **Screenshot** tab, choose an image from Photos. The board is read on your phone,
   with no account, no API key and nothing uploaded. The app works out which side is at the bottom and opens the position in
   **Set up** next to your screenshot, with any hard-to-read squares outlined in yellow, so you can check it before analyzing.
   If the board came out upside down, tap **Rotate 180°**. It works best on clean screenshots from chess apps and websites;
   photos of a real board won't work.

Everything runs on your phone and keeps working offline after the first visit.

The analysis shows the best move in large type with a green arrow on the board, for whichever side is to move,
and the second-best move with a black arrow.
If the turn is wrong (for example after reading a screenshot), tap **Switch turn**.
Below it are the engine's lines with evaluations from White's side (`+1.20` means White is better, `#-3` means Black mates in 3);
open **⚙︎** to change the think time, show 3 or 5 lines to compare alternatives, or turn off the 2nd-best arrow. **Play best move** makes the engine's move on the board.

## Play against the computer

The **Play** tab has 8 levels, from **1 · Beginner** (plays loose moves, good for learning) to **8 · Maximum** (full-strength Stockfish).
Pick your color (or Random) and tap **New game**, or **From this position** to play out a position you set up or loaded from a screenshot.
Tick **Coach** to see the best move (green arrow) and second-best move (black arrow) on each of your turns.
While playing, the evaluation is hidden; **💡 Hint** shows the best move, **↶ Undo** takes back your last move, and **Resign** ends the game.
You can switch to **Analyze** at any time to look at the game with the engine.

The whole app fits on one screen with no scrolling: the board resizes to the space left over, and on wide
screens (phone in landscape, iPad) the controls sit beside the board.

## Chess clock

Tap **Chess clock** on the start page for a clock for games on a real board. Pick a time control
(1 min up to 60 min, with or without increment, or type your own) and tap **Start**, then put the phone beside the board.
Each half of the screen is one player's button; the top half is upside down for the player sitting opposite
(in landscape the halves sit side by side). The first press starts the other player's clock; after that each
player taps their own half after moving. Every press clicks, a softer tick sounds for every 10 seconds a player
goes without pressing, and an alarm sounds when a flag falls. The bar in the middle pauses, resets, mutes,
changes the time control or leaves the clock. The screen is kept awake while the clock is open where the browser allows it.
Sounds play even when an iPhone is on silent (turn off **Play sounds even when the iPhone is on silent** in the clock setup if you'd rather they didn't); use the volume buttons while the clock is open to set the loudness.

## Visitor analytics

`analytics.js` counts visits with [GoatCounter](https://www.goatcounter.com): free, no cookies, no personal data.
It is off until you set `GOATCOUNTER_CODE` in `analytics.js` to your GoatCounter site code.
Besides page views it records a few events: `analyze`, `play-level-N`, `coach-on`, `screenshot-read`,
`screenshot-failed`, and `opened-installed-app` (people who added the app to their home screen).
Counts appear in your dashboard at `https://<code>.goatcounter.com`.

## Install on iPhone

1. Host the site (see below) and open the URL in **Safari**.
2. Tap the Share button, then **Add to Home Screen**.
3. It opens full screen like a normal app.

## Hosting

It's a static site with no build step: serve the repo root from any static host.

- **GitHub Pages:** in the repo's *Settings → Pages*, deploy from the `main` branch, root folder.
  Every push to `main` republishes the site.
- **Local:** `python3 -m http.server 8000` and open `http://localhost:8000`
  (to try it on your phone, use your computer's LAN IP on the same Wi-Fi).

The engine is the *lite, single-threaded* Stockfish build (~1.8 MB), which needs no special server headers.

## Files

| Path | What it is |
|---|---|
| `index.html`, `styles.css` | Page layout and styling |
| `app.js` | Board, move input, setup editor, analysis display |
| `clock.js` | The over-the-board chess clock |
| `analytics.js` | Optional visitor counts (GoatCounter), off until a site code is set |
| `engine.js` | Small UCI wrapper around the Stockfish web worker (also used for the computer opponent's levels) |
| `recognizer.js` | Screenshot → position, on device: finds the board, then a small neural network labels each square |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and home-screen install |
| `vendor/` | Stockfish 19, chess.js 1.4, the recognizer's model weights, piece images |
| `tools/` | Icon script, and `tools/recognizer/` for regenerating training data and retraining the model |

## Licenses

Stockfish is GPL-3.0 (`vendor/stockfish/Copying.txt`), so this app is distributed under GPL-3.0 too.
chess.js is BSD-2-Clause. Piece images are by Cburnett, CC BY-SA 3.0, via cm-chessboard.
