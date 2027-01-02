# CLAUDE.md

## First rule

**Never let the AI do the thinking that the user should be doing.** Before building anything, ask what the person would have worked out on their own, and leave that part to them: their answer before ours, their example before ours, their link between two ideas before ours.

## 14 November 2026
Overview shows "Ready to check again" (review queue, `KeptAndReviews.jsx`) and "Kept", both hidden when empty or when learner memory is off. Layout pass at the end of `index.css`: spacing scale, page padding by width, stacked tables and 2 x 2 stats on phones. Colours, fonts and controls unchanged. Detection copy re-synced.
Detection synced: cards back off within a reading (fewer, then none on that page) and the "how often" beta question.

## 18 November 2026
EPUB books open like Word documents (the server converts them; one chapter per page). Own files accept `.epub` (sent once to `convert`, not kept); pictures are read from the book in the browser (`localAssets.js`, any plain in-archive path, raster only). (The "Beta" badge next to the logo stays; only the marketing site lost its label.)
Links in documents (`src/lib/docLinks.js`): PDF pages get a link layer from pdf.js annotations (web links open in a new tab, http/https/mailto only; jumps to a place or page in the file, named Next/Prev/First/Last page); Word and EPUB links to a place in the document scroll there; slide links open a web page or go to a slide. Links in Word, EPUB and slides are blue and underlined (#0563c1, Word's own). After a jump a small "Back to where you were" / "Back to page N" / "Back to slide N" pill sits in the bottom-left corner (`src/lib/returnPoint.js`, `viewers/ReturnButton.jsx`; under 700 px only its arrow shows, the text stays as its label); it stays until the reader scrolls one screen away from where the link landed (slides: leaves that slide) or uses it, with no timer. Also fixed: the PDF thumbnail list scrolled the whole window to keep the current thumbnail visible, which undid jumps; it now scrolls only the list.
Word files show their own fonts and text colours (`content.defaults` on the page, `run.font` / `run.color` on runs; `fontStack` and `readableColor` in `src/lib/docLinks.js`): the file's font first, a free stand-in (Calibri -> Carlito, Cambria -> Caladea, Arial, Times New Roman, Courier New), then Alcoia's serif or sans; a colour too pale for the white page is ignored. Headings inherit the file's look (`.has-own-look`). Sizes and alignment stay Alcoia's.

Detection copy re-synced (19 November): challenge questions for readers doing well, explanation cards end with a check against the text.

## 20 November 2026
Full screen for Word and PDF: the reading area (`.annotator`) is a fixed box that scrolls on its own, so the window never fired `scroll` and the detection only moved to the next paragraph on its 5-second tick (and read scroll speed as 0). `detection/boot.js` now passes `scrollRoot` (the `.annotator` while `is-fullscreen` is on) to the orchestrator, which listens to that box too (extension commit 0ab7d7d, synced). Checked in Chromium that such a box fires no window scroll and is heard by a capture listener; not checked on the full app in full screen.

## 20 November 2026 (later)
- Detection on slides and pictures (`src/detection/documentBlocks.js`): a slide is one block whose text is built like
  the server's slide passage, so its hash matches the deck; a slide with a picture, chart or under 20 words is media
  (followed, not judged on pace). A Word or EPUB picture of at least 64 x 64 px is its own media block.
- "Explain this picture" (`viewers/ExplainPicture.jsx`, `lib/pictures.js`), assigned readings only, nothing sent until
  the reader presses it: under each Word and EPUB picture, under a slide (one button per picture), and on a PDF page that
  pdf.js says paints an image (the page as drawn, scaled to 1600 px, sent as a JPEG). The answer always says it was
  written by AI from the picture and may be wrong. The panel is `data-anno-skip` and `annotator-ui`, so highlights and
  detection never count its text.
- Speaker notes under a slide (folded), when the server sends them: instructor's switch for assigned decks, always for
  the reader's own decks.
- PowerPoint is closed for the beta (owner decision): own files accept PDF, Word and EPUB only, copy updated, the
  PowerPoint lines kept in comments. The server refuses new decks (`format_closed_for_beta`). Decks already here still open.
- Verified in Chromium against the built app with the API mocked (Word picture, PDF page with and without a picture,
  slide picture and notes); detection unit tests. Not verified against a real server or the vision model.

## 20 November 2026 (colour control)
The row of six colour dots in the reading tools is gone. Highlight is now a highlighter icon with the current colour under it, and a small arrow beside it opens a menu (`components/ColorMenu.jsx`): the six preset colours, "Your colours" (up to six custom colours made before), and a custom colour (native colour picker plus a hex box, "Use"). The colour applies to highlight, underline, wavy, strike, pen and sticky notes. A colour is a preset name or `#rrggbb` (`resolveColor`, `colorToken`, `registerColor` in `lib/annotations.js`); a custom colour gets its own `::highlight` rules written into one style element the first time it is used, only from a validated hex. Marks made before keep their preset names; anything unreadable falls back to yellow. The choice and the recent colours are kept on this device (`alcoia_highlight_color`, `alcoia_recent_colors`). The small colour rows in the sticky-note, selection and edit-mark popups show the presets plus recent custom colours. Escape and a click outside close the menu; on touch screens every target is 44 px. Verified in Chromium against the built app (menu, preset, custom colour, highlight drawn, kept after reload, redrawn from storage) and `tests/colors.test.mjs`. Not verified: Safari or Firefox, a real phone.

## 22 November 2026
Detection re-synced (extension commit below): up to 3 automatic cards on one paragraph, each a different style of help, and a self-report overrides the limits on automatic cards (gap, "fewer/no more cards", back-offs, held-back kinds, paragraph cap). See the extension's CLAUDE.md. Workspace build and 40 unit tests pass; not checked in a browser.

## 25 November 2026
A reading's own due checks ("Ready to check again") now also appear above the document when it is reopened (`KeptAndReviews` with `assignmentId`: only that reading, no Kept list). Checks are only due a day or more after help or an answer, so this shows after time away. The overview card still lists every reading. Build passes; not checked in a browser.

## 25 November 2026 (plainer cards)
Detection re-synced: the second explanation or repair card on a paragraph asks for plainer wording, the third for the smallest steps (see the extension's CLAUDE.md). Build passes; not checked in a browser.

## 26 November 2026
The own-file message for a PDF with no selectable text now says to run OCR first and add it again. Copy only.
Update, same day: adding your own PDF with no selectable text is refused (`no_selectable_text`, nothing kept on the device) with the run-OCR message. An already stored scan in an assigned reading shows "ask your instructor for a text version". 40 unit tests pass (`node --test tests/*.test.mjs`; the workspace has no npm test script).

## 26 November 2026 (own files closed for the beta)
"My files" shows a "not available during the beta" notice and the Add a file button is commented out (`OWN FILES CLOSED FOR THE BETA`); `VITE_OWN_FILES=on` at build time brings it back (the server also needs `FEATURE_OWN_FILES=on`). Build and 40 tests pass; not checked in a browser.

## 26 November 2026 (questions found in the document)
The reading's own questions are offered where they are in the document, not as a banner (`components/FoundQuestions.jsx`, `lib/docQuestions.js`, `lib/docQuestionPlacement.js`). `ReaderPage` fetches `GET /api/assignments/:id/document/questions` once the document is shown and gives the viewer `slots`: Word and EPUB render a group under its heading's top-level block (`data-block` index counted through the document; a group with no heading goes under the block before its first question), PDF under the page the questions start on. Slides and groups with no place get no offer. The offer is one line ("These 6 questions are from the reading", "Answer here"), then one card at a time (radio choices or a text box), then "Your answers". Answers are kept on this device only (`alcoia_workspace_found_<assignment>_<group>`) and "Review your answers" shows them again; nothing is graded or sent (no answer key). Slots are `data-anno-skip`, so highlights and detection ignore them. Build and 43 unit tests pass; not checked in a browser.

Update, same day: switched off for now. Nothing is fetched or shown unless `VITE_FOUND_QUESTIONS=on` at build time (the server also needs `FEATURE_DOCUMENT_QUESTIONS=on`). The code is kept.

## 26 November 2026 (completion notice)
The invite page shows an extra notice when the class lets the instructor see completion (`ReportingNotice` `completionVisible`, from the invite preview) and joins with `acknowledgedCompletion: true`; the server refuses a join without it. Build and 43 tests pass; not checked in a browser.

## 26 November 2026 (completion notice on LMS joins)
`/lti/join` shows the completion notice and sends `acknowledgedCompletion` when the launch fragment carries `completionVisible` (set by the marketing launch page). Detection copy re-synced (join screen in the extension). Build and 43 tests pass; not checked in a browser.

### Help on a text selection (27 November 2026)
Selecting text in a reading opens the highlight toolbar; it now also offers three help buttons ("I'm stuck", "Too much", "Lost focus"; the full wording is the hover text), under the caption "Need help with this passage?". They send the same self-report as the bottom-right card (Alt+C or the "?" button), but the reader pointed at the exact words, so the paragraph is known instead of guessed from the pointer or the reading line. How it works: `src/components/Annotator.jsx` remembers the start of the selection and calls `selfReportAt()` in `src/detection/selfReportBridge.js`; `boot.js` registers a handler that calls `hostApi.reportSelfStateAt(node, subtype)`; in the extension's detection code (`alcoia` repo, synced here) `host.reportSelfStateAt` calls `orchestrator.activateParagraphOf(node)` (the normal paragraph-change path with the selection's own Y position, so dwell, coverage and the intervention policy see an ordinary move) and then reports the same signal. The paragraph is found from where the selection STARTS, because a triple-click selection ends inside the next paragraph. Help goes through the same `fetchSummary` / `fetchQuestions` as every card, so it is cached for the class (the request carries the assignment id) and recorded as interventions and a struggle outcome (`substate`, `self_reported`) for that paragraph. The buttons are hidden while help cards or the assistant are off (`setSelfReportEnabled`) and while no reading is running. The bottom-right card is unchanged. Verified in Chromium: the buttons appear, the request carries the selected paragraph's text (not the one at the reading line), a card appears, the selection is kept, the buttons are hidden when "Show help cards" is off, and the toolbar fits at 390 px. Not verified: a phone's own selection handles (touch), Firefox and Safari.

## 5 December 2026 (everyday examples)
Detection re-synced (extension branch `connection-examples`): the "everyday example" way of explaining and its labelled box. Off unless both `ALCOIA_CONFIG.CONNECTION_EXAMPLES` (from the copied extension config) and the server switch `FEATURE_CONNECTION_EXAMPLES` are on. Build and 48 tests pass; not checked in a browser.

## 8 December 2026 (explain it back and the review ladder)
After "Check my explanation", the panel says how many things the student wrote did not match the reading and that they come back as quick checks (`checkLater`, `lookAgain` from the server); nothing new is sent. "Ready to check again" shows each idea's box (1 to 5) and, for ideas that need work, why, and lists the ones needing the most work first (the server ranks them). Build and 48 tests pass; not checked in a browser.

## 23 December 2026 (sign-in code)
The sign-in page takes a six-digit code from the email (`components/CodeEntry.jsx`: six boxes over one input, focused, checks itself at the sixth digit, no Enter) and the link still works. Also fixed: the sign-in headings were unreadable in dark mode. Checked in Chromium against a local server at 390 px, not on a real phone.

## 23 December 2026 (resend and sign-out)
"Send a new code" on the code screen, with a 30 second countdown. Signing out also ends the session on the server.

## 23 December 2026 (identity and reading tools)
`src/identity.css` (after `index.css`) carries the shared identity (rules: `alcoiaWeb/docs/design-identity.md`): petal ground, leaf ink, Atkinson Hyperlegible Next. The document keeps its own fonts and white page.
The reading tools are one grouped ribbon (`Annotator.jsx`, `ToolMenu.jsx`, `ToolIcon.jsx`; names drop out under 1180 px, tooltips stay). New: undo and redo (`lib/markHistory.js`, Ctrl+Z / Ctrl+Y, adding or removing a mark is its own step, typing merges), a marker, line / arrow / box / circle (`lib/shapes.js`), text typed on the page, and named bookmarks. Pen, lines, shapes and typed text share an ink colour (`alcoia_ink_color`, blue at first); the highlighter and marker keep theirs. Everything is still on the device only, in the same store with two more lists (`texts`, `bookmarks`); older marks load unchanged. Typed text is a field inside a `data-anno-skip` layer, so detection never reads it. The menu on a selection opens above the text when there is no room below.
Help cards were restyled in the extension and synced. Run `node scripts/sync-detection.mjs` again after the extension is committed so the file headers name the right commit, and restart a running dev server (Vite caches the list of public files).
Checked: 52 tests, build, Chromium at 1440, 1024, 768 and 390 px with the API mocked (highlight, underline, pen, arrow, box, text, bookmark, undo, redo, a question answered to the end). PDF checked too (arrow, marker, text, bookmark, eraser). Not checked: slide readings with the new tools, a real touch screen, Safari, Firefox.

Same day: right answers are green and wrong ones red, on the help cards (synced from the extension) and on the skip and review questions (`.prep-choice`).

## 24 December 2026 (say it first, explanations from people)
Synced from the extension: after a wrong answer the reader was sure of, the card asks why with three taps (sent in an assigned reading as one word), and an instructor's chosen explanation is the last help on a passage when the server has it switched on. Checked in Chromium with the API mocked at 1440 px.

## 25 December 2026: phones, and pages that come back at once
- **Phones** (end of `identity.css`): up to 700 px the menu is a labelled bar at the bottom, hidden inside a reading. Marking tools stay off on phones by design (`useEditingTools.js`); help there is the "?" button, or selecting words (below).
- **`src/lib/live.js`** (same file as the console's): the last answer shows first and the server is asked again behind it. Only the paths in `keep` are held, in `sessionStorage`, for this tab, cleared on sign-in and sign-out; any save drops the copy. A screen that reads a kept path needs `useLive()` in its effect's dependencies. PDF bytes are not held.
Checked in Chromium at 340, 360, 390 and 1360 px with the API mocked; not on a real phone or in Safari.

## 25 December 2026 (help on selected words, phones)
`components/PassageHelp.jsx`: on a phone, selecting words in the reading opens a strip along the bottom, "Need help with this passage?", with the same three answers and the same `selfReportAt` as the desktop selection menu. No marking tools. It listens to `selectionchange`, because moving a phone's selection handles sends no touch events, remembers where the selection started, and ignores the selection being cleared while a finger is on the strip. It sits over the "?" button and under the cards. Hidden when reading help or help cards are off. Checked in Chromium's phone mode at 340 and 390 px (selection made by script, the right paragraph is sent, a card opens, no strip on desktop or outside the document); not with real selection handles.

## 25 December 2026: icons
Icons beside a word come from the Vadivam set (MIT, notice in `THIRD-PARTY-ICONS.md`), copied in one by one; nothing depends on a package. Rules: the word is always there, same ink as the text, never in a tinted square, and no plants as decoration. `components/Glyph.jsx`: the three help choices (phone strip and desktop menu), Ready to check again, Kept. The reading tools keep their own drawings (`ToolIcon.jsx`).
The one exception is the plant an idea has reached (`Growth` in `KeptAndReviews.jsx`, `Plants.jsx`): seed, sprout, young plant, shrub, tree, with the name written beside it and no number.

## 24 December 2026: the beta label
It reads "beta /β/", like a dictionary entry, in the ordinary interface typeface. The word always stays; the symbol is hidden from screen readers. The console and the workspace are the only places it is used.

## 25 December 2026: detection synced
Struggles are tied to the paragraph they happened on and end when the reader is past them, full screen and paging through a PDF are timed, help goes up before a routine check, and automatic cards wait for a pause in typing, selecting or scrolling (extension CLAUDE.md, same date). Read through in Chromium with the API mocked: the old build filed a hard paragraph under the next one and showed a routine check, the new one files it correctly and helps with it. Not checked with a real reader or a real PDF in a browser.

## 25 December 2026: plants
- `components/Plants.jsx`, `lib/plants.js`: each idea of a reading has a plant (not planted yet, seed, sprout, young plant, shrub, tree). One line above the reading opens to the list; "Coming up" shows a short count. From `GET /api/assignments/:id/growth` and `GET /api/account/growth`; the server decides and sends no number, so never show one. Hidden when learner memory is off. Private to the learner.
- Review cards draw the plant the paragraph has reached (`stage`) and no longer say "step N of 5". A right answer says what grew.
- Synced from the extension: marks in the margin, quick checks by section, and the plant line under an answered card.
Checked in Chromium at 1200 and 390 px with the API mocked: one hard paragraph leaves a mark and sends nothing, opening it brings help and counts it, an answer shows the plant line. Not checked on a real phone, with a PDF, or against a deployed server.

## 25 December 2026: detection synced (explanations that start from a known idea)
An explanation can start from an idea the student showed in another reading, or say it first when they are shaky on it; the card's first line says which. The server decides (alcoiaServer `conceptHints`). Checked in Chromium at 1360 and 390 px with the API mocked; not against a real server or model.

## 26 December 2026: read end to end against a real server
The app was used as a student (desktop and phone, Chromium) against the real server and Postgres with a stand-in for the AI. Found and fixed: answers on help cards were refused by the server and lost (extension, `questionIdOf`; synced); after joining a class the page told students to install the extension, which they do not need (`InvitePage.jsx`); "Explain it back" asked once whether it was ready, so a student who opened a reading just after upload never got it (it asks again each minute, 15 times); "Your files" on the overview offered adding files while that is closed. **Mocked tests accept any request: after changing what a card sends, run it against a real server.**

## 26 December 2026: "Your data" in Settings
`components/YourData.jsx`: download everything stored about the account, delete the learning record, delete the account. A class student uses only this app, and before this had to know about the console to do any of it. The server decides what is deleted and what blocks it; deleting an account needs a sign-in from the last 15 minutes. The last step is typing "delete", because a student who came from an LMS has no email address they would know. Checked in Chromium on desktop and phone against a real server and Postgres.

## 26 December 2026 (later): fewer words, and joining goes straight to the materials
- Joining a class (or opening an invite for a class you are in) lands on `/assignments`; there is no "you have joined" page.
- Descriptions across the app were cut to what the reader needs. Before adding a line under a heading, ask whether the page works without it. The join notice (`ReportingNotice.jsx`) is a promise to the student: do not shorten it for style.
- Detection synced: explanation first on "I'm stuck", a box on "Before you read on", help when the AI is down, "Written by AI" as the only label (extension CLAUDE.md, same date).
Checked in Chromium at 1440 and 390 px with the API mocked.

## 26 December 2026 (evening): detection synced (memory cues)
Marked phrases now come from the model that writes the explanation, and "Do you still think so?" can be answered (extension CLAUDE.md, same date). Needs the server of the same date; with an older one nothing is marked.

## 26 December 2026 (night): look again
A wrong pick, on a reading card (synced from the extension) or on a review (`KeptAndReviews.jsx`), offers "Look again": the reading's sentence and one more pick, before the answer. The first answer is already recorded; the second is never sent. Cards also have "This question is unclear". Reviews now bring a different question each time (server of the same date). Checked in Chromium at 1440 and 390 px with the API mocked.

## 26 December 2026 (night, later): no question twice
Cards never repeat a question, and "Not really" brings another way of explaining (synced from the extension, its CLAUDE.md, same date). The check before reading, prove-it-to-skip and the cards leave out each other's questions (`askedElsewhere` and `onAsked` in `boot.js`, mark 'a' in `proveSkip.js`); a right answer the student was unsure of is no longer asked again.

## 26 December 2026 (class simulation): the end of a reading, plants you can see, joining in one go
- `components/LeftOpen.jsx`: under the reading, "Still open" lists what the reader left (up to three, two of them "Not checked yet"), each with "Ask me" (one question on a card) and "Show me". Only what they did is said, never how long they looked: students called that being watched. Then the bed of plants, named.
- `components/Plants.jsx` draws the plants (`lib/plantDrawing.js`, copied from the extension by `scripts/sync-detection.mjs`); the bed at the top appears once something has grown.
- The check before reading asks each part once before asking any part twice and stops after five, with "Check a few more" (eleven in a row was too long).
- "Sign in to join" finishes the join after signing in (`setJoining` / `takeJoining`, one hour, this device), as long as what the instructor sees has not changed. A student had signed in, missed the button and lost the class.
- A reading added since the app was last open said "Material not available" the first time, because the list was the kept copy. `ReaderPage` now asks the server before saying no.
- "Explain it back" shows the reading's sentence for an idea that was partly covered or missing, and what was covered starts its plant.
Checked in Chromium against a real local server at 1360 and 390 px, with a stand-in for the AI. Not on a real phone.
- "Not convinced" is the fourth help choice (selection menu and the phone strip); the selected words go with it (`selfReportBridge.js`).
- "Still open" only gets shorter while the reader works through it. The end bed shows grown plants only; a part not met yet reads "Not started".

## 26 December 2026: one plant for a whole reading
`readingStage` (`lib/plants.js`): the furthest stage two out of three ideas have reached, a seed once anything has started. It is drawn large above a reading (it opens to each idea) and at the end, and is a small icon with its name on the overview. Owner: drawings only above and below a reading; cards and the overview use the small icons. Private to the learner, not shown to instructors.

## 26 December 2026: reviews climb
"Ready to check again" asked only for a pick, so nobody got past the easiest kind. A review now carries `ask` when the idea went well: `own_words` (type a sentence) or `new_case` (`Typed` in `KeptAndReviews.jsx`). "Show me choices" is always there, and an answer the server could not check (`unchecked`) goes to the choices with nothing recorded. Anything shaky is still asked with choices. Detection synced: the ladder follows the idea from paragraph to paragraph, and typed cards have "Show me choices".

## 26 December 2026: typed first
A typed review shows only the box; "I don't know" brings the choices, and an answer the server could not check still goes to them. Detection synced: typed cards while reading work the same way, and every second quick check is typed (extension CLAUDE.md, same date).

## 30 December 2026: detection synced (Sam)
Some typed quick checks show a made-up person's wrong answer to put right (extension CLAUDE.md, same date).

## 31 December 2026: one part at a time
A line above a long reading offers "Read one part, about 6 min"; the choice is a setting on the account (`read_in_parts`, also in Settings), and so is how big a part is (`part_size`: one section, or minutes at their own pace; "One idea" in a document without headings). Changing it cuts again from where they are. **The server cuts the parts** (`GET /api/assignments/:id/parts`, alcoiaServer `src/parts/`); `lib/parts.js` and `components/Parts.jsx` only use them. The pace of the first cut is kept on this device (`alcoia_ws_pace:...`) and sent back, so parts do not move while the reader's usual pace does. Where they are in the reading is never sent.
- What comes after the opened parts is hidden, not removed, so marks survive and detection leaves it alone. Parts already opened stay above. A link or a skip past the end opens the parts up to there.
- The end of a part offers going on and stopping as equals: no timer, no praise, no count of days. It shows one thing left open, this part's own first, never one from a part not opened yet, and not one an earlier part's end already showed. The full list, the plants and "Explain it back" wait for the last part.
- Coming back after half an hour or more, one line says what the part before was about (`LastTime`), and goes when they scroll a screen away.
- Word, EPUB and PDF; not slides or own files. With an older server nothing is offered. Detection synced: "lost focus" gives a way back in.
Checked in Chromium against a local server at 1280 and 390 px, a PDF at 1280 (before the cutting moved to the server). Not on a real phone.

## 31 December 2026: detection synced (quick checks by idea)
A run of quick checks covers different ideas, and Sam gives a mistake people really make, when the server says so (extension CLAUDE.md, same date).

## 31 December 2026: a shared computer
Marks, notes, answers and what the reading help remembers are kept on the device, and were kept per reading, not per person: a classmate signing in on the same library computer saw them. `lib/deviceOwner.js` puts one person's aside when another signs in and brings them back later. A new key that starts with `alcoia_` is covered unless it is listed as shared there. Limit: an LMS sign-in that carries no address changes nothing until the reading opens with one. `__ALCOIA_OPEN_SHADOW__` is set in `boot.js` (extension CLAUDE.md, same date).
After the last review the plants and "needs a check" are asked for again (`live.refresh()` in `KeptAndReviews.jsx`), and a line about an idea starts with a capital (`growthLine`, here and in the extension).

## 1 January 2027: ideas never asked about
"Ready to check again" can hold up to two ideas the student read and has not answered a question on (`why: 'not_asked'`, decided by the server). The line above the question says so. They have no plant yet. Seen in Chromium against a local server at 1280 and 390 px.

## 1 January 2027: what students are told about the due date
"How due dates work" on the overview says that the class results are final at the due date, that ideas keep coming back, and that the instructor then sees how many who missed something got it right later. It is a promise: change it only with the server's rule (`after_close`).

## 1 January 2027: hard texts, and the reader's own thinking first
- **PDFs use the server's paragraphs** (`lib/pdfPassages.js`): `textMap` says which pieces of a page belong to which paragraph. Two columns are followed in reading order. If the pieces do not add up, the old grouping is used. Checked in Chromium: every passage of a Word file and of a two-column PDF has the same id as on the server.
- **Equations** (`viewers/Equation.jsx`) are drawn in a shadow root; the same thing as one line of text stays in the page at no size. Do not remove that line: the paragraph's id depends on it.
- **Connect two ideas** (`ConnectIdeas.jsx`, overview): they pick and write first. No link is suggested, and one the readings do not settle is never called wrong. "Connections" above a reading names the other reading and asks what the two share before showing it.
- **Learner analytics** opens with one plain answer (`lib/ownLinks.js`), said only when true. The figures are under "All the details". It says "get right on your own", not "explain", because some of those answers were picked.
- **Reviews:** both sentences of a question that needs two parts, and a doubt step after a new case, which is never sent. "Next" opens the next one.
Detection synced (extension CLAUDE.md, same date).

## 1 January 2027: pages in columns, and the time left
- Which column is being read is settled by the synced tracker (`signals/columns.js`, extension CLAUDE.md, same date). `lib/pdfPassages.js` only says which page each paragraph is on and the places it covers (`sheet`, `boxes`).
- **The time left goes by words** (`lib/wordsAhead.js`), not by pages: in a PDF it follows the paragraph being read (`alcoia:place`, this tab only), so it goes down within a page, one column after the other. Sources and addresses are not counted. The share is saved with the place, on this device, for the lists.
Seen in Chromium against a local server: a PDF in two columns and one in three, read by scrolling. Not with a real reader.

## 2 January 2027: detection synced (waits for the notice)
"Connect two ideas" does not show while the server answers 404 (`FEATURE_CONNECT_IDEAS`), and the signs before "I'm stuck" are not counted until the profile allows it (extension CLAUDE.md, same date).
