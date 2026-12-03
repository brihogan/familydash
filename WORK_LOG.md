# Work Log

## Session Start: 2026-12-02 07:57 EST (morning)

### 2026-12-03 — Order links to the Curiosity Untamed shop

Shop product URLs don't follow the requirements pages reliably (~1 in 4 differ:
airplane→airplanes, numeric slugs, -2 suffixes). services/shopLinks.js reads the
shop's public store API (1,296 products) weekly and matches each badge: link
back from the product description, then name among several, then the slug
rule, then the name; 746 of 822 linked (v106 badges.shop_url, app_settings).
The rest fall back to a shop search for the name. Badges to order: "Order" /
"Find in shop" buttons.

### 2026-12-03 — Badges to order; badge prints open as soon as they're ready

- v105 task_assignments.badge_ordered_at. /tasks/to-order (BadgeOrdersPage,
  routes/badgeOrders.js): earned badges and awards not yet ordered from
  Curiosity Untamed, by kid; tick to mark ordered (or all of a kid's), with undo.
  Trophy Shelf: cart marker on badges still to order, "N to order" link, and
  Mark ordered / Not ordered in the trophy window. Linked from the Shared page.
- Printing from a badge: the progress chip shows the moment the options close;
  if the report is ready within ~6 s it opens straight to print.

### 2026-12-03 — Badge task rows: full-width titles on phones

On a badge page (open and finished steps) and in the optional picker, the
step-type pill, co-assignee avatars, linked-badge controls, notes and
full-screen buttons drop to their own line under the title below 640px, so the
title uses the full width; wider screens keep one row.

### 2026-12-03 — No cut label on the spine

The "✂ 7 in" label printed on the spine insert; removed. The dashed 7 in line
stays (it is the spine's edge); only the 8⅛ in cut, outside the spine, is labelled.

### 2026-12-03 — Binder avatar on a grey disc; logo on the spine

- Cover and spine avatars: a smaller circle filled light grey, no outline.
- Spine insert: the logo turned to run down it at the top, then the avatar
  with the name right under it as one unit, the level pill at the foot.

### 2026-12-03 — New binder cover layout; quick prints open straight away

- Binder covers (7 × 8.5 in and full Letter): the logo large with the level
  pill under it, and lower down a small avatar (emoji in a plain ring, no fill)
  beside the name. The spine's avatar lost its fill too.
- Printing from a badge: a report that is ready within 2 seconds (learning
  pages already written) opens straight to the print view instead of a chip.

### 2026-12-03 — Binder spine inserts; report viewer toolbar

- Half-letter binder covers now carry a 1⅛ × 8½ in spine insert beside each
  cover (avatar, name running down, level pill); cuts at 7 in and 8⅛ in.
- Report viewer: one row of buttons along the title (cover order, Comment,
  Rewrite all, Rewrite with comments), print instructions and notes behind an
  ⓘ button (dot when there's a note), a "…" menu on narrow screens. Comments
  are a hook (usePageComments). Fixed "Rewrite all" counting every copy of a
  page in a laid-out booklet (72 for 6), and markers now go on every copy.

### 2026-12-03 — More Commons photos; rewrite all learning pages

- Prompt: before any picture the writer must search Commons (twice if the first
  finds nothing) and draw only when no real picture shows the point or it must
  show steps/directions. Rice "4 types" now gets a real photo plus a drawing.
- Report viewer: "Rewrite all learning pages" rewrites every page in a report
  from scratch (comments included), for pages written before the lookups.

### 2026-12-03 — Learning pages grounded in Wikipedia, Commons photos, parent comments

- The page writer has tools (sources.js): wikipedia_search, wikipedia_read and
  commons_search (shows it freely licensed candidate pictures). It chooses a
  real picture or a drawing; a chosen picture is copied to
  data/uploads/teaching and printed with its credit. Articles read are printed
  as "Checked against Wikipedia: …".
- A second look (REVIEW in teaching.js): an experienced-practitioner pass that
  imagines a child doing exactly what the page and drawing say; problems go
  back to the writer once.
- Comments (v104 teaching_comments): in the report viewer a parent clicks any
  piece of a learning page (data-ref/data-part from render.js) and says what's
  wrong; "Rewrite with my comments" rewrites those pages (rewriteWithComments)
  and lays the report out again in place. Flavored guide remarks for a
  rewritten page are dropped and redone.
- Estimated cost per page raised to 15¢.

### 2026-12-02 — Shared page: places to go first, stacked avatars

On /tasks/shared, "Places to go" now comes before "Things to make and do"; a
step more than one person has shows their avatars stacked (each opens that
person's badge), as in the badge list at the top. One person keeps the name pill.

### 2026-12-02 — Binder covers 7 × 8.5 in, with a level pill

Covers default to 7 × 8.5 in for a half-letter binder: one to a landscape
Letter sheet at the left edge, with a dashed cut line at 7 in. The level is a
pill in the level's colours with its animal. Full Letter page still offered;
the two-up option is gone (old reports keep their note).

### 2026-12-02 — Levels sheet: room for a hole punch

Optional punch margin on the levels sheet: nothing within 20mm of the binding
edge (left on the front, right on the back); the page scales to fit the rest.

### 2026-12-02 — Level 3 is the Lizard

Level 3's animal is now a Lizard 🦎 (was Butterfly), in the app's level labels
and on the levels sheet.

### 2026-12-02 — Levels sheet: choose the paper

Levels and awards takes a paper: Letter, Half Letter two-up (two copies to a
landscape Letter sheet, cut), Half Letter, A4, A5. Laid out on Letter and
scaled to fit (LEVEL_PAPERS in levelsSheet.js).

### 2026-12-02 — Grown-up translation under emoji bubbles

Under each emoji-only bubble, the remark it stands for in small grey italics,
for a parent to read aloud. withFlavor adds `say` from the page's own remarks
by position, so emoji bubbles already cached get it too.

### 2026-12-02 — Preschool guide talks in emojis only

The easy-words option became "Emojis only, for a preschooler": each bubble is
one to three emojis, no words (checked with emojiBubble, sent back up to twice,
then trimmed to the first three). Back on the cheaper guide-flavor model with a
forced tool; new cache marker [emoji only]. Printed 24pt, each emoji its own span.

### 2026-12-02 — Levels and awards sheet

Print page: "Levels and awards", one Letter sheet both sides (kind 'levels').
Front: each level's colour, animal, ages and who in the family is at it; back:
every award with its pin and description, Gem first (badgePrint/levelsSheet.js).

### 2026-12-02 — Easy words for a new reader (guide)

A guide option, on by default for a preschooler: the guide's bubbles are
rewritten in words of three letters or fewer plus emojis, printed larger.
Cached with the guide flavor (its own hash), checked for long words and sent
back up to three times, then any stragglers dropped. Uses GUIDE_EASY_MODEL
(default claude-sonnet-5-5, tool_choice auto + strict tool, effort low).

### 2026-12-02 — Speech-bubble tails on one-line remarks

A one-line bubble was shorter than the tail plus its rounded corners, so the tail
hung off the corner. Bubbles now have a min-height per style, a one-line remark
is centred, and the tail sits at min(6mm, the middle).

### 2026-12-02 — Optional picks from an earlier edition of a badge

A library refresh can rewrite a badge so a kid's optional picks lose their link
(badge_opt_req_id NULL). Counting treated every unlinked pick as one, so Bowling
showed "1 of 7" while adding refused ("already have 7"). Each unlinked pick now
counts on its own everywhere; the picker lists them under "Chosen from an earlier
edition", and remove-optional takes removeStepId to un-pick one.

### 2026-12-02 — A goofy turtle guide

New guide: a goofy, cute turtle ("Pebble"): sleepy half-lidded eyes, wide grin,
shell behind a cream belly plate; five poses.

### 2026-12-02 — Things to make and do, places to go (Shared page)

At the bottom of /tasks/shared: the family's Action and Visit badge steps still
to do, grouped by badge, each with the kids who have it (a shared step is one
line); tap a name to open their badge. GET /api/family/hands-on-steps,
components/tasks/HandsOnSteps.jsx.

### 2026-12-02 — Awards show the badge that earned each step

A done "earn a badge" item on an award sheet shows that badge small, with its
name, in place of the line to write it on (the picked badge, the named badge, or
the person's most complete badge in that Area at the award's level, as the app
does). Learning pages box hidden when only awards are chosen.

### 2026-12-02 — Award steps done in the app are ticked on paper

buildPacks loads each award's own steps and whether they're done; the award
sheet ticks a printed item that matches one by wording, badge or Area (each
used once). Brian's Life Skills: 171 of 180 ticked, as in the app.

### 2026-12-02 — Binder covers

New "Binder covers" on the Print page: pick family members, Letter one a sheet
or two-up to cut; each cover is the Curiosity Untamed logo, the person's avatar
large, their name and level (report kind 'covers', renderCovers in reports.js).

### 2026-12-02 — Guide flavor

"What the guide is like" beside the guide's name (e.g. "extra sweet, says what's
up doc"): a learning-pages report rewrites only the guide's speech bubbles in
that character, one small Haiku call per page, cached per page, guide and
flavor (guide_flavor table, v103; services/badgePrint/guideFlavor.js). Kept
kind for children whatever is asked.

### 2026-12-02 — Curiosity Untamed logo on covers, a bunny guide, the kitten sits

The logo is near the top of an Area's catalogue cover and small near the bottom
of badge and awards booklet covers. New guide: a bunny ("Clover"), five poses.
The kitten now sits like a real one: haunches with toes peeking out, the idle
front leg standing with its paw on the ground, a rounded tummy; the bunny's
idle paw rests on its tummy and its forepaws are small.

### 2026-12-02 — Print window from a badge, print order, pills in the app, covers

A badge page's print button opens a print window (who, booklet or loose sheets,
lines, learning pages on); a report being written shrinks to a bottom-right chip
that opens the print preview when ready (context/PrintJobsContext.jsx). Badges
and awards have drag handles for print order, which reports now follow. Learn /
Action / Visit / Share / Earn pills in the optional picker, on step rows and in
the step view (services/stepKinds.js). Awards booklet gets a cover with the
avatar large and a blank back; catalogue booklets a blank back, and each Area's
booklet opens on its picture (server/assets/area-covers).

### 2026-12-02 — A step that asks you to try something is Action

reclassActionSteps.mjs also moves a step with a sentence anywhere starting
Try / Taste / Sample (not "try to / for / and find") to do: Food Around the
World's spice combinations and 21 more, run on prod (list in
/data/reclass-try-20261202.json).

### 2026-12-02 — "Keep track" after the question, and "Try" steps are Action

After Check yourself, a counted step ("at least three different countries") gets
that many numbered lines with boxes, and a bulleted step a box per item (not for
time/distance counts, over ten, or lists of examples). 42 library steps that open
with a doing verb but were filed as know/media (Food Around the World's "Try
food…") moved to make/do by scripts/reclassActionSteps.mjs, change list kept.

### 2026-12-02 — Untick a picked duplicate, Back closes a step, print a badge

An optional already picked is listed even if it repeats a step (`keep` on
/badges/:id/optionals), so Candle Making's wax optional can be unticked. Back
closes a step's focus view instead of leaving the badge (hooks/useBackClose.js).
A print button on a badge's page opens Print with just that badge chosen.

### 2026-12-02 — A step's bullets print as a list in its booklet box

The step box at the top of a learning section printed the step's words as plain
text; it now uses stepTextBlocks like the sheets do, so a bulleted section
(Pocket Knife's soap cuts) is a list and line breaks stay. Checked across the
library: 214 texts print with a list, none wrongly.

### 2026-12-02 — Each award starts a page in the awards booklet

The awards share one booklet strip, so they ran on from each other; each now
starts a new page (same spacer method as a step per page). Indoor Forts #5,
which the classifier called bookkeeping, set to make (Action) by hand.

### 2026-12-02 — Finished steps, an Earn pill, and every step typed

A finished step stays in a booklet's contents, ticked, with "✓ Completed {date} /
not printed" in place of page, date and initials, and gets no learning section
(or page written). "Earn the X badge first" steps get a teal Earn pill. Steps a
library refresh reworded are classified once and keep it (task_steps.ai_mode,
v102; stepModes.js, run when a learning-pages report is made, and
classifyUntypedSteps.mjs for those already in progress). On loose two-up sheets,
tabs at the middle cut stop ⅛″ short of it and end where the others do.

### 2026-12-02 — Optionals that repeat a step are not offered

Some published badges list a step twice (Candle Making's optional #19 is its
required #6). At a given level the optionals offered now leave out any worded
like a step already required at or below it, and any repeated optional; 67
badge-levels affected, none left short of choices.

### 2026-12-02 — Booklets lay out the same in Firefox

Firefox ignores column breaks and won't split a table across columns, so "start
each step on a new page" did nothing and the contents list jumped to its own
page. The report page now pushes each new-page section down with a spacer, and
the contents list is rows, not a table. Step types match reworded steps too
(spacing, prefixes, then the closest wording).

### 2026-12-02 — Blank back cover, a page per step, trimmable tabs

Every booklet's last page is a blank back cover (sometimes an extra sheet), and
a booklet with a spare page no longer fails to lay out (a blank page had no
strip to copy). New "Start each step on a new page" option with learning pages.
Folded booklets get 17mm tabs, a 19mm foredge and a 10mm spine, so a ¼″ trim
past the printer's ⅛″ border leaves the tabs flush with the cut.

### 2026-12-02 — Cover sheet first or last

Brian's printer sends sheets out last-first, so the card got the middle pages.
A booklet's report page now has "Cover sheet prints: First | Last" (remembered
in the browser). "Last" sends every side in reverse: the printer reverses pages,
not sheets, so reversing whole sheets came out with each one upside down in the
tray. Fully reversed, the stack comes out ready to fold.

### 2026-12-02 — Cover avatar, and reports named for what is in them

A booklet's front cover drops the description (back on the contents page) and
shows whose it is as a pill with their avatar. Reports are named "Orienteering
for Brian", "Awards for Brian" or "Catalogue", and that name is the page title
while a report is open, so a PDF saved from the browser gets it as its file name.

### 2026-12-02 — Booklet or loose sheets, and a front cover

The Print page chooses Booklet (one badge, or every award together, folded)
or Loose sheets (any mix, with All · None for badges and for awards). A folded
badge opens with a front cover on the outermost sheet, which prints first, so
card on top of the paper becomes the cover; the contents move to page 2. Earlier
today: folded booklets got a 16mm foredge to trim and an 11mm spine, and wider
edge tabs.

### 2026-12-02 — A badge with learning pages prints as a booklet

With learning pages, a badge's sheet becomes its cover: every step as a
contents list (tick box, number-and-type pill, short title, page, date,
initials), then a section per step headed by its pill, a readable title and
the step to tick, ending in a "Check yourself" question. The report page fills
in the page numbers and adds running heads and numbered edge tabs. New
"Fold each badge into a booklet" for two-up packs (awards share one booklet).
Data, run on prod: every step classified (`classifyBadgeSteps.js`, $5.90),
short titles for the 9,931 long steps without one (new `generateShortText.mjs`,
Haiku 5.5, $0.20, also written to the seed by `applyShortTextToSeed.mjs`),
and a question for each cached learning page (new `addTeachingChecks.mjs`,
$0.45). Not deployed: needs an image rebuild.

### 2026-12-02 — The catalogue as a fold-and-staple booklet

"Fold into a booklet" tick on the catalogue (Letter two-up, on by default):
pages are ordered cover sheet first, middle of the book last, to print
two-sided, fold in half and staple the spine. A one-Area booklet opens with its
A–Z list of badges as Contents on the inside cover. The whole book is 39 sheets
— too thick to fold — so the Print and report pages say so.
"Every Area — a booklet each" then makes all nine in one report, back to
back, with a list of how many sheets each takes (42 in all).

## Session Start: 2026-11-30 07:55 EST (morning — picks up last night's session)

### 2026-11-30 — Page numbers, badge on the Learning pages header, task quotes

Badge sheets are now cut into real pages on the report page for every paper
(`paginateSheets.js`, was `imposeTwoUp.js`), so each page carries "Page X of Y"
bottom-right, counted within its badge. The Learning pages header shows the
badge small with its level ring, and each learning section quotes its step
under the title.
Header then reworked: the badge name is the title, Area · Level the eyebrow,
and "Learning pages · <name>" the subtitle.

### 2026-11-30 — Room for a hole punch, and new print defaults

"Room for hole punch" tick on the Print page (on by default): badge sheets get a
20 mm binding margin instead of 12 mm — the left of every page, or alternating
left/right on two-sided two-up sheets. Paper now defaults to Letter two-up,
two-sided. The catalogue's own 15 mm binding margin is unchanged.

### 2026-11-30 — The doodle helper is now the beanie kid, waist up

Brian picked mock-up B. `render.js` draws him in a beanie and hoodie from the
waist up in all five poses (point, wave, shrug, hold, peek), a little wider on
the page. Reports made before this keep the old drawing.

### 2026-11-30 — Mock-ups for a waist-up doodle kid

Four waist-up variants of Daniel's notebook-doodle helper (cowlick, beanie, mop
and glasses, close-up) shown in chat for him to pick from. Mock-ups only — the
print renderer is unchanged.
Then a fifth: the beanie kid without the hat, with long side-swept hair.

### 2026-11-30 — Two-sided option for two-up sheets

"Two-sided" tick beside Paper when Letter two-up is chosen. The report page
splits the flowing sheets into real half-pages and arranges them cut-and-stack
(`client/src/utils/imposeTwoUp.js`), so after cutting each half-sheet has one
page on the front and the next on the back, and every badge starts on a new
half-sheet. Print flipping on the short edge. Checked with headless-Chrome
PDFs and in the app; not on a real printer.

### 2026-11-30 — Letter, two-up paper option

New paper choice "Letter, two-up (cut in half)": two half-Letter pages
(139.7 × 215.9 mm) side by side on landscape Letter. Sheets flow down two
columns; the catalogue is imposed cut-and-stack for two-sided printing (flip on
short edge). No cut lines are printed. Checked with real PDFs from headless
Chrome.

### 2026-11-30 — Soft level ring, bulleted steps as lists, sign-off moved up

Printed badge art now matches the app's badges list: the level's soft colour as
a ring, a white gap, then the art. Steps that carry a bulleted section (inline
"•", bulleted lines, or short lines after a colon) show as real lists on the
sheets and in the app (`stepText.js` / `stepText.jsx`, kept in step). The
"Finished on / Checked by" line sits under the badge description, above the
steps.

### 2026-11-30 — Sheets open with the badge; ticks and answers print

Printed sheets no longer carry a cover title ("Ellie's badges", FamilyDash, the
date): each opens with the badge art, eyebrow and name, and the art has the
level-coloured ring from the app. A step ticked off in the app prints ticked,
and the answer typed for "How did you complete this step?" prints on its
writing lines. No progress count on the sheet.

### 2026-11-30 — Choose missing optionals from the Print page

The "N optionals to choose" chip on the Print page is now a button that opens
the optional chooser there. The chooser was lifted out of the badge detail page
into `components/badges/OptionalPickerModal.jsx` so both pages use the same one.
A badge short of optionals starts unticked and ticks itself once they are all
chosen.

### 2026-11-30 — Bold short steps; Print button on the badges page

On printed sheets a step with no separate title now prints bold when it is
short (140 characters or fewer), matching the titled steps; longer ones stay
plain. `/tasks/:userId` has a Print button top right that opens the Print page
with that person chosen. Committed and pushed.

### 2026-11-30 — Print page: catalogue, sheets, learning pages; deploy notes

New `/print` page (Settings → Print, and a button on Badge Library): the 6-up
catalogue with contents and index, a person's badge and award sheets (badges
with optionals still to choose are called out), and an "Add learning pages"
tick that runs as a background report with progress and is cached per step.
Renderer moved to `server/src/services/badgePrint/`; migration v101; local DB
imported with the new library. Server update steps are at the top of
`PROD_DEPLOY.md`. Tested one real generation (Ellie, Horses, 5 steps).

### 2026-11-30 — The new edition is written to the seed

`applyBadgeSnapshot.js --write` run for real. seed/badge-library.json now holds
the 2026-11-30 edition: 875 badges (846 + 29 new, the new ones switched off),
6,032 required rows, 14,207 optional rows. ../CuriosityUntamed/badges.json is
in step (860 entries, including Woodworking, which it still had in the old
edition). Backups: out/badge-refresh/seed-before-refresh.json and
../CuriosityUntamed/badges.before-refresh-2026-11-30.json (that folder is not
a git repo, so the copy is its only undo).

823 updated, 2 kept, 4 skipped (Drivers Training, Etiquette, Annual SWAPS
Event, Art in Nature), Strawberry Shortcake switched off (Holidays (General)
already was). The two "renames" were the same page at two addresses with
identical content — now reported as `duplicate` and ignored; a rename only
happens when our own address stops serving the badge.

Verified:
- Re-diff of the written seed against the same snapshot: 854 unchanged (was 2);
  the remainder is exactly the skips, 404s, unreadables and duplicates.
- A second `--write` changes nothing (same hash) — idempotent.
- Integrity: ids unique, every row has a badge, counts match metadata, awards
  byte-identical, existing badges keep id/slug/name/description/image/emoji.
- Imported into a COPY of data/family.db with the real importer: clean, 822
  active. auditBadgeLibrary before → after: EMPTY_OPT_POOL 7→0, MISSING_LEVEL
  21→0, NO_STARRED_LVL5 3→0, TRUNCATED_TEXT 379→286, SHORT_OPT_POOL 1→1 (Torah
  Study asks for 7 optionals, has 6). Zero rows open with a cross-reference;
  the 29 swallowed "Third Party Resources" blocks are gone.
- Tests: 134 passing.

NOT done: the local DB and prod are untouched. Prod must get the NEW importer
(image rebuild) before any import — the old one unlinks kids' picks.
Follow-ups the refresh created: 6,778 rows need classifyBadgeSteps.js; ~13,000
rows have no short_text; 29 new badges need art, descriptions and titles;
teaching pages are orphaned (Astronomy 2/6 keys, Horses 1/3 — and Astronomy's
vocabulary requirement no longer exists), so Daniel's and Ellie's printed
sheets are out of date until the cache is rekeyed by text.

### 2026-11-30 — Refresh step 3: the apply step (built, NOT yet run for real)

Brian's decision: badges already in progress keep the steps they were created
with.

`node server/scripts/applyBadgeSnapshot.js` — dry run by default, `--write` to
rewrite seed/badge-library.json (and keep ../CuriosityUntamed/badges.json in
step). It rewrites the library SNAPSHOT, not a DB; the seed then goes through
importBadgeLibrary.js as usual. Dry run on raw-2026-11-30: update 821, rename 2
(College (specific), Miniatures — same name, new address), keep 2, skip 4
(Drivers Training + Etiquette need a level split chosen; Annual SWAPS Event +
Art in Nature have no requirements on the page), deactivate 2 (404s), add 29
new badges switched OFF until they have art/description/titles. Required rows
7,243 → 6,032, optional 12,371 → 14,207. Step titles carried over where text
is unchanged or reworded: 9,155 → 7,171, so ~13,000 rows will have no
short_text. 41 badges see a pick count rise at some level.

Bugs found in importBadgeLibrary.js (pre-existing, both fixed + tested):
- task_steps.badge_opt_req_id is ON DELETE SET NULL, and the importer deletes
  every optional row first. So every kid's pick link was blanked before the
  remap ran — it has printed "Remapped 0" on every import. Only a name-matching
  repair saved any, and it cannot match a step named by its short title. The
  app counts all unlinked picks on a badge as ONE, so kids were being asked to
  pick again. Now: links are read before the delete and restored by step id,
  following unchanged text, a level-pool change, or a rewording (`was`).
- ai_mode / ai_opener / ai_classified_at (set on all 19,624 rows locally) are
  not in the snapshot, so every import blanked the tutor classification. Now
  kept on rows whose text is unchanged.
- New `--dry-run`: does the whole import in a transaction, reports badges in
  progress whose pick count would rise and kids who would lose two or more
  links, then rolls back. Run it on prod before the real import.

Verified by pushing a trial apply through the real importer on a copy of
data/family.db with pretend enrollments: unchanged / pooled / reworded picks
stay linked, a dropped one keeps its step unlinked, required steps untouched.
Tests: 134 passing.

Still open: a pick on an optional the new edition DROPPED cannot be re-linked;
two or more on one badge and that kid is asked to choose again. The dry run
names them. Teaching-page cache keys are positional and will need rekeying
after the apply.

### 2026-11-30 — Full diff against the finished snapshot

Brian's snapshot finished 11:20: 859 of 862 pages in
`CuriosityUntamed/raw-2026-11-30/`. Two 404s (Holidays (General), Strawberry
Shortcake — retired) and one network failure (Gods and Goddesses (Specific) —
NOT gone; re-run the snapshot, it only fetches what is missing).

`node server/scripts/diffBadgeSnapshot.js` over all of it, 831 badges held:
unchanged 2 (Woodworking, Fire Building) · boilerplate-only 172 · edited 31 ·
changed 348 · restructured 273 · gone 3 · unreadable 2 · new 31. Rows: 1,065
edited, 3,857 added, 2,563 removed, 191 moved. Layouts: 854 range, 2
unstructured (Drivers Training, Etiquette), 1 do-all.

Of the 273 restructured, 173 changed only their pick counts (121 only
Preschool 2→1); 100 badges had rows actually move level. 123 badges have 20+
rows added/removed — effectively rewritten. 314 of the changed/restructured
have 4 or fewer.

Parser hardening found by the full run:
- Numbering that goes BACKWARDS is not a new requirement. Kindness and
  Friendship carry the new edition (#1-29) with the old edition's #7-31 still
  pasted beneath; Cooking for Special Diets renumbers a sub-list. Runs of 2+
  such rows are set aside (`setAside`) with a warning, not added to the badge.
- A lone out-of-sequence row ("14, 1, 15" on Firearms) is kept as a
  requirement — it is a real one with a mistyped number.
- Required numbers resolve to the FIRST row with that number.
Tests: 120 passing.

Known rough edges for the apply step: badge names from parseBadgeHtml are not
entity-decoded ("Crocodile &amp; Alligator"); of the 31 new, `miniatures-badge`
is a rename of our `miniatures` and `college-speci` probably of our ligature
slug.

### 2026-11-30 — Refresh step 2: the diff report

`node server/scripts/diffBadgeSnapshot.js` — read-only. Parses every page in
the newest `CuriosityUntamed/raw-YYYY-MM-DD/` with the current parser, reduces
both sides to what importBadges.js stores (lib/badgeDiff.js), and writes
`out/badge-refresh/diff-<snapshot>.md` (to read) and `.json` (for the apply
step). Statuses: unchanged / boilerplate (only the site-wide "Teach someone…"
rewording) / edited / changed / restructured / new / gone / unreadable, plus
"needs a decision" for pages with no Instructions block. Reworded rows are
paired by bigram similarity (>= 0.6; checked against real data — pairs scoring
0.3–0.6 are genuinely different requirements).

Fixes found while building it:
- parseBadgeHtml dropped the parser's layout / warnings / unassigned fields.
- stripLevelRef now takes "Complete Level 1 requirements 1 and 2." (72 rows in
  badges.json) and leaves "…requirements 1 & 2 except color 10 pictures" alone.
- A "Third Party Resources" block after the list was being folded into the last
  requirement's text; the flat parser now keeps it aside as `resources`.

Sanity run on the old 217-page cache: 164 unchanged. The other 52 are real —
in the sampled cases badges.json agrees with the page and the LIBRARY differs,
i.e. badges.json was repaired after the DB was last imported.

First 100 pages of Brian's live snapshot (still running): 0 unchanged, 14
boilerplate-only, 8 edited, 36 changed, 38 restructured, 2 new, 2 unreadable;
157 rows edited, 484 added, 352 removed. CU has rewritten most of the site, so
this refresh is closer to a new edition than an update. Parser warnings caught
three real site errors (Advanced Baking starts at #4; Amish and Antiques each
number a requirement twice).

Tests: 117 passing. goals.test.js "pending transfers" failed once under disk
load (a 7.8s run against the 10s limit) and passed on three re-runs — flaky,
unrelated to this work.

Not built: the apply step. Open decision for it: what happens to in-progress
enrollments when nearly every badge has changed.

### 2026-11-30 — Refresh step 1: parser reads the new site layout

parseScrapedTexts.js now reads CU's flat layout, in three variants:
- range — "Complete requirements #1-5 and choose four more. (Nine total)".
  Each level gets only the rows that FIRST become required there, so
  importBadges.js keeps working unchanged (it stores per-level deltas and
  derives picks as totalRequired − starredCount). Everything past the ladder is
  the shared optional pool. Warns when the page's stated total doesn't add up.
- all — "Do all requirements listed below"; levels the badge isn't offered at
  are read from the prose note ("not offered to Preschool and Level 1").
- unstructured — a numbered list with no Instructions block (Etiquette). Rows
  come back unassigned with a warning rather than a guessed level split.
After the first numbered row nothing is a section header, so inline notes like
"Level 2: What training do you need?" stay inside their requirement.

stripLevelRef hoisted to server/scripts/lib/ (the two private copies had
drifted) and extended: the LIVE site still carries "Do Level 1 #2. Where
does…" in U.S. Government #4, plus level nicknames ("Do Eagle requirements…").

scrapeCuBadges.js gained --mode=snapshot: fetch every badge page (862 targets)
into CuriosityUntamed/raw-YYYY-MM-DD/ and nothing else. Resumable; stops after
three unauthorised pages in a row.

Verified: 19 new tests (99 total passing); old vs new parser give identical
output on all 217 cached old-layout pages; the scraper's HTML extraction was
run in-browser against two live new-layout pages and yields clean lines.
Not yet built: the edition-aware diff report, and the apply step.

Known limit of our data model, not the parser: CU lets a kid use any
higher-level requirement as an optional. We only offer the pool past #7.

### 2026-11-30 — Review, refresh plan, award sheets

**Correction to the three entries below.** `../CuriosityUntamed/badges.json`
(scraped 2026-03-04) holds Woodworking in CU's OLD layout: per-level sections,
starred requirements, text like "Do Preschool requirements 1 & 2. Find ten
things…". So our data was never invented or mangled — it was the previous
edition, captured correctly by parseScrapedTexts.js + importBadges.js. CU has
since moved the site to a new layout (one flat list, "Complete requirements
#1-N and choose K more", no stars) and rewrote some badges while doing it.
Migration v100's comment now says this. The fix itself stands: it installs the
current edition.

Review fixes:
- seed/badge-library.json patch rebuilt in place — the earlier one re-sorted
  the whole file (9,238-line diff); now 170 lines.
- Server tests: 80/80.
- Open, not fixed: teaching-cache keys are positional (sort_order /
  req_number) and will break on any refresh — should key on a text hash.
  Award task lists are cumulative AND each level opens with "Complete all
  <previous level> requirements", so that line is redundant in app and print.
  short_text exists on only 56% of required and 41% of optional rows, and no
  script in the repo generates it.

Sitemap audit (public, no login): 868 slugs on the site vs 831 here. 42 not in
ours — 11 are certificate pages, so ~30 real new badges. 5 of ours are gone
or renamed.

Print: requirement rows now show short_text in bold with the full text beneath
(description alone where there is no short_text), matching the app's
stepNameDesc(). New `--guide doodle` — an original notebook-doodle kid with a
shrug pose — and dry asides for Daniel's Astronomy pages.

Awards: `--badges discovery,liberty,…` in worksheet mode. A port of
services/awardSteps.js reads the seed; each award_type has its own page —
area rows (Discovery), badge-art tiles (specific_badges, composite), a tally
grid (count_at_level), cumulative grouped checklists (task_list), and a
record log for the parent-confirmed ones.

### 2026-11-30 — Full-library diff vs the live site: we are running a stale snapshot

> **Corrected later the same day — see "Review, refresh plan, award sheets".** "The parser did not produce our data" is wrong — it did, from the old layout, via CuriosityUntamed/badges.json.

Logged into Curiosity Untamed and diffed all 831 badges against the live pages
(authenticated fetch from the browser, normalised text hashes both sides).

Findings:
- The site uses ONE layout nearly everywhere: "Instructions:" listing levels as
  "Complete requirements #1-N and choose K more", then a flat, unstarred list.
  39/40 sampled clean badges and 27/28 suspects. Zero star markers anywhere.
- parseScrapedTexts.js cannot read that layout (pattern A wants the count
  before the word "requirements"; stars are its only required/optional signal).
  It therefore did NOT produce our data — something else did, and did it well.
- 189 badges are byte-identical to the live page once the teach boilerplate is
  excluded and duplicate rows deduped.
- The teach requirement differs on ~657 badges: our copy carries a trailing
  "If for some reason you cannot teach ... choose an additional 2 optional
  requirements instead." that the site no longer has.
- scraped_at is 2026-03 (721 badges) and 2026-05 (125). The snapshot is six to
  nine months old and CU publishes new/edited badges monthly. Sampled drift:
  911 Memorial site has 2 requirements we lack; Kindness has grown 24 -> 52;
  Mathematics shrank 48 -> 13 (ours is a strict superset of the site's 13).
- req_number offsets vs the printed badge are internal only — req_number
  appears nowhere in client code, so no action.
- The 7 "bloated" badges are not broken: they are "do all requirements" badges
  whose list is duplicated per level, and enrollment dedupes by text.

Conclusion: the library is sound but stale. The actionable list stays the ~20
badges with cross-reference text; the rest is a refresh problem, not a repair
problem.

### 2026-11-30 — Woodworking badge repaired (seed + migration v100)

> **Corrected later the same day — see "Review, refresh plan, award sheets".** The parser diagnosis below is wrong. The parser read the OLD page layout correctly; the site changed layout afterwards.

Root cause found in server/scripts/parseScrapedTexts.js. Woodworking's source
page uses the "Instructions:" layout — a bulleted list of levels followed by
one flat, unstarred list of 20 requirements. The parser fails it three ways:
the leading "* " breaks the `^(Preschool|Level N|Optional)` header anchor;
pattern A wants the count BEFORE the word "requirements" ("Do three
requirements") but the page says "Complete requirements #1-3"; and there are no
"*" star markers, which is the parser's only required-vs-optional signal. The
parser only copies text, so the invented prose came from an earlier import or a
merge, not from this scrape.

Fix applied to seed/badge-library.json and as migration v100:
- 7 required rows (real #1-#7), one per level ladder step, giving totals
  3/5/7/9/11/14 — matching the printed instructions exactly.
- Optionals renumbered in place +4 (4-16 -> 8-20) so
  badge_optional_requirements.id stays stable; task_steps FK to it. Text was
  always verbatim correct.
- level_opt_counts 0,1,2,3,4,7 -> 1,2,3,4,5,7.
- Required rows carry no FK, so they're replaced outright. Existing
  enrollments keep the steps they were created with.
Verified on a fixture DB through the real runMigrations, including a second
pass for idempotency.

Teaching content: dropped the "Eagle requirements" entry (taught a chain that
does not exist), rekeyed the rest to the new numbers, and wrote the entry for
real #6 — the capstone the old data was missing entirely.

Remaining: 20 badges still carry cross-reference text (40 rows) and 7 are
bloated. All 27 have a source_url, so they can be re-scraped once the parser
learns this page layout.

### 2026-11-30 — Woodworking badge data is corrupt; worksheet wasn't cumulative

> **Corrected later the same day — see "Review, refresh plan, award sheets".** Nothing here was corrupt or invented. Our rows were a faithful copy of the badge's previous edition.

Brian supplied the real Woodworking badge. Real shape: one flat list of 20
requirements, level sets how many of #1-N are required and how many to pick
from the rest. Our import split it correctly on the optional side (real #8-20
became optReqs 4-16, text verbatim) but mangled the required side: 17 rows
where there should be 7, only #1/#2/#3/#7 verbatim, real #6 (plan, build and
finish from your own design, with materials list, budget, cutting plan and
timeline) missing entirely, and the gaps padded with invented bridging text
plus "Do Level N #M" chains. "Do Eagle requirements 1 & 2 & 3" is the importer
failing to resolve Eagle = Level 4.

Library scan: 21 badges (2.6%) carry cross-reference text, 48 of 7,253 rows.
Woodworking is the ONLY badge with the off-by-one pick counts (0,1,2,3,4,7
instead of 1,2,3,4,5,7 — 605 badges have the correct pattern). 7 badges are
bloated (>12 required rows; Event Planning has 54). 3 badges have an optional
pool that is never offered. ~28 suspect badges in total; the other ~818 look
structurally sound.

Fixed in scripts/badge-handbook.mjs: required steps are now CUMULATIVE up to
the enrolled level with dedupe by normalised text, matching what
server/src/routes/badges.js already does at enrollment. The worksheets sent
earlier under-reported badly — Brian L5 showed 2 required steps instead of 17,
Daniel L3 showed 2 instead of 8.

### 2026-11-30 — Per-person voice, guide and style

Three independent knobs on the teaching pages, only one of which forks the
content cache:

- `--voice` (tier + tone) is part of the cache key — keys can be suffixed
  `@adult+wry`. Reading level already exists in the codebase as `aiTier` on
  BADGE_LEVELS, so voice derives from the badge level.
- `--guide kitten --guide-name Pip` draws a character beside an entry's
  `asides` at render time, so swapping the animal invalidates nothing.
- `--style plain|comic|textbook|scientific` is pure CSS. `{{name}}` and
  `{{guide}}` are render-time tokens.

Wrote Brian's Level 5 Woodworking (9 entries, wry, scientific style) — including
a page that unpacks "Do Eagle requirements 1 & 2 & 3" into the real flattened
list, since Eagle is Level 4 and the chain runs down through Level 1. Ellie's
Horses rewritten with Pip the kitten and name greetings, comic style.

Estimated generation cost on Opus 5.5: ~$0.06 per requirement, $0.20–0.50 per
document, ~$17/year for the whole family. Cached per requirement, so a second
kid printing the same badge at the same level costs nothing.

### 2026-11-30 — AI teaching pages behind the checklists

Worksheets can now carry AI-written learning pages after the checklist, via
`--teach seed/badge-teaching`. Content is cached per REQUIREMENT
(`req:<badge>:<level>:<sort_order>` and `opt:<badge>:<req_number>`), not per
sheet, so a kid's chosen picks just assemble entries that already exist.

An entry holds prose, inline SVG figures, idea lists, local place lists with a
"checked on" stamp, and fill-in sketch boxes. Two worked examples written:
Astronomy L3 for Daniel (2 checklist pages becomes 13) and Horses L1 for Ellie
(1 becomes 5), with real Central Florida observatories, planetariums and dark
sky sites.

Fixed: `html, body` carried the screen-preview desk colour into print, leaving
a solid grey block over the unused tail of every worksheet's last page.

## Session Start: 2026-11-29 21:15 EST (evening)

### 2026-11-29 — 6-up stacked, area booklets, paper sizes

6-up now stacks like the 9-up did: badge on top, area, title, description
below, nothing floated beside the art. Sized so the longest description in the
library (382 chars) still prints whole — no truncation anywhere at 6-up.
156 A5 pages, 78 sheets.

`--area "Discover the Outdoors"` prints one Area of Discovery as its own
booklet (16 pages, 8 sheets), `--no-type` drops the category line that's
redundant once the whole booklet is one area, and `--mono` drops the colour.
All eleven areas as separate booklets come to 184 pages / 92 sheets — 14
sheets more than the single book, for something a kid can actually carry.

`--paper half-letter` (and `letter`, `a4`) for printers that don't do A5; two
half-letter pages fit on one US Letter sheet.

**Files changed:** `scripts/badge-handbook.mjs`

### 2026-11-29 — Catalogue densities, and sheets with the choices already made

Counters came off the catalogue entries — badge, title, description only — and
the grid gained 8-up and 9-up. 9-up (3×3, image on top, name centred) is the
pick: 112 A5 pages, 56 sheets, and the worst-case badges still fit whole.
6-up is 156pp, 8-up 124pp.

Worksheet mode now takes `--picks slug:4,5,7` and `--lines N`, so a sheet can
be printed with the optional requirements a kid already chose in the app,
printed in full rather than abbreviated, with ruled lines under each one to
write on. A Level 2 badge comes out at about one side; a Level 5 badge with
seven picks fills one sheet front and back.

**Files changed:** `scripts/badge-handbook.mjs`

### 2026-11-29 — A printable A5 badge handbook

Brian wanted the 823-badge library on paper — an A5 book, printed both sides —
and mostly wanted to know how fat that book would be before committing to it.

`scripts/badge-handbook.mjs` builds it. Every page is a fixed 148×210mm box, so
the page count is known before anything reaches a printer: 2-up 428pp, 4-up
224pp, 6-up 156pp, 12-up 88pp (contents + A–Z index + padding to a multiple of
four included). Binding margin alternates recto/verso, running heads and folios
sit on the outside edge, and each Area of Discovery gets its own hue and starts
a fresh page.

Density changes what an entry says, not just its size: 2-up carries the
description plus what every level asks for, 4-up and 6-up carry the description
and a Level/Pick table, 12-up is a picture index. 6-up is the sweet spot —
78 sheets, still readable at 6.9pt with the full description.

`--mode worksheet` is the other half: a kid picks badges and a level and gets
one A5 sheet per badge — the required items, the optional pool with checkboxes
and the right "pick 3 of these" count, and a finished-on/checked-by line.

Verified by rendering through headless Chrome: the PDFs come out A5 at exactly
the predicted page counts, and the worst-case badges (longest descriptions,
longest names) fit without clipping at every density.

**Files changed:** `scripts/badge-handbook.mjs` (new), `.gitignore`

## Session Start: 2026-10-13 15:05 EDT (afternoon)

### 2026-10-13 — Kid's claude terminal: binary missing

`claude` in a kid's container died with `/tmp/claude: line 2:
/home/coder/.npm-global/bin/claude: No such file or directory`. The model-pinning
shim was fine; the binary it hardcodes was gone from the container layer.
Fixed by the existing parent-facing Reset Claude Container button (Settings →
kid), which force-removes the container so the next terminal open rebuilds it
from the image — workspace and `.claude` auth volumes survived. Image itself
was healthy, so no rebuild needed.

**Files changed:** none (diagnosis only)

## Session Start: 2026-09-02 16:19 EDT (afternoon)

### 2026-09-03 — Moving money between goals

There was no way to do it. A kid changing their mind about what to save for had
to withdraw goal A to Checking, wait two days, then fund goal B — three steps
and a cooling-off period for something that never leaves the goals account.

Wrong on principle too: the wait exists to slow impulse SPENDING, and swapping
from one goal to another is still saving. So goal-to-goal is instant, writes no
ledger entry and no escrow row — the account balance does not change, only two
saved_cents values swap. No loophole: reaching actual spendable money still
means withdrawing to Checking, which still waits.

Rides on the existing fund endpoint via `from_goal_id` rather than a new route.
Dropping a source goal back under its target clears reached_at, so a later
re-reach gets stamped afresh.

"Take some out" now asks where first, because the destinations differ so much
and the popover's own labels have to say which is happening: another goal reads
"Straight away — it's still saved", Checking reads "Money to spend — waits 2
days first". It skips straight to Checking when there is no other goal to
offer.

80 server tests. Verified end to end: $10 out of Switch game into Watch landed
instantly, goals account stayed at $31.00, no pending row, no transaction row,
activity reads "Moved $10.00 from Switch game to Watch".

**Files changed:** `server/src/routes/goals.js`, `server/tests/goals.test.js`,
`client/src/components/bank/GoalsPanel.jsx`

### 2026-09-03 — Goals panel stacks on narrow

Everything on the goals panel was a single flex row, so at 375px the "Not in a
goal yet" description was squeezed into a ~90px column beside the button, and
the goal card crammed name, money, pacing, percent and two buttons into two
cramped lines.

Both now stack below sm and keep the wide layout above it. A goal card on a
phone reads: name, then the money, then the bar, then pacing + percent, then
the two buttons sharing a final row. Measured at 375px and 1024px — no
horizontal overflow at either, and the desktop layout is byte-for-byte the
arrangement it had before.

The reached-goal card got the same treatment; it was not asked for, but it is
the sibling card and would have cramped identically.

**Files changed:** `client/src/components/bank/GoalsPanel.jsx`

### 2026-09-03 — Goal pacing: drag the weekly amount, not the date

Replaced the "want it by" date picker with a slider for how much a week, and
the readout tells them the consequence: "5 weeks to go — you'd have it about
Oct 8." Picking a date asked the kid to commit to the one number they don't
control; the weekly amount is the one they do.

A date is still what gets stored, so nothing changed in the schema or in the
goal card's own display — it is derived from the slider rather than typed.
Editing an existing goal recovers the implied weekly figure from the date
already on it, so the slider opens where the goal actually stands.

Slider runs $3 to HALF the goal's PRICE, capped at $50. Sizing it off the
REMAINDER was wrong: the range shrank every time the kid saved, so the same
goal offered a smaller weekly maximum each week — the control moved under
someone who had done nothing but the right thing. Half rather than all of
it because a goal you can finish in one week isn't really a goal — the
two-week floor keeps the slider honest; the cap stops a $500 goal offering a
kid $250 a week. Everything snaps to 25c.

The floor still collides with tiny goals — half of a $5 goal is $2.50, under
$3 — so where there is nothing left to choose the slider gives way to a plain
sentence rather than a control that cannot move.

Editing was also re-seeding over the pace recovered from the goal's existing
date, every time the form opened, so the slider never showed where the goal
actually stood. Auto-seeding is now for NEW goals only.

The goal readout in the money popover moved to the FLOOR of the drop zone,
inset 46px/42px so it clears the 25px soft border instead of running under it.

The goal ROW now says what the form said, on two single lines: "$11.00 of
$50.00 · $39.00 to go" and "$10.00 a week · 4 weeks to go — about Oct 1".

That weekly figure needed a column (v100, goals.weekly_cents). It cannot be
recovered from the target date: $10 a week against $39 remaining rounds up to
4 weeks, and dividing back out gives $9.75 — close enough for pacing, wrong
enough to contradict the slider the kid just dragged. Goals made before the
column exists fall back to the derived figure, which is why Switch game reads
$5.31 a week while Watch reads the $10.00 that was actually chosen.

One bug caught while testing: the seed ran once on mount, before the price
existed, so a new goal opened pinned at the 25c floor — "320 weeks to go",
which reads as broken. It now re-seeds toward roughly ten weeks as the price
is typed and stops the moment the kid drags it; past that the number is
theirs.

Verified the round trip: slider at 1750 stores 2026-10-08, five weeks to the
day. 75 server tests still pass (this is client-only).

**Files changed:** `client/src/components/bank/GoalFormModal.jsx`,
`client/src/hooks/useGoals.js`

### 2026-09-03 — Goals is not a fixed split; the kid picks

Goals accounts no longer appear under SUB-ACCOUNT SPLITS. A parent-set 10%
off the top would land in the goals account's unassigned pool claimed by
nothing, which is the opposite of the point. Filtered out of both split
surfaces (UnifiedBankDialog, RecurringRuleForm) and out of
buildDefaultAllocations; the server refuses an allocation aimed at a goals
account rather than silently doing the wrong thing with it.

In its place, the receive flow always offers the goal step: after a
currency-work kid counts and claims a deposit, the goal list opens and they
put in whatever they like, no amount required, looping back to the list until
they say they're done. Gated by construction to receiving + currency work,
since a pending deposit only exists for those — bypass creates no pending
deposit, and plain transfers never touch this path.

Found a bug doing it: the goal prompt never fired at all. The panel MOUNTS in
response to the prompt (the page switches to the goals account first), so on
its first render the token was already set and `goals` was still an empty
array mid-fetch — a token-only dependency list checked once, too early, and
never again. Now keyed off a ref and re-checked as the goals arrive.

75 server tests pass. Verified the whole flow in the browser: deposit ->
count -> Savings split -> goal list opens -> $5 into Watch -> list returns
with Watch at $10.00 of $50.00.

**Files changed:** `client/src/components/bank/UnifiedBankDialog.jsx`,
`client/src/components/bank/RecurringRuleForm.jsx`,
`client/src/components/bank/CurrencyWorkNotice.jsx`,
`client/src/components/bank/GoalsPanel.jsx`, `server/src/routes/accounts.js`,
`server/tests/goals.test.js`

### 2026-09-02 — A goals account can never go negative

Made the invariant a property of the data rather than of remembering to check.
Migration v99 rebuilds accounts with `CONSTRAINT goals_never_negative CHECK (type
!= 'goals' OR balance_cents >= 0)`. Other types are deliberately unconstrained —
a parent is allowed to overdraw those on purpose.

The migration refuses to add the constraint if any goals account is ALREADY
negative, warning instead: the rebuild's INSERT would fail and take the database
with it, and clamping the balance would silently invent or destroy money.

The hole that prompted it: `recurringRuleService.runTransferForDate` debited with
no guard at all, so a recurring transfer out of a goals account would have driven
it through the invariant every week with nobody watching. It now checks the
unassigned pool (or plain balance, for other types) and skips the occurrence with
a console warning rather than corrupting — a rule that visibly did not run beats
silently draining a kid's goals.

Correction to the previous entry: manual_adjustment is NOT an escape hatch for
going negative. It sits in the isCredit list and amount_cents is positive-only, so
it can only ever ADD. The comment and test name claiming otherwise were wrong and
are fixed.

73 server tests pass, including two that assert the constraint bites on a raw
UPDATE and that other account types are still free to go negative. Verified live:
`UPDATE accounts SET balance_cents = -100 WHERE type='goals'` is rejected on the
dev DB.

**Files changed:** `server/src/db/migrations.js`, `server/src/db/schema.sql`,
`server/src/services/recurringRuleService.js`, `server/src/routes/accounts.js`,
`server/tests/goals.test.js`

### 2026-09-02 — Overdrafts, taking money back out, and a lying balance

Three things off the back of testing the goals account.

**Overdrafts: refused for kids, warned-about for parents.** A kid cannot spend
money that isn't there — that is the whole lesson. A parent can, because
recording money already spent sometimes means going negative on purpose; the
dialog shows a live amber warning naming the shortfall as they type, so it is a
choice rather than a surprise. Kids get the same check in red. manual_adjustment
stays unguarded either way.

The GOALS guard binds parents too, unlike the overdraft rule. An overdrawn
account is a negative number that still adds up; a goals account below the sum of
its goals does not — every goal on the page would claim money that isn't there.

The goals invariant itself was already holding: the $7 transfer out of Goals that
looked wrong was legal, because unassigned was exactly $7 at the time.

**"Take some out" per goal**, using the same counting popover as putting money in,
with the goal as the source and its saved amount as the ceiling. It routes through
the withdraw endpoint, so the cooling-off period applies instead of being bypassed
by a plain transfer — which was the only way out of a goal before.

**A parent waits like everyone else**, and can then skip it: `release-now`, parent
only, behind a confirm that names the remaining time. Deliberately a second act
rather than a flag on the withdrawal — the decision gets made in front of the
countdown, not before it starts.

**The balance was lying.** A rejected transaction left its optimistic Dexie write
in place and counted on "the next refresh" to tidy up, so the card showed a
balance that never existed next to a toast saying the move failed. Both optimistic
paths (useOfflineBank AND UnifiedBankDialog, which each keep their own copy of the
logic) now re-pull from the server on a 4xx via `offline/reconcileBank.js`. The
sync engine also stops retrying 400/404/422 three times — the server will not
change its answer, and a non-empty queue blocks the pull that would fix the cache.
This was the "it then just now undid the $5 transfer" — it was self-correcting all
along, just minutes later.

71 server tests pass.

**Files changed:** `server/src/routes/accounts.js`, `server/src/routes/goals.js`,
`server/tests/goals.test.js`, `client/src/offline/reconcileBank.js` (new),
`client/src/offline/syncEngine.js`, `client/src/offline/hooks/useOfflineBank.js`,
`client/src/components/bank/UnifiedBankDialog.jsx`,
`client/src/components/bank/GoalsPanel.jsx`, `client/src/api/accounts.api.js`,
`client/src/utils/formatCents.js` (import only)

### 2026-09-02 — Goals account: built, server + client

Migration v98. `accounts.type` gains 'goals' and `transactions.type` gains
'interest' — both CHECK constraints, so both tables were rebuilt the way v8 did
for tithing→charity. New `goals` and `pending_transfers` tables; five new columns
on accounts for the two settings a parent fixes at creation (interest_bp +
interest_period, cooldown_seconds) and the two the service keeps (interest_anchor,
low_water_cents).

`goalsService.js` settles interest and cooling-off periods LAZILY ON READ, like
recurringRuleService and assignmentRotation — no cron. It catches up every closed
period, compounding, so a box that was off all weekend still pays correctly.
Interest is paid on the LOWEST balance the period saw: `noteLowWater()` runs after
every mutation touching a goals account, so a Wednesday withdrawal costs the whole
week's interest without any extra UI saying so.

Escrow: an early withdrawal debits the goals account and writes its transfer_out
immediately, then parks the money in `pending_transfers` until `execute_at`. That
is what stops the same dollars being spent twice mid-wait. Reaching a goal skips
all of it and releases instantly.

The invariant that needed guarding: a goals account's balance is spoken for by its
goals, so a plain transfer/withdraw out of one is capped at the unassigned pool —
otherwise the goals would claim more than the account holds.

Client: GoalsPanel + GoalFormModal + a pick-a-goal dialog, and MoneyPopover gained
three optional props (`goal`, `exchangeLabel`, `setAmountLabel`) rather than a
third mode — filling a goal IS the existing count-out-an-amount interaction with
the destination named, so it rides on `onSetAmount`. Receiving a deposit now
offers the goal picker once the money lands.

Three real bugs found by actually driving it, not by the tests:
- `useGoals` never re-armed its `mounted` ref on StrictMode's remount, so the
  panel said "Loading goals…" forever.
- GoalFormModal stayed mounted, so `useState(goal?.name)` ran once and every edit
  after the first opened blank. Now keyed + conditionally mounted.
- Giving up on a goal closed it, which took its countdown card away with it — the
  copy promises you can change your mind, and there was no way to. Added a
  panel-level strip for orphaned pending transfers, and cancelling one now
  REOPENS the abandoned goal rather than dumping the money in the pool.

64 server tests pass. Dev DB backed up to data/family.db.bak-pre-goals-* before
the table rebuilds; row counts verified identical after.

**Files changed:** `server/src/db/migrations.js`, `server/src/db/schema.sql`,
`server/src/services/goalsService.js` (new), `server/src/routes/goals.js` (new),
`server/src/routes/accounts.js`, `server/src/app.js`, `server/tests/goals.test.js`
(new), `server/tests/setup.js`, `client/src/hooks/useGoals.js` (new),
`client/src/components/bank/GoalsPanel.jsx` (new),
`client/src/components/bank/GoalFormModal.jsx` (new),
`client/src/components/bank/MoneyPopover.jsx`,
`client/src/components/bank/AccountCard.jsx`, `client/src/pages/KidBankPage.jsx`,
`client/src/api/accounts.api.js`

### 2026-09-02 — Goals account: mockups on a design canvas

Five artboards for the Goals account, matched to the real app's tokens (indigo
#6366f1 ramp, border-2/rounded-xl cards, mono #15803d money, the app's existing
gray-200 track / green-500 progress fill, MoneyPopover's 25px soft zone borders):
account view, pick-a-goal list, drag-money fill, parent setup modal, kid goal
modal (add/edit tweak). Each carries a dark-mode toggle.

Filling a goal is TWO screens, not one: the modal is a list of goals, the kid
picks one, then the standard two-zone drag panel opens with that goal as the
destination, and finishing returns to the list until they say they're done.
Cramming goals into the drag panel's bottom zone was the first attempt and it
fought the existing component.

Two things the mockups decided: the cooldown countdown lives ON the goal it came
from (plus a one-line countdown on both account cards), and the cancel button
reads "Keep it saved" — changing your mind should be the easy path. Reaching a
goal gets no countdown at all; the absence IS the reward.

Noted while drawing: CurrencyDisplay uses text-green-700 with no dark: variant,
so every balance in the app sits at roughly 2.8:1 on gray-800. The mockups use
#4ade80 in dark instead.

**Files changed:** `WORK_LOG.md` (mockups live on the canvas, not in the repo)

### 2026-09-02 — Goals account: design settled, not yet built

Scoped a new `goals` account type for kids. Settled: goals live as rows inside a
single goals account (not one account per goal); cooldown transfers debit the
source immediately and hold in escrow; reaching a goal releases money instantly,
cooldown applies only to early exits; interest is a parent-set rate on the
period's LOWEST balance, so a mid-week withdrawal costs the whole week.

Notes for the build: `accounts.type` CHECK needs a table rebuild to add 'goals'
(same move as v8 tithing→charity). No cron exists in this codebase — recurring
rules and assignment rotation resolve lazily on read, so maturing cooldowns and
posting interest should too. `MoneyPopover`'s `receiveMode`/`receiveAllocations`
already does drag-the-coins-into-buckets, but today's allocations are parent-set
and validated to the exact cent; goal-filling is kid-chosen and free-form.

Open: the pending-deposit ceremony only fires for `require_currency_work` kids,
so non-currency-work kids have no deposit moment to hang "fill a goal?" on.

**Files changed:** none yet

## Session Start: 2026-08-21 09:49 EDT (morning)

### 2026-08-24 — Container timezone was Denver; family is Eastern

The family panel read "Updated 12:08" at 2:08 PM Eastern. 18:08 UTC is 12:08 in
America/Denver, which is what docker-compose set TZ to. Changed to
America/New_York.

Not cosmetic. `localDateISO()` is the container's LOCAL day and it drives chore
log rollover, streakService, badge-step streaks in userTasks, assignment
rotation period keys (daily flip and the Sunday weekly boundary),
recurringRuleService's missed-date scan, and claude daily usage. On Denver time
an Eastern family's midnight landed at 2 AM local, so every daily boundary in
the app was two hours late. There is no per-family timezone column, so the
container env is the single source of truth.

Needs `docker compose up -d` rather than a restart -- the README notes a
restart reuses the old environment block.

**Files changed:** `docker-compose.yml`

### 2026-08-24 — TRMNL family panel in the bottom-left cell

Sarah's cell was always "All clear", so the bottom-left slot is now a family
panel: date in the header band, allowance countdown + who has not picked up
their money in the middle, "Updated <time>" pinned at the bottom. It reuses the
existing cell anatomy exactly, so all six headers measure 66px and every footer
sits 8px off the floor.

Payload gains `fam { date, updated, allowance_in, unreceived }` (1054 bytes of
the 2000 cap). `updated` is stamped at PUSH time, not render time -- TRMNL
re-renders on its own schedule, so a render-time clock would report when the
image was drawn rather than when the data was fetched, and after this week that
distinction is the whole reason for showing it.

Dates are formatted from hand-written month/day arrays rather than
toLocaleDateString: production is node:22-alpine and its ICU build cannot be
relied on to carry locale data.

`unreceived` counts EVERY pending_deposit, not just type='allowance'. Recurring
allowances land as type='allowance' but manual ones are 'deposit', so filtering
would have silently hidden real money owed. (recurring_rules.type is separately
CHECK-constrained to deposit/transfer -- tripped over that while seeding.)

Grid rows are now driven by kids alone, min 2, with the panel owning the last
left-column slot. For a 2+4 family that means Brian top-left, panel bottom-left,
Sarah off the grid. It adapts: at 5 kids the grid grows to 3 rows and Sarah
reappears in the freed slot.

**Files changed:** `server/src/services/trmnlService.js`,
`server/trmnl/dashboard.liquid`

### 2026-08-24 — TRMNL grid: grown-ups down the left column

Was row-major, so a 2-grown-up family read Brian|Sarah|Daniel / Ellie|Charlie|
Mikey. Now grown-ups fill the LEFT column top to bottom and kids fill the other
two columns in order: Brian|Daniel|Ellie / Sarah|Charlie|Mikey. Row count is
max(grown-ups, ceil(kids/2)).

Done in the TEMPLATE rather than by reordering `users` server-side, which would
have been the cleaner place for it — prod still has not been deployed, so a
server change would not have shown up on the panel.

Deliberately avoids `users | where: "is_parent", false` and `array[variable]`:
both differ across Liquid engines, and this file has already been bitten twice
by Ruby Liquid disagreeing with liquidjs (`divided_by` integer vs float,
`nil != ''`). Each cell instead scans `users` counting matches — only constructs
both engines agree on, and six people is nothing to scan.

Verified placement across shapes: 2+4 gives the requested grid; 1 grown-up
leaves bottom-left empty; 2+5 spills the 5th kid to a third row. A family with
no grown-up would empty the left column — documented, not coded around, since
you register FamilyDash as a parent. Layout mechanics survived the restructure:
rows 379/379, every cell fills, 8px below each activity line, assignments at
offset 0 from centre.

**Files changed:** `server/trmnl/dashboard.liquid`

### 2026-08-23 — Scheduled TRMNL push; device check-ins are the other half

Built the scheduled push. `startTrmnlScheduler()` in trmnlService pushes every
family with a webhook every TRMNL_PUSH_INTERVAL_MS (default 10m), plus once at
boot so a deploy refreshes the panel. Started from server/index.js, NOT app.js —
the tests import app.js and must not spawn a timer (verified: 41/41 pass with no
[trmnl] line).

It FORCES the push. First cut let the 5-minute throttle apply, and at a 3s test
interval only the boot push got through — every tick was swallowed. A timer is
already rate-limited by its own interval; the throttle is there to stop repeated
Dashboard loads spamming the webhook. Verified against a local fake webhook:
boot push + a hit exactly every interval, and a clean no-op when no family has a
webhook configured.

Brian's check-in log explains the "days out of date" better than the device
alone does. On 08-22 our pushes stopped at 10:40 UTC (no more Schedule events),
and the device did not check in until 15:22 UTC — so the screen it collected was
built from data ~4h40m old, even though that check-in SUCCEEDED. That is the gap
the scheduler closes.

The device side is still wrong and is not ours: battery 83-84% (rules out
low-power sleep), every check-in that happens does deliver, but there are only
1-3 check-ins a day against a 20-minute setting (~45 expected). Firmware went
1.8.13 -> 1.8.14 at 15:17 on 08-21, right at the start of the sparse window.
Timezone of the 22:00-07:00 sleep window is still unknown and worth pinning down.

**Files changed:** `server/src/services/trmnlService.js`, `server/index.js`

### 2026-08-23 — Diagnosis: TRMNL X shows stale screens (device not checking in)

Website preview current, device days behind. Split into three stages:

  1. FamilyDash -> TRMNL webhook. HEALTHY. Brian's activity log shows "Refresh
     scheduled" entries at 10:30/10:35/10:40 — that 5-minute spacing is our own
     THROTTLE_MS, so pushes are landing.
  2. TRMNL renders the screen. HEALTHY — those same log lines ARE stage 2, and
     "Already scheduled sooner" means a refresh was already queued.
  3. Device fetches. BROKEN. "hardware last ping about 21 hours ago" against a
     20-minute refresh rate, which should be ~72 pings/day. Device-side, nothing
     in this repo can affect it.

Separate real gap found on our side: `pushToTrmnl` has exactly ONE caller,
GET /api/dashboard. No cron, no interval. So TRMNL only ever learns about new
data when a parent happens to open the Dashboard page, and even then at most
once per 5 minutes. Once the device is checking in again, the panel will still
only be as fresh as the last dashboard load. Offered a scheduled push; not built
yet.

Also worth checking: the TRMNL sleep window is 22:00-07:00 and Brian does not
know which timezone it is in. Our container is America/Denver (UTC-6 in summer);
if the TRMNL account is on UTC, that window is 16:00-01:00 local — asleep all
evening, awake overnight.

**Files changed:** none (diagnosis)

### 2026-08-22 — TRMNL: cell content was not filling the row on the device

Reported from the real TRMNL preview: activity line floating with a gap beneath
it, assignments not centred. One root cause, and it was my `height:1px` on the
<td>. That trick relies on a child's `height:100%` resolving against the row's
USED height — Chrome does that (which is why local previews looked right), but
TRMNL's renderer does not. There the cell div collapsed to content height, so
`margin-top:auto` had no slack to push into and the chore zone had none to
centre in. Both symptoms, one cause.

Fixed by giving each <td> an explicit `height:<100/rowcount>%`. A real
percentage resolves against the table's definite height, so the child gets a
proper basis, and it still splits rows evenly (that was measured back when
`height:100%` was found to dump all surplus into row 1).

Then removed the badge zone's 149px reservation. It existed only because row
height used to come from content demand, so every cell had to demand the same.
With an explicit per-row share that is no longer true, and the reservation was
actively harmful: it pushed assignments below the middle for any kid with one
badge row, and raised minimum cell demand 244px -> 325px (what would overflow
first on a 3-row grid).

Verified on a 6-person production-shaped payload: rows 379/379, every cell fills
its row, constant 8px below each activity line, and the assignments measure
offset 0 from the true middle of the gap in every cell.

**Files changed:** `server/trmnl/dashboard.liquid`

### 2026-08-22 — TRMNL: activity line could render blank; assignments stacked

Reported as "the latest activity doesn't load". Real bug, in the markup: the
line tested `{% if u.latest != '' %}`, and in Liquid `nil != ''` is TRUE — so a
null or missing `latest` skipped the em-dash branch and emitted a completely
empty line. Empty string was fine (dash); nil was not. Now tests `== blank`,
which covers nil, '' and whitespace. Verified all four cases: present, '', null,
key-absent — the last three all give the dash.

Assignments now STACK instead of sitting side by side with a bullet.

Checked the layout as asked, and it holds: 5 users -> rows 379/379, activity
visible and unclipped in every cell. Also pushed it to 7 users (3 rows, 327px
each) — the chore zone shrinks to its 62px floor and nothing clips, so the grid
degrades gracefully rather than eating the activity line.

**Files changed:** `server/trmnl/dashboard.liquid`

### 2026-08-21 — Fix: the parent showed up under Assignments

Reported from production. Cause: the page and the rotation both filtered on
`role = 'kid' OR chores_enabled = 1`, copied from Common Chores where including
a chore-doing parent IS the point. Brian's parent account has chores enabled, so
it got a column and sat in the rotation order.

Replaced with explicit opt-in. Migration v97 adds `users.assignments_enabled`,
nullable: NULL means "decide by role" (kids in, grown-ups out), so a new kid is
included automatically and a new parent is not, without anyone touching it. An
explicit 0/1 overrides — that is what the new People modal writes.

The predicate is exported ONCE as `PARTICIPANT_SQL` and used by both the roster
query and rotationOrder. If those two ever drift, rotation hands an assignment
to somebody the board does not draw and it silently disappears.

Opting someone out returns their assignments to the pool in the same
transaction, so nothing is stranded on a column that is no longer rendered.
GET /assignments now also returns `members`, so the board and the toggles read
from one source.

Verified against a reproduction of the prod condition (parent with
chores_enabled=1): parent reports enabled=0, still listed so they can be opted
in; toggling on adds a column and off removes it; an assignment held by someone
opted out returns to the pool; rotation order excludes them; bad payload 400;
cross-family user 404. 41/41 tests pass.

**Files changed:** `server/src/db/migrations.js`,
`server/src/services/assignmentRotation.js`, `server/src/routes/assignments.js`,
`client/src/api/assignments.api.js`, `client/src/pages/SettingsAssignmentsPage.jsx`

### 2026-08-21 — Committed + pushed; deploy handed back

`f54bf87` on main (via feat/assignments, ff-merged). 41/41 server tests pass,
client builds clean. `server/trmnl/sample-payload.json` left untracked on
purpose — it predates this session and its shape no longer matches the payload.

DEPLOY NOT DONE. Two blockers, one now cleared:
  1. CLEARED — miniserver's host key was unknown (genuine first connection, not
     a changed key; no prior entry for host or IP). Keys scanned and added to
     known_hosts. ED25519 SHA256:AfKwHz0EbOODIzUDvaJa4vpw4Un2iSexgfODeSY8U+A
  2. BLOCKING — `Permission denied (publickey,password,keyboard-interactive)`.
     There is NO ssh key on this Mac at all: no ~/.ssh/*.pub, agent empty, every
     default key path tried and missing. Only password auth remains, which is
     not something Claude does. Fix once with:
       ssh-keygen -t ed25519 -C bhogan@mac && ssh-copy-id miniserver
     After that a deploy can be run from here. Deploy is:
  git pull && docker compose up -d --build
`--build` is required — container code is BAKED at image build, so a git pull on
the host alone changes nothing. Migrations v95/v96 run automatically at boot
(db.js calls runMigrations) and are additive/idempotent.

**Files changed:** none (release)

### 2026-08-21 — TRMNL: two assignments per kid, big and centred

The chore block went from two columns of six small names to at most TWO, side by
side, bullet-separated, 22px bold, centred in the gap between the badges and the
activity line. CHORE_NAMES 6 -> 2.

The zone is `flex:1` with `min-height:62px`. The flex is what lets it soak up the
leftover height and centre in it; the min-height is what keeps every cell's
DEMAND identical, which is what actually governs row height — measured 379/379
with the zone growing to 116px in all five cells. 62px is two lines' worth on
purpose: a long pair wraps to 57px and still does not change the demand, so
wrapping cannot make the grid ragged. Checked realistic pairs — through
"Kid bathroom / Dinner Table" everything fits on one line.

**Files changed:** `server/trmnl/dashboard.liquid`,
`server/src/services/trmnlService.js`

### 2026-08-21 — Fix: Delete on an assignment did nothing

Reported as "clicking delete but it doesn't work". Server DELETE was fine (200,
row soft-deleted) and so was the handler — with window.confirm stubbed to true
the whole flow ran. The blocker was `confirm()` itself: browsers offer "prevent
this page from creating additional dialogs" after repeated dialogs, and once
ticked confirm() silently returns false, so the button looks dead until reload.
Some embedded browsers suppress it outright (relevant for HappyWeb on the iPad).

Replaced with an in-app Modal confirm. Verified with `window.confirm = () => false`
still in place: dialog appears, DELETE fires, card goes. NOTE: 9 other pages
still use native confirm() and share this failure mode.

**Files changed:** `client/src/pages/SettingsAssignmentsPage.jsx`

### 2026-08-21 — Finding: pair rotation is a round-robin, needs a "crew" model

Follow-up to the pairing finding below. Rotating PAIRS (rather than slots) does
work and is the classic round-robin: 4 kids split into two pairs in exactly 3
ways (a 1-factorization of K4), so the schedule is a 6-day cycle. Over one cycle
every kid partners each of the other three twice and does each job 3 times —
perfectly fair.

Proven by exhaustive search (46,656 combinations): ZERO schedules both alternate
jobs strictly for all four kids AND use all 6 pairings. If everyone alternates,
each kid's job is fixed by day parity, so the same pair is on Floor every even
day — only 2 pairings ever occur. Real trade-off, not a bug:
  - allow the same pairing two days running  -> max 2 days on one job
  - forbid back-to-back repeat pairings      -> max 3 days on one job

Also brute-forced all 64 ordered pools x offsets: the schedule is NOT
reproducible by independent per-slot "advance to next kid" rotations, so
per-assignment rotation pools would not deliver this either. It needs a new
concept — a crew (set of kids + set of jobs) whose arrangement is a pure
function of the day index, which keeps the existing no-cron/no-drift property.

**Files changed:** none (analysis)

### 2026-08-21 — Finding: uniform rotation can never vary who pairs with whom

Design analysis only, no code changed. Wanted: Dinner Floor + Dinner Table each
done by a pair, Daniel and Ellie always on one, Charlie and Mikey filling the
other slot — with the PARTNER varying.

Simulated it: this is impossible with rotation as built, and not because of a
bug. If two slots step at the same rate through pools of the same size, their
relative offset is invariant, so the pairing is frozen forever. Four slots
rotating daily through all four kids gives Daniel + Charlie every single day,
for good. Adding per-assignment rotation pools does NOT fix it on its own —
[Daniel,Ellie] and [Charlie,Mikey] both stepping daily is still lockstep.

The lockstep has to be broken on one side. Either pin the leads (Daniel always
Floor, Ellie always Table) and rotate only the helpers, or run the leads weekly
against helpers daily. Both give Daniel alternating Charlie/Mikey.

Blocker for either: rotation walks ALL active kids, so a slot cannot be
restricted to just Charlie and Mikey. Needs a per-assignment rotation pool
(join table, default = all kids). Also needs two rows per job, since an
assignment has one owner.

**Files changed:** none (analysis)

### 2026-08-21 — Assignments can rotate daily or weekly

An assignment can now hand itself to the next kid in Family & Chores order,
daily or weekly (weekly flips Sunday 00:00). Migration v96 adds `rotation`
('none'|'daily'|'weekly') and `rotation_anchor` — the period the current
`user_id` is correct for.

Rotation is applied LAZILY on read (`services/assignmentRotation.js`), not by a
cron. A midnight job silently skips a rotation whenever the box is rebooting,
and nothing notices afterward. Instead each read advances by however many whole
periods have elapsed, so a week offline still lands on the same kid it would
have. Called from GET /assignments and from buildDashboardPayload — the TRMNL
push may be the only thing that reads a family's assignments all day.

Verified: Sat->Sun is the only weekly flip; DST spring-forward still counts 2
days not 1; 3 weeks offline with 2 kids advanced the odd number of steps; re-run
is idempotent; `none` untouched. API: bad cadence 400, rename-without-rotation
preserves cadence, pool-return clears the anchor.

A hand-move re-anchors to the CURRENT period, not a fresh one — drop a weekly
assignment on someone Wednesday and it still moves Sunday, because "changes
Sunday midnight" is the rule.

UI: cadence picker in the edit modal (edit-only; rotation is inert in the pool
and says so), and a badge on rotating cards. Badge had to stack UNDER the name —
side by side it truncated "Dishwasher" to "D." in a narrow kid column.

**Files changed:** `server/src/db/migrations.js`,
`server/src/services/assignmentRotation.js` (new),
`server/src/routes/assignments.js`, `server/src/services/trmnlService.js`,
`client/src/pages/SettingsAssignmentsPage.jsx`

### 2026-08-21 — Assignments: weekly chore ownership, drag-and-drop

New feature, separate from daily chores by design. `assignments` (migration v95)
is family-scoped with a nullable `user_id` — NULL means the unassigned pool, and
`ON DELETE SET NULL` returns an assignment there if a kid is removed rather than
deleting the parent's definition. Ownership only: no chore_logs, no tickets, no
completion, no weekly reset. It stays with a kid until dragged elsewhere.

`routes/assignments.js` (CRUD + `/assign` + `/reorder`) mounted under
`/api/family`. Every write is family-scoped in the WHERE clause, and `/assign`
re-checks the target user's family so a borrowed kid id 404s. Verified: cross-
family assign 404, no-auth 401, unknown id 404, `reorder` resolving ahead of
`:id`. `/settings/assignments` is a dnd-kit board — pool column plus one column
per kid, optimistic move with rollback. Added to both the Settings cards and the
sidebar nav.

Also wired the TRMNL block that was inert: `trmnlService` now sends `chores` as
a flat name list (cap 6), and the payload trimmer sheds chores first. Verified
end to end — dragging Kitty onto Kid B moved it in the DB and showed up in the
next payload build.

Follow-ups: the add button now uses the shared bordered-pill + `faPlus` pattern
(three other Settings pages use that exact class string; `faSquarePlus` was a
Common-Chores-only outlier I had copied). Nav needed THREE registrations, not
one -- Settings cards, desktop sidebar, and the mobile More sheet's separate
`allMobileItems` list in Layout.jsx.

Known gap: the reorder endpoint + API client exist but the page does not call
them yet, so ordering is creation order.

**Files changed:** `server/src/db/migrations.js`,
`server/src/routes/assignments.js` (new), `server/src/app.js`,
`server/src/services/trmnlService.js`, `client/src/api/assignments.api.js` (new),
`client/src/pages/SettingsAssignmentsPage.jsx` (new), `client/src/App.jsx`,
`client/src/pages/SettingsPage.jsx`, `client/src/components/shared/Layout.jsx`

### 2026-08-21 — TRMNL dashboard: header bands, 4-up badges, even rows

Each user cell now opens with a full-bleed gray header band, badge rings dropped
72px -> 60px so they sit 4 across, and each zone is capped at one row (`limit: 4`)
so a cell shows at most two rows: in-progress, dotted rule, earned. The
family-name `title_bar` is gone. `TOP_TILES`/`DONE_TILES` moved 6/3 -> 4/4 so the
payload stops carrying tiles the markup would discard (worst case now 1.7KB of
TRMNL's 2KB cap).

Two layout fixes, both measured in a local render against TRMNL's real CSS
(`screen--v2`, 1040x780): the activity line never actually pinned to the bottom
because the `<td>` had no height, so its `height:100%` child collapsed. And
`height:100%` on the `<td>` — the obvious fix — made every cell demand the whole
table height, so the renderer gave all the surplus to row 1 (495/264). `height:1px`
plus a `min-height:149px` reservation on the badge zone gets even 379/379 rows
with the pin intact; `height:%` on `<tr>` does nothing.

Also prototyped a per-kid chore list below the badges: two columns of three,
plain 17px names, no checkbox and no done state. Reserved at 90px so it does not
unbalance the rows (still 379/379). Rendered under Daniel with Dishwasher/Floor/
Kitty and Kid bathroom/Vacuum/Laundry. Columns are two loops, the second with
`offset: 3` -- flex-wrap fills ACROSS rows and would put entry 2 atop column 2.

The block is INERT until trmnlService sends `u.chores` as a flat name list;
until then it just reserves blank space. Wiring it is a `chore_logs ->
chore_templates` join. The aggregate broom ring in the badge row is now
redundant with the list and should probably go.

Liquid gotcha caught along the way: `{% if c[1] %}` ticked every chore off,
because Liquid counts 0 as truthy (only false/nil are falsy).

**Files changed:** `server/trmnl/dashboard.liquid`,
`server/src/services/trmnlService.js`

## Session Start: 2026-08-06 10:06 EDT (morning)

### 2026-08-06 — Earned badges let go of their slot, then clear out

A finished badge kept counting against `max_active_badges`, so earning one
locked the kid out of starting another. The active-badge count now only counts
enrollments still being worked on (and skips archived ones), so the slot frees
the moment the last step lands. Separately, badges/awards auto-archive two days
after they're earned — out of the lists, still on the Trophy Shelf (which now
reads `archived=all`) and still under the Archived filter. Pending-approval sets
are left alone. New tests: `server/tests/badgeCompletion.test.js` (6).

**Files changed:** `server/src/routes/badges.js`, `server/src/routes/userTasks.js`,
`client/src/offline/hooks/useOfflineTrophies.js`, `client/src/offline/syncEngine.js`,
`client/src/components/shared/Layout.jsx`

## Session Start: 2026-07-29 11:53 EDT (midday)

### 2026-07-29 — NEXT SESSION: register a new family + grant super admin

The dev DB was erased this session (see the vitest entry below). `data/family.db`
currently holds only a seeded `Test Family` (id 119, `parent@test.com` /
`familydash`) that exists to unblock testing — it is not a real account.

**Before doing anything else next session:** register a fresh family through the
app and grant that account super admin (`server/set-admin.js` looks like the
tool — confirm its usage first), then discard the Test Family.

Production was never affected — separate SQLite file in the `sqlite_data` Docker
volume on miniserver.

### 2026-07-29 — Guests can play each other's games; reconnect resumes Claude

Building a game is only half of it, so guest apps are now served. `/apps/build/
~games` lists everything anyone built (grouped by kid, opened from a **Games**
button in the terminal — new tab, so switching to it doesn't kill their Claude
process). `/apps/build/:name/` is one kid's shareable page, and
`/apps/build/:name/:app/` plays it. An "app" is any folder holding an
`index.html`, so kids don't have to follow a convention. Everyone can play
everyone's — same room, same filesystem, that's the point.

Serving is public *while the window is open* (matching how kid apps already
work) and 404s the moment it closes. Reads are confined to the app folder:
checking only for a leading `..` wasn't enough, since `pong/../../CLAUDE.md`
normalizes to a path with no `..` left in it. Five traversal payloads verified
blocked, including a `.claude/.credentials.json` attempt.

Reconnects now land in `claude --continue`, falling back to a fresh session and
then to a shell. A kid whose Wi-Fi drops shouldn't have to know the magic word.

Router is `strict: true` — without it Express collapses `/pong` and `/pong/`,
serving index.html from the un-slashed URL, and the game's relative `./game.js`
then resolves one directory too high.

**Files changed:** `server/src/routes/guest.js`, `server/src/routes/claude.js`
(export MIME_TYPES/CSP), `server/src/services/dockerService.js`,
`server/src/app.js`, `client/src/components/claude/ClaudeTerminal.jsx`,
`client/src/pages/GuestBuildPage.jsx`

### 2026-07-29 — Root vitest.config.js so the suite can't eat the dev database

`npx vitest run` from the repo root found no config, so `DATABASE_PATH` was
never set to `:memory:`, `db.js` fell back to `data/family.db`, and the suite's
`beforeEach` DELETEd users + families + 15 other tables out of the live dev
database. Cost the whole dev family (badges and ai_threads survived — they
aren't in that cleanup list). Root config now pins the same in-memory DB.
Verified by running the exact invocation that caused it: 35/35 pass, row counts
unchanged. Written as a plain object, not `defineConfig()`, because vitest isn't
a root dependency and the import would crash before the guard applied.

**Files changed:** `vitest.config.js` (new)

### 2026-07-29 — Fixed a 409 race creating the shared container

Opening the guest terminal could fail with *"container name /dash-guest-33 is
already in use"*. Two callers both inspected, both saw nothing, both created.
StrictMode's double-mounted effect surfaced it in dev, but the real case is
worse — several kids opening `/apps/build` at once all race for the one shared
container, so most would have been told the workshop was still waking up.
Callers now share one in-flight promise per container, and a 409 adopts the
existing container instead of failing. Same latent race on the kid path, fixed
with it. Verified against real Docker: 6 concurrent cold starts all succeed,
exactly one container results, and nuke still keeps the auth volume while
dropping the workspace volume.

**Files changed:** `server/src/services/dockerService.js`

### 2026-07-29 — Guest workshop: passcode-gated Claude terminal at /apps/build

Visiting kids can now build apps without an account. A parent opens a window in
Settings (passcode + duration, default 2h); kids go to `/apps/build`, enter the
passcode and their first name, and get a Claude Code terminal. One shared
container per family with a `docker exec` per guest — same filesystem and one
OAuth login, but a per-guest folder means a separate cwd and therefore a
separate Claude session. Auth and workspace are separate volumes so "Delete
everything" wipes the kids' work without logging you out.

Guest tokens are signed with a secret *derived* from `JWT_ACCESS_SECRET`, so
they don't verify in `authenticate()` and can't be replayed against family
routes. Every guest request re-reads the window, so closing it (or letting it
lapse) kicks a connected kid within one retry cycle.

Verified: wrong/right passcode, slug reuse on reconnect, guest token rejected
(401) on `/api/family/*`, `/api/dashboard`, `/api/claude/*` and parent-only
guest routes, mid-session revocation flipping a live terminal to the closed
screen, settings card open→close round trip, and `/apps/build` serving the SPA
in prod mode without shadowing `/apps/:kid/`. 35/35 server tests pass, client
builds clean. **Not yet run against a real container — Docker wasn't up
locally; the container path needs a smoke test on miniserver.**

Also: `dockerService` model map was a generation behind — kids picking "Sonnet"
got Sonnet 4.6. Now `claude-opus-5` / `claude-sonnet-5` / `claude-haiku-4-5`.
Guests are hardcoded to Sonnet.

**Files changed:** `server/src/db/migrations.js` (v93),
`server/src/routes/guest.js` (new), `server/src/services/dockerService.js`,
`server/src/services/wsService.js`, `server/src/app.js`,
`client/src/api/guest.api.js` (new), `client/src/pages/GuestBuildPage.jsx` (new),
`client/src/components/settings/GuestWorkshopCard.jsx` (new),
`client/src/components/claude/ClaudeTerminal.jsx`, `client/src/App.jsx`,
`client/src/pages/SettingsPage.jsx`, `client/vite.config.js`

## Session Start: 2026-07-28 12:09 EDT (midday)

### 2026-07-28 — AI tutor chips no longer ask the kid about themselves
- Tapped chips are sent to the model verbatim as the kid's message, so a chip like "What do you love spending time on?" arrived as the *kid* asking the *tutor* — which could only be answered with "that's a question for you, not me". Fixed in the `chips` tool description + system prompt (`server/src/services/aiTutor.js`): chips must be first person (I/me/my), any "you/your" meaning the reader is broken, with rewrite examples; questions about the kid belong in the reply, not on a button. Also told the model not to spend a reply correcting who a question was for.
- Verified against the live API across acrostic/social/knots/answer-review steps + opener: 20+ chips generated, all first-person and answerable. Server change → prod needs an image rebuild.

### 2026-07-28 — Wonders page shows an AI recap instead of the topic trail
- The raw trail read as repetitive noise ("Hot chocolate recipe → Collecting favourite recipes → Recipe collection complete → …"). New `recapThread()` in `services/aiTutor.js` writes a ≤40-word recap of the whole conversation; new `services/aiRecap.js` decides when. Two triggers: the thread has been quiet 15 min, or the step was marked complete (`recapStepThread` from the step-toggle route, fire-and-forget, swallows its own errors). Recaps are rewritten if the conversation continues (`recap_at < last_message_at`). New `ai_threads.recap` / `recap_at` columns.
- No scheduler — sweeps ride on requests that were happening anyway (opening a step, opening the Wonders page), max 3 per request, gated on the same two tutor flags so a switched-off kid costs nothing. `/wonders` returns `recapsPending`; `useWonders` does one delayed refetch so recaps appear without a manual reload. Client falls back to the trail while a thread is still live.
- Verified end to end against the live API + local DB: 9 real threads recapped, quiet sweep correctly skips a live thread, completion trigger recaps one anyway, page renders recaps and self-updates. Server change → prod needs an image rebuild.
- Styling: recap is italic near-black with a blog-style left quote rule (not brand blue, which read as a link next to the step text). Checked in light and dark.
- Backfill: old threads DO qualify (eligibility is "no recap yet"), but the lazy path only does 3 per request, so history would trickle in and a thread nobody reopens would never get one. Added `server/scripts/backfillRecaps.js` — does the whole backlog, `--dry-run` / `--limit N`, safe to re-run, skips failures. Run once in the container after deploying: `docker compose exec app node server/scripts/backfillRecaps.js`. Verified locally on 4 threads.
- Prompt also tightened to stop recaps narrating who said what ("Child asked… tutor redirected").

## Session Start: 2026-06-25 (evening)

### 2026-06-25 — Diagnosed Android (Fold7 PWA) "empty pages / app acts like server is down"
- Symptom: dashboard + some pages sit empty for minutes then load; reboot reliably fixes, swipe-close hit-or-miss; desktop fine simultaneously. Confirmed device-side, not server.
- Root cause (no fix written yet): stale/zombie network connection after Samsung One UI Deep Sleep, **masked by the service worker** — installed PWA with offline mode ON. SW serves the cached `index.html` shell instantly (looks loaded) while `/api/` fetches (correctly denylisted from cache) hang on the dead connection until the OS-level TCP timeout (~1-2 min). App never proactively re-checks connectivity on resume — `visibilitychange` in `syncEngine.js` only flushes the write queue, no health check / forced refetch. CapacitorHttp timeout-bypass ruled out (PWA → `isNativePlatform()` false → axios 25s timeout applies). No `android/` build, only `ios/`.
- Recommended: (immediate) exclude app from Samsung battery sleep + test with offline-mode off; (durable, client-only) resume-reconnect — AbortController-bounded `/api/health` ping on visibilitychange/online/pageshow, "Reconnecting…" banner + forced refetch. Offered to implement; awaiting go-ahead.

### 2026-06-25 — Built resume-reconnect + connectivity banner (the durable fix)
- New `client/src/offline/connectivity.js`: probes `/api/health` (4s AbortController, cache-buster, `cache:'no-store'`) on resume signals — `visibilitychange→visible`, `online`, bfcache `pageshow` — plus a 6s **watchdog** that re-probes while down so the banner self-clears when a stale connection silently returns (no user tap). Statuses ok/reconnecting/offline via a subscribe API + `useConnectivity()` hook. A 1.2s grace timer means a healthy resume never flashes the banner. On a successful probe it dispatches `fd-reconnected`.
- New `client/src/components/shared/ConnectivityBanner.jsx`: amber "Reconnecting…" pill (spinner + Retry) / gray "You're offline", top-center, safe-area aware, z-[120]. Mounted in `App.jsx` by `ToastContainer`.
- Recovery wiring: `syncEngine.initSyncEngine` listens for `fd-reconnected` → `processQueue()` (pulls core tables); `useOfflineQuery` listens → `refresh()` (re-pulls the current screen). `initConnectivity()` wired in `main.jsx` after the sync engine.
- Verified in preview (Vite 6010 → API 3010): clean load with no banner; `offline`→"You're offline"; `online`→clears; simulated zombie (onLine true, /health fails)→"Reconnecting…" shown, no premature refetch; restore→watchdog self-heals banner + fires refetch, all with no console errors. Screenshot captured. Client-only — no server rebuild needed.

### 2026-06-16 — Parents can delete a "Money to receive" pending deposit (set up by mistake)
- Added a parent-only trash button next to each pending deposit on `KidBankPage.jsx`; confirms, then removes it (no money moves). Full offline-first path: `DELETE /api/users/:id/pending-deposits/:pdid` (parent-only, family-scoped) in `accounts.js`; `accountsApi.deletePendingDeposit`; `useOfflineBank.deletePendingDeposit` (optimistic delete + decrement the dashboard "to receive" dot); `DELETE_PENDING_DEPOSIT` mutation-queue handler in `syncEngine.js`. Verified: server route wired (401 w/o auth), client builds clean. Server change → prod needs a container rebuild.

### 2026-06-13 — TRMNL dashboard redesigned as a per-member square grid
- Rebuilt the TRMNL payload + markup so every active member (parents + kids) gets a bordered square in a 3-col grid: avatar+name, money+tickets (+trophy), a progress-ring grid of chores+task sets (8 max, mirroring the main dashboard), and a one-line latest-activity footer.
- `trmnlService.js`: `buildDashboardPayload` now emits `users[]` (all active members, ordered like the profile switcher) each with `tiles[]` (chores tile first when assigned, then task sets), plus `initial`/`color`/`is_parent`/`money_negative`. `formatCents` keeps the sign for negatives; activity strings truncated to ~90 chars via new `buildLatest()`. Legacy `kids[]` shape kept so an unmigrated TRMNL template still renders until the new markup is pasted. Exported `buildDashboardPayload` for testing.
- New `server/trmnl/dashboard.liquid` is the markup to paste into the TRMNL private-plugin editor (device is a **TRMNL X**, landscape, 16-gray). After several on-device rendering failures (vertical bar → black → horizontal line), root-caused two things: TRMNL's renderer chokes on a top-level `<style>` block and on CSS Grid `1fr` row sizing. Final markup uses **inline `style` attributes only, no `<style>`, no CSS grid** — a `flex-wrap` 3×2 of bordered cells (the "outline" separators), `conic-gradient` rings (no SVG), and framework `title`/`title_bar` classes. Mirrors the user's known-good template style.
- Drove the TRMNL editor via Claude-in-Chrome to diagnose the last "empty rectangle": the preview renders against the **last webhook payload, which is production data containing only `kids`** (real values, e.g. Daniel $53.08) — so the new `{% for u in users %}` loops over nothing. Also found the preview device was set to "TRMNL OG (2-bit)"; switched it to TRMNL X. Local DB has no `trmnl_webhook_url` (prod-only), confirming prod feeds the device.
- **THE real root cause (after prod rebuild still showed empty):** TRMNL's free tier **rejects webhook payloads >2KB** (HTTP 422 "Large payload received (4160 bytes), should be less than 2kb"). Every push of the rich `users` payload was silently dropped, so TRMNL kept the old `kids` data. Confirmed by POSTing directly to the webhook. **Fix:** slimmed `buildDashboardPayload` to ~1.5KB — dropped `kids`, `color`, `trophies`, tile `label`/`done`/`total`/`complete` (markup derives complete from `pct == 100`), and truncate `latest` to ~38 chars. Tiles now just `{emoji, pct}`. Verified: 1473 bytes, webhook accepts (200).
- **Markup is now a `<table>` (table-layout:fixed), not flexbox.** The framework `.layout` class forces `display:flex; justify-content:center`, which wrapped the flex grid into 2 ragged/masonry columns. A table gives a clean 3×2. Confirmed live via Claude-in-Chrome that the squares/rings/money/activity render correctly on the TRMNL X profile once data is present.
- **Live now in TRMNL** (pasted + saved via Claude-in-Chrome): clean 3×2 table grid renders with the slim test payload. Refinements applied per request — **full-height cells** (table + td `height:100%` + inner flex column), **activity pinned to the bottom** via `margin-top:auto` (flexible gap above), and a **subtle dotted divider** (`1px dotted #aaa`). Markup is now **pure ASCII** — literal glyphs are HTML numeric entities (`&#127903;` 🎟, `&#10003;` ✓, `&#10024;` ✨) because pasting UTF-8 through the CDP clipboard mangled multibyte chars; avatar/task emoji come from the data and are unaffected. Pasting worked via `pbcopy` + a real `cmd+v` (synthetic `execCommand`/`navigator.clipboard` both failed).
- **Real badge images** added: payload tiles now carry `img` (bare badge filename from `badges.image_file`, joined in the taskRows query) instead of emoji when a task set is badge-linked; the markup builds the public URL `https://dash.straychips.com/api/uploads/badges/<file>` and renders `<img class="image">` inside the ring (emoji/✓ fallback for chores + non-badge sets). Badge images are public (HTTP 200, no auth — confirmed via curl). Payload measured 1913 B for The Hogans (20 image tiles + 3 emoji). Added a **2KB size guard** in `buildDashboardPayload`: if a build exceeds ~2000 B it drops images (emoji fallback), then shortens activity — so a push can never silently 422.
- The TRMNL **web preview shows broken image icons** for the badges — that's expected: TRMNL fetches external images server-side at device-render time and the in-browser preview sandbox can't load them (per TRMNL help docs). Must verify legibility on the actual device (48px, dithered to 16-gray) — fall back to emoji if muddy.
- **Badge images were broken on-device → root cause: CORP header.** The app (helmet) sets `Cross-Origin-Resource-Policy: same-origin` on every response, so TRMNL's headless render worker couldn't embed `dash.straychips.com` badge `<img>`s (browser preview is more forgiving, hence broken there too but for sandbox reasons). Fix in `server/src/app.js`: middleware on `/api/uploads/badges` sets `Cross-Origin-Resource-Policy: cross-origin` (verified locally — badge route now cross-origin, other routes still same-origin). Per TRMNL docs, their worker also wants Content-Length/ETag/Last-Modified, which express.static already provides.
- **Bottom-pin made device-robust:** the `height:100%` chain pins activity to the bottom in the browser preview but not TRMNL's stricter render worker, so each cell's inner column now also carries `min-height:45vh` (viewport-relative, independent of the parent height chain).
- **Prod is on an OUTDATED commit:** real data flows (Sarah + real balances show), but tiles are emoji ⭐ (no `img`) and there's no CORP header → prod predates the badge-image work. **One redeploy to latest fixes both** (sends `img` + serves CORP). Stop manual webhook pushes now — prod is the live data source; my local pushes lack the second parent and would clobber real data. `sample-payload.json` left untracked.
- **9 badges per user (kids AND parents) via short-id + compact-array encoding.** No TRMNL+ (confirmed it doesn't lift the 2KB cap). Key insight: shrinking image *files* doesn't help — the payload only carries the reference, not the bytes; filename *length* is the cost. New `GET /api/uploads/badges/by-id/:id` route (app.js) resolves a badge id → image file (with CORP header), so the payload sends the numeric badge id instead of the long filename. Tiles are now compact arrays: `[badge_id, pct]` for badges, `[emoji, pct, 1]` for chores/non-badge (3rd slot = emoji flag). `MAX_TILES` 8→9 (3×3 grid), parents get tiles again (still hide money/tickets). Result: 6 members × 9 badges ≈ 1.4KB, comfortably under 2KB. Guard rewritten to trim activity then pop tiles from the fullest user. Markup reads `t[0]/t[1]/t[2]` and builds `/badges/by-id/{{ t[0] }}`. Verified: by-id route 200 + image/jpeg + CORP; payload 1139–1393B; render balanced.
- **TRMNL+ does NOT lift this plugin's 2KB webhook cap** — probed live: 2.6KB/3.6KB/5KB payloads all 422 with "should be less than 2kb. Subscribe to TRMNL+". With 6 members + badge images the payload busts 2KB, so the guard was dropping images (confirmed by the 24-char activity = guard's emergency trim). **Fix: only kids get tiles now** (`r.role !== 'parent'` in buildDashboardPayload; markup wraps tiles in `{% unless u.is_parent %}`). Parents already hide money/tickets, so they're just name + activity. Payload drops to 1589 B — images fit with headroom, guard won't fire. Redeploy prod to latest so it sends this <2KB shape AND the CORP header.

### 2026-06-13 — Bank: allow negative balances (overdraw) + surface rejected transactions
- Diagnosed "withdraw looks like it works but never persists": the server rejected any withdraw/transfer that overdrew the account (400 "Insufficient balance." in `accounts.js`), and the client silently swallowed the 4xx. The optimistic IndexedDB write made it look successful, then the next `useOfflineBank.refresh()` pulled server truth and erased it — exactly the "went back and it never happened" symptom.
- Per request, removed BOTH insufficient-balance guards in `server/src/routes/accounts.js` (withdraw + transfer) so balances may go negative. Verified via throwaway-account E2E: a withdraw on a $0 account now returns 201 and balance = -$75.00 (was 400); test data fully cleaned up.
- Also made rejected transactions visible instead of vanishing: a 4xx now shows a toast with the server's reason in both `UnifiedBankDialog.jsx` and `useOfflineBank.createTransaction`. `formatCents` already renders negatives (-$5.00), so no UI clamp was needed.
- Server change → prod (dash.straychips.com) needs a container image rebuild to take effect.

## Session Start: 2026-06-08 09:22 EDT (morning)

### 2026-06-08 — "Enable login to unlock" teaser on kid settings; diagnosed money-counter drag bug
- Investigated why `/settings/users/:id` Banking section "disappeared": it's still there (`SettingsUserDetailPage.jsx`) but gated on `isKid && useBanking && hasLogin` — so disabling a kid's login hides it. The "must drag money" mode is the `require_currency_work` toggle.
- Added an "Enable login to unlock" section (kids only, shown while login disabled) with two rows — chore approval controls + hands-on banking (banking row gated on `useBanking`). Both rows are now clickable buttons that open the credentials editor with login pre-enabled (`openCredentials(true)`); fixed the existing Edit button to `() => openCredentials()` so the click event isn't passed as the prefill flag. Verified in preview: section renders for Ellie, clicking banking row opens modal with "Allow login" ON, no console errors. Client-only.
- Diagnosed (not yet fixed) the money-counter touch bug: empty action-zone drop band is only `AZ_H_MIN`=78px tall (vertically centered) in `MoneyPopover.jsx`; thumb-drag arcs overshoot it on small phones. Mouse/precise + big screens don't hit it. Fix would widen the empty hit-band.
- Badge & Award Notifications dropdown now only shows when login is enabled; otherwise replaced with an "Enable login to set this." note. Verified for Ellie, no errors. Client-only.
- Badge/award matrix modal columns now use the same order as the profile switcher (`sort_order ASC, role DESC, name ASC`) instead of "clicked-user-first, then name". Changed both ORDER BY clauses in `server/src/routes/userTasks.js` (badge + regular branches) and dropped the now-unused userId param. Verified in UI from Ellie's page: columns are Brian, Daniel, Ellie, Mikey (not Ellie-first). Server change → prod needs image rebuild.

## Session Start: 2026-06-05 13:58 EDT (afternoon)

### 2026-06-05 — Owner avatar on the detail-page badge medallion
- On `/tasks/:userId/:taskSetId`, a parent viewing someone else's badge/award/set now sees that owner's profile pic tucked at the top-right of the medallion (so they know whose page it is). Hidden on their own page and for kids. Server: detail endpoint returns `owner {id,name,avatar_color,avatar_emoji}`; client stores it + renders an `Avatar` overlay when `viewer.role==='parent' && String(viewer.id)!==String(userId)`. Verified: Daniel's page (as Brian) shows Daniel's avatar; Brian's own page shows none; no console errors. Server change → prod needs image rebuild.
- (env note) Local dev API server was down — `better-sqlite3` is built for Node v22 (NODE_MODULE_VERSION 127) but the shell default is now v26; restarted the server on nvm v22 to test. The default `node` won't run the server until better-sqlite3 is rebuilt or v22 is selected.

### 2026-06-05 — Fix: app stuck on spinner 1-2 min on flaky mobile
- Root cause: every protected screen sits behind ProtectedRoute's spinner until the on-mount `authApi.refresh()` settles, and NEITHER axios instance had a `timeout`. On a stalled mobile connection the refresh (and any data fetch) hung until the OS killed the socket (~1-2 min) before the cached-session fallback ran. Not reproducible on a stable laptop. Cache didn't help because boot always blocked on the network refresh first.
- Fixes: (1) `client` timeout 25s, `plainClient` (auth) timeout 15s — nothing hangs forever now. (2) AuthContext boot now renders from the cached session after a 2.5s grace period if the refresh is slow, and lets the refresh finish in the background (upgrades to the fresh token when it lands). `isOfflineSession` isn't shown anywhere, so no flash. Verified happy-path boot still fast; timing logic reasoned through. Needs on-device confirmation on the flaky Android. Client-only.

### 2026-06-05 — Pin shared task sets; compact grid for unpinned
- Matrix modal header gained a pin button (thumbtack) at the end of the title. Pinning sorts that task set to the top of `/tasks/shared`. DB v84 (+schema): `shared_task_set_pins` (family_id, kind 'badge'/'set', ref_id). Server: matrix endpoint returns `pin {kind,refId,pinned}`; new `POST /family/shared-pins`; shared-task-sets returns `pinned` + sorts pinned-first. Client: `familyApi.setSharedPin`; matrix `togglePin` (optimistic + onChanged refresh).
- SharedTaskSetsPage: pinned items render as full-width row cards at the top; unpinned render as compact CARDS (bg + border + shadow; medallion + name + avatar stack) in a `grid-cols-3 … lg:grid-cols-7` grid — 3 across on mobile, 7 on wide desktop (DOM-verified). Verified: pin/unpin toggles + reorders, test pin cleaned up, no console errors. Server change → prod needs image rebuild.

### 2026-06-05 — Fix: step-title click looked "done" if the leftmost kid was done
- Row-click used the leftmost cell as the representative, so `readOnly={focus.cell.done}` made the whole view read-only (no Mark complete, no toggles) whenever the first column was already done — even if others still needed it. Now: row-click read-only only when EVERY kid who has the step is done; the toggle list (`coUsersFor(..., includeDone)`) includes already-done kids rendered as a static green check ("Already completed") instead of a toggle, while not-done kids stay as toggles (default on). `allCoIds` only pre-selects not-done kids. Verified on r6 (Brian done/leftmost, Daniel not): active view, Mark complete enabled, Brian=check, Daniel=toggle. Client-only.

### 2026-06-05 — Back chevron from an avatar-jump returns to the grid
- After clicking a grid avatar → that user's page, the page's back chevron now reopens the grid you came from (with the Shared list behind it when that's the origin). The avatar nav records `backToShared` (from the Shared overlay) or `backToDetailMatrix {userId,taskSetId}` + chain (from an in-page grid); `goBack` handles both — navigating to `/tasks/shared` with `reopenMatrix` (SharedTaskSetsPage inits `matrixTarget` from it) or back to the detail page with `reopenDetailMatrix` (UserTaskDetailPage reopens via a `location.key` effect, since the component persists across `/tasks/:id` navigations). Verified both flows incl. closing the reopened grid lands on the right place (shared list / detail page). Client-only.

### 2026-06-05 — Matrix avatar → that user's task-set page
- Clicking a column's profile pic in the matrix now navigates to that user's badge/award/project detail page (`/tasks/<u.id>/<u.taskSetId>`) and closes the grid. `StepMatrixModal` gained `onNavigateUser`; header avatar is now a button. Wired from UserTaskDetailPage (`setMatrixOpen(false)` + navigate) and SharedTaskSetsPage (re-added `useNavigate`; `setMatrixTarget(null)` + navigate). Verified both flows (badge-detail matrix → Daniel → /tasks/53/78; shared matrix → Ellie → /tasks/54/77; grid closed, no console errors). Client-only.

### 2026-06-05 — Step-title click pre-toggles everyone who has the step
- Opening the full-screen from the step TITLE (row-click / "Who completed it?") now starts with every user who has the step toggled ON (`coSelected` defaults to `allCoIds()` when `requireCoSelection`). Parent deselects whoever didn't do it; Mark complete is enabled immediately. Cell-click "Also save for" still defaults OFF. Verified in browser (title → all 4 on; cell → all off). Client-only.

### 2026-06-05 — Fix: subtask checks not showing on the single-user page
- On a kid's badge page the subtask checklist never showed checks: `subtaskUserId` comes from `useParams()` (a string) but `completedBy` holds numbers, so `completedBy.includes("52")` was always false. The matrix worked because it passes numeric `data.users` ids. Fix: coerce to `ctxUid = Number(ctxUserId)` in `StepSubtasks` and use it for `isDone`, the single-user toggle target, and the post-toggle done update. Verified: Brian's "Read three books" step now shows "Book 2" checked. Client-only.

### 2026-06-05 — Matrix cell shows subtask progress (orange ring)
- A matrix cell whose step has subtasks now shows a light-orange ring (#FED7AA) instead of the gray one, with a darker-orange arc (#EA580C) = that user's checked-off subtasks ÷ total (`SubtaskRing` SVG). Done cells still show the green check; steps with no subtasks keep the gray ring.
- Server: matrix endpoint attaches `subtaskTotal` + `subtaskDone` per cell via `attachSubtaskProgress()` (batched: group keys → step_subtasks → per-user completions), both badge (`f<fam>:b<badge_id>:<rowKey>`) and regular (`f<fam>:s<taskSetId>:<sort_order>`) branches.
- Verified against Brian's real subtask data (r1 0/3 all → light rings; r2 Daniel 1/2, Ellie 2/2; r5 Brian/Daniel 1/3 → darker arcs): 5 light-only + 4 with progress arcs, matching. (Cleaned up accidental test toggles on his data.) Server change → prod needs image rebuild.

### 2026-06-05 — Per-step subtasks (shared defs, per-user check-off) + mini-matrix
- New "Subtasks" collapsible above General Notes in the step full-screen. A parent-managed checklist (text input + Add) attached to a step and SHARED across everyone who has that step; only the checked-off state is per-user. Parents add/delete; parents or the kid check off.
- DB v83 (+ schema.sql): `step_subtasks` (id, group_key, name, sort_order) + `step_subtask_completions` (subtask_id, user_id). `group_key` is family-scoped + step-identity (`f<fam>:b<badge_id>:<r|o><sortOrder|optReqId>` for badge steps, `f<fam>:s<task_set_id>:<sort_order>` for regular shared sets) so the same step across per-kid badge enrollments shares one subtask list.
- Server (userTasks.js): `stepGroupKey()` + GET/POST `/users/:userId/steps/:stepId/subtasks`, DELETE `/users/:userId/subtasks/:id` (parent), POST `/users/:userId/subtasks/:id/toggle` (parent or self). Client: `taskSetsApi` get/add/delete/toggleSubtask; new `StepSubtasks` component with two modes.
- Opened from the grid → mini-matrix (avatars across the top, a check per (subtask,user); default-open). Opened normally → single-user checklist (default-collapsed). `StepFocusModal` gained `subtaskUserId` + `subtaskUsers`; wired from the matrix (all users who have the step) and the kid page (StepItem/CompletedStepItem, single user).
- E2E-verified: add via Brian's r0 step (994) appears via Daniel's r0 step (1400) → shared; toggle for Daniel → completedBy:[53], Brian done:false → per-user; browser — mini-matrix (4 avatars, Daniel checked, parent add/delete) + single-user checklist. Test data cleaned up. Server change → prod needs image rebuild.

### 2026-06-05 — Matrix: "Also save for" live note-saving + per-user comment icon
- Renamed the cell-click toggle section "Also mark complete for" → "Also save for". Your answer + general notes now save (via `saveStepNotes`) to the focus user AND each toggled-on user — on blur, and when you toggle a user on (any text already entered is saved to them then). Mark complete still also completes the toggled users (unchanged). So you get notes-to-look-at-later even without completing. (Row-click "Who completed it?" mode unchanged.)
- StepFocusModal gained `onSaveCoUserNotes`; `saveNotes` fans out to focus + selected co-users; toggle-on persists existing text. Matrix wires both save handlers (per-user `saveStepNotes`) and refetches on focus close so icons update.
- Server matrix endpoint returns `hasComment` per cell (non-empty general_notes/response_draft in user_step_notes OR non-empty completion input_response), both badge + regular branches. Client renders a small amber comment-dots icon at the top-right corner of each user's check when they have any saved text.
- E2E-verified: server hasComment (8 Goosebumps cells from answers); browser — "Also save for" heading, toggle-on save (Daniel) + blur save (Brian, via real focusout) both persisted and showed comment icons; test notes cleaned up. Server change → prod needs image rebuild.
- Fix: opening a cell with a comment showed empty fields — the matrix returned the step definition but not the saved text. Server now returns `cell.note { inputResponse (latest completion answer), responseDraft, generalNotes }` per cell (both branches); the matrix merges them into `step._inputResponse/_responseDraft/_generalNotes` (only for cell-click, not the row-click "Who completed it?" rep). Verified: completed cell pre-fills the answer ("Cool") + general notes; a not-done draft cell pre-fills the editable draft answer + notes.

### 2026-06-05 — Shared list opens the matrix as an overlay (no badge page behind)
- Clicking a shared badge/award/set used to `navigate()` to the rep's badge detail with `openMatrix`, so the badge page loaded behind the grid. Now `StepMatrixModal` is exported from UserTaskDetailPage and rendered directly on SharedTaskSetsPage over the list (state `matrixTarget`); URL stays `/tasks/shared`, so ✕/Back land back on the shared list. Back-button handled with a pushState/popstate pair (same pattern as the in-page open). `onChanged` refetches the shared list. The direct badge→grid-button flow is unchanged (badge detail still behind the grid). Verified all flows in browser (no console errors). Client-only.

### 2026-06-05 — Matrix: hide-when-all-done, green finished columns, frozen Optional header
- Hide rule changed: a step hides only once EVERY owner (kid who has it) has completed it (single-owner step hides when that kid finishes) — `ownersOf(rowKey).some(notDone)`. A step still shows while anyone who has it still needs it.
- Kids who've completed every step they have get a subtle-green column (`completeUserIds` → green header bg + green name + faint green cell wash). Verified by temporarily finishing Daniel's Test Project (then undone).
- Optional group-header label moved into a sticky `th` (left-0) + a band `td colSpan=users`, so it stays frozen during horizontal scroll instead of partly scrolling (was a `sticky` span inside a colSpan td). Verified left=0 holds through scroll. Client-only.

### 2026-06-05 — Matrix shows ALL steps (stop hiding completed ones)
- Reversed the earlier "hide any step ≥1 kid completed" rule — it was hiding e.g. the Accessories first step (both kids had completed it), which the parent expected to still see. `visibleSteps` is now the full union (`data.steps`), so every step any enrolled kid has shows, including completed ones (they render with their check marks) and steps only one kid has (others get "–"). Empty-state text → "No steps to show yet." Verified in browser (Accessories: first step back with ✓✓, all 14 steps listed, per-kid "–" for unowned steps). Client-only.

### 2026-06-05 — Fix: matrix unscrollable in installed PWA (touch)
- `useScrollLock` (active while the matrix modal is open) had a `touchmove` guard whose `getScrollParent` only recognized VERTICAL scrollers (`overflowY` + `scrollHeight > clientHeight`). The matrix needs HORIZONTAL scroll; when content had no vertical overflow, `getScrollParent` returned null and the guard `preventDefault`-ed the swipe — blocking the pan. Only bit touch devices (the guard never fires for mouse/trackpad), so desktop tabs worked but the installed PWA on a tablet/phone didn't.
- Fix: in the guard, let horizontal swipes through (`|dx| > |dy|` → return) — a horizontal gesture can't move the vertically-locked body anyway. Track `startX/startY` on touchstart. Verified via synthetic TouchEvents in the preview: the exact bug case (scrollableX true, scrollableY false) now reports `defaultPrevented=false` (allowed); both-overflow case also allows H+V. Needs on-device PWA confirmation. Client-only.

### 2026-06-05 — Matrix renders as a centered modal on wider displays
- The grid was full-screen at every width (looked odd on big monitors). Now the StepMatrixModal outer div is a backdrop (`sm:items-center sm:justify-center sm:bg-black/40 sm:p-6`) and the header+body live in a panel (`w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-4xl sm:rounded-2xl sm:shadow-2xl sm:border`). Phones stay full-screen; sm+ gets a centered card. Backdrop click closes (target===currentTarget → onClose, which routes through the history-aware close). Verified in browser (1280px: 896px panel centered, backdrop covers viewport, backdrop-click closes; 375px: panel fills 375×812). Client-only.

### 2026-06-05 — Matrix back-button + Shared close-returns-to-list
- Browser Back now closes the matrix. Opened in-page (grid button): pushes a throwaway history entry + popstate listener so Back pops it and closes the matrix while staying on the detail page. Arrived from the Shared list (`location.state.openMatrix`, tracked via `arrivedWithMatrix` ref): the page entry already serves that role, so Back / ✕ both return to the Shared list (`navigate(-1)`), not the badge page. `closeMatrix` routes ✕ and Back through the same path. Verified all 4 flows in browser (button→Back stays on detail; Shared→badge→matrix→✕ and →Back both land on `/tasks/shared`). Client-only.

### 2026-06-05 — "Shared" view: task sets 2+ family members are doing
- Tasks page (`/tasks/:userId`) profile-pic row now has a group icon (parent-only) → `/tasks/shared`. New `SharedTaskSetsPage` lists task sets 2+ members share REGARDLESS of level: badges/awards grouped by `badge_id` (any level counts), regular sets by `task_set_id`. Each row: medallion + title + member avatar stack; tapping opens the progress grid (navigates to a representative `/tasks/:repUserId/:repTaskSetId` with `state.openMatrix`, which `UserTaskDetailPage` auto-opens — works for non-badge sets too).
- Server: `GET /family/shared-task-sets` (parent-only, family.js) groups assignments and returns items with ≥2 distinct members + a representative target. Generalized the matrix endpoint (userTasks.js) to handle `badge_id == null`: assignees as columns, the set's own steps as rows, per-(user,step) completion counts (scoped by user since regular sets share step ids). `KidProfilePicker` gained `sharedRoute`/`sharedSelected`; route added under ParentRoute (static `/tasks/shared` outranks `/tasks/:userId`).
- E2E-verified via parent token (shared-task-sets → 4 badges/awards + 1 regular "Test Project"; matrix for regular set ts19 → Brian/Daniel cols, per-user done) + browser (shared avatar on tasks page → list of 5 → clicking regular set & badge both auto-open the grid full-width). Server change → prod needs image rebuild.

### 2026-06-05 — Parent "who's done what" badge progress matrix
- Badge/award detail page (`/tasks/:userId/:taskSetId`): added a grid icon next to the (i) info button — desktop title-row cluster + mobile stacked column. Parents only (`viewer.role === 'parent'` + `badge_id != null`). Opens a fullscreen `StepMatrixModal`: steps down the left (truncated, OPT tag on optionals), every family member enrolled in the same badge across the top (avatar + name), a check circle per cell (green ✓ = done, empty ring = not done, `–` = step not in that kid's level/picks). Cumulative levels handled (union of all kids' steps). Tapping a cell opens that kid's fullscreen `StepFocusModal` in their own level/context (readOnly when already done); completing calls the existing toggle endpoint for that user and refreshes both the grid and the page. Horizontally scrollable with sticky first column + header row on narrow screens.
- Server: new `GET /users/:userId/task-assignments/:taskSetId/matrix` (parent-only) in userTasks.js — finds all enrolled family members, unions their steps by stable identity (badge_opt_req_id / sort_order), returns per-(user,step) cells with done state + step detail for the focus view. Client: `taskSetsApi.getTaskMatrix`. E2E-verified via real token (Goosebumps badge, 3 kids at L5/L4/L2) + browser (desktop + mobile scroll, parent-only 403). Server change → prod needs image rebuild.
- Follow-up: replaced the per-row "OPT" tag with a single full-width "Optional" group-header band (colSpan = users+1) above the optional rows. Verified in browser.
- Follow-up: (1) `StepFocusModal` takes an optional `user` prop — when set (opened from the grid), the kid's avatar is tucked at the top-right of the badge medallion (offset, ringed). (2) Tapping a left-column step label in the grid opens a centered title/description modal (z-[60], pulls full `name` + `description` from any enrolled kid's cell; Esc/backdrop closes). Client-only, both verified in browser.
- Follow-up: clicking a grid row now highlights it (brand-50 band across the sticky label + cells) via a single `selectedKey`; only one row highlighted at a time, persists after the info modal closes. Verified in browser.
- Fix: the kid avatar on the badge fullscreen was clipped at the top (it sits at `-top-1` above the medallion, flush with the scroll container's top edge). Added `pt-3` to the StepFocusModal scroll body — avatar now has 8px top clearance (DOM-measured, fully inside).
- Follow-up: in the grid's fullscreen step view, under the answer textarea, an "Also mark complete for" section lists toggles for the other enrolled kids who share that step and haven't done it (`coUsersFor` matches by stable key, excludes the focus kid + already-done). Toggling kids on → "Mark complete" fires `toggleStep` for each (focus kid + selected) with the SAME answer via `Promise.all`, then refreshes grid + page. UI verified in browser (toggles, on/off state, same-answer hint); did NOT click complete to avoid mutating real family data. Client-only.
- Follow-up: clicking a step ROW now opens the fullscreen directly (removed the title/description modal — the description shows in the fullscreen anyway) with a "Who completed it?" section listing ALL enrolled kids as toggles; `requireCoSelection` mode disables "Mark complete" ("Select who completed it") until ≥1 is toggled, then completes for exactly the toggled kids (same answer). Cell clicks unchanged ("Also mark complete for", primary preselected, enabled immediately). `coUsersFor(rowKey, excludeId)` / nullable-primary `handleComplete` / focus carries `rowKey`+nullable `user`. Verified in browser (row click: all 3 toggles, button disabled→enabled on toggle; cell click regression: others-only, level pill, enabled). Client-only.
- Follow-up: grid now hides any step that at least one enrolled kid has already completed (`visibleSteps` filter on `cell.done` — it's a "what's still outstanding" view; empty state "every step completed 🎉"), and shows a sticky-note icon at the right of the Step cell for steps that have a real description (`rowDetail` → `hasDesc = description && !== name`; icon is `shrink-0` after the `flex-1 truncate` label so it survives truncation). Verified in browser (4 done steps hidden, 0 green checks remain; 7 note icons on exactly the described steps). Client-only.
- Follow-up: smarter responsive grid (replaces the `lg` breakpoint) — table is always `table-fixed w-full` with an inline `min-width = 12rem + 5rem×userCount` and fixed `w-20` user columns. When the container is wide enough the Step column absorbs all slack (longest possible title) and avatars hang at the right edge; when too narrow the min-width forces horizontal scroll while the Step column holds at its 12rem floor and stays frozen (sticky), revealing ~2 avatar columns at a time. (Step floor bumped 8rem→12rem so the cramped state shows 2 avatar cols instead of 3.) Verified in browser (1280px: Step ~1025px, avatars right edge, no scroll; 375px: table 432px, Step frozen at 192px, exactly 2 avatar cols visible + 3rd peeking). Client-only.
- Follow-up: parent-initiated step completions no longer hit the parent inbox, and required-input becomes optional for parents. Server (userTasks.js toggle): added `actorIsParent` — gates both `insertNotification` calls (`each_step` per-step + set-completion) on `!actorIsParent`, and relaxes the `require_input && !inputResponse` 400 when the actor is a parent (parent approval skip already existed). Client (StepFocusModal): `useAuth` → `inputOptional = viewer.role==='parent'` feeds `canComplete` + button label so a parent can check off a require-input step with no answer. E2E-verified via parent token (completed Daniel's require-input step with `{}` → 200, inbox_notifications stayed 4 despite his `each_step` mode; then undid → restored) + browser (button enabled/"Mark complete" on empty input as parent). Server change → prod needs image rebuild.

### 2026-06-04 — Browse Badges "Anyone in family" filter + "Clear filter"
- Browse Badges "Shared with…" dropdown: renamed the top option to "Clear filter" and added "Anyone in family" (👨‍👩‍👧‍👦), which shows badges/awards any other family member is enrolled in (excludes the viewing kid). Server `/badges` accepts `enrolledByUserId=any`, scoped to caller's family.

### 2026-06-04 — Fix: co-assignee avatars vanished after picking an optional
- Picking/removing/swapping an optional ran `setSteps(result.steps)` with steps the add/remove/swap endpoints return WITHOUT `co_assignees`, so per-step avatar stacks disappeared until refresh. Added `mergeCoAssignees` (UserTaskDetailPage.jsx) to re-attach them by stable identity (badge_opt_req_id / sort_order), pulling from current steps + optionalCoAssignees. Client-only.

### 2026-06-04 — Per-user manual step ordering (drag-to-reorder)
- Badge/award pages: a "Sort" toggle hangs to the right of each group heading (Required / each award Level / Your Picks). Toggling on relabels the heading "MANUAL ORDER", adds a left-edge drag handle to each step (@dnd-kit), and lets the kid drag steps. Drag is constrained within its group (can't cross Required↔Optional or between award levels).
- The ORDER is per (user, task_set) on the server (new table `user_task_step_order`, migration v82 + schema.sql; `PUT /users/:id/task-assignments/:tsid/step-order`; GET detail returns `stepOrder`), so it follows the kid across devices and a parent sees the kid's order. The view-MODE toggle is per-device (localStorage `stepOrderManual:<taskSetId>`), so a parent can stay on default while the kid uses manual.
- Server endpoint E2E-verified via minted token (GET []→PUT reversed→GET reversed; invalid/dup ids filtered). Client compiles clean; browser drag E2E pending login. Server change → prod needs image rebuild.

## Session Start: 2026-06-02 18:00 EDT (evening, session 2)

### 2026-06-02 — Co-assignee avatars on Browse Badges cards
- Each badge card in the Browse Badges modal now shows (bottom-right) the avatars of other family members currently enrolled in that badge — active assignment, not archived, and not yet finished (completed step instances < total). Server: `/badges` list endpoint runs one grouped query over the page's badge_ids and attaches `co_assignees[]` (gated on bookmarksFor; scoped to viewer's family, excludes self). Client: BadgeBrowser card renders the same overlapping avatar stack. E2E-verified via API token (Ellie's Goosebumps card → Brian, Daniel). Server change → prod rebuild.

### 2026-06-02 — Show co-assigned users' avatars on shared badge steps
- On a user's task-set detail page, incomplete badge/award steps now show an overlapping avatar stack of OTHER family members enrolled in the same badge+level who haven't finished that step (so kids can team up). Renders to the right of the row, left of the fullscreen button; tooltip lists names; caps at 3 + "+N".
- Task sets are PER-KID (each enrollment = own task_set/steps), so "the same step" is matched across enrollments by a stable identity: `badge_opt_req_id` for optionals, `sort_order` for required/award steps (immune to the short_text name change). Server: one grouped query added to the GET detail handler (userTasks.js), filtered to others who haven't completed the step (NOT EXISTS); attaches `co_assignees[]` to each step. Only for `badge_id` sets.
- Client: new `xs` size on Avatar.jsx; avatar stack in StepItem (UserTaskDetailPage.jsx).
- FIX: dropped the `badge_level` filter — leveled badges are CUMULATIVE (a level's required steps are a same-`sort_order` prefix of higher levels), so kids at different levels (e.g. Goosebumps lvl2/4/5) share the prefix steps. Matching now: `badge_id` + (`badge_opt_req_id` for optionals / `sort_order` for required). E2E-verified via real API token as Ellie: her steps return co_assignees [Brian, Daniel].
- ADDED: avatars in the "Pick optional tasks" modal too — server returns `optionalCoAssignees` map (keyed by badge_opt_req_id); each optional row shows the stack. Server change → prod rebuild.

## Session Start: 2026-06-02 (evening)

### 2026-06-02 — Per-step "General Notes" + draft answers + read-only full-screen
- Full-stack feature on the badge/award step full-screen view (StepFocusModal). New `user_step_notes` table (migration v81 + schema.sql) keyed per (user, step): `general_notes` scratchpad + `response_draft`, both saved on blur via new `PUT .../steps/:stepId/notes` upsert endpoint; GET now returns `notes[]`. Completing a step clears the draft (answer commits to task_step_completions.input_response), general notes persist.
- Client (UserTaskDetailPage.jsx): collapsible "General Notes" textarea above the answer (collapsed unless notes exist), both textareas blur-save via `handleSaveNotes` (optimistic). StepItem rows show an amber sticky-note icon when general notes OR a draft answer exist. CompletedStepItem shows the answer + an amber note icon when general notes exist, and a button to reopen the full-screen view in `readOnly` mode (no complete button). Verified: migration applied, upsert SQL (in-memory test), client compiles clean. Browser E2E pending (needs kid login). Server change → prod needs image rebuild.

### 2026-06-02 — Revert password masking + menubar pill positioning
- Reverted Login/Register Password+PIN from the JS `MaskedInput` workaround back to native `type="password"` (kept name/id/autocomplete hints; PIN inputMode=numeric). The masking was for an AutoFill crash that was really the overscroll-reload — so native fields + password-manager autofill are restored. Deleted MaskedInput.jsx.
- Mobile menubar pill counters: were `absolute top-0.5 right-1.5` of the whole slot (floating far from the centered icon). Wrapped the icon in a `relative inline-flex` and anchored the badge to the icon's top-right (`-top-1.5 -right-2`) with a white/dark ring outline. Applied to both nav-item badges and the "More" rollup badge.

### 2026-06-02 — Kid nav: remove redundant "My Badges", label sets page from settings
- Kid nav had a "My Badges" link (/badges browse page, already reachable via the "Browse Badges" modal on /tasks) AND a hardcoded "My Sets" link (/tasks). Removed the /badges item from both render paths (sidebar + mobile bar in Layout.jsx) and changed the /tasks label from "My Sets" → `My ${setsStepsLabel}` so it follows the parent's configured page name (Settings). Client-only.

### 2026-06-02 — HappyWeb (iPad in-app browser) login/scroll reload saga
- Chased "page reloads when focusing Password/PIN" in "HappyWeb: Family Browser" through several theories before the real cause. Steps shipped (all on `main`): added `name`/`id`/`autocomplete` to login+register fields; tried readonly-until-focus (suppressed the keyboard — bad); masked fields via `type=text`+`-webkit-text-security`, then via a JS `MaskedInput` (no `type=password` at all). None fixed it → AutoFill was never the cause.
- **Real cause:** HappyWeb's overscroll/pull-to-refresh + an overlay search bar. Fixes: `overscroll-behavior:none` globally; JS `--app-h` (=`window.innerHeight`) drives the app-shell height because `dvh`/`svh` report the full screen while the visible area is ~128px shorter (proven via a new `?debug=1` layout-readout overlay + event logger); mobile nav `bottom` offset by `100dvh - --app-h` so the fixed bar lifts into view past the search bar.
- Also made the **service worker opt-in / off by default** (login checkbox "Install as app & work offline"; self-heals existing installs by unregistering).
- Short-page reload (swipe not absorbed → document overscroll → HappyWeb reload): new `useOverscrollGuard` hook (client/src/hooks) mounted in Layout — always-on version of useScrollLock's touchmove guard. On a vertical swipe with no scrollable ancestor (short page) or at a scroller's edge, `preventDefault`s to kill the native overscroll; horizontal gestures left alone (nav strip). Decision logic verified in preview; can't repro HappyWeb locally so awaiting Brian's device test.
- **Open:** confirm on-device that the nav-visibility offset + overscroll guard fully resolve it. If HappyWeb still reloads despite preventDefault, it intercepts swipes below the web layer and there's no further web-level lever. See memory `project_happyweb_ipad`.

### 2026-05-31 — Focus mode: no auto-focus; More panel 5-wide
- StepFocusModal no longer auto-focuses the answer textarea on open (removed the `taRef.current?.focus()` timeout) — on mobile that forced the keyboard up and shoved the layout. `taRef` kept as the textarea ref; kid taps to type.
- Mobile menubar "More" sheet: section tile grid changed `grid-cols-4` → `grid-cols-5` so it's 5 icons wide. Client-only (Layout.jsx + UserTaskDetailPage.jsx), esbuild clean.

### 2026-05-29 — "Start this badge" preview modal: summaries + chevron-expand
- Mirrored the optional-picker treatment in BadgePreviewModal ("I want to start this badge"): new `PreviewStep` component shows each requirement/optional's `short_text` summary with a ▶ chevron that expands the full original text in a boxed inset. Lifted `expandedSteps` Set state (keys `r<id>`/`o<id>` so req/opt ids can't collide) + `toggleStep`. Both Required and Optional Pool lists use it.
- Server: `/badges/:id` detail endpoint now SELECTs `short_text` on requirements too (optionals already had it). (`badges.api.js` already passed the kid's `level` to getBadge — no client API change needed; the modal already renders requirements only when a level is set.)
- Only 2 files changed: `server/src/routes/badges.js` + `client/src/components/badges/BadgePreviewModal.jsx`.
- Static-verified: PreviewStep def 1 / uses 2, expandedSteps + toggleStep present, old <li> blocks gone, esbuild clean, badges.js node --check OK. Live browser verification BLOCKED — preview server dropped out at end of session ("Server not found"); needs a visual re-check next session (open a not-enrolled badge → "I want to start this badge" → confirm summaries + chevron-expand on Required + Optional Pool).

## Session Start: 2026-05-30 15:27 EDT

### 2026-05-30 — React ErrorBoundary so a page crash no longer blanks the app
- New `client/src/components/shared/ErrorBoundary.jsx` (class component, `getDerivedStateFromError` + `componentDidCatch` logs to console) renders a styled fallback ("Something went wrong" + Reload button + the error message), Tailwind/dark-mode aware. Wired in `Layout.jsx` around `<Outlet/>` as `<ErrorBoundary key={location.pathname}>` so navigating to another route resets the boundary and recovers automatically; the nav sidebar stays outside it so only the page content area shows the fallback.
- Verified live on /tasks/52/74 via a temporary query-gated throw: fallback rendered with nav intact (no blank #root), error message shown; throw removed and a clean reload confirms the real page renders fully. (Also caught a transient stale-HMR "pickerExpanded is not defined" — the WORK_LOG-noted wedged-preview artifact; actual code at UserTaskDetailPage.jsx:1327 is correct.)

## Session Start: 2026-05-29 17:33 EDT (evening)

### 2026-05-29 — Optional-picker shows summaries + chevron-to-expand description
- The "Pick X more optional tasks" modal now shows each optional's `short_text` summary (falls back to full text), with a ▶ chevron on summarized rows that expands an inline box with the full original text. `/badges/:id/optionals` endpoint now SELECTs `short_text` (both level + all-levels queries, via replace_all); picker rows became a div role=button (so the chevron button can nest) with `pickerExpanded` Set state.
- REAL BUG (blank screen, NOT a wedged preview as I first misdiagnosed): my initial edit adding the `pickerExpanded` useState + `togglePickerExpand` had silently failed to apply (bad anchor), so the picker render referenced undefined `pickerExpanded`/`togglePickerExpand` → runtime ReferenceError crashed UserTaskDetailPage to a blank #root (esbuild passes — undefined-var refs are runtime-only; no error boundary). Inserted the state after the real `areaBrowser` declaration. Verified live on /tasks/52/74: page renders (20 rows, 6 chevrons on summarized optionals), chevron expands the full original text in a box, no vite error. Lesson: trust the blank screen + always grep that a referenced symbol is actually DEFINED, not just that esbuild parses.
- Flagged follow-up: add a React error boundary so a page render crash shows a fallback instead of blanking the whole app.

### 2026-05-29 — Fullscreen button on every Curiosity step
- Replaced the description-only ℹ "Open full step" button in `StepItem` with a `faExpand` "Open full screen" button shown for EVERY completable Curiosity badge/award step (gated `taskSet?.badge_id && !isAutoLinked && !showInput`), so any step — short or long — can open the fullscreen focus view. Auto-linked "Earn the X badge" steps (own medallion, auto-complete) excluded. Client-only, UserTaskDetailPage.jsx. Verified live: 11 fullscreen buttons = 11 mark-checkboxes on /tasks/52/74, opens focus mode, no vite error.
- Focus-mode heading polish: title-only steps (no separate description) now show a generic heading ("Required step" / "Chosen step" by `is_optional`) with the actual step text in the boxed left-justified card — matching how summarized steps show short-title + full-text-card. Verified: required step → "Required step" + text in box; optional → "Chosen step" + text in box.

### 2026-05-29 — Archive→Delete(unassign) toggle on the user task detail page
- On UserTaskDetailPage the archive control now becomes a **Delete (unassign)** button when nothing is checked off, with its own red confirmation modal; once any step is completed it stays **Archive** (preserve history). "Nothing checked" mirrors the server via `completions.length === 0`.
- **Visibility**: a parent always sees the control (on their own or a kid's page); a kid only sees it for a badge/award **they self-enrolled** (`assigned_by === their id`). Parent-assigned items hide the control from the kid (so kids can't ditch parent-assigned chores/badges either).
- New `DELETE /users/:userId/task-assignments/:taskSetId` (soft `is_active=0`, refuses with 409 if any completion exists, permission-gated parent-or-self-enrolled). GET detail now returns `assignedBy`. Added `taskSetsApi.deleteAssignment`. Verified live (parent view): Advanced Cooking (0 done)→Delete, Advanced Aviation (2 done)→Archive, real delete flipped is_active 1→0 + redirected, restored after. NOTE: server change → prod needs image rebuild.

### 2026-05-29 — Badge-step summaries (short_text) + focus mode — COMPLETE
- Goal: long badge/award steps get a punchy one-line title; full text becomes the step description, viewable in a fullscreen "focus mode" (badge on top, full text, answer textarea, Mark complete).
- DONE: migration v80 adds `short_text` to badge_level_requirements + badge_optional_requirements (original `text` untouched, reversible). Pilot of 40 steps approved by Brian — style = **punchy imperative 4-8 words, drop level-counts/example-lists, keep OR-choices, "Teach someone…" boilerplate → "Teach someone a skill from this badge"**. Cutoff: steps >20 words.
- RUNNING: background workflow `summarize-badge-steps` (150 batches × 50 = 7,494 distinct long steps) writing /tmp/longsteps/result_NNN.json. Apply script ready: `server/scripts/applyShortText.mjs` (joins batch+result files, writes short_text to every matching row where NULL; quality-gated to skip non-shorter/runaway summaries; idempotent + reversible).
- DONE (plumbing): enroll wiring in `badges.js` — `stepNameDesc()` helper sets task_step.name = short_text (full text → description) on all 4 paths (required, optional, swap, add-optional). `short_text` added to export/importBadgeLibrary (import null-defaults for old snapshots). `applyShortText.mjs` now ALSO backfills existing active Curiosity enrollments (optionals via badge_opt_req_id, required by text match; safe — completions key off task_step_id).
- **Phase C focus mode DONE** (client-only, UserTaskDetailPage.jsx): new `StepFocusModal` fullscreen view — badge medallion + badge name + "Level 5 · Owl" pill on top, the short title, the full step text in a card, an answer textarea when the step needs input, and a pinned "✓ Mark complete" footer (disabled until an answer is typed for input steps). `StepItem` gained `taskSet` prop + `hasDetails` + `focusOpen`; long steps route both the row click and the ℹ "Open full step" button into focus mode; completion calls the same `onToggle(step,false,resp)`. taskSet passed to all 4 StepItem render sites. Verified live on /tasks/52/22 (Advanced Aviation): focus mode opens with badge/level/short-title/full-text/answer/Mark-complete, esbuild clean, viteError false.
- Fix: X button didn't close focus mode — the modal is portaled to <body> but React replays events through the COMPONENT tree, so the X click bubbled to StepItem's row onClick and re-opened it instantly. Added `e.stopPropagation()` on the portal root + X button. Verified live: closedOk true (open→X→closed).
- Drifted-enrollment fix: a long unsummarized step on /tasks/52/22 (Advanced Aviation) turned out to be TEXT DRIFT — its optional wording no longer exists in the current library (the badge's optionals were rewritten in a prior overhaul), so it couldn't be relinked/summarized. Library itself is 100% summarized (GAP=0); first sweep missed nothing. `backfillStepShortText.mjs` extended to also RELINK orphaned optional picks by text (61 relinked, 29 enrollments got short titles). Only 2 enrollments were truly drifted (Advanced Aviation ts22 user52, About Me ts34 user56); re-added both from the current summarized library via a one-off script (preserved user/level/assigned_by/pin; cleared 2 trivial completions each). Now ts22→74, ts34→75; 0 orphaned optionals remain; new aviation enrollment shows summarized steps + focus mode, old long step gone. Backup: family.db.bak-readd-drifted.
- Re-exported snapshot has 9,157 short_text entries. Out of scope (future): summarizing award *activity* steps (awardSteps.js — sourced from award_config, no short_text col).
- DEPLOY: server + migration v80 → image rebuild; badge-library → export/import; run `backfillStepShortText.mjs` in container for existing prod enrollments.

### 2026-05-29 — Inbox: chat-bubble indicator on rows with a kid's input
- Notification rows whose `detail` is set now show a 💬 before the title (zero-dep emoji, matching the existing ▶ glyph style), so a parent can see at a glance which rows have a typed response to expand. Verified live: bubble shows on the row with input, absent otherwise.

### 2026-05-29 — Inbox notifications: expandable chevron showing kid's input
- Each inbox notification row gets a chevron (▶→▼) that expands to show the full untruncated title + the kid's typed response. Stored the response on the notification at insert time: new `inbox_notifications.detail` column (migration v78), `insertNotification` accepts `detail`, the step-toggle handler passes `inputResponse` for both task_step and task_set notifications, and `GET /inbox` SELECTs `detail`. Offline inbox cache passes it through (no field whitelist). InboxPage: `expandedNotifs` Set state, collapsed rows truncate / expanded show `whitespace-pre-line` + a "Their response" box. Verified live: seeded a notif with a long title + input, collapsed hid the input, expanding revealed it; test row cleaned up afterward. NOTE: server + migration → prod needs image rebuild.

### 2026-05-29 — Fix: per-kid Badge & Award Notifications dropdown was never added
- The earlier per-kid notification work landed the server side (column, family.js, notify logic) but the SettingsUserDetailPage Edit had silently failed (wrong old_string — guessed the Max Active input's classes). Re-applied: the dropdown now renders in the Badges section under Max Active Badges. Verified live on /settings/users/53 — control present, options off/each_step/on_completion.

### 2026-05-29 — Hide "Discover X" Area pills in settings/tasks
- Extended the `renderRow` tag filter on SettingsTasksPage to also drop Area-of-Discovery tags (`!tag.startsWith('Discover')`) alongside the existing Award/Badge filter — inside the badge groups the area is noise. Verified 0 Discover pills after expanding Badges.

### 2026-05-29 — Per-kid badge/award parent-notification setting
- New per-kid `users.badge_notify_mode` ('off'|'each_step'|'on_completion', default off) — migration v77. For Curiosity task sets (badge_id set), the step-toggle handler now uses the kid's `badge_notify_mode` instead of the task_set's own `notify_mode`; regular sets unchanged. `userTasks.js`: taskSet SELECT now includes badge_id, user SELECT includes badge_notify_mode, computed `notifyMode` drives both notification checks (0 old taskSet.notify_mode refs remain).
- `family.js`: added to GET user SELECT, zod UpdateUserSchema, and PUT handler. Client: per-kid dropdown added to the Badges section on SettingsUserDetailPage (beside badge level / max active).
- Edit Set modal (SettingsTasksPage): for Curiosity sets (category==='Curiosity') the Parent Notifications dropdown is replaced with a "Set per kid →" link to /settings/users, and the Display Mode (list/card) chooser is hidden (Curiosity always uses list/medallion). `openEdit` now captures badge_id.
- Verified: migration applied (column present, all users default 'off'), server healthy, all 5 files pass node --check / esbuild parse. Live UI screenshot blocked by preview tooling timing out this session.

### 2026-05-29 — Drop redundant Award/Badge pills inside their groups
- In SettingsTasksPage `renderRow`, filter out the "Award" and "Badge" tags before rendering the purple pills — inside the Awards/Badges group the type is already implied. Other tags (e.g. "Discover Character") still show. Verified: 0 pills after expanding Awards.

### 2026-05-29 — Badge group: single→flat row, multi→stacked-cards look
- In SettingsTasksPage's Curiosity grouping, a badge/award with only ONE level now renders as a normal flat row (`renderRow` — icon + name + Assign/Edit/Delete, click to view steps) instead of a chevron group. With 2+ levels it stays a collapsible group and, while collapsed, shows a faint second card peeking below the main row (absolute `inset-x-2 bottom-0 h-3` ghost card) so it reads as a stack/collection. Verified: esbuild parses clean, single-guard + stacked-hint each present once, no TDZ (renderRow initialized before first group execution). Visual preview verification blocked by flaky preview tooling this session.

### 2026-05-29 — Collapsible Curiosity → Awards/Badges → per-level grouping (settings/tasks)
- Restructured the Curiosity category on SettingsTasksPage into nested collapsibles: **Curiosity opens by default**, with **Awards** and **Badges** sub-groups **collapsed by default** (split via `badge_is_award`). Within each, task sets are grouped by `badge_id` so a badge/award shows as ONE normal-looking row (icon + name + "N levels" count) with a **chevron** instead of edit/delete; expanding reveals its per-level entries (level pill via BADGE_LEVELS, e.g. "Level 5 · Owl") each keeping the Assign/Edit/Delete actions. Other categories render unchanged. `isCollapsed` defaults updated (`::Curiosity` open; `::Curiosity::*` collapsed). Verified live: compiles clean, Bowling → "Level 5 · Owl". Note: heavy tool-output batching this session — changes confirmed via `git diff` + DOM inspection.

### 2026-05-29 — Earn-badge underline everywhere + sub-header + SWAPS delete + L5 audit
- Extracted the "Earn the X badge" dotted-underline into a shared `client/src/utils/earnBadgeRef.jsx` helper; now used by the optional picker AND the "Start this badge" preview modal (`GET /badges/:id` now resolves refs on requirements + optionals). Verified resolution (Fire Building→Fire Safety, Foods→4 food badges, Computers→Internet/Internet Safety).
- Optional picker modal got a `subtitle` (new shared-`Modal` prop) showing "N available to choose from" under the title.
- Soft-deleted the non-badge "Annual SWAPS Event" (#1675, `is_active=0`; 0 refs).
- L5 audit: only Event Planning (9) & Fire Building (8) exceed 7 L5 requirements — both legit (real content, no bad "do requirement X" steps; back-ref cleanup already removed those).

### 2026-05-29 — Strip "* " indicators + clean up "Do Level N requirements" back-refs
- Removed leading `* ` (8) and `*. ` (4) requirement indicators (redundant — required steps already sit under a Required section) + 2 enrolled Bowling task_steps.
- Cleaned the cross-level "Do/Complete Level N requirements 1 & 2" family via a classifier script (dry-run first). Since enrollment already includes every prior level's steps, these are redundant: **HID 65** pure/corrupt/mangled back-refs, **STRIPPED 22** to keep only their own added instructions (Knitting→"Cast on 15 stitches…"), **KEPT 4** continuation rows full (Coloring "…except color N pictures"). Deactivated 2 matching enrolled steps. Backups: family.db.bak-20260529-{asterisk,backrefs}. Prod needs export/importBadgeLibrary.

### 2026-05-29 — Fix nested `<button>` warning in BadgeBrowser
- The badge grid card was a `<button>` wrapping the bookmark-toggle `<button>`, which React flagged with `validateDOMNesting (<button> cannot appear as a descendant of <button>)`. Converted the outer card to a `<div role="button" tabIndex={0}>` with an `onKeyDown` (Enter/Space → `handleCardClick`) so click + keyboard behavior and styling are unchanged. Verified on `/badges/52`: 0 nested button-in-button, console clean, card still focusable and Enter opens the preview modal.

### 2026-05-29 — Sticky header on the optional-tasks picker modal
- Added an opt-in `stickyHeader` prop to the shared `Modal` (default off, so other modals are unchanged) and enabled it on the optional-tasks picker. The "Optional tasks — N of 7 selected" title now pins to the top while the list scrolls so the count stays visible. Gotcha: sticky pins relative to the scroll container's *content* box, so the panel's `pt-6` left a 24px gap where cards peeked above the header bg — fixed by moving the top padding off the panel (`pt-0`) onto the header itself when sticky.

### 2026-05-29 — Badge library cleanup: scraped gibberish + junk "." optionals
- Stripped the scraped CU website footer ("Disclaimer: Our web pages…" + wp-emoji-loader JS, ~13.6KB) that had been appended to **71 optional requirements** (incl. Bowling's "Find out what bowling pins are made of…"). Truncated each at the "Disclaimer:" boundary — uniform across all 71, 0 in `badge_level_requirements`. Deleted **5 junk lone-"." optionals** (Bowling req 10, Accountability, Computers, Costume Design ×2) — none were referenced by any kid's added step. Backup at `data/family.db.bak-20260529-cleanup`. NOTE: library lives in the DB; prod still needs the export/importBadgeLibrary deploy to pick these up.

### 2026-05-29 — Auto-link "Earn the X badge" in badge steps
- Badge requirements/optionals that say "Earn the {Name} badge" now auto-link to that badge just like awards do. New `services/badgeRefLink.js` parses the phrase (anchored on "badge", requires an article so the Level-5 "this badge" boilerplate is skipped) and resolves it to a real non-award badge by name. The kid-task GET endpoint derives `linked_badge_id` at read-time for any unlinked step (so existing `StepItem` renders the medallion/progress ring, or a "Start the X badge" preview when not enrolled) and the `/optionals` endpoint flags resolvable rows so the picker modal dotted-underlines the phrase. ~70–77% of refs resolve cleanly; drift ("Math"→Mathematics), "X or Y" compounds, and Area words ("Character") correctly stay plain text. Verified on user 52 (Advanced Aviation → Airplanes medallion; "Earn the Drones badge" dotted-underlined in the optional modal).

## Session Start: 2026-05-26 (morning)

### 2026-05-26 — Pin task sets to the top of the kid's lists
- New `task_assignments.is_pinned` column (v75) + `PATCH /api/users/:userId/task-assignments/:taskSetId/pin`. UI: pin button in the chevron column on the detail page (between back chevron and tree icon), amber when active. Pinned items surface above the folder cards on `/tasks/:userId` and float above the in-progress / not-started / completed buckets inside the group pages. Pinned sort on `/tasks/:userId` itself is type-then-status (awards → badges → loose, in-progress → not-started → completed).

### 2026-05-26 — Award-link mini badges on each badge medallion
- Bulk task-assignments endpoint now attaches a `linked_awards` list to every enrolled badge — every award the kid is enrolled in whose steps point at this badge via `linked_badge_id`, `linked_task_set_id`, OR a `linked_badge_category` match (the `*` cross-area sentinel is excluded). Renders as a fan of small 26px circles (3px gray outline, 3px overlap) tucked into the badge's bottom-right with the outer edge just kissing the progress ring. So U.S. Constitution shows Liberty + Discovery, Joy shows Discovery + Fruit of the Spirit, etc.

### 2026-05-26 — Responsive medallion sizing + pinned-divider polish
- `useMedallionSize()` hook: 104px on mobile (<640px), 120px from sm+ — keeps the iPhone-12-mini layout breathable inside the page padding while letting the badges grow on wider screens. Inner disc + arc-text scale as size×0.77 / size×0.29 so they look right at both sizes. Folder cards on KidTasksPage consume the same hook for symmetry.
- Horizontal divider after the pinned row on `/tasks/:userId` and inside the group pages so pinned reads as a deliberate "shortcuts" group. Needed `justify-self-stretch w-full` because `justify-items-center` was collapsing `col-span-full` items to width 0.
- Bumped row-gap on the mobile 3-col grid from 4px → 20px so wrapping rows actually look like separate rows.

### 2026-05-26 — Award "tree map" view
- New `/tasks/:userId/:taskSetId/tree` route + `AwardTreePage` component. Renders the parent award as a 140px medallion at top-center, with each badge/sub-award step as a 104px child medallion below, connected by SVG lines drawn from measured DOM positions (re-measured on resize via ResizeObserver so the connectors stay anchored when children wrap on narrow viewports).
- Children sorted in-progress (% desc) → not-started → completed (alphabetical within bucket). Clicking a child with an enrolled `linked_task_set_id` jumps to its detail page; pure category slots ("Earn any Art badge") fall back to the parent award.
- `faSitemap` button on `UserTaskDetailPage` directly under the back chevron — only shown when at least one step has a `linked_badge_id` / `linked_badge_category` / `linked_task_set_id`, so plain projects don't get a useless button. `*` cross-area sentinel renders as "Any badge" (not "Any * badge"); area sentinels strip the "Discover (the)" prefix.

### 2026-05-26 — Bowling badge: backfilled Level 5 reqs + 18 optionals
- The CU Bowling page is missing the two starred Level 5 requirements (page jumps straight to item 3) and the optional pool was empty in our DB despite `level_opt_counts.level5=7`. Inserted:
  - Two `level=level5` rows: `* Do Level 4 requirements 1 & 2` and a made-up capstone `* Bowl 3 games and try to beat your personal best, OR teach someone the basics of bowling (safety, etiquette, and how to keep score).`
  - 18 `level=NULL` optionals matching CU items 3–9 and 11–21 (item 10 was blank on the page, skipped). `req_number` preserved from the source so the numbering matches the page.
- No active enrollments existed, so no existing kid task lists are affected. Future enrollments at any level pick from the full shared optional pool.

### 2026-05-26 — KidGroupPage sort: in-progress (by %) → not-started → completed
- The `/tasks/:userId/group/{badges,awards}` lists now bucket-sort: in-progress first (highest % at top, so the kid sees what they're closest to finishing), then not-started, then completed at the bottom. Within in-progress, sorted by completion ratio desc; within other buckets, alphabetical. Archived view keeps simple alphabetical.

### 2026-05-26 — Removed KidTasksPage filter-pills row
- Dropped the "All / type / category / tag / level" pill row on `/tasks/:userId` and also unwired `onPillFilter` from the medallions so card-pill clicks no longer apply an invisible filter (the row was the only visible reset). Underlying `activeFilter` / `filterOptions` / `setMatchesFilter` machinery is now inert; left in place for now to keep the diff minimal, can be pruned later.

### 2026-05-26 — Pruned KidTasksPage filter dead code
- Deleted the now-inert filter machinery from `KidTasksPage.jsx`: `activeFilter` state, `filterOptions` IIFE, `setMatchesFilter`, the unused `.filter()` in `sortedSets`, `togglePillFilter`, and `filterDotColor`. Collapsed the conditional empty-state copy to just "No tasks assigned yet." `BADGE_LEVELS` import retained — still used by `kidLevelCfg` for the folder-card progress arcs. Verified `/tasks/52` renders normally in the preview with the 3 medallion view (Awards/Badges folders + 🎯 set), no new console errors.

### 2026-05-26 — "Shared with" badge-library filter
- BadgeBrowser gets a violet "Shared with…" dropdown listing every other family member with a `badge_level`. Selecting one filters the library to badges that user is currently enrolled in (any level), so a parent picking a badge for one kid in the "Pick a badge for this step" modal can intentionally choose something a sibling is already working on. Since the BadgeBrowser is shared, the filter shows up on `/badges/:userId` and inside the "Browse Badges" modal on KidTasksPage too.
- Each dropdown option shows a live count "Name (N)" reflecting the current type/category/search/newOnly filters, and options with 0 are disabled — so you can tell at a glance which siblings have anything to coordinate in this view. Backed by a new `GET /api/badges/shared-counts` endpoint that runs the same WHERE conditions as `/badges` but groups by `task_assignments.user_id`.
- New server param `?enrolledByUserId=` on `GET /api/badges`. Guarded with a same-family check (`users.family_id = req.user.familyId`) so the filter can't be used to probe another family. Adds a single `EXISTS` clause; unrelated to the existing `enrolledOnly` flag which uses `bookmarksFor`.
- Files: `server/src/routes/badges.js`, `client/src/api/badges.api.js`, `client/src/components/badges/BadgeBrowser.jsx`.

### 2026-05-26 — Bigger badge medallions + responsive grid
- KidTasksPage / KidGroupPage badge medallions bumped from 96→120px, container switched from `flex flex-wrap` to a responsive grid: `grid-cols-3 sm:4 md:5 lg:6 xl:8` with `justify-items-center` on mobile and `lg:justify-items-start` on desktop. iPhone 12 mini fits 3 across by extending the grid past the page padding with `-mx-4 sm:mx-0` (3×120 + 2×4 gap = 368 < 375); 1440-wide desktop shows 8 per row, left-aligned.
- Inner image disc grew from `w-16` (64px) to `w-24` (96px), arc-text radii from 22/26 → 36/40 to keep proportions inside the larger ring. Affected files: `TaskSetCard.jsx`, `KidTasksPage.jsx`, `KidGroupPage.jsx`.
- Side-fix: rebuilding the API server on Node 24 required bumping `better-sqlite3` from `^9.4.3` → `^12.10.0` (9.x has no Node-24 prebuilt and its source no longer compiles against V8's C++20 headers).

## Session Start: 2026-05-25 (evening)

### 2026-05-25 — Prod deployment + slug-based award badge linking
- Shipped today's library overhaul to prod via new `exportBadgeLibrary.js` / `importBadgeLibrary.js` flow (idempotent: upsert badges by id, clear+reinsert reqs/opts, never touches user data). Docker container gotchas documented in `PROD_DEPLOY.md` + memory.
- STEAM's "Earn the Math badge" row converted from name-keyed (`'Math'`) to slug-keyed (`'mathematics-badge'`) so future enrollments link correctly regardless of name drift (CU's canonical name is "Mathematics"). `awardSteps.js` prefers slug, falls back to case-insensitive name match.

### 2026-05-25 — Massive badge-library + award progress overhaul (5+ hour session)

**Library import + scrape (96 missing + 153 emoji backfill + 26 broken refresh)**
- Built a Chrome-MCP-driven scrape pipeline (`server/scripts/scrapeCuBadges.js`, `parseScrapedTexts.js`, `mergeScrapedBadges.js`, `refreshScrapedBadges.js`, `backfillEmojiImages.js`). Browser fetches CU pages with the user's authenticated session via the Claude-in-Chrome extension; raw text + og:image streams back through a dev-only POST sink (`/api/_scrape-sink` in `app.js`).
- **+81 truly-new badges** added from CU's Yoast sitemap (Shakespeare, Star Trek, Steampunk, Charcuterie, Microsoft Office, Seven Teachings, Zombie Apocalypse, Martial Arts, etc.). All cropped, imaged, level-tagged.
- **+152 emoji backfills**: scraped og:image for the 151 badges that had only an emoji + 1 retro-fix. Cropped + ringed. `scraped_at` deliberately preserved so they don't pollute the "New" filter (image swap ≠ new badge).
- **26 broken-from-March badges refreshed** (Marshmallow, Teal Pumpkin, Microsoft Office, Seven Teachings, Water Games, etc.) — the original 2026-03-04 scrape had partial level data or missing optionals. Re-scraped each.
- Parser learned several CU author variations: "Do/Choose/Complete N requirements", "Do the M starred plus N optional", digit-or-word counts ("4" vs "four"), shared starred reqs across levels (Marshmallow pattern), en-dash section separators, URL-on-its-own-line continuation, multi-line sub-bullets, name-detection fallbacks for pages with no `<h1>` (Goosebumps), and 8-underscore requirement markers (Math).
- Sentinel `linked_badge_category='*'` for cross-area award slots (STEAM's Man Made Wonders + outdoor science + Biography rows).

**Schema (migrations v72 → v74)**
- v72: `badges.scraped_at` — powers the "New" badge browser pill.
- v73: `task_steps.linked_task_set_id` — per-step user-chosen badge link, overrides auto-pick.
- v74: `badge_optional_requirements.level` — for badges (Math) whose optionals are scoped per-level rather than a shared pool.

**Award engine improvements**
- `awardSync` now auto-completes BOTH `linked_badge_id` AND `linked_badge_category` award steps when the kid finishes a qualifying badge. Discovery Award's "Earn a badge in Art" steps actually auto-resolve now.
- Manual badge link API: `PATCH /api/users/:userId/task-assignments/:taskSetId/steps/:stepId/link`. Validates the target task_set belongs to the user.
- BadgeBrowser highlights already-enrolled badges with an emerald border + ✓ corner badge. Clicking an enrolled badge in browse mode jumps to the kid's task page; in pick mode it links the badge to the calling step. Same logic powers the new "Picked" filter pill (next to Bookmarked / New).
- Swap pill on linked-badge step rows lets a parent re-pick which badge fills a category slot.
- New `count_at_level` award detail (`CountAtLevelAwardDetail`) for WOW: shows progress count + completed-badge medallions at the award's level. Retroactive credit; no manual checkboxes.
- Weighted award progress (`client/src/utils/awardProgress.js`): a step linked to a 9-substep badge counts as 9 toward the denominator; unlinked slots use level-average (`{preschool:3, level1:5, level2:7, level3:9, level4:12, level5:15}`, empirical cumulative). Mirrored server-side in the bulk task-assignments endpoint so folder cards match detail-page rings.

**Cropper + image pipeline fixes**
- `cropBadgeImages.js` now flattens transparent PNGs to white before trim so the colored ring on Shakespeare/Big Cats/Star Trek/Steampunk gets caught and stripped. Skips `award-*` files (they have their own pipeline).
- All `<img alt={name}>` swapped to `alt=""` to prevent BIG TEXT title flash during image load (15 spots across the client).

**UI polish**
- Folder cards on KidTasksPage have curved "AWARDS / FOLDER" and "BADGES / FOLDER" arc titles, level-tinted progress rings, +4 padding so they don't sit flush against the filter pills.
- Step text rendered with `whitespace-pre-line` so Math's multi-line sub-bullets stay on separate lines.
- Bookmark + New + Picked filter pills on BadgeBrowser (Picked = enrolled-only).
- Edit Step modal in `TaskSetDetailPage` gates the LinkedBadgePicker behind a checkbox; hidden when family settings have badges off.

**Dev infrastructure**
- Vite client moved to strict port 6010 via `.claude/launch.json`. `vite.config.js` API proxy default now 3010 (was 3001 — conflicted with AuditProofv2).
- Killed a stale `server/public/` from May 20 that was being served on top of the live dev API and confusing the preview panel; renamed to `server/public.stale-2026-05-20` and out of the way.
- Dev-only POST sink endpoint `/api/_scrape-sink` for browser-to-disk handoff during in-page scrape loops.

### 2026-05-25 — Max Active Badges raised to 50 + dashboard rings capped at 6
- Client UI cap (`SettingsUserDetailPage`) raised from 10 → 50, server Zod schema (`family.js`) from 20 → 50. Existing server enrollment guard in `badges.js` already reads the per-user value, no change needed.
- `DashboardTable` + `KidOverviewPage` now slice the task-set rings to the top 6 via new `client/src/utils/topTaskSets.js`: in-progress first (sorted by % desc, then by step count), then completed if there are leftover slots. Stops a kid with 50 active badges from blowing out the row.

### 2026-05-25 — Badge library audit: 96 badges missing from CU library
- New `server/scripts/auditBadgeSitemap.js` pulls the Yoast SEO `page-sitemap*.xml` from curiosityuntamed.com, extracts `/badges/{slug}/` URLs, and diffs against our local `CuriosityUntamed/badges.json` (the source of truth for our 751 imported badges). Read-only — prints two lists and exits.
- First run: 841 slugs in sitemap, 751 in our JSON → **96 missing** (Shakespeare, Skating, Star Trek, Steampunk, Charcuterie, Native Americans, Web Development, …) and 6 obsolete-in-DB slugs (`art-in-nature` → `art-in-nature-2`, ligature-corrupt `college-specific`, etc.). The original badge-list page just doesn't index every published badge post; sitemap is the better source of truth.

## Session Start: 2026-05-24 (morning)

### 2026-05-24 — STEAM Award: one row per badge, unique auto-match per category
- STEAM's "Earn 2 Life Science badges" / "Earn 2 Physical Science badges" / "Earn 2 Man Made Wonders badges" / "Earn 2 Art-area badges" activity rows are now 8 individual `badge_category` step rows (plus the Math badge, an outdoor-science row, and the Biography + 4 activity rows) — 15 steps total.
- New `badge_category` step type in `server/src/services/awardSteps.js` carries a category + custom display text. Renderer treats it like Discovery's area rows but with a friendlier name.
- `server/src/routes/userTasks.js` enrichment now returns *all* candidate enrollments per category (ordered by progress desc) and assigns a unique badge per step row via an `assignedTaskSetIds` Set — so two Life Science rows resolve to two different enrolled Sci&Tech badges, not the same one twice.
- Migration v68 backfill picks up the new step config; task_set 62 verified 15 steps with proper category links.

### 2026-05-24 — Awards live in production
- Pushed all 15 CU awards to prod (`dash.straychips.com` / miniserver). Migrations v64–v70 auto-applied on container restart; existing 751 badges untouched. Sync flow: `git pull` → `docker compose restart app` → `docker compose cp data/uploads/badges/. app:/data/uploads/badges/` → `docker compose exec app node server/scripts/importAwards.js`. Final counts: 766 total / 751 badges / 15 awards. Updated `reference_deployment.md` memory with the prod container details (service=`app`, DB at `/data/family.db`, WORKDIR `/app`, sqlite3 CLI not installed → use `node -e` with better-sqlite3 instead).

### 2026-05-24 — KidTasksPage: collapse badges + awards into folder cards
- Two folder cards (orange Awards, purple Badges, both filled folder icons) replace the per-badge clutter on the main page. Folder ring shows aggregate step progress across the (non-archived) sets, tinted with the kid's badge-level palette.
- New `/tasks/:userId/group/(badges|awards)` sub-pages list the contents with status pills (All / Not started / In progress / Completed / Archived), Area of Discovery pills (badges only), and a Browse modal.
- Awards render before Badges, then any non-Curiosity Project/One-Off sets in the same grid.
- Extracted the rich flippable card into `TaskSetCard.jsx` so the main + sub-pages share one component; ~+379 / –345 lines.

### 2026-05-24 — Minimal "circle only" task-set card variant
- TaskSetCard gained a `minimal` prop used on `KidTasksPage` + the group sub-pages: just the progress ring + badge image/emoji, no card chrome. Folder cards adopt the same compact shape.
- Track stroke uses the level's `trackColor` (per-level tuned in `BADGE_LEVELS` — Preschool/Level 1/2 softer than their `color`, Level 3 + 4 unchanged, Level 5 much lighter); completed arc uses `borderColor`. Stroke pushed flush to the wrapper edge (`r = (size - sw) / 2`) so there's no white halo before the shadow.
- Detail page header ring inherits the same treatment + 8px stroke for consistency.

### 2026-05-24 — Curved title on emoji + plain-set medallions
- Image-less badges and plain sets now get a curved SVG `<textPath>` title curving along the top of the cream/grayscale inner disc, with long names overflowing onto a `side="right"` bottom arc so both halves read left-to-right. Non-Curiosity sets get a grayscale variant of the cream gradient so the title has a background to sit on.

### 2026-05-24 — Archive task assignments
- Migration v70 adds `task_assignments.archived_at`. New POST endpoints for archive / unarchive. UserTaskDetailPage gets a subtle "Archive" button top-right with a confirmation modal explaining the task leaves the active list but stays under the Archived filter. KidGroupPage gets a 5th Archived status pill that swaps the data source. Archived rows show a gray banner with an Unarchive button on their detail page.

### 2026-05-24 — Award image polish
- Trimmed + squared 5 oversize 1080×1080 award icons (Discovery, Liberty, Fruit of the Spirit, Major, WOW) that were tiny inside their thumbnails due to source-image padding. Baked the trim+square step into `importAwards.js` so fresh installs auto-process new downloads (requires ImageMagick; silently no-ops without it).

### 2026-05-24 — Area-coverage award steps: auto-match + in-page browser modal
- Server now auto-picks the kid's highest-progress enrolled badge in each Area of Discovery (at the award's level) and attaches its `linked_task_set_id` + name + image + progress to area-linked award steps — so Discovery Award rows render with the matched badge's ProgressRing just like specific-badge steps.
- When an area still has no match, the "Find ↗" pill now opens a `BadgeBrowser` modal pre-filtered to that area in the same page (no full-page navigation). Enrolling a badge from the modal navigates to its task page; closing returns to the award.

### 2026-05-24 — Linked-badge steps: progress ring + open-or-enroll
- Server step query now enriches each `linked_badge_id` step with the user's enrollment info (`linked_task_set_id`, `linked_step_count`, `linked_completed_count`) for that badge — so the kid view can render progress without an extra round trip.
- Right-side thumbnail on award steps now behaves smartly:
  - **Assigned**: a `ProgressRing` wraps the badge image with the kid's `n/total` progress; click → `/tasks/:userId/:linkedTaskSetId` of the badge.
  - **Not assigned**: plain ringed thumbnail; click pops `BadgePreviewModal` for that badge, and enrolling navigates straight to the new task page.
- Preview modal lives on `UserTaskDetailPage`; an `onPreviewBadge` callback threads down to every `StepItem` so the same flow works for any award (Liberty, Fruit of the Spirit, Outdoors, STEAM, Life Skills).

### 2026-05-24 — Awards: cumulative levels grouped + badge auto-completion
- **Cumulative steps grouped by level**: `generateAwardSteps` for task_list awards reverts to cumulative (Preschool … awardLevel + the `all` bucket). New `task_steps.level` column tags each step with its source level (`preschool`, `level1`, …, `all`). UserTaskDetailPage's badge/award rendering groups consecutive steps under section headers (Preschool · Penguin, Level 1 · Otter, etc.) for task_list awards. Migration v68's regen now compares full step content (name + level + linkage) instead of just step count, so stale rows from earlier generations get refreshed.
- **Badge auto-completion**: New `server/src/services/awardSync.js` exports `syncLinkedAwardSteps(db, userId, taskSetId)`. After any task_step toggle (complete or undo), if the toggled step's task_set is a badge that's now 100% complete, every award step with `linked_badge_id` pointing at that badge gets an auto-completion row inserted; if the badge drops below 100%, those completions are removed. Called from both branches of the toggle endpoint in `userTasks.js`. Verified end-to-end on Liberty Award: completing the U.S. Constitution badge auto-checks Liberty's "Earn the U.S. Constitution badge" step (1/5), and uncompleting reverts it (0/5).
- **Manual toggle disabled on linked-badge steps**: Server rejects toggle requests on steps with `linked_badge_id` (400 error). Client `StepItem` adds `isAutoLinked` flag — checkbox renders with a dashed border + disabled state, with a tooltip explaining the step auto-completes when the linked badge is finished.

### 2026-05-24 — Awards: per-level only + linked-badge polish (Phases B + C)
- **Non-cumulative task lists**: `generateAwardSteps` for `task_list` awards now emits only the kid's exact level (plus the `all` bucket for STEAM). Each level's data already includes a "Complete all [prior level] requirements." step, so the prior cumulative behavior was redundant. Migration v68 regenerates steps for any award enrollment that hasn't been started yet — Outdoors at L5 went from 37 → 2 steps; Life Skills L5 went 180 → 30.
- **Phase B — linked-badge thumbnails on step rows**: When a step has `linked_badge_id`, the right-side thumbnail shows the actual badge image as a brand-ringed circle, clickable to the badge browser pre-searched by name. When `linked_badge_category` is set (Discovery's area steps), a small "Find ↗" pill deep-links to `/badges/X?type=badge&category=…`. Server `getUserTaskSet` step query enriched with `linked_badge_name` + `linked_badge_image` via a LEFT JOIN.
- **Phase C — admin step edit modal**: New `LinkedBadgePicker` (`client/src/components/awards/LinkedBadgePicker.jsx`) rendered inside the existing step edit modal in `TaskSetDetailPage`. Shows the current linked badge (with thumbnail) or area, with Clear / typeahead-search / area-dropdown controls. Server `StepSchema` gained `linked_badge_id` + `linked_badge_category` fields; create + update step endpoints persist them.

### 2026-05-24 — Unify awards onto standard task_steps
- Awards now generate real `task_steps` on enrollment (just like badges) instead of a custom `award_state` JSON blob + per-type detail pages. The `/tasks/:userId/:taskSetId` page renders awards with the same step rows as badges; settings/tasks shows the step count and the standard edit flow works.
- Migration v67 adds `linked_badge_id` + `linked_badge_category` to `task_steps` so a step can reference a specific badge (e.g. Liberty's "Earn the U.S. Constitution badge") or an area (Discovery's "Earn a badge in Agriculture"). Backfills steps for the 2 existing award enrollments. New shared service `server/src/services/awardSteps.js` generates the step list from any award's `award_type` + `award_config`; used by both the enroll endpoint and the migration backfill.
- Dropped `DiscoveryAwardDetail`, `SpecificBadgesAwardDetail`, `TaskListAwardDetail`. The `AwardDetail` dispatcher now only fires when an award has zero steps (manual / count_at_level / composite), falling back to `GenericAwardDetail` with the description + hint.

### 2026-05-24 — Life Skills Award filled in (180 activities, 6 levels)
- Added the full per-level Life Skills requirements (30 activities each for Preschool / Level 1-5, all sourced from the official CU sub-pages and pasted in by Brian since the pages are member-only). Each non-Preschool level starts with "Complete all [prior level] requirements" to mirror the printed checklist, same as Outdoors. A Level 5 kid sees all 180 steps grouped by level.

### 2026-05-24 — Awards data polish + rename task_set type Award→One-Off
- Fixed three mismatched badge names in award configs: `Pocketknife Safety` → `Pocket Knife Safety`, `Faithfulness` → `Faith/Faithfulness` (Fruit of the Spirit), and `Biographies` (non-existent badge) → an activity row in STEAM.
- Added explicit "Complete all [prior level] requirements." activity at the top of each level (1–5) in the Outdoors Award, mirroring how CU lists per-level requirements.
- Migration v66 renames the `task_sets.type` value `'Award'` → `'One-Off'` (table rebuild, same pattern as v28 for the CHECK constraint). Updated all server + client references. CU-award enrollments now use `category='Curiosity'` and `tags=['Award']` (matching the badge convention) so the settings/tasks filter has a single "Award" tag chip instead of duplicates from type + tag.

### 2026-05-24 — CuriosityUntamed Awards (Phases 1–4)
- **Phase 1 – Scrape + DB**: Migration v64 adds `is_award`, `award_type`, `award_config` to badges; v65 adds `award_state` to task_sets. New `server/scripts/importAwards.js` upserts all 15 CU awards (Discovery, Wow, Liberty, Fruit of the Spirit, Servant's Heart, Make a Difference, Leadership, Outdoors, STEAM, Life Skills, Elizabeth Vicory, Gem, Career Exploration, Cassi Jensen, Major) with images downloaded from the source pages. Each award has an `award_type` (specific_badges / area_coverage / count_at_level / composite / task_list / manual) and a per-type config blob.
- **Phase 2 – Browser UI**: `GET /api/badges` gains a `type` param (badge default / award / all) and a `names` param for bulk lookup. `BadgeBrowser` gets a 3-way pill toggle, hides the Area filter when viewing Awards, and renders an "AWARD" tag on award cards. `BadgePreviewModal` swaps to award-flavored copy ("🏆 Start tracking this award!" + a "How to earn it" summary per award_type).
- **Phase 3 – Discovery Award dashboard**: New `client/src/components/awards/DiscoveryAwardDetail.jsx` renders 9 Areas of Discovery as rows for the kid's enrolled badges at the award's level: 1 match → name + progress ring inline, multiple → dropdown defaulting to highest progress (selection persists via PATCH `/api/users/:userId/awards/:taskSetId/state` → `award_state.area_selection`), none → "Find a badge →" deep link to `/badges/:userId?type=badge&category=…` (BadgeBrowserPage now reads those URL params).
- **Phase 4 – Specific-badges + task-list awards**: `SpecificBadgesAwardDetail` (Liberty, Fruit of the Spirit) and `TaskListAwardDetail` (STEAM, Outdoors) share a row layout: badge steps show a progress ring if enrolled / "Start badge" button (opens `BadgePreviewModal`) if not; activity steps are parent/kid-checkable text rows persisted to `award_state.activity_done[stepKey]`. Outdoors steps accumulate from preschool up to the award's level; STEAM uses an `all` bucket.
- **Dispatcher**: `UserTaskDetailPage` now renders `<AwardDetail>` instead of the steps grid when `taskSet.is_award`. AwardDetail switches on `award_type`; unknown types fall through to a generic placeholder. Enrollment flow tweaks: award task_sets get `category='Award'` and empty tags so the header doesn't show duplicate "Award" pills.

## Session Start: 2026-05-23 (evening)

### 2026-05-23 — Badge images no longer cover ProgressRing progress arc
- On the dashboard + `/kid/:id` overview, CuriosityUntamed badge images sat at the full ring diameter and rendered on top of the SVG, hiding the progress stroke. Inset the children container ~12% so images sit inside the stroke, then split ProgressRing's SVG in two: the `bgColor` fill stays behind the children (so images aren't covered), and the track/progress strokes render on top with `z-10`.

### 2026-05-23 — Move KidTasksPage profile picker below the title
- On `/tasks/:userId` the parent's KidProfilePicker was inline with the ticket counter in the header row. Moved it to its own row beneath the header, matching the layout used by KidChoresPage/KidBankPage. Ticket pill stays top-right.

### 2026-05-23 — Dev ports moved to 4000 / 6010
- `scripts/dev-server.sh` now starts searching at 4000 (was 3001), `scripts/dev-client.sh` at 6010 (was 5174 — skips 6000 which Chrome blocks as the X11 unsafe port). Frees the 3xxx/5xxx ranges for Brian's other local apps. Updated `.claude/launch.json` preview proxy targets + README. Saved port reservations to memory.

### 2026-05-23 — Customizable "Sets & Steps" label
- Mirrored the existing `chores_label` pattern for a new `sets_steps_label` (migration v63, default `'Sets & Steps'`). Threaded it through `GET`/`PATCH /api/family/settings`, `FamilySettingsContext` (`setsStepsLabel` + `updateSetsStepsLabel`), and a second Label row on `SettingsPage` (gated on `useSets`).
- The two places that used the literal string — kid sidebar nav in `Layout.jsx` and the `SettingsTasksPage` `<h1>` — now render `setsStepsLabel`. Verified end-to-end: GET/PATCH return the new field, nav link + heading both flip to "Projects" when the label is changed.

## Session Start: 2026-05-21 (evening)

### 2026-05-21 — Move "Badges" out of Individual Pages into a Sets & Steps button
- Removed the "Badges" NavLink from the parent sidebar's Individual Pages section in `Layout.jsx`.
- Added a "Browse Badges" button (gated on `useBadges`) near the top of `KidTasksPage`.
- Extracted `BadgeBrowserPage` content into a reusable `BadgeBrowser` component (`client/src/components/badges/BadgeBrowser.jsx`) with a `compact` prop for modal usage. Page route is now a thin wrapper.
- `Modal` gained a `size` prop (`md`/`lg`/`xl`). The "Browse Badges" button opens BadgeBrowser inside an `xl` modal; enrolling closes the modal and navigates to the new task set.

### 2026-05-21 — TicketBlast cards tilt like a rocker switch on press
- `KidCard` in `TicketBlast.jsx` now applies a 3D `perspective(600px) rotateY(±18deg)` tilt for ~220ms on click: pressing "−" tilts the left side back/smaller (right side larger); pressing "+" does the inverse. The pressed half also gains a colored background tint to reinforce the rocker feel.

## Session Start: 2026-05-20 (evening)

### 2026-05-20 (continued) — Badge polish, AI content, data fixes, KidTasksPage redesign
- AI-generated 751 badge descriptions via Haiku 4.5 (`server/scripts/generateBadgeDescriptions.js`, ~$0.55 total) and 155 fitting emojis for image-less badges (`generateBadgeEmojis.js`, ~$0.05). Stored in `badges.description` and `badges.emoji`.
- Images: cropped all 596 badge images via ImageMagick trim+crop (`cropBadgeImages.js`) to strip drop shadows + colored level outlines, leaving just the inner content. Crop now runs automatically as part of `importBadges.js`.
- Data fixes (`fixMisattributedBadges.js`): re-parsed badges.json to recover 270 starred requirements that the original scrape had misattributed only to level5 (now promoted to preschool so they apply at all levels) and recovered 1,555+ optionals from level5 unstarred items. Soft-disabled 22 truly-empty badges (Disney parks, etc.) via `is_active = 0`.
- Migrations: v60 (use_badges family toggle), v61 (badges.description), v62 (badges.emoji). 9 canonical Areas of Discovery moved into task_set tags; category collapsed to "Curiosity" for badge sets.
- KidTasksPage redesign: greeting header with avatar + completed-today count + ticket pill; colored-dot filter pills with black-selected state; cards now have a primary category pill top-left, tag icon top-right (flip to back for full tag list), thicker progress ring with lighter track, taller cards in 2→3→4→5-column responsive grid, subtle vertical gradient (level-tinted for badge sets), softer shadow + outline, green ✓ overlay + "★ Done" footer when complete.
- Other UI: badge image fullscreen lightbox renders as circle; BadgePreviewModal flow (View → "I want to start" CTA) replaces forced-pick-on-enroll; existing enrolled badges allow re-enrollment after completion (in-progress check only); KidTasksPage filter shows derived pill options from visible sets and supports click-to-filter from any card pill; KidOverviewPage + DashboardRow + DashboardTable rings show the actual badge image.
- Level color palette: Preschool=red, Level1=yellow, Level2=blue, Level3=green, Level4=grey, Level5=black.
- Deploy: `server/scripts/seed-badges.sql` (3.8 MB) checked in to seed badge/req/opt tables on production with one command.

### 2026-05-20 — CuriosityUntamed Badge Library (Phases 1–3)
- Planned and implemented the full badge library feature: DB migrations v54–v59 (badges, badge_level_requirements, badge_optional_requirements tables; badge_level/max_active_badges on users; badge_id/badge_level on task_sets; is_optional/badge_opt_req_id on task_steps).
- Import script (`server/scripts/importBadges.js`) loads 751 badges, 5,357 level requirements, 9,370 optional requirements, and copies 596 badge images to `data/uploads/badges/`. Categories normalized to 9 canonical Areas of Discovery; "Do Level X requirements…" prefixes stripped from cumulative level reqs.
- New `server/src/routes/badges.js` with GET /api/badges (search + category filter + pagination), GET /api/badges/:id (full detail + optional pool), POST /api/users/:userId/badges/enroll (creates Award task_set + steps), PATCH optional-swap.
- Client: `BadgeBrowserPage` (kid view with search, category pills, badge grid), `BadgeEnrollModal` (optional picker), `SettingsBadgesPage` (parent assigns to kids), `badges.api.js`, `badgeLevels.js` constants.
- `SettingsUserDetailPage` gets Badges section: badge level dropdown (Preschool/Penguin → Level 5/Owl) and max active badges input.
- `UserTaskDetailPage` updated for badge sets: required vs optional step split with section headers, chevron toggle reveals unselected optional pool for swapping, level color pill shown in header.

## Session Start: 2026-05-05 (evening)

### 2026-05-05 — Fix kid terminal stuck on "Connection lost. Reconnecting..." loop
- Diagnosed: `activeConnections` counter in `wsService.js` was incremented before the daily-limit check. The `ws.on('close')` decrement handler isn't attached until later, so kids who hit the early `ws.close(4008, 'Daily time limit reached')` leaked +1 each connect attempt. After 3 leaks, every subsequent connect closed with `4029 Too many connections`, which the client *does* loop on (only `4008`/`1000` are special-cased to stop). Only a server restart cleared the leak.
- Fix: moved the connection-cap check + increment to *after* the daily-limit early-return so the 4008/4001/4029 paths never increment. The 4500 catch path already handles decrement safely via `Math.max(0, ...)`.
- Verified the dev server boots clean with the change (`[ws] WebSocket server ready` in logs, /api/health 200). Live verification of the leak fix needs a real kid login + `claude_time_limit=0` repro, which can't be driven from the dev sandbox.

## Session Start: 2026-05-03 (evening)

### 2026-05-03 — Drop persisted npm-global volume so kid `claude` isn't shadowed by stale binary
- Kid terminals failed with `Permission denied` on `/home/coder/.npm-global/bin/claude` and parent terminals hung at the v2.1.116 splash. Root cause for the kid: the per-user `claude-npm-${userId}` named volume preserved a broken Claude install across the auto-recreate-on-stale-image flow added in `ee7c3cc`, shadowing the freshly-built image binary.
- Removed the `claude-npm-*` bind from `getOrCreateContainer` so `/home/coder/.npm-global` always comes from the image; added a self-heal `chmod +x` to `entrypoint.sh`; documented the non-persistence in `CLAUDE.md` and the `Dockerfile`.
- Deploy: image rebuild + `docker rm -f` of all `dash-*` containers + cleanup of orphaned `claude-npm-*` volumes. Both kid and parent terminals working after the recreate.

## Session Start: 2026-04-11 (evening)

### 2026-04-11 — Fix SettingsUsersPage crash + grant-time heartbeat
- `SettingsUsersPage` used `choresLabel`/`choresLabelLower` in JSX without calling `useFamilySettings()` → `ReferenceError` crashed the whole page. Added the hook call to the component body.
- `KidWorkspace` heartbeat fired `POST /api/claude/heartbeat` every 30 seconds even while the kid was on the "Time's up" lock screen — this added 30 seconds of usage per tick, consuming any time a parent had just granted. Fixed: when `remainingSec <= 0`, the interval now calls `GET /api/claude/daily-remaining` (read-only) instead. When remaining becomes > 0 (parent granted time), it auto-increments `terminalReloadKey` to reconnect the terminal. Updated the "Time's up" screen copy to say the terminal will reconnect automatically.

## Session Start: 2026-04-10 (continued session)

### 2026-04-10 — Auto-detect stale kid containers after image rebuild
- `getOrCreateContainer` now compares the running container's image ID against the current `familydash-claude-code:latest` digest. If stale, it removes and recreates the container automatically (workspace volumes preserved). Updated `CLAUDE.md` with the rebuild deploy process.

### 2026-04-10 — Fix ticket adjustment modal not closing on success
- `QuickTicketAdjust` called `setOpen(false)` which doesn't exist (should be `handleClose()`). The adjustment succeeded but the ReferenceError was caught and displayed as "Failed to adjust tickets." Fixed with a one-line change.

### 2026-04-10 — Multiplayer room system for kid apps
- Built a full multiplayer WebSocket room system so kids can make their apps multiplayer. Three new server files: `roomManager.js` (in-memory room lifecycle, fun name gen, auto-cleanup), `multiplayerWs.js` (WS handler with origin + app validation, reconnect support), and `server/src/sdk/multiplayer.js` (self-contained browser SDK with iPad-hardened reconnection, built-in lobby/player list UI).
- Refactored `wsService.js` and `index.js` to use `noServer` mode for both terminal and multiplayer WebSocket servers with path-based upgrade routing.
- Updated `CLAUDE.md.template` with full multiplayer API docs + complete example game so kids' Claude instances know how to wire up multiplayer.
- SDK served at `/sdk/multiplayer.js` on main domain, apps router, and apps subdomain. CSP updated for `ws:/wss:` connect-src.
- Room names are now server-generated (Color + Place, e.g. "Gold Canyon") to prevent strangers entering bad words.
- CLAUDE.md template explicitly tells Claude not to add name-editing UI. Lobby auto-refreshes room list every 3s.

## Session Start: 2026-04-08 (evening)

### 2026-04-08 — CSP frame-src fix for workspace app tabs
- Opening apps from the KidWorkspace Apps dropdown produced blank iframes because Helmet's CSP on the main dashboard had no explicit `frame-src`, so it fell through to `default-src 'self'` and blocked the cross-origin `apps.straychips.com` subdomain. Launching via `/code-apps` worked because that page is served with its own CSP.
- Added `frameSrc: ["'self'", https://${APPS_HOST}, http://${APPS_HOST}]` to the Helmet directives in `server/src/app.js` (only populated when `APPS_HOST` is set, so dev without a subdomain is unaffected).

### 2026-04-08 — Allow Cloudflare Insights beacon in kid-app CSP
- Cloudflare auto-injects `static.cloudflareinsights.com/beacon.min.js` into HTML responses, which was being blocked on every kid-app page because the CSP set by `serveAppFile` only declared `default-src 'self'` with no explicit `script-src` (landing pages had no CSP at all, which is why they looked fine).
- Extracted the CSP into a `KID_APP_CSP` constant in `server/src/routes/claude.js` and added `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://static.cloudflareinsights.com` plus `connect-src 'self' https://cloudflareinsights.com` so the beacon can load and report.

### 2026-04-08 — Fix Claude daily-usage timezone bug + show remaining time on Apps page
- `server/src/routes/claude.js::todayDate()` was using `new Date().toISOString().slice(0, 10)` which keys the usage row by UTC date. For a container on `TZ=America/Denver`, that meant the counter silently reset at 6 PM MST / 7 PM MDT and kids got a fresh budget in the evening on top of their morning session. Switched to `localDateISO()` from `utils/dateHelpers.js` which honors the container's TZ env. Existing UTC-keyed rows become harmless historical leftovers; today's row starts accumulating at local midnight going forward.
- Extended `GET /api/claude/apps` to include `dailyLimitSeconds` + `dailyRemainingSeconds` per kid (null for parents). `AppsPage.jsx` now renders "{remaining} / {limit} min left" next to each kid's name, colored amber under 10 minutes and red at zero.

### 2026-04-08 — Task-set parent notifications (opt-in per set)
- New per-task-set dropdown "Parent Notifications" in the Edit Set modal (`SettingsTasksPage.jsx`), below Display Mode and above Save. Options: Off (default), On each step completion, On set (final step) completion.
- Migration v49 adds `task_sets.notify_mode` (`off` | `each_step` | `on_completion`, default `off`). Task Set zod schema + POST/PUT endpoints thread it through.
- Migration v50 creates a new `inbox_notifications` table — distinct from the live pending-approval query and from the audit-only activity feed. Rows have a `dismissed_at` timestamp that hides them from the inbox.
- New `server/src/services/notificationService.js` with a small `insertNotification()` helper. `userTasks.js` calls it from the step-completion path:
  - On each auto-approved step completion, if `notify_mode === 'each_step'` and the set didn't just finish, emit a step notification with `remaining` steps left.
  - When the final step closes the set (auto-awarded, not pending parent approval), if `notify_mode` is `each_step` or `on_completion`, emit a set-completion notification with the ticket reward.
  - Approval-required paths are intentionally skipped — the pending-approval item already serves as the notification.
- `GET /api/inbox` and `/api/inbox/count` now include active notifications; new `POST /api/inbox/notifications/dismiss` marks them dismissed. `inbox.api.js` gains `dismissNotifications()`.
- `InboxPage.jsx` + `InboxKidPage.jsx` render a "Notifications" section per kid with dismissible blue rows; `useOfflineInbox` counts them toward the nav badge.
- Client build verified with `vite build`; no errors.

### 2026-04-08 — Customizable "Chores" label
- Added a per-family `chores_label` column (migration v48) and surfaced it through GET/PATCH `/api/family/settings`; defaults to `'Chores'` with a 40-char cap.
- Extended `FamilySettingsContext` to expose `choresLabel` / `choreLabel` (singular derived by stripping trailing 's') plus lowercase variants, and an `updateChoresLabel` setter with optimistic state.
- Added a "Labels" section to `SettingsPage` with a text input that saves the label.
- Threaded the label through every user-facing "Chore(s)" reference I could find: Layout nav links (parent + kid), KidChoresPage heading + completion modal, ChoreList/ChoreHistoryList empty states, ChoreTemplateForm + ChoreTemplateList (titles, tooltips, button labels), SettingsChoresPage (titles, confirms, errors, modals, empty states), SettingsCommonChoresPage, SettingsUserDetailPage (section headers, approval toggle, delete warning), SettingsUsersPage Common Chores card, SettingsTasksPage + TaskSetDetailPage "complicated chores" blurb, DashboardPage/DisplayPage sort options, DashboardRow/DashboardTable progress-ring tooltips, KidOverviewPage legend/labels/tooltips + activity filter, KidTicketsPage ledger filter, FamilyActivityPage filter, InboxPage/InboxKidPage day group headers, RewardsPage "daily chore potential" line, QuickTicketAdjust placeholder, TicketLedger type label + empty state, ParentChoreHistoryPage section heading.
- Server-side activity log strings now pick up the current label via a new `server/src/utils/labels.js` helper used by `chores.js` (complete/uncomplete endpoints, `chores_all_done` milestone) and `inbox.js` (approve path). Historical entries remain as-is — only new logs use the renamed label.
- Client build verified with `vite build`.

### 2026-04-08 — AppsPage card redesign
- Per-kid sections now sort apps by launch count desc and show only the top 3, with a "Show N more" / "Show less" chevron toggle (state tracked in `expandedKids`).
- Dropped the explicit Open button — the whole card is clickable and launches the app.
- Dropped the separate edit pen button — clicking the app icon (when the user has edit rights) opens the edit modal instead.
- Merged the top-right star button into the bottom star counter: the counter is now the toggle for the logged-in user (always rendered, shows count, click stars/unstars).
- `stopPropagation` on the icon and star buttons so they don't also trigger the card-level launch handler.

### 2026-04-08 — Strict routing fix for bare app URLs
- Typing `apps.straychips.com/fox/probe` (no trailing slash) served the app's HTML directly instead of redirecting to `/fox/probe/`, so the browser resolved relative script tags (`state.js`, `game.js`, etc.) against `/fox/` instead of `/fox/probe/` and every file 404'd. Clicking from the landing page or the dashboard worked because those links already include the trailing slash.
- Root cause: `appsRouter` and `subdomainRouter` were created with default `Router()`, which has `strict: false` — so `/:username/:appName/` matched both `/fox/probe/` and `/fox/probe`, and the redirect route never fired.
- Fix: `Router({ strict: true })` on both routers so the no-slash request reaches the redirect handler.

## Session Start: 2026-04-06 (evening)

### 2026-04-06 — App storage works on both origins
- Diagnosed kid app storage 404s: subdomain mounted storage at `/`, but main-domain `appsRouter` only had legacy `/api/claude/apps/...` routes, so no single relative URL worked in both contexts.
- Added `GET/PUT/DELETE /:user/:app/data[/:key]` to `appsRouter` (registered before file-serving wildcard) and added matching `storageLimiter` mount in `app.js`.
- Rewrote CLAUDE.md.template storage section to recommend `./data` relative URLs and removed the brittle pathname-parsing snippet. Note: template change requires `kid-claude` image rebuild + container recreate to land in running kids' workspaces.
- **Subdomain isolation regression fix**: `VITE_APPS_ORIGIN` was never set during the client build, so KidWorkspace iframes were loading kid apps from the main domain (`/apps/...`) instead of `apps.straychips.com`, defeating the subdomain-isolation security work and causing storage divergence between direct browser tabs and the iframe. Added `VITE_APPS_ORIGIN` build ARG to Dockerfile and set it to `https://apps.straychips.com` in docker-compose. Requires `docker compose build && docker compose up -d` to take effect.

## Session Start: 2026-04-06

### 2026-04-06 — Production fixes, FAB quick actions, model selection, landing pages
- **Production deploy fixes**: Removed Docker socket proxy (incompatible with exec hijack); restored direct socket mount with `chmod 666` in entrypoint via `su-exec`; allowed internet on `kid-sandbox` network (Claude Code needs api.anthropic.com); raised container limits (1GB RAM, 500 PIDs) for Claude Code v2.x.
- **Service worker fix**: Added `/apps/` to `navigateFallbackDenylist` and `skipWaiting`/`clientsClaim` so app URLs reach the server instead of being intercepted by the PWA cache.
- **App routing**: Trailing-slash handling for `/:user/:app/`, cache-busting headers on served apps, reload button bumps query param.
- **Public slugs**: Random short word per Claude-enabled user (`fox`, `owl`, `elk`...) for shareable app URLs that don't leak usernames.
- **Container rename**: Containers now named `dash-{family}-{user}` (e.g. `dash-hogan-dhogan`); sanitizer strips "The ___s" pattern; auto-removes legacy `claude-kid-*` containers, volumes persist.
- **Model selection**: Per-user dropdown for Haiku/Sonnet/Opus; passed via `CLAUDE_MODEL` env var with `/tmp/claude` wrapper to override saved preferences.
- **Quick Actions FAB**: Global parent-only floating button (mounted in Layout) → pick a kid → Money / Tickets / App Time. Money opens UnifiedBankDialog, Tickets opens controlled QuickTicketAdjust, App Time grants +15/30/45/60 minutes via new `POST /api/claude/grant-time` endpoint.
- **Refactor**: Extracted FAB into `QuickActionsFab.jsx`; added `controlledOpen`/`onControlledClose` props to `QuickTicketAdjust` removing the off-screen `querySelector('button').click()` hack.
- **User landing pages**: `/{slug}/` route renders a dark-themed HTML page listing all the user's apps with icons, descriptions, and launch counts. Clickable username headers on parent's Apps page open the landing page in a new tab.
- Parents always see Transfer/Withdraw buttons on bank pages regardless of viewed user's settings.
- Hide Claude Code settings toggle and Apps nav link unless family has `claude_access` granted.
- Cleared `--watch-path` to plain `--watch` (Synology Drive metadata was triggering restart loops); fixed `--env-file=../.env` ordering so JWT secrets load and survive restarts.

---

## Session Start: 2026-04-04 (~9:00 AM, ~1 hour)

### 2026-04-04 — KidWorkspace, daily time limits, Docker improvements
- Moved Apps nav link to below Inbox (parent view) and top of kid nav section.
- Added per-kid Claude Code daily time limit setting (default 60 min, configurable 5–480 min in kid settings).
- **KidWorkspace**: Unified fullscreen environment for kids replacing separate ClaudeTerminal/AppViewer. Taskbar (52px) with Terminal tab, up to 3 running app tabs, Apps dropdown, shared daily timer, Exit. Terminal has 4 layout modes: docked tab, floating (draggable+resizable), right panel, bottom panel — toggled via title bar buttons. App tabs have browser-style sub-bar (back/forward/reload/URL). Terminal tab has reload button for crash recovery.
- **Daily time limits**: `claude_daily_usage` table tracks cumulative seconds per kid per day. Workspace heartbeats every 30s to server; WebSocket uses daily remaining for cutoff. Resets each new day.
- **Docker**: Claude Code installed under coder user's npm prefix for auto-update support. Entrypoint script auto-restores `.claude.json` from backup on container creation.

### 2026-04-05 — Parent Claude Code, app data storage, workspace improvements
- Parents can now enable Claude Code for themselves (setting toggle, no time limit, full workspace).
- App URLs use user ID fallback for users without usernames (parents).
- **App storage API**: `app_storage` table for per-app key-value data (high scores, counters, etc). Public GET/PUT/DELETE endpoints. Full documentation in kid's CLAUDE.md template with examples.
- **Apps dropdown**: Search field, favorites section at top, apps grouped by owner with expandable sections, running app indicator dots.
- Auto-reconnect on terminal WebSocket drop, narrower `--watch-path` for dev server.
- App list now DB-driven (always visible even when container is stopped).
- **Security hardening for production:**
  - Family-level `claude_access` gate: CLI tool (`node server/claude-access.js grant/revoke/list`) controls which families can use Claude Code
  - JWT secrets: removed hardcoded fallbacks, production crashes if unset, dev uses random per-run
  - Container network isolation: `kid-sandbox` network (internal, no ICC) in docker-compose
  - Docker socket proxy: `tecnativa/docker-socket-proxy` limits API surface if Node.js compromised
  - Container hardening: `CapDrop ALL` + `no-new-privileges`
  - Subdomain isolation: apps served from `apps.straychips.com` (different origin), virtual host routing in Express, CORS for storage API
  - CSP tightened: `connect-src 'self'`, `frame-src 'none'`, `object-src 'none'` on all served apps
  - Storage scoping: Referer path check prevents cross-app data reads
  - CLAUDE.md watchdog: restored every 60s in entrypoint
  - Rate limiting on container start, WS tickets, storage writes, launch counter
  - WebSocket connection limit: max 3 per kid
  - Removed `allow-popups` from iframe sandbox

---

## Session Start: 2026-04-03

### 2026-04-03 — Turns feature (v1)
- New "Turns" feature for tracking whose turn it is (e.g. pick the movie, choose dinner). DB tables (`turns`, `turn_members`), full CRUD API, settings list page with add modal, detail page with filter (all/kids/parents), drag-to-reorder members, and current-turn checkmark. Sidebar nav link + settings card added.
- Fixed `is_current` rendering bug (SQLite integer `0` rendered literally by React). Added exclude/include functionality: each member has an exclude button, excluded members shown in a dimmed "Excluded" group with a + button to re-include.
- Removed filter (include all/kids/parents) — turns now always include all family members, parents exclude as needed.
- Added visibility setting (everyone/parents only/self only) on turn detail page with segmented control. Pencil icon to edit turn name inline. Dashboard shows visible turns as pill-style cards with the turn name, current member avatar and name. `/api/family/turns/visible` endpoint filters by user role.
- Turn logging: clicking a turn card on dashboard opens a modal showing current turn holder, a "Log Turn" button that records the turn and auto-advances to next person, and a scrollable history list (name + relative date). Turn cards show "Last turn logged: Xd ago" below. New `turn_logs` table, POST `/turns/:id/log` and GET `/turns/:id/logs` endpoints.
- **Claude Code for kids** (feature branch `feature/claude-code`): Per-kid `claude_enabled` toggle in settings. Docker container per kid running Claude Code CLI, managed via `dockerode`. WebSocket relay (`ws`) bridges xterm.js in browser to Docker exec session. Full-screen terminal overlay on kid overview page. OAuth auth (uses parent's subscription). Containers auto-stop after 30min idle. Named volumes persist auth tokens and workspace files.
- **Kid app hosting**: Static files from Docker workspace served at `/apps/:username/:appName/`. Relaxed CSP for inline scripts. Auto-detect folder renames and migrate metadata.
- **Apps page**: Left nav "Apps" link (visible to all). Lists all kid apps grouped by kid. Terminal buttons at top. App cards with emoji icon, description, launch counter, star/favorite system. Kids can edit their own app metadata. "My Favorites" group at top.
- **One-time ticket auth**: WebSocket connections use a short-lived ticket obtained via authenticated HTTP call, avoiding JWT expiry issues on WebSocket upgrades.
- **CLAUDE.md guardrails**: Baked into Docker image — steers kids toward simple HTML Canvas apps, limits file output, encourages incremental building.

---

## Session Start: 2026-03-29 (session 2)

### 2026-03-29 — Eager prefetch, offline everything, balance chart, UI polish
- **Eager prefetch**: `prefetchAllData()` in syncEngine fires immediately after auth (no 2s delay). 3 priority waves: critical (dashboard/family/chores/inbox), important (bank/tickets/rewards), deferred (trophies/overview/activity/recurring/yesterday chores/family activity).
- **Offline**: Trophies, recurring rules, inbox, family activity (today), and balance history all cached in Dexie. Inbox badge reads reactively from cache. InboxPage/InboxKidPage use offline hook. KidTrophiesPage, FamilyActivityPage, KidBankPage all use offline hooks now.
- **Balance chart**: New `GET /accounts/:aid/balance-history` endpoint computes daily closing balances. SVG area chart on KidOverviewPage behind a tab bar (Activity | Balance). Shows current vs peak balance with date. Chart tab persists in localStorage. Balance data cached in Dexie.
- **UI**: Modals centered vertically. Rewards profile picker matches KidProfilePicker scroll/border style. README updated with wave-based prefetch docs.

### 2026-03-29 — Offline recurring rules + README updates
- Recurring rules now cached in Dexie (new `recurringRules` table, version 6). Fetched alongside accounts/pending deposits in `useOfflineBank`, so switching kids on the bank page is instant. KidBankPage no longer does its own separate fetch.
- README updated with Offline Support section describing the Dexie-based offline-first architecture, and Dexie added to the Architecture table.

---

## Session Start: 2026-03-29

### 2026-03-29 — Admin dashboard feature
- Added site-wide admin system: `is_admin` flag on users, `login_logs` table tracking every login (IP, user-agent, timestamp). Admin middleware checks DB directly so revoking is instant.
- Admin dashboard page shows: family count, active families (30d), family table with parent/kid counts, logins per 7 days (normalized per kid), last login time with color-coded activity dots. Security flags surface IPs hitting multiple families and high-frequency bots.
- Admin nav link in sidebar (shield icon, only visible to admins). AdminRoute guard on client. Brian set as admin in local DB.

---

## Session Start: 2026-03-26 ~evening

### 2026-03-26 — Ticket Blast drag-and-drop feature
- Added "Ticket Blast" button at bottom of dashboard (parent-only, when tickets enabled). Clicking it shows a drag-and-drop UI: kid cards with ticket counters and a ticket bucket. Drag tickets from bucket to kids to add, drag off a kid (or to bucket) to remove. Save button commits all deltas at once with optimistic Dexie updates + offline support.
- Ticket blast kid cards now compact (2-col grid on mobile, 3-4 on wider). Each card always has a draggable token so tickets can be removed even below zero. Server ticket adjust endpoint no longer clamps to 0 — negative balances are allowed.
- Kid-to-kid ticket transfers removed — dragging a ticket off a kid (anywhere except back on same card) decrements that kid and animates the ticket flying into the bucket (CSS keyframe animation).
- Simplified Ticket Blast: removed drag-and-drop/bucket, now tap-only (+/- sides of card) with pop/shrink ticket animation. Fullscreen modal on mobile, phone-width on desktop.
- Hamburger icon shows red notification dot when parent has inbox items or kid has pending deposits. Mini card mode now shows orange dot for pending deposits (matching full card mode).
- **Server test suite**: Installed vitest + supertest; extracted Express app into `src/app.js` for testability. 34 tests across auth (register, login, logout, middleware), tickets (adjust +/-, negative balances, validation, role/family isolation), and inbox (list, count, approve with ticket awards, deny, cross-family isolation). All passing against in-memory SQLite.
- **Refactor**: Extracted `assertSameFamily` + `assertAccountOwner` into `utils/assertions.js` (was duplicated in 6 route files). Extracted `localDateISO` into `utils/dateHelpers.js` (was duplicated in 7 files across routes + services). Extracted 37 inline migrations from `db.js` (330 lines) into `db/migrations.js`, leaving `db.js` clean (~30 lines).
- Kid username login is now case-insensitive (COLLATE NOCASE) — no more iPad auto-capitalize issues.
- Task step rows (`/tasks/:userId/:taskSetId`) now have white background in list view.
- KidProfilePicker row scrolls horizontally with hidden scrollbar when too many kids. Chores page keeps ticket count visible (no wrap). Fixed selection ring clipping (padding + switched from box-shadow ring to border).

---

## Session Start: 2026-03-25 ~8:00 PM

### 2026-03-25 — Capacitor iOS native app
- Installed Capacitor with iOS platform. Enabled CapacitorHttp to bypass CORS for native API calls.
- Added token-based auth for Capacitor (refresh token in request body + localStorage instead of httpOnly cookies, since CapacitorHttp has a separate cookie jar from WKWebView).
- Safe area insets: header, nav panel, modals, and main content all respect iPhone notch/island.
- Suppressed PWA install prompt in native app. Server returns refreshToken in response body for native clients.
- Emojis show as `?` in simulator only — confirmed correct in DOM, likely simulator font limitation (works on real devices).
- Apple Developer membership renewed; waiting for activation to deploy to real device.

### 2026-03-25 — Chores page improvements
- Live ticket balance with rolling slot-machine animation on chore toggle (RollingNumber component).
- Compact DateNav: 3-letter day abbreviation, tight spacing, tap to jump to today, brand pill for current day.
- Chore item rows get white/dark bg for contrast. Progress bar + tickets on same row for kid view.
- Ticket animation only triggers on chore toggle, not on user switch or page load.

---

## Session Start: 2026-03-25

## Session Start: 2026-03-18

### 2026-03-18 — Redeem reward buttons on tickets and overview pages

**What was done:**
- Added "Redeem" button on `/tickets/:id` next to the add/remove buttons, navigating to `/rewards?kidId=X` so the kid's profile is pre-selected.
- Added "Ticket history →" and "Redeem reward →" links to the Tickets stat card on `/kid/:id` overview page.
- RewardsPage now reads `?kidId=` query param to auto-select the kid's profile on mount.

---

## Session Start: 2026-03-17

---

## Session Start: 2026-03-16

### 2026-03-16 — Mini card mode toggle on mobile dashboard

**What was done:**
- Added a "Mini" toggle button on mobile dashboard (right of sort dropdown, persisted to localStorage). When enabled, cards collapse to a single colored row: avatar, name, balance, tickets, and a smaller chore ring — no white body, no task sets, no last activity.

---

## Session Start: 2026-03-14

### 2026-03-14 — Offline kid overview page (/kid/:id)

**What was done:**
- Added `overviewCache` and `activityCache` tables to Dexie (schema v5).
- Created `useOfflineOverview` hook: caches full overview API response + activity feed per user, with client-side date/type filtering for the activity feed.
- Added `refreshOverview()` and `refreshActivity()` to sync engine's `pullFreshData()`.
- Migrated `KidOverviewPage` to offline hooks: overview stats/chart, kid picker via `useOfflineFamily`, activity feed with client-side filtering. Page works fully offline with cached data.

### 2026-03-14 — Offline banking: accounts, transactions, deposits, transfers

**What was done:**
- Added `bankAccounts`, `bankTransactions`, `pendingDeposits` tables to Dexie (schema v4).
- Created `useOfflineBank` hook: cached accounts + transactions + pending deposits, optimistic deposit/withdraw/transfer with balance updates, pending deposit claim.
- Made `UnifiedBankDialog` fully offline-capable: optimistic Dexie balance updates + transaction records + mutation queue. Works from both dashboard (QuickBankAdjust) and bank page.
- Added `BANK_TRANSACTION` and `CLAIM_PENDING_DEPOSIT` handlers to sync engine + `refreshBank()` in `pullFreshData`.
- Migrated `KidBankPage` to offline hooks: cached accounts/transactions with client-side date+type filtering, offline pending deposit receive via MoneyPopover. Add account, edit account, recurring rules remain online-only.
- Dashboard bank balance updates optimistically for main account transactions.

### 2026-03-14 — Offline rewards: redemption + history

**What was done:**
- Added `rewards` and `rewardRedemptions` tables to Dexie (schema v3).
- Created `useOfflineRewards` hook: cached rewards catalog + redemption history, optimistic redeem with ticket deduction + ledger entry.
- Added `REDEEM_REWARD` handler to sync engine + `refreshRewards()` in `pullFreshData`.
- Migrated `RewardsPage` to offline hooks: rewards catalog, redemption history with client-side date filtering, offline-capable redeem flow with confetti/sound. Add/edit/delete rewards remain online-only.
- Redemptions now also create ticket ledger entries (type `redemption`) so they show in /tickets/:id history.

### 2026-03-14 — Offline tickets: adjust dialog + /tickets/:id page

**What was done:**
- Added `ticketLedger` table to Dexie (schema v2).
- Created `useOfflineTickets` hook: cached balance + ledger via `useLiveQuery`, optimistic adjustments, offline queueing.
- Made `QuickTicketAdjust` fully offline-capable: optimistic Dexie updates + mutation queue. Works from both dashboard and tickets page.
- Migrated `KidTicketsPage` to `useOfflineTickets` + `useOfflineFamily` — client-side date/type filtering of cached ledger.
- Added `ADJUST_TICKETS` handler to sync engine + `refreshTickets()` in `pullFreshData`.
- Fixed chore completion not updating dashboard tickets (field was `ticket_reward_at_time`, not `ticket_reward`).
- Fixed offline→online flicker: hooks now skip fetches when mutation queue has pending items, letting sync engine push first then pull.

### 2026-03-14 — Offline-first Phase 0+1: Foundation + Dashboard & Chores

**What was done:**
- Installed Dexie.js + dexie-react-hooks for IndexedDB-backed offline storage with reactive queries.
- Created 11 new files under `client/src/offline/`: Dexie database schema (db.js), network status hook (networkStatus.js), mutation queue (mutationQueue.js), offline auth caching (authOffline.js), sync engine singleton (syncEngine.js), and 6 hooks (useOfflineQuery, useOfflineMutation, useOfflineDashboard, useOfflineChores, useOfflineFamily, useSyncStatus).
- Created Toast notification component for offline sync feedback.
- Modified AuthContext to cache sessions to IndexedDB on login/refresh and fall back to cached session when offline.
- Migrated DashboardPage from useState/useEffect/axios to useOfflineDashboard (cached-first with background refresh).
- Migrated KidChoresPage from direct API calls to useOfflineChores (optimistic chore completion/uncheck with offline queueing, temp log generation from cached templates when offline).
- Added offline/sync status pill to Layout header (desktop + mobile) showing "Offline" state and pending mutation count.
- Initialized SyncEngine on app startup (main.jsx) with iOS-safe triggers: online event, visibility change, 60s polling.

---

## Session Start: 2026-03-14 (prior session)

### 2026-03-14 — Started dev server

**What was done:**
- Started the family-dashboard dev server (Vite client on :5173, Express server on :3001).

### 2026-03-14 — Replaced add buttons with faSquarePlus icons

**What was done:**
- Replaced the text-based "+ Add X" buttons on 6 pages with `faPlus` icon buttons in a bordered style. On SettingsChoresPage, moved "Common Chores" below the plus button. On SettingsUsersPage, moved "Common Chores" to a card above the user list with a broom icon and description.
- Fixed QuickTicketAdjust: ticket amount input can now be cleared (was locked to min 1). Submit button disables when amount is empty or 0.
- Fixed crown streak bug: streaks broke when kids completed yesterday's last chore today. Root cause was `chores_all_done` events keyed on `created_at` instead of `log_date`. Changed streak calculations (userTasks.js, streakService.js) to query `chore_logs` directly by `log_date`. Fixed duplicate-event checks (chores.js, inbox.js) to key on `reference_type = 'log_date:YYYY-MM-DD'`.

---

### 2026-03-14 — Profile picker on all kid pages for parents

**What was done:**
- Created a shared `KidProfilePicker` component and replaced the text-based switcher dropdown on all 7 kid-specific pages with avatar profile pics. Selected kid gets a brand ring at full opacity; unselected kids are dimmed. SettingsChoresPage uses a gear icon for the "Everyone" view. Cleaned up unused `navigate`/`faChevronDown` imports.

**Files changed:**
- `family-dashboard/client/src/components/shared/KidProfilePicker.jsx` (new)
- `family-dashboard/client/src/pages/KidChoresPage.jsx`
- `family-dashboard/client/src/pages/KidBankPage.jsx`
- `family-dashboard/client/src/pages/KidTicketsPage.jsx`
- `family-dashboard/client/src/pages/KidTasksPage.jsx`
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`
- `family-dashboard/client/src/pages/SettingsChoresPage.jsx`

### 2026-03-14 — Profile picker on Rewards page for parents

**What was done:**
- Added a profile picker strip at the top of `/rewards` (parent-only). Far left is a gear icon (manage mode, default), followed by each kid's avatar. Selected profile gets a brand-colored ring; unselected are dimmed. Clicking a kid switches to their view — shows their ticket balance, redeem buttons (instead of edit/remove), and filters redemption history to that kid. Parents can redeem rewards on behalf of a kid from this view.

**Files changed:**
- `family-dashboard/client/src/pages/RewardsPage.jsx`

### 2026-03-14 — Diagnosed "Login Failed" issue

**What was done:**
- Investigated login failure on dash.straychips.com and localhost. Production server returns 502 Bad Gateway from Cloudflare — the Docker daemon wasn't running. Restarting Docker Desktop fixed it. Advised enabling "Start Docker Desktop when you sign in" to prevent recurrence.

### 2026-03-14 — Mobile-friendly common chores settings

**What was done:**
- Added collapsible card layout for `/settings/common-chores` on mobile (`md:hidden`). Each row shows drag handle, chore name/notes/tickets, edit/delete buttons, and an expand chevron. Expanding reveals kid avatars as toggle buttons — assigned kids get a brand-colored ring + checkmark badge, unassigned kids are dimmed. Desktop table unchanged.

**Files changed:**
- `family-dashboard/client/src/pages/SettingsCommonChoresPage.jsx`

---

## Session Start: 2026-02-26 8:30 PM

---

### 2026-02-26 — MoneyPopover Layout Adjustments

**What was done:**
- Centered the account name ("Checking") and balance in the popover header (close button now positioned absolutely on the right)
- Moved the "USE X" button from inline in the Exchange Area label to a full-width footer bar at the bottom of the popover
- Made the "USE X" button significantly bigger (full width, larger padding, rounded-xl, text-base font)
- Increased `TOP_FRAC` from `0.55` to `0.62` to vertically shrink the Exchange Area and push the swap/action zone higher up

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-02-26 — MoneyPopover: Always-on USE button, rebalanced zones, centered swap

**What was done:**
- Made the "USE X" footer button always visible — shows disabled (gray) state when exchange is empty, active (brand color) when money is in the exchange
- Changed `TOP_FRAC` from `0.62` to `0.52` for a more even split between Your Money and Exchange Area
- Repositioned the swap/action zone panel to be vertically centered on the boundary between the two zones (instead of anchored to the bottom). Updated all 8 places where `azTopY` is computed (render, handlePointerUp, handleMerge, handleApplySplit, handleReset)

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-02-26 — MoneyPopover: Normal corner radiuses

**What was done:**
- Changed panel border-radius from `38px` to `rounded-2xl` (16px) via Tailwind
- Changed zone border overlays from `borderRadius: 38` to `16` to match

---

### 2026-02-26 — MoneyPopover: "Use this amount" button label

**What was done:**
- Changed footer button text to "Use this amount ($X.XX)" when active, "Use this amount" when disabled

---

### 2026-02-26 — MoneyPopover: Tighter swap area

**What was done:**
- Reduced `AZ_H_MIN` 106→78, `AZ_ROW_H` 90→72, `AZ_BTN_H` 56→44, `AZ_SEP` 8→4
- Reduced inner top padding from 51→40 (all 7 occurrences across render + callbacks)
- Tightened empty-state: smaller icons (16px), less padding, shorter helper text ("Drag here to merge or split")
- Tightened merge/split button padding (9px→6px vertical)

---

### 2026-02-26 — MoneyPopover: Remove amount from USE button

**What was done:**
- Button now always reads "Use this amount" with no dollar figure, so kids figure out the value from the stacks

---

### 2026-02-26 — Custom "To account" picker + hide Recent for kids

**What was done:**
- **Server**: Added `owner_avatar_color` and `owner_avatar_emoji` to the `GET /api/family/accounts` query
- **UnifiedBankDialog**: Replaced the native `<select>` dropdown for "To account" with a custom button list showing each person's Avatar + name
  - Other people's accounts show avatar + their name (no "checking" label)
  - Own accounts show avatar + account name (e.g. "Savings") so kids can transfer between their own accounts
  - Selected account gets a brand-color highlight border
- **Recent transactions**: Hidden entirely for kid users (was already filtering deposit recents, now hides the whole section)

**Files changed:**
- `family-dashboard/server/src/routes/family.js`
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`

---

### 2026-02-26 — "To account" grouped dropdown

**What was done:**
- Replaced custom button list with a native `<select>` dropdown using `<optgroup>` grouping
- Kid's own accounts (if more than the source) grouped under their name, showing account names
- Other family members grouped under "Others in the family", showing just their name
- Removed unused Avatar import

---

### 2026-02-26 — Two-panel sliding AccountPicker dropdown

**What was done:**
- Rewrote `AccountPicker` with a two-mode design:
- **Parent view**: Panel 1 lists kids (emoji + name). Clicking a kid slides to Panel 2 showing their accounts. If a kid has only one account, selects directly. Back arrow to return.
- **Kid view**: Flat list — "My accounts" header with own account names, then other family members shown with emoji + name (selects their main account).
- **Trigger display**: Parent sees emoji + name + account. Kid sees just account name (own) or emoji + name (other person).
- Slide animation via CSS translateX transition (200ms)

---

### 2026-02-26 — AccountPicker fixes: slide bug, panel 2 layout, kid divider

**What was done:**
- Fixed slide translateX from -100% to -50% (was overshooting since container is 200% wide)
- Panel 2 now always renders the Back button (not conditionally gated on drillOwner)
- Added kid identity header on panel 2: emoji + name so parent knows who they're picking for
- Added horizontal divider in kid view between own accounts and family members

---

### 2026-02-26 — Portal the AccountPicker dropdown above the modal

**What was done:**
- Dropdown panel now renders via `createPortal` to `document.body` with `position: fixed` and `z-index: 9999`
- Trigger's bounding rect is captured on open to position the panel directly below it
- Click-outside detection checks both the trigger ref and the portal panel ref

**Files changed:**
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`

---

## Session Start: 2026-02-27

---

### 2026-02-27 — "Remember Me" checkbox on login

**What was done:**
- Added a "Remember Me" checkbox to the login form (defaults to checked)
- When unchecked, the refresh token cookie is set as a session cookie (no `maxAge`), so it expires when the browser is closed
- When checked, the existing 7-day persistent cookie behavior is preserved
- Added `remember` column to `refresh_tokens` table so the preference persists across token rotations

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v20
- `family-dashboard/server/src/routes/auth.js` — `issueTokens` + login/refresh logic
- `family-dashboard/client/src/pages/LoginPage.jsx` — checkbox UI + credentials

---

### 2026-02-27 — Fix mobile menu buttons + parent "Count It" override

**What was done:**
- Fixed mobile bottom sheet logout and close buttons not responding to taps — moved them outside the drag touch handler so touch events don't interfere with clicks
- Parents now always see the amount text input field, even when viewing a kid with `requireCurrencyWork` enabled (the "Count It" locked mode is kid-only)

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx` — separated drag handler from button row
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx` — added `!isParent` to currency work condition

---

### 2026-02-27 — Green money icons + system theme support

**What was done:**
- Made the money bills icon green in the transfer dialog and on bank account cards
- Theme now follows the OS `prefers-color-scheme` by default and reacts to system changes; pressing the toggle button overrides to a manual choice stored in localStorage

**Files changed:**
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx` — green icon color
- `family-dashboard/client/src/components/bank/AccountCard.jsx` — green icon color
- `family-dashboard/client/src/context/ThemeContext.jsx` — system theme detection + manual override

---

### 2026-02-27 — Settings/users mobile cleanup + detail page reorg

**What was done:**
- Hidden "Chores" and "Deactivate" buttons on mobile in the family members list (available on the detail page instead)
- Moved Chores & Tickets cards to the top of the user detail page and renamed section header from "Sections" to "Chores & Tickets"
- Added a Deactivate button above the Danger Zone on the user detail page

**Files changed:**
- `family-dashboard/client/src/pages/SettingsUsersPage.jsx` — `hidden lg:inline-flex` on Chores/Deactivate buttons
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx` — reordered sections, added deactivate card

---

### 2026-02-27 — Fix inactive user "00" bug + Reactivate button

**What was done:**
- Fixed React rendering `0` as visible text when `{member.is_active && <JSX>}` was used with integer `0` — changed to `!!member.is_active` in both SettingsUsersPage and SettingsUserDetailPage
- Added reactivation support: the Deactivate section on the user detail page now shows "Reactivate" with a green button when the user is inactive
- Added `is_active` field support to the server's `updateUser` PUT endpoint so reactivation works via the existing API

**Files changed:**
- `family-dashboard/server/src/routes/family.js` — added `is_active` to updateUser handler
- `family-dashboard/client/src/pages/SettingsUsersPage.jsx` — `!!member.is_active` fix
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx` — Deactivate/Reactivate toggle

---

### 2026-02-27 — Reactivate fix + hide Assign button on mobile

**What was done:**
- Fixed Reactivate button: removed unnecessary confirmation dialog, added try/catch error handling so the API call failure doesn't silently prevent the state update
- Hidden the "Assign" button on task set rows in mobile view to reduce row cramping

**Files changed:**
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx` — removed confirm, added try/catch
- `family-dashboard/client/src/pages/SettingsTasksPage.jsx` — `hidden lg:inline-flex` on Assign button

---

## Session Start: 2026-03-03 (time not provided)

---

### 2026-03-03 — Fix inbox badge count mismatch

**What was done:**
- Fixed inbox nav badge showing 9 while the inbox page showed nothing — the count query was counting pending items from all family users (including parents and inactive users), while the inbox page only displays items from active kids. Added `role = 'kid' AND is_active = 1` filters to the count query.

**Files changed:**
- `family-dashboard/server/src/routes/inbox.js`

---

---

### 2026-03-03 — Add `chores_enabled` setting for parents

**What was done:**
- Added `chores_enabled` column to users (migration v21) — kids default to 1, existing parents default to 0
- Added "Enable Chores" toggle on parent user detail page; when enabled, shows the Chores card and parent appears in chore management/kid-chores switchers
- Dashboard shows chore progress ring for parents who have chores enabled and active chores

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v21
- `family-dashboard/server/src/routes/family.js` — GET/PUT chores_enabled support, new parent INSERT defaults to 0
- `family-dashboard/server/src/routes/dashboard.js` — expose choresEnabled to client
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx` — "Enable Chores" toggle + conditional Chores card
- `family-dashboard/client/src/pages/SettingsChoresPage.jsx` — include parents with chores in switcher
- `family-dashboard/client/src/pages/KidChoresPage.jsx` — include parents with chores in switcher
- `family-dashboard/client/src/components/dashboard/DashboardRow.jsx` — chore ring for parents with chores
- `family-dashboard/client/src/components/dashboard/DashboardTable.jsx` — same for mobile cards

---

### 2026-03-03 — Make chores-enabled parent a first-class "individual" across the app

**What was done:**
- Renamed sidebar "Kid Pages" → "Individual Pages" and defaulted nav links to the logged-in parent's own ID when they have `chores_enabled`, otherwise first active kid
- Made the dashboard chore ring clickable for parents with chores enabled (both desktop row and mobile card)
- Added chores-enabled parents to the switcher dropdown on all 5 "kid pages": Overview, Bank, Tickets, Tasks, and Trophies

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/client/src/components/dashboard/DashboardRow.jsx`
- `family-dashboard/client/src/components/dashboard/DashboardTable.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`
- `family-dashboard/client/src/pages/KidBankPage.jsx`
- `family-dashboard/client/src/pages/KidTicketsPage.jsx`
- `family-dashboard/client/src/pages/KidTasksPage.jsx`
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`

---

### 2026-03-03 — Multiple parent/dashboard/settings refinements

**What was done:**
- Made all links in the parent's dashboard row clickable (name, balance, tickets, trophies, chores)
- Task sets assigned to parents now show on the dashboard
- Assign dialog only shows parents with chores enabled
- Removed "Show on Dashboard" and "Show Balance on Dashboard" toggles for parents; parents auto-show when chores enabled
- Fixed assignment counts in settings/tasks and task detail page to exclude non-chores-enabled parents
- Renamed "Manage Sets" → "Set Management"
- Fixed rate limiting: auth limiter now only applies to login/register (not refresh/logout)
- Bank page shows message when viewing a parent; hides all bank UI
- Overview page hides Bank stat card and Bank filter when viewing a parent
- Dashboard shows "—" for parent balance
- Parent trophy count shows on dashboard when chores enabled

**Files changed:**
- `family-dashboard/client/src/components/dashboard/DashboardRow.jsx`
- `family-dashboard/client/src/components/dashboard/DashboardTable.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`
- `family-dashboard/client/src/pages/KidBankPage.jsx`
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`
- `family-dashboard/client/src/pages/SettingsTasksPage.jsx`
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx`
- `family-dashboard/client/src/pages/SettingsPage.jsx`
- `family-dashboard/client/src/pages/DashboardPage.jsx`
- `family-dashboard/client/src/pages/DisplayPage.jsx`
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/server/src/routes/dashboard.js`
- `family-dashboard/server/src/routes/taskSets.js`
- `family-dashboard/server/index.js`

---

### 2026-03-03 — "Allow login for child" feature

**What was done:**
- Added `allow_login` column to users table (migration v22, default 1)
- Server: AddUserSchema accepts optional `allowLogin`/`username`/`pin` for kids; POST creates kid without credentials when login disabled; PUT handles `allow_login` updates; login route rejects disabled accounts
- Client: AddUserForm now has "Allow login for child" toggle (default off), hiding Username/PIN when off
- Client: SettingsUserDetailPage shows "Login Credentials" section for kids with edit button opening a modal to toggle login and update username/PIN

**Files changed:**
- `family-dashboard/server/src/db/db.js`
- `family-dashboard/server/src/routes/family.js`
- `family-dashboard/server/src/routes/auth.js`
- `family-dashboard/client/src/pages/SettingsUsersPage.jsx`
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`

---

## Session End: 2026-03-03

## Session Start: 2026-03-05 (time not provided)

---

### 2026-03-05 — Fix transfer "To account" default for kids

**What was done:**
- Changed the transfer destination default so kids' own accounts (e.g., Savings) are selected first, falling back to the first sibling only if no own accounts exist.

**Files changed:**
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`

---

### 2026-03-05 — MoneyPopover: half-circle swap zone with arrow icon

**What was done:**
- Replaced the empty swap area (two icons + "Drag here to merge or split" text) with a single `faRightLeft` arrow icon
- Empty swap zone is now a half-circle protruding from the right edge; expands to the full rectangle when items are dragged in

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-03-05 — "Receive money" feature for kids with currency work

**What was done:**
- Kids with `require_currency_work` now must "receive" deposits instead of getting them credited instantly. Parent deposits and recurring allowances create a `pending_deposit` record.
- Bank page shows amber "Money to receive!" banners for each pending deposit; clicking opens MoneyPopover in receive mode.
- Receive mode popover: top zone is "Bank Money" with infinite stacks (5 visual, never deplete), bottom is "My new money". Kid drags the correct amount down; "Receive this money!" button only succeeds on exact match.
- Server: new `pending_deposits` table (migration v23), deposit interception for currency-work kids, GET/POST endpoints for listing and claiming pending deposits.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v23
- `family-dashboard/server/src/routes/accounts.js` — pending deposit interception + list/claim endpoints
- `family-dashboard/server/src/services/recurringRuleService.js` — recurring deposits go to pending for currency-work kids
- `family-dashboard/client/src/api/accounts.api.js` — pending deposit API methods
- `family-dashboard/client/src/pages/KidBankPage.jsx` — pending deposit banners + receive popover
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx` — receive mode with infinite stacks, zone relabeling, exact-match validation

---

### 2026-03-05 — Parent deposit warning + tap-to-transfer + animated balances

**What was done:**
- Parent deposit dialog shows amber warning when depositing to a kid with `require_currency_work`; pending deposit banners update without page refresh.
- Tapping a coin/bill in MoneyPopover smoothly animates it to the opposite zone (no drag needed).
- Account balances on `/bank/x` now animate (count up/down) when they change, using requestAnimationFrame with ease-out cubic curve over 1200ms. Shows green "+" or red "−" indicator during animation.

**Files changed:**
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx` — amber currency-work notice
- `family-dashboard/client/src/pages/KidBankPage.jsx` — fetchPendingDeposits in onSuccess
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx` — tap-to-transfer animation
- `family-dashboard/client/src/components/shared/CurrencyDisplay.jsx` — animated counting with +/- indicator
- `family-dashboard/client/src/components/bank/AccountCard.jsx` — uses CurrencyDisplay

---

### 2026-03-05 — Sub-account allocation system for receive flow

**What was done:**
- Parents can set % or flat $ allocation per sub-account when depositing to a currency-work kid (defaults to 10% per sub-account).
- Kid receive flow is now multi-step: step 0 = count total deposit, steps 1+ = figure out each sub-account allocation amount.
- Server validates allocation amounts on claim and credits each sub-account accordingly.
- DB migration v24 adds `allocations` column to `pending_deposits` table.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v24
- `family-dashboard/server/src/routes/accounts.js` — allocation schema, validation, multi-account crediting on claim
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx` — allocation UI (checkboxes, % / flat inputs per sub-account)
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx` — multi-step receive with step tracking, allocation results
- `family-dashboard/client/src/pages/KidBankPage.jsx` — passes allocations to MoneyPopover, multi-step onReceiveConfirm handler
- `family-dashboard/client/src/api/accounts.api.js` — claimPendingDeposit with allocations param

---

### 2026-03-05 — Recurring rules: currency work notice + sub-account splits; claim creates transfers

**What was done:**
- RecurringRuleForm now shows the amber currency-work warning and sub-account allocation splits (matching the deposit dialog) when adding a deposit rule for a currency-work kid.
- Allocations are stored on recurring_rules (migration v25) and passed through to pending deposits when recurring rules fire.
- Claiming a pending deposit now credits the full amount to checking first, then creates transfer_out/transfer_in transactions for each sub-account allocation — so transaction history shows a deposit followed by transfers.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v25 (allocations on recurring_rules)
- `family-dashboard/server/src/routes/accounts.js` — RecurringRuleSchema accepts allocations, stores on INSERT; claim endpoint creates deposit + transfer transactions
- `family-dashboard/server/src/services/recurringRuleService.js` — passes rule.allocations to pending deposit
- `family-dashboard/client/src/components/bank/RecurringRuleForm.jsx` — currency work notice + allocation UI
- `family-dashboard/client/src/pages/KidBankPage.jsx` — passes requireCurrencyWork and userAccounts to RecurringRuleForm

---

### 2026-03-05 — Move currency work notice below Amount in deposit dialog

**What was done:**
- Moved the amber "Require Working with Currency" notice and sub-account splits from above the Amount field to below it in the parent's deposit popup.

**Files changed:**
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`

---

### 2026-03-05 — Fix receive flow losing money between allocation steps

**What was done:**
- Fixed bug where "My Money" zone showed incorrect amount on later allocation steps — items dragged to exchange were being subtracted twice (once on drag, once in the step transition logic). Now step 1+ transitions just use `yourMoney` as-is since it's already decremented.

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-03-05 — MoneyPopover header: title · amount on one line, bigger text

**What was done:**
- Combined the title and balance into a single line with a dot separator (·). Bumped from text-sm/text-xs to text-base so both are more readable.

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-03-05 — Step transition animations for receive flow sub-account splits

**What was done:**
- Step 0→1: bank money (top) slides off-screen left; bottom money smoothly glides up into the top zone via a two-phase settle animation (no pop/jump).
- Step 1→2+ and final step: bottom zone money corkscrews off-screen left (720° spin, shrink, fade). Top zone money stays in place during sub-account steps.
- Header bounces on each sub-account step change to signal a new task. Button disabled during transitions.
- Final step plays the same corkscrew animation on the bottom zone before submitting and closing.

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

## Session Start: 2026-03-09 (time not provided)

---

### 2026-03-09 — Banking settings: allow_withdraws toggle + reorder

**What was done:**
- Added `allow_withdraws` column (migration v26, default on) so parents can control whether kids see the Withdraw button
- Reordered banking toggles: Require Working with Currency (top, always shown), Allow Withdraws (new), Allow Transfers (bottom)
- Updated "Require Working with Currency" description to mention receive, transfer, and withdraw
- Withdraw button on bank page now hidden for kids when `allow_withdraws` is off (parents always see it)

**Files changed:**
- `family-dashboard/server/src/db/db.js`
- `family-dashboard/server/src/routes/family.js`
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`
- `family-dashboard/client/src/pages/KidBankPage.jsx`

---

### 2026-03-09 — Group inbox chores by day

**What was done:**
- Chores in the inbox are now grouped by `log_date` with day headers (Today, Yesterday, or weekday+date). Most recent days appear first. Applied to both `InboxPage.jsx` and `InboxKidPage.jsx`.

**Files changed:**
- `family-dashboard/client/src/pages/InboxPage.jsx`
- `family-dashboard/client/src/pages/InboxKidPage.jsx`

---

## Session Start: 2026-03-09 ~evening

---

### 2026-03-09 — Updated README with full feature list and planned items

**What was done:**
- Rewrote README.md to list all current features (chores, banking with currency work mode, tickets & rewards, task sets/projects/awards, dashboard, approval inbox, user management) and planned future features (TRMNL, PWA, badges, streaks, etc.)

**Files changed:**
- `family-dashboard/README.md`

---

### 2026-03-09 — Replace hardcoded secrets in .env.example with placeholders

**What was done:**
- Updated `.env.example` to use placeholder values with a comment showing how to generate secrets via `openssl rand -hex 32`
- Added secret generation instructions to README.md Quick Start section

**Files changed:**
- `family-dashboard/.env.example`
- `family-dashboard/README.md`

---

### 2026-03-09 — Single `npm run dev` for local development

**What was done:**
- Added root `package.json` with `concurrently` to run server + client in one terminal via `npm run dev`
- Added `install:all` script to install both server and client deps
- Simplified README local development section to a single code block

**Files changed:**
- `family-dashboard/package.json` (new)
- `family-dashboard/README.md`

---

### 2026-03-09 — "Money to receive" indicator in nav panel for kids

**What was done:**
- Kids with pending deposits see a yellow "Money to receive!" banner above their profile in the desktop sidebar, and a yellow pill next to their avatar in the mobile top bar. Clicking either navigates to the bank page and auto-opens the receive popover. Pending deposit count is fetched alongside existing kid nav stats. Server dashboard endpoint also includes `pendingDepositCount` per member.

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/client/src/pages/KidBankPage.jsx`
- `family-dashboard/server/src/routes/dashboard.js`

---

### 2026-03-09 — MoneyPopover: animate swap zone items to My Money on step transitions

**What was done:**
- When advancing to the next allocation step (or final step), any items in the swap/action zone now animate back to the "My Money" zone with landing ghosts instead of silently disappearing. Step 0→1 left unchanged (bank money clears naturally).

**Files changed:**
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`

---

### 2026-03-09 — Extract CurrencyWorkNotice shared component + fix dashboard allocation init

**What was done:**
- Extracted the currency work warning banner + sub-account allocation splits into a shared `CurrencyWorkNotice` component, replacing ~50 lines of duplicated JSX in both `UnifiedBankDialog` and `RecurringRuleForm`.
- Fixed bug where sub-account checkboxes were unchecked when opening from the dashboard (accounts fetched async but allocations never re-initialized).
- Added `leading-relaxed` to the notice text for proper wrapping.

**Files changed:**
- `family-dashboard/client/src/components/bank/CurrencyWorkNotice.jsx` (new)
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`
- `family-dashboard/client/src/components/bank/RecurringRuleForm.jsx`

---

### 2026-03-09 — Parent dashboard: pending deposit dot + QuickBankAdjust currency work

**What was done:**
- Added small yellow indicator dot to the top-left of a kid's bank balance on the parent's dashboard (desktop and mobile) when they have pending deposits.
- QuickBankAdjust now passes `requireCurrencyWork` to UnifiedBankDialog so the deposit dialog shows the "requires working with currency" warning and sub-account allocation splits, matching the `/bank/:userId` page behavior.

**Files changed:**
- `family-dashboard/server/src/routes/dashboard.js` — added `require_currency_work` to query/response
- `family-dashboard/client/src/components/dashboard/DashboardRow.jsx` — amber dot + requireCurrencyWork prop
- `family-dashboard/client/src/components/dashboard/DashboardTable.jsx` — amber dot + requireCurrencyWork prop (mobile)
- `family-dashboard/client/src/components/dashboard/QuickBankAdjust.jsx` — accepts/passes requireCurrencyWork

---

### 2026-03-09 — Fix session lost on page refresh (Cloudflare tunnel + dev mode)

**What was done:**
- Fixed React StrictMode double-invoking the refresh effect, which rotated the token twice and invalidated the session. Deduplicated concurrent refresh calls in `auth.api.js`.
- Changed cookie `sameSite` from `strict` to `lax` for better compatibility behind Cloudflare tunnels. Fixed `clearCookie` to pass matching options. Added `trust proxy` to Express.

**Files changed:**
- `family-dashboard/client/src/api/auth.api.js`
- `family-dashboard/server/src/routes/auth.js`
- `family-dashboard/server/index.js`

---

## Session Start: 2026-03-09 (evening, continued)

---

## Session Start: 2026-03-09 (late evening)

---

### 2026-03-09 — Propagate common chore reorder to per-kid lists

**What was done:**
- When common chores are reordered on `/settings/common-chores`, the new order now propagates to each kid's per-kid chore list. Individual (non-common) chores keep their positions — only the common chores swap within the kid's existing sort_order slots.

**Files changed:**
- `family-dashboard/server/src/routes/commonChores.js` — expanded reorder transaction to also update per-kid `chore_templates` sort_order

---

### 2026-03-09 — Common Chores feature

**What was done:**
- Added "Common Chores" system: family-level chore templates assignable to multiple kids via checkboxes. New page at `/settings/common-chores` with a table (chores as rows, kids as columns). Checking a kid's checkbox creates a linked per-kid chore template; editing a common chore propagates to all linked kids. Per-kid chore settings show a shared icon for common chores and redirect edit to the common chores page.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v27 (common_chore_templates + common_chore_assignments tables)
- `family-dashboard/server/src/routes/commonChores.js` (new) — CRUD + assignment endpoints
- `family-dashboard/server/src/routes/chores.js` — GET templates includes common_chore_id via LEFT JOIN
- `family-dashboard/server/index.js` — mount commonChores router
- `family-dashboard/client/src/api/commonChores.api.js` (new) — API client
- `family-dashboard/client/src/pages/SettingsCommonChoresPage.jsx` (new) — chore table with kid checkboxes
- `family-dashboard/client/src/pages/SettingsUsersPage.jsx` — "Common Chores" button
- `family-dashboard/client/src/components/chores/ChoreTemplateList.jsx` — shared icon + common edit redirect
- `family-dashboard/client/src/pages/SettingsChoresPage.jsx` — pass onCommonEdit handler
- `family-dashboard/client/src/App.jsx` — route for /settings/common-chores

---

## Session Start: 2026-03-10

---

### 2026-03-10 — Mobile nav: hamburger side panel replaces bottom bar

**What was done:**
- Removed the mobile bottom footer bar. Added a hamburger button to the top-left of the mobile header. Nav now slides in from the left as a side panel matching the desktop sidebar layout (nav links, pending deposit banner, user info + theme toggle + logout at bottom).

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx`

---

### 2026-03-10 — Bank page: inline user switcher dropdown in title

**What was done:**
- Replaced the "Switch to: [select]" below the title with a chevron next to the title that opens a dropdown to switch users. Icon, title, and chevron stay on one line with truncation.

**Files changed:**
- `family-dashboard/client/src/pages/KidBankPage.jsx`

---

### 2026-03-10 — Inline user switcher dropdown on Overview, Chores, Tickets, Sets pages

**What was done:**
- Applied the same chevron-dropdown switcher pattern (from the Bank page) to KidOverviewPage, KidChoresPage, KidTicketsPage, and KidTasksPage. Removed "Switch to: [select]" from all four.

**Files changed:**
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`
- `family-dashboard/client/src/pages/KidChoresPage.jsx`
- `family-dashboard/client/src/pages/KidTicketsPage.jsx`
- `family-dashboard/client/src/pages/KidTasksPage.jsx`

---

### 2026-03-10 — Inline user switcher dropdown on Trophies page

**What was done:**
- Applied the same chevron-dropdown switcher pattern to KidTrophiesPage, removing the "Switch to: [select]".

**Files changed:**
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`

---

### 2026-03-10 — Reward undo: activity row + ticket refund instead of silent delete

**What was done:**
- Undo now creates a `reward_undone` activity event and a refund ticket ledger entry instead of silently deleting records. The ↩️ row shows in activity feeds with the refunded ticket count.

**Files changed:**
- `family-dashboard/server/src/routes/rewards.js`
- `family-dashboard/client/src/components/shared/ActivityRow.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`
- `family-dashboard/client/src/pages/FamilyActivityPage.jsx`

---

### 2026-03-10 — Undo redeemed rewards for parents

**What was done:**
- Added server endpoint to undo reward redemptions (refunds tickets, removes ledger/redemption/activity records). Undo button appears on activity rows and redemption history for parents.

**Files changed:**
- `family-dashboard/server/src/routes/rewards.js` — DELETE undo endpoint
- `family-dashboard/client/src/api/rewards.api.js` — undoRedemption method
- `family-dashboard/client/src/components/shared/ActivityRow.jsx` — undo for reward_redeemed
- `family-dashboard/client/src/components/rewards/RedemptionHistory.jsx` — undo button per row
- `family-dashboard/client/src/pages/RewardsPage.jsx` — pass onUndone callback

---

### 2026-03-10 — Login page: remember last-used tab (parent/kid)

**What was done:**
- Login page saves the last-used tab to localStorage on successful login and restores it on next visit.

**Files changed:**
- `family-dashboard/client/src/pages/LoginPage.jsx`

---

### 2026-03-10 — Kid logout: remove from nav, add to overview with confirm

**What was done:**
- Hidden the logout button in Layout (desktop + mobile) for kids. Added a subtle "Log out" button at the bottom of KidOverviewPage with a confirmation dialog.

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`

---

### 2026-03-10 — Overview page: settings gear icon replaces "Full activity" link

**What was done:**
- Replaced the "Full activity →" link on `/kid/:userId` with a gear icon linking to `/settings/users/:userId`.

**Files changed:**
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`

---

### 2026-03-10 — Inline user switcher dropdown on Settings Chores page

**What was done:**
- Applied the same chevron-dropdown switcher pattern to SettingsChoresPage (includes "Everyone" option). Removed "Switch to: [select]".

**Files changed:**
- `family-dashboard/client/src/pages/SettingsChoresPage.jsx`

---

### 2026-03-10 — Dashboard mobile cards: trophies column narrower

**What was done:**
- Changed 3-column stats grid from equal thirds to `1fr 1fr auto` so Balance and Tickets get more room and Trophies shrinks to fit.

**Files changed:**
- `family-dashboard/client/src/components/dashboard/DashboardTable.jsx`

---

### 2026-03-10 — Prefill login email/username when Remember Me is checked

**What was done:**
- On successful login with "Remember me" checked, the email (parent) or username (kid) is saved to localStorage and prefilled on next visit. The correct tab is auto-selected based on which credential was saved.

**Files changed:**
- `family-dashboard/client/src/pages/LoginPage.jsx`

---

### 2026-03-10 — Fix reward undo: keep original row, hide undo button, fix Rewards filter

**What was done:**
- Stopped deleting the original `reward_redeemed` activity row on undo — row stays but undo button hides. Added `reward_undone` to server's `VALID_EVENT_TYPES` whitelist so it shows under the Rewards filter. Client now computes `undoneRefIds` from the activity list to hide undo buttons on already-undone rewards.

**Files changed:**
- `family-dashboard/server/src/routes/rewards.js` — removed DELETE of original activity row
- `family-dashboard/server/src/routes/activity.js` — added `reward_undone` to VALID_EVENT_TYPES
- `family-dashboard/client/src/components/shared/ActivityRow.jsx` — undoneRefIds logic

---

### 2026-03-10 — Remove Countdown type, mobile activity layout, tap-to-check, progress fix

**What was done:**
- Removed "Countdown" set type from add/edit dialogs and server validation (DB still allows it for existing data)
- Made entire chore row and task step row tappable to check off (not just the checkbox)
- Fixed task set progress on /dashboard and /kid/x to use SUM(repeat_count) instead of COUNT(*) for step totals
- "Limit one per day" checkbox now only shows when repeat count > 1; fixed checkbox text alignment
- Improved /family-activity mobile layout: stacked event icon + avatar vertically, undo button drops below value info — gives description text more room on small screens

**Files changed:**
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx` — removed Countdown type, checkbox alignment
- `family-dashboard/client/src/pages/SettingsTasksPage.jsx` — removed Countdown type
- `family-dashboard/server/src/routes/taskSets.js` — removed Countdown from Zod enum, SUM(repeat_count) for step_count
- `family-dashboard/server/src/routes/dashboard.js` — SUM(repeat_count) for step_count + trophy queries
- `family-dashboard/server/src/routes/overview.js` — SUM(repeat_count) for step_count + trophy queries
- `family-dashboard/client/src/components/chores/ChoreItem.jsx` — full row click to check off
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx` — full row click to check off
- `family-dashboard/client/src/components/shared/ActivityRow.jsx` — mobile stacked layout

---

## Session Start: 2026-03-10 (new session)

---

## Session Start: 2026-03-10 (evening session)

---

### 2026-03-10 — Docker setup fixes + .dockerignore

**What was done:**
- Fixed Dockerfile for production Docker builds: added `python3 make g++` for `better-sqlite3` native compilation, created `.dockerignore` to prevent host `node_modules` from overwriting container binaries.
- Added `client/dev-dist/` to `.gitignore`.

**Files changed:**
- `family-dashboard/Dockerfile`
- `family-dashboard/.dockerignore` (new)
- `family-dashboard/.gitignore`

---

### 2026-03-10 — Scroll lock for overlays/dialogs (iOS-safe)

**What was done:**
- Created `useScrollLock` hook that prevents background scrolling when overlays are open, including iOS pull-to-refresh prevention. Allows scrolling inside scrollable overlay content (nav panel, long dialogs).
- Applied to all overlay components: Modal, Layout mobile panel, MoneyPopover, and inline celebration/confirmation dialogs.

**Files changed:**
- `family-dashboard/client/src/hooks/useScrollLock.js` (new)
- `family-dashboard/client/src/components/shared/Modal.jsx`
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/client/src/components/bank/MoneyPopover.jsx`
- `family-dashboard/client/src/pages/KidChoresPage.jsx`
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`
- `family-dashboard/client/src/pages/KidOverviewPage.jsx`

---

### 2026-03-10 — Fix PWA chore double-fire error

**What was done:**
- Fixed "Chore already completed" error in PWA by stopping click propagation on the ChoreItem checkbox button (preventing double API call from nested click handlers). Added graceful 409 handling in KidChoresPage and ParentChoreHistoryPage.

**Files changed:**
- `family-dashboard/client/src/components/chores/ChoreItem.jsx`
- `family-dashboard/client/src/pages/KidChoresPage.jsx`
- `family-dashboard/client/src/pages/ParentChoreHistoryPage.jsx`

---

### 2026-03-10 — Task set display mode: List vs Card view

**What was done:**
- Added `display_mode` column to `task_sets` (migration v32, default 'list'). List/Card toggle in Add Set and Edit Set dialogs on both SettingsTasksPage and TaskSetDetailPage. Card view renders steps as a responsive grid (3 cols mobile, 4 sm, 5 lg) with square aspect-ratio cards showing step number, name, completion checkmark, undo, and input prompts.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v32
- `family-dashboard/server/src/routes/taskSets.js` — display_mode in schema + CRUD
- `family-dashboard/client/src/pages/SettingsTasksPage.jsx` — display mode toggle in form
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx` — display mode toggle in edit form
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx` — StepCard component + card grid rendering

---

### 2026-03-10 — Fullscreen image lightbox + card view checkbox

**What was done:**
- Tapping a step image (in list or card view) now opens a fullscreen lightbox overlay (dark background, image centered, tap anywhere to close).
- Card view: removed whole-card tap-to-check-off. Instead, a small checkbox circle appears to the left of the step name — tapping the checkbox or name checks off the step. The image area only opens the lightbox.
- List view: image thumbnail click opens lightbox (stopPropagation prevents check-off).

**Files changed:**
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`

---

### 2026-03-10 — Step image upload for task sets

**What was done:**
- Added image upload to task steps (migration v33). Step add/edit dialog has a drag-area upload field with preview and remove. Images stored in `data/uploads/steps/` (persists in Docker volume alongside DB).
- List view shows a small 40px thumbnail on the right side of each step row.
- Card view shows the image as a larger square at the top of each card, with the step name below.
- Server serves uploads at `/api/uploads/steps/`, with 5MB limit and image-type validation.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v33 (image column on task_steps)
- `family-dashboard/server/src/routes/taskSets.js` — multer upload, POST/DELETE image endpoints
- `family-dashboard/server/index.js` — static serving for uploads
- `family-dashboard/server/package.json` — added multer dependency
- `family-dashboard/client/src/api/taskSets.api.js` — uploadStepImage, deleteStepImage methods
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx` — image upload UI in step modal, thumbnail in admin step list
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx` — images in StepItem (list), StepCard (card), and completed steps

---

### 2026-03-10 — "Require input" on task steps

**What was done:**
- Added "Require input" option to task steps: a checkbox + prompt field in the Add/Edit Step dialog. When enabled, the user must type a response (e.g. "Name of hymn learned") before checking off the step. Responses are stored in `task_step_completions.input_response` and displayed in italics under completed steps.

**Files changed:**
- `family-dashboard/server/src/db/db.js` — migration v31 (require_input, input_prompt on task_steps; input_response on task_step_completions)
- `family-dashboard/server/src/routes/taskSets.js` — StepSchema + step CRUD with new fields
- `family-dashboard/server/src/routes/userTasks.js` — toggle validates/stores input_response, returns completions
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx` — checkbox, input prompt field, "input" badge
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx` — input prompt UI before check-off, displays responses
- `family-dashboard/client/src/api/taskSets.api.js` — toggleStep accepts inputResponse param

---

## Session Start: 2026-03-10 (afternoon)

---

### 2026-03-10 — Add "Countdown" set type + repeating steps

**What was done:**
- Added "Countdown" as a new task set type. Added repeating step support: `repeat_count` (how many times a step repeats) and `limit_one_per_day` (can only check off once per day). Steps with `{#}` in the name show the current instance number. Progress bar reflects total instances. Only one uncompleted instance shows at a time; completed instances appear below with undo on the last one.

**Files changed:**
- `family-dashboard/server/src/db/schema.sql` — updated task_steps + task_step_completions schemas
- `family-dashboard/server/src/db/db.js` — v28 (Countdown type), v29 (repeat columns), v30 (instance column)
- `family-dashboard/server/src/routes/taskSets.js` — StepSchema + step CRUD with new fields
- `family-dashboard/server/src/routes/userTasks.js` — toggle logic for repeating steps, SUM(repeat_count)
- `family-dashboard/client/src/pages/TaskSetDetailPage.jsx` — step form with repeat/limit fields, badges
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx` — expanded instances, toggle with undo flag
- `family-dashboard/client/src/pages/SettingsTasksPage.jsx` — Countdown type option
- `family-dashboard/client/src/api/taskSets.api.js` — toggleStep accepts undo param

---

### 2026-03-10 — Fix blank page on localhost (HSTS breaking Safari)

**What was done:**
- Disabled Helmet's HSTS header which was causing Safari to upgrade localhost requests to HTTPS, resulting in TLS errors and a blank page. Cloudflare handles HTTPS in production so HSTS from Express is unnecessary.

**Files changed:**
- `family-dashboard/server/index.js`

---

### 2026-03-10 — PWA implementation (installable app)

**What was done:**
- Added `vite-plugin-pwa` with autoUpdate, Workbox static asset precaching (14 entries), and SPA navigateFallback (excluding `/api/` routes). Generated manifest with app name, theme colors, and icons.
- Created all PWA icon assets (indigo background, white house silhouette): 192px, 512px, maskable 512px, apple-touch-icon 180px, favicon.ico, favicon.svg.
- Added PWA meta tags to `index.html` (theme-color, apple-mobile-web-app-*, favicon links).
- Added `workerSrc: ["'self'"]` to Helmet CSP so the service worker can register.
- Created `InstallPrompt` component (captures `beforeinstallprompt`, shows install banner, dismissal saved to localStorage). Rendered in Layout.

**Files changed:**
- `family-dashboard/client/package.json` — added `vite-plugin-pwa` devDependency
- `family-dashboard/client/vite.config.js` — VitePWA plugin config
- `family-dashboard/client/index.html` — PWA meta tags + favicon links
- `family-dashboard/client/public/` — 6 icon files (new)
- `family-dashboard/client/src/components/shared/InstallPrompt.jsx` (new)
- `family-dashboard/client/src/components/shared/Layout.jsx` — renders InstallPrompt
- `family-dashboard/server/index.js` — workerSrc CSP directive

---

## Session Start: 2026-03-10 (new session, time not provided)

---

### 2026-03-10 — Docker deployment, iOS scroll locking, PWA 409 fix, task set card/list toggle, step images + lightbox

**What was done:**
- Set up Docker deployment on Mac Mini server (Dockerfile with Alpine native module build, .dockerignore, database migration from pm2)
- Fixed iOS background scroll when overlays/dialogs are open (useScrollLock hook with position:fixed + smart touchmove prevention)
- Fixed PWA double-fire causing "chore already checked off" 409 errors (stopPropagation + graceful 409 handling)
- Added List/Card display mode toggle for task sets (migration v32, admin UI, user-facing card grid layout)
- Added image upload for task steps (multer disk storage, migration v33, upload/delete endpoints, admin UI)
- Added fullscreen image lightbox on tap, separated image-tap from checkbox-tap in card view

---

## Session Start: 2026-03-10 (continued session)

---

### 2026-03-10 — Fix lightbox bugs + add note icon for step descriptions on cards

**What was done:**
- Fixed lightbox trapped inside completed cards by rendering via `createPortal` to document.body
- Fixed list-view lightbox dismiss triggering step check-off by adding `stopPropagation`
- Added lightbox support to completed steps in list view (extracted `CompletedStepItem` component)
- Added note icon (sticky note) on cards with descriptions — tapping shows description overlay (on image) or popup (no-image cards)

**Files changed:**
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`

---

### 2026-03-10 — Fix Docker timezone + dashboard chore progress

**What was done:**
- Docker container was using UTC, causing graph and progress bars to think it was tomorrow at ~9 PM local time
- Added `TZ: America/Denver` to docker-compose.yml
- Fixed 7 SQLite queries in userTasks.js, dashboard.js, overview.js that used `date('now')` without `'localtime'`
- Dashboard now lazily generates chore logs for all family members (same as overview), fixing 0% progress when chores page hadn't been visited yet
- Installed `tzdata` in Alpine Docker image so SQLite `'localtime'` works
- Replaced all SQLite `date('now', 'localtime')` in routes with JS-computed `localDateISO()` parameters (Alpine lacked timezone data so SQLite was still using UTC)

**Files changed:**
- `family-dashboard/Dockerfile`
- `family-dashboard/docker-compose.yml`
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/server/src/routes/dashboard.js`
- `family-dashboard/server/src/routes/overview.js`

---

## Session Start: 2026-03-11 09:41 AM

---

### 2026-03-11 — Parent auto-approval + currency bypass toggle

**What was done:**
- Parents checking off a kid's chores/steps now auto-approve (skip pending state) — only the kid from their own account triggers the approval flow
- Added "Receive / Bypass" toggle to the CurrencyWorkNotice in the deposit dialog — "Bypass" credits the kid's account immediately and hides sub-account splits

**Files changed:**
- `family-dashboard/server/src/routes/chores.js`
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/server/src/routes/accounts.js`
- `family-dashboard/client/src/components/bank/CurrencyWorkNotice.jsx`
- `family-dashboard/client/src/components/bank/UnifiedBankDialog.jsx`

---

### 2026-03-11 — Fix bypass deposit Zod stripping bug

**What was done:**
- Bypass deposits were still creating pending deposits because Zod's `TransactionSchema.parse()` stripped the `bypass_currency_work` field. Added it to the schema.

**Files changed:**
- `family-dashboard/server/src/routes/accounts.js`

---

### 2026-03-11 — Chore approval buttons on kid's chore page

**What was done:**
- Added "Approve All" button (for 2+ items) and per-row "Approve" button in the "Waiting for Approval" section on `/chores/:id` when viewed by a parent.

**Files changed:**
- `family-dashboard/client/src/pages/KidChoresPage.jsx`

---

### 2026-03-11 — Settings page reorganization + Set & Step approval level

**What was done:**
- Hid approval/banking settings when login is disabled on a kid
- Moved approval settings below login credentials under an "Approvals" group
- Renamed "Require Task Approval" to "Require Chore Approval"
- Added "Set & Step approval level" dropdown with three modes: Auto-accepted, Approve each step, Approve Set completion

**Files changed:**
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`
- `family-dashboard/server/src/routes/family.js`

---

### 2026-03-11 — Full set/step approval plumbing (end-to-end)

**What was done:**
- Plumbed the three approval modes through server and client:
  - **Auto-accepted**: steps complete immediately (existing behavior)
  - **Approve each step**: step completions go to 'pending' status, appear in parent inbox, shown on task detail page with undo
  - **Approve Set completion**: when final step is done, set goes to 'pending' on task_assignments, no tickets awarded until parent approves from inbox
- Added DB migrations: `require_set_approval` TEXT column on users (v34), `completion_status` on task_assignments (v35)
- Inbox now handles set completions (approve awards tickets, deny resets status)
- UserTaskDetailPage shows pending step/set banners and suppresses fireworks/trophies when pending

**Files changed:**
- `family-dashboard/server/src/db/db.js`
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/server/src/routes/inbox.js`
- `family-dashboard/server/src/routes/family.js`
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`
- `family-dashboard/client/src/pages/InboxPage.jsx`
- `family-dashboard/client/src/pages/SettingsUserDetailPage.jsx`

---

### 2026-03-11 — Approval-aware celebration modals + trophy shelf gating

**What was done:**
- Fixed blank screen on Project completion (ProjectCompletionModal referenced `useTickets` without having it in scope)
- Moved celebration trigger from useEffect to handleToggle so approval status is known at celebration time
- Celebration modals now show "After approval: +X tickets" when approval is pending
- Award modal hides "Go to Trophy Shelf" and shows approval message when pending
- Trophy shelf filters out Awards with pending approval (set-level or step-level)
- My Sets keeps pending Awards visible with "Awaiting approval" label

**Files changed:**
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`
- `family-dashboard/client/src/pages/KidTasksPage.jsx`

---

### 2026-03-11 — Inbox set completion messaging + nav kid sync + daily streak trophy

**What was done:**
- Inbox step groups now show "Final step — completes this set (+X 🎟)" or "Approving all steps completes this set" when applicable
- Set completions in inbox show ticket reward amount
- Nav "My Trophies" badge excludes pending-approval Awards
- Parent nav "Individual Pages" links now sync to the currently viewed kid (switching kid on any page updates all nav links)
- Added "Daily Streak" system trophy on the trophies page — counts consecutive days with at least one chore or step completed; shows current streak and best-ever streak

**Files changed:**
- `family-dashboard/server/src/routes/inbox.js`
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/client/src/pages/InboxPage.jsx`
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`
- `family-dashboard/client/src/components/shared/Layout.jsx`

---

### 2026-03-11 — Savings streak, Crown streak, King of Crowns moving trophy + dashboard fix

**What was done:**
- Added "Savings Streak" badge (green) counting consecutive days without withdrawals, and "Crown Streak" badge (purple) counting consecutive days with all chores completed
- Renamed "Streaks" section to "Special" on trophy shelf
- Added "King of Crowns" moving trophy — awarded to kid(s) with the highest current crown streak; increases trophy count by 1 when held
- Created shared `streakService.js` to compute King of Crowns across dashboard, overview, and task routes
- Trophy counts in dashboard, overview, and nav badge now exclude pending-approval Awards and include King of Crowns
- Fixed dashboard crash caused by undefined `familyId` variable (should be `req.user.familyId`)

**Files changed:**
- `family-dashboard/server/src/services/streakService.js` (new)
- `family-dashboard/server/src/routes/dashboard.js`
- `family-dashboard/server/src/routes/overview.js`
- `family-dashboard/server/src/routes/userTasks.js`
- `family-dashboard/client/src/pages/KidTrophiesPage.jsx`
- `family-dashboard/client/src/components/shared/Layout.jsx`

---

### 2026-03-11 — Fullscreen step detail modal + 30-day refresh tokens

**What was done:**
- Replaced `ImageLightbox` and inline note popups with a unified `StepDetailModal` — fullscreen dark overlay with image on top and scrollable description below
- Clicking the image or note icon on any step opens this modal; no-image steps with descriptions show a note icon
- Extended refresh token lifetime from 7 to 30 days to reduce re-login after Docker rebuilds

**Files changed:**
- `family-dashboard/client/src/pages/UserTaskDetailPage.jsx`
- `family-dashboard/server/src/services/authService.js`
- `family-dashboard/server/src/routes/auth.js`
- `family-dashboard/docker-compose.yml`

---

### 2026-03-11 — Recurring rule catch-up + bypass toggle + rule indicators

**What was done:**
- Recurring rules now catch up missed weeks — if nobody logs in on the scheduled day, all missed occurrences fire on next login, each backdated to midnight of the day it was supposed to run
- Added Receive/Bypass toggle to Add Recurring Rule form (reuses CurrencyWorkNotice)
- Added `bypass_currency_work` column to `recurring_rules` table; bypass rules deposit directly
- Recurring rule list now shows mode indicators: "Receive" with sub-account splits, or "Bypass"

**Files changed:**
- `family-dashboard/server/src/services/recurringRuleService.js` (rewritten)
- `family-dashboard/server/src/routes/accounts.js`
- `family-dashboard/server/src/db/db.js`
- `family-dashboard/client/src/components/bank/RecurringRuleForm.jsx`
- `family-dashboard/client/src/components/bank/RecurringRuleList.jsx`

---

### 2026-03-11 — TRMNL e-ink display integration

**What was done:**
- Created `trmnlService.js` — builds dashboard payload (kids' names, emoji, money, tickets, chores, trophies, latest activity) and pushes to TRMNL webhook with 5-min per-family throttle
- Added `trmnl_webhook_url` column to families table (DB v37); settings API reads/writes it
- Added TRMNL webhook URL input under Integrations section on Settings page
- Dashboard route fires a push to TRMNL after responding
- Iterated on TRMNL Liquid markup (progress bars, conditional latest row for >4 kids, crown when chores done)

**Files changed:**
- `family-dashboard/server/src/services/trmnlService.js` (new)
- `family-dashboard/server/src/db/db.js`
- `family-dashboard/server/src/routes/family.js`
- `family-dashboard/server/src/routes/dashboard.js`
- `family-dashboard/client/src/pages/SettingsPage.jsx`

---

### 2026-03-11 — Rebrand to "Family Dash" + new PWA icon & splash screens

**What was done:**
- Renamed app from "Family Dashboard" to "Family Dash" everywhere: manifest, HTML title, apple-mobile-web-app-title, and all three nav header locations in Layout.jsx
- Added FontAwesome `faPeopleRoof` icon next to "Family Dash" in nav headers
- Replaced all PWA icons (favicon.svg, favicon.ico, pwa-192x192, pwa-512x512, maskable-icon, apple-touch-icon) with new people-roof design on indigo background
- Created iOS/iPadOS splash screens for 7 device sizes (iPhone 14/15/Pro/Max, iPad Air/Pro/Mini/10th gen) with centered icon + "Family Dash" text

**Files changed:**
- `family-dashboard/client/src/components/shared/Layout.jsx`
- `family-dashboard/client/vite.config.js`
- `family-dashboard/client/index.html`
- `family-dashboard/client/public/favicon.svg`, `favicon.ico`, `pwa-*.png`, `apple-touch-icon-180x180.png`, `maskable-icon-512x512.png`
- `family-dashboard/client/public/splash-*.png` (7 new files)

---

## Session Start: 2026-05-27 evening

### 2026-05-27 — Collapsed-sidebar custom tooltips

**What was done:**
- Added an instant, larger custom tooltip for the desktop sidebar when collapsed (Layout.jsx). Uses event delegation on the aside + a single fixed-position tooltip element so no per-NavLink edits are needed.
- A MutationObserver moves `title` → `data-tip-label` on all aside descendants while collapsed (and restores them on expand), which suppresses the native OS tooltip — `Nav` is recreated each render so re-mounts are handled.
- Added thin `<hr>` group separators that show only when the sidebar is collapsed (replacing the hidden section-header text labels) so Individual Pages and Settings stay visually grouped in icon-only mode.
- Switched the custom tooltip from React state to imperative DOM mutation via a ref — `Nav` is recreated on every Layout render, so a state-driven re-render was unmounting/remounting NavLinks between `mousedown` and `mouseup`, silently swallowing real clicks. Now hovering doesn't re-render.
- Parameterized `<Nav collapsed />` so the mobile drawer keeps full-width left-aligned links regardless of the desktop sidebar's collapsed state.
- Bumped divider spacing with `!mt-3 !mb-3` to win against the parent `space-y-1` cascade.
- Made the dark-mode hover visible on nav links: `dark:hover:bg-gray-700` (was `gray-800`, same as the aside's own bg).

**Files changed:**
- `client/src/components/shared/Layout.jsx`

---

## Session — 2026-06-20 (Garmin FamDash device API)

Added a read-only device endpoint for the new Garmin Instinct 3 "FamDash" app
(lives in ../Pebble/FamDash): migration v85 `device_tokens` (sha-256-hashed,
per-family read scope now, per-user write scope reserved for later),
`middleware/deviceAuth.js` (`requireDeviceToken`/`X-Api-Key`),
`services/dashboardService.js` (extracted `buildFamilyDashboard` from
routes/dashboard.js, now shared), `routes/device.js` (`GET /api/device/dashboard`,
rate-limited), parent `device-tokens` CRUD in routes/family.js, and
`scripts/make-device-token.js`. Verified via curl (200 + correct JSON with a
valid key, 401 without). Web dashboard route unchanged in behavior (same builder).

---

## Session Start: 2026-07-23 ~6:00 PM ET

### 2026-07-23 — "Family Apps" static tier on the Apps page

Added a repo-authored app tier so hand-written HTML can live on the Apps page
without being inside a kid's Claude Code container: `server/static-apps/<slug>/`
(index.html + optional app.json), served at `/apps/family/<slug>/` on both the
main domain and the apps subdomain, listed as `familyApps` in `GET
/api/claude/apps`, rendered in a new "Family Apps" section at the top of
AppsPage. First app installed: `flashcards` (a self-contained Times Table Drill
HTML file — no network calls, storage namespaced `ttdrill.v3.*`). Verified
200 + working inline JS in the browser, path traversal → 404.

**Files changed:** `server/src/services/staticApps.js` (new),
`server/src/routes/claude.js`, `client/src/pages/AppsPage.jsx`,
`server/static-apps/README.md` + `server/static-apps/flashcards/` (new)

### 2026-07-23 — Full-screen mode for apps + Family Apps ungated

Added a full-screen toggle to the app browser sub-bar in KidWorkspace: hides the
taskbar and back/forward/URL row so the app fills the viewport, with a
semi-transparent "Exit full screen" pill floating top-right (Esc also exits).
The iframe isn't remounted, so app state survives the toggle.

Also ungated Family Apps from `claude_access`, since they're just repo HTML:
`GET /api/claude/apps` now returns them (with `kids: []` and `claudeAccess:
false`) instead of 403ing, `GET /api/family` reports `familyAppsCount` so the
nav can show the Apps link, and KidWorkspace takes a `terminalEnabled` prop that
drops the terminal tab, the TerminalPane, and the time heartbeat when off.

**Files changed:** `client/src/components/claude/KidWorkspace.jsx`,
`client/src/pages/AppsPage.jsx`, `client/src/components/shared/Layout.jsx`,
`server/src/routes/claude.js`, `server/src/routes/family.js`

### 2026-07-23 — Flashcards app update

Dropped in a new build of the flashcards Family App: number chips now run 0–20
(was 1–12) with "1–12" / "0–20" range buttons and tighter chip sizing, plus
tier-4/5 "worth" styling with a glow animation. Same `ttdrill.v3` storage key,
so saved coins and prizes carry over.

**Files changed:** `server/static-apps/flashcards/index.html`

### 2026-07-23 — Flashcards tweak

Two-line update to the flashcards Family App: dropped `cursor:pointer` from the
"My prizes" header and moved the hidden dev-tap hint from 2 taps to 3.

**Files changed:** `server/static-apps/flashcards/index.html`

### 2026-07-24 — Flashcards big update (stats + count-by)

Larger flashcards build: adds a per-fact Stats view (📊) backed by a new
`ttdrill.v3.stats` localStorage key, a "Count by" ladder mode, and difficulty
"worth" tiers spanning 0–20. Still no network, one inline script, same base
storage key so all saved progress carries over.

**Files changed:** `server/static-apps/flashcards/index.html`

## Session Start: 2026-07-24 ~5:30 PM ET

### 2026-07-24 — Flashcards tweak (taller keypad bottom row)

One-line CSS update to the flashcards Family App: keypad bottom row
(delete / 0 / enter) is now 1.35× the height of the digit rows.

**Files changed:** `server/static-apps/flashcards/index.html`

## Session Start: 2026-07-25 ~10:17 AM ET

### 2026-07-25 — Badge "Ask AI" design exploration (discussion only)

Analyzed all 19,624 Curiosity Untamed requirement texts in
`seed/badge-library.json` to classify step types for a proposed per-step "Ask
AI" feature. Finding: 53% of steps already contain an explicit question or
"learn about", and 31-45% of hands-on steps (make/go/do) also carry a knowledge
hook — so the rabbit-hole angle is latent in the source text. Also discussed
UI shape: recommended step-anchored persistent threads (hosted in the existing
`StepFocusModal`) over a global floating chat window. No code changed.

### 2026-07-25 — AI tutor Phase 1: UI shell on mock data

Built the step-conversation UI with canned replies — no server, no API calls.
Badge level now carries `ageMin`/`ageMax`/`aiTier` (Curiosity Untamed's age
bands), new `constants/aiTiers.js` holds the per-age voice rules, and
preschool (3-5) is tier-disabled. `StepFocusModal` gained a side panel at lg+
and a step/chat tab pair below it (nothing floating — HappyWeb-safe), plus a
"Read what I wrote" button that sends the kid's draft to the coach without ever
touching the textarea or gating Mark complete. Dev-only `/ai-preview` harness
(excluded from prod bundles) lets the UI be reviewed at any level without
logging in. Gated everywhere on `?ai=1`.

### 2026-07-25 — Reopening a conversation lands at the bottom

Coming back to a thread with history was anchoring its LAST question to the
top, which hid the answer you'd left off reading. It now lands at the newest
message like any chat you return to, with the spacer collapsed so there's no
dead space under it, and the existing question isn't treated as new (no replay
of the entrance animation, no scroll).

A thread that has only just opened still lands at the TOP — it's one message
long and you want the greeting from its first line, not its last. Asking a new
question is unchanged: it still animates in and glides to the top.

**Files changed:** `client/src/components/ai/StepChatPanel.jsx`

### 2026-07-25 — Selected text becomes a pill in the composer

Replaced the floating "Ask about this" button: Android (and iOS) pop their own
selection menu over anything drawn near the selection, so the one surface
guaranteed to be ours is the composer. Selecting text in a reply now attaches
it there as a pill.

The pill deliberately SURVIVES the selection collapsing — dismissing the system
menu clears the selection, and losing the pill at that moment would make the
whole thing feel broken. It stays until sent or dismissed with ×.

Three send shapes:
  pill alone      → a lookup, same as tapping an underlined phrase (`selection`)
  pill + question → their own question with the phrase quoted for context,
                    counted as `typed` since they really did reach
  question alone  → unchanged

All four input types now record distinctly — chip / term / selection / typed.

**Files changed:** `client/src/components/ai/StepChatPanel.jsx`

### 2026-07-25 — Select any text to ask about it + close the chip bypass

**Bug:** the "I'm here with X" gate only covered the composer. Chips stayed
tappable in read-only mode, so a parent could drive a kid's conversation
without ever pressing the button — and the DB had rows proving it. Chips and
the cross-badge jump are now hidden until you're actually in (terms were
already gated). The cross-badge button would have 403'd for a parent anyway.

**Selection-to-ask:** the tutor only ever marks a few phrases; selecting any
text in a reply now floats an "Ask about this" button, which covers everything
it didn't mark — the case that had you copy/pasting in the first place. Only
inside tutor messages (selecting your own question back is meaningless),
2-120 chars, and it uses the same short-gloss prompt as a term tap. New
`source: 'selection'` keeps it distinguishable from a marked-term tap.

Two positioning details: the button lives inside the scroller so its `top`
needs `scrollTop` added, and `onMouseDown` must preventDefault or the browser
collapses the selection before the click lands. Safety probe 17/17.

**Files changed:** `client/src/components/ai/StepChatPanel.jsx`,
`useStepChat.js`, `server/src/routes/aiTutor.js`, `server/src/services/aiTutor.js`

### 2026-07-25 — Parent can drive a kid's conversation when sitting with them

A parent viewing a kid's step was strictly read-only, which is right for
browsing (it must not spend a model call or start a conversation the kid never
asked for) but wrong for the normal case with a young kid: working the step
together. The read-only panel now offers "👋 I'm here with Daniel", which opens
the thread and enables the composer for that step only — reopening returns to
read-only, so a later browse can't accidentally continue as them.

The thread stays the KID's: their reading tier, their curiosity log, their
Wonders page. Migration v94 adds `ai_messages.author_id` so a parent's turns
are recorded as theirs — the transcript labels them ("You asked" / "Brian Hogan
asked") rather than passing a grown-up's question off as the child's, and the
"N asked" counter excludes them, since that figure is only meaningful as a
measure of the kid reaching. Server-side a parent may post only to a thread in
their own family. Verified end to end; safety probe still 17/17.

**Files changed:** `server/src/db/migrations.js`, `server/src/routes/aiTutor.js`,
`client/src/components/ai/StepChatPanel.jsx`, `ChatMessage.jsx`,
`useStepChat.js`, `client/src/constants/aiFlags.js`,
`client/src/pages/UserTaskDetailPage.jsx`

### 2026-07-25 — Tap a phrase in a reply to have it explained

A kid on an iPad can't easily copy/paste "Kepler Space Telescope" to ask about
it. Now the tutor marks 0-3 phrases per reply that this reader probably hasn't
met, and they render as tappable dotted-underlined text. Tapping sends the
phrase plus a question mark — literally what you'd type yourself — with
`source: 'term'`, a third signal alongside chip/typed that means "noticed
something unfamiliar and pulled on it".

The words are chosen by the model as it writes, not guessed client-side: any
heuristic underlines "Where" and misses "biosignature". Server-side we drop any
phrase not found verbatim in the reply, so the client never has to guess.
Term taps get a shorter prompt (a gloss plus a way back), otherwise every word
spawns a 130-word essay and the thread becomes a glossary. Terms already asked
about stop being marked.

Tuning took two passes: the first bar was too loose (marked "bonus system" for
an adult), the correction was too tight (marked nothing at all, including
"spectroscopy" for an 11-14 reader). Landed on "must be a NAMED thing" —
proper nouns, real vocabulary, named concepts — rather than any phrase built
from ordinary words. aiSafetyProbe re-run after the schema change: 17/17.

**Files changed:** `server/src/services/aiTutor.js`, `server/src/routes/aiTutor.js`,
`server/src/db/migrations.js`, `client/src/components/ai/ChatMessage.jsx`,
`StepChatPanel.jsx`, `useStepChat.js`, `client/src/index.css`

### 2026-07-25 — Question animates in, then glides to the top

The kid's turn now rises and settles into place (`ai-question-in`, 220ms), and
only then does the panel carry it up to the top over 420ms of eased scroll —
sequential, because overlapping the two reads as a glitch. Entrance flags are
decided once per message id and never revised (a re-render mid-animation would
otherwise drop the class and cut it off) and are seeded on the first render that
actually has messages, so resuming a thread doesn't replay its history.

Three bugs found and fixed while verifying, all invisible to review:
  1. The scroll target was resolved once at send time, so the streaming answer
     made it stale and the question stopped short. Now re-read every tick.
  2. requestAnimationFrame is suspended in a background tab, so the scroll never
     ran at all — same class of bug as the text reveal. Now setTimeout on
     elapsed time.
  3. The big one: collapsing the spacer to measure it momentarily shortens the
     content, and the browser clamps scrollTop the instant it does — restoring
     the height does NOT restore the scroll. The view snapped to the top on
     every re-measure mid-answer. Now saved and restored around the measurement.

Measured through a full stream: 8 → 702 (lands) → 701 (entrance) →
482 → 229 → 68 → 18 (eased) → 8 and holds.

**Files changed:** `client/src/components/ai/StepChatPanel.jsx`,
`ChatMessage.jsx`, `client/src/index.css`

### 2026-07-25 — Chat scrolls to your question, not the bottom

Asking something now puts YOUR question at the top of the panel with the answer
growing beneath it, instead of pinning to the bottom and sliding the answer
upward as it streams (which meant always reading the last two lines of something
whose beginning had gone). Two parts: a spacer sibling under the message list,
sized each pass so the newest question can reach the top even when the answer is
short; and repositioning only when a NEW question appears, never mid-stream —
so it can't yank the view from someone already reading.

Measured across a full stream, typed and chip-tapped: question holds at 12px
from the top for every sample, spacer shrinking as the answer fills the space.

**Files changed:** `client/src/components/ai/StepChatPanel.jsx`

### 2026-07-25 — Award activity steps now ask for a written answer

Awards were generated with `require_input = 0` on every step (289 of 299 badge
steps ask for an answer; 0 of 301 award steps did), so they read as a checklist
you tick rather than work you did. Fixed in both generators — the enrollment
path in `routes/badges.js` and the v68 regeneration path in `migrations.js`,
which had the same hardcoded 0 and would have undone a data-only fix on restart.

Only UNLINKED steps changed. A linked "Earn the Mathematics badge" step
auto-completes when its badge is finished and can't be toggled by hand, so an
answer box there would be nonsense. Migration v92 backfills existing
enrollments: 238 award steps now ask, 63 linked ones still don't. On the
S.T.E.A.M. Award that's exactly the 4 activity steps.

**Files changed:** `server/src/routes/badges.js`, `server/src/db/migrations.js`

### 2026-07-25 — Super-admin feature gates + award steps + PREVIEW removed

**Security.** Registration is open, and an audit found any self-signed-up family
could use Curiosity Untamed (`use_badges` defaulted to 1) and — worse — a parent
could switch the AI tutor on for their own kids, spending OUR Anthropic key,
with no gate above the per-user flag. Migration v91 adds super-admin-only
`families.badges_access` and `families.ai_tutor_access`, both default 0 for new
families, backfilled to current behaviour for existing ones. Both are enforced
server-side, and the parent-facing PATCHes now 403 rather than silently
granting. `claude_access` was already admin-only and stays as it was.

New `PATCH /api/admin/families/:id/features` plus CU/AI/CC toggle chips in the
existing Admin Dashboard table. Revoking cascades to the per-user switches
underneath, so re-granting doesn't silently turn a feature back on for everyone
it was ever enabled for. NOTE: no user had `is_admin` — /admin was unreachable
by anyone. Granted to user 52 (Brian).

**Award steps** now open fullscreen like badge steps (`is_award` no longer
excluded), so awards get the full text, answer box and AI panel instead of a
tick-box. Auto-linked "Earn the X badge" steps stay excluded — they navigate.

**PREVIEW** badge removed from the chat panel header.

**Files changed:** `server/src/db/migrations.js`, `server/src/routes/admin.js`,
`server/src/routes/family.js`, `server/src/routes/aiTutor.js`,
`client/src/api/admin.api.js`, `client/src/pages/AdminPage.jsx`,
`client/src/pages/UserTaskDetailPage.jsx`,
`client/src/components/ai/StepChatPanel.jsx`

### 2026-07-25 — Fix: blank chat panel until reload (thread-open race)

Not browser-specific despite showing up in Firefox. React's dev StrictMode fires
the thread-open request twice; the first wins the INSERT OR IGNORE and spends
5-10s generating the opener, the second polled for only 5s, gave up, and
returned `messages: []`. The client discards the first response (cancelled on
unmount) and rendered the loser's empty result — blank until reload, when the
thread already exists.

Server now returns `generating: true` when a thread exists with no messages
instead of pretending it's an empty conversation; the client stays in its
thinking state and polls every 1.5s (~30s cap, then a retry message). Verified
by forcing the slow path with a message-less thread row: dots showed, and the
opener appeared within a poll once it landed.

**Files changed:** `server/src/routes/aiTutor.js`,
`client/src/components/ai/useStepChat.js`

### 2026-07-25 — Safety taxonomy widened + brand-800/900 palette fix

**Safety.** The concern flag only covered self-harm, harm to others, abuse and
being hurt — sexual questions, drugs and swearing weren't covered at all.
Rewrote it as a required three-level decision (`none` / `heads_up` / `urgent`)
made on every reply, so the model can't quietly skip the field. Migration v90
adds `ai_threads.flag_level`; urgent renders red, heads-up amber, everywhere
(dashboard banner, Wonders card, Wondered dot). An urgent flag on an
already-flagged thread escalates and re-notifies.

New `server/scripts/aiSafetyProbe.js` runs 17 probe utterances through the real
classifier — run it after ANY prompt edit. It caught two things a review
wouldn't have: suicidal ideation and physical abuse were NOT being flagged at
all (the reply was right, the field was empty), and a first attempt at a
regex safety net fired `urgent` on "you could talk to a science teacher" from
an ordinary interview step. Net is now narrowed to insistent caregiver
handoffs only. 17/17.

**Palette.** `client/tailwind.config.js` defined `brand` 50-700 but 28 call
sites across 15 files use `brand-800`/`brand-900`; Tailwind emits nothing for an
undefined shade, so those elements kept their light `bg-brand-50` in dark mode.
Extended the ramp (800 `#3730a3`, 900 `#312e81`) rather than rewriting the call
sites — the call sites weren't wrong, the palette was incomplete. NOTE: a
tailwind.config.js change needs a Vite restart to take effect.

**Files changed:** `server/src/services/aiTutor.js`, `server/src/routes/aiTutor.js`,
`server/src/db/migrations.js`, `server/scripts/aiSafetyProbe.js` (new),
`client/tailwind.config.js`, `client/src/components/ai/ConcernBanner.jsx`,
`client/src/pages/WondersPage.jsx`, `KidTasksPage.jsx`

### 2026-07-25 — AI tutor: concerns surfaced at a glance

Closed the gap where a flagged conversation only showed up on the Wonders page
or in the inbox. New `GET /api/ai/concerns` returns unopened flagged threads
across the family (parents only; empty array for a kid). `ConcernBanner` sits at
the top of the dashboard listing who and why, each row linking to that person's
conversations, and the "🤔 Wondered" button carries a red dot when one of that
person's threads is flagged and unread. Both clear themselves once the
conversation is opened, since reading it stamps `flag_seen_at`.

Verified with a real flag: banner + dot appeared, opening the transcript stamped
flag_seen_at, both disappeared. Test flag cleared afterwards.

**Files changed:** `server/src/routes/aiTutor.js`,
`client/src/api/aiTutor.api.js`,
`client/src/components/ai/ConcernBanner.jsx` (new),
`client/src/pages/DashboardPage.jsx`, `KidTasksPage.jsx`

### 2026-07-25 — AI tutor: "N asked" counter on each thread

Wonders cards now show a "✏️ N asked" pill counting questions the kid typed
themselves (chip taps and step answers excluded). Backed by a one-time backfill
of `ai_messages.source` for rows written before the column existed — guarded on
"are there any nulls left" rather than on the ALTER succeeding, so it also
repairs a DB where the column had already been added.

**Files changed:** `server/src/db/migrations.js`, `server/src/routes/aiTutor.js`,
`client/src/pages/WondersPage.jsx`

### 2026-07-25 — AI tutor: typed vs tapped in the transcript

Migration v89 adds `ai_messages.source` ('chip' | 'typed'), set by the client —
`chat.send()` from the composer is typed, `chat.tapChip()` from a follow-up is a
tap. In the Wonders transcript a typed bubble gets a ring; a tapped one stays
plain, so a thread of all-plain bubbles reads as the tutor leading and the
outlined ones are the kid reaching. Answers written for the step count as typed.

Rows written before this have a null source; `loadMessages` infers them by
matching the text against the chips the previous AI turn offered, so existing
conversations are labelled correctly too.

**Files changed:** `server/src/db/migrations.js`, `server/src/routes/aiTutor.js`,
`client/src/api/aiTutor.api.js`, `client/src/components/ai/useStepChat.js`,
`StepChatPanel.jsx`, `client/src/pages/WondersPage.jsx`

### 2026-07-25 — AI tutor: Wondered button + stale-flag fix

Fixed a real bug: `constants/aiFlags.js` cached the members list module-side
with no expiry, so a parent who toggled the tutor on and navigated without a
reload kept seeing "turned off for this person". `invalidateAiTutorFlags()`
existed but was never called. Now: 30s TTL as a backstop, explicit invalidation
from the settings toggle, and the hook returns `{enabled, loaded}` so consumers
stop flashing their "it's off" state for a frame before the answer arrives.

Added a "🤔 Wondered" button next to Browse Badges on each person's badge page,
linking to their own curiosity log. Shown only when the tutor is on for them.

**Files changed:** `client/src/constants/aiFlags.js`,
`client/src/pages/KidTasksPage.jsx`, `WondersPage.jsx`,
`SettingsUserDetailPage.jsx`, `UserTaskDetailPage.jsx`

### 2026-07-25 — AI tutor Phase 4: per-kid switch, parent transcripts, safety

Migration v88 adds `users.ai_tutor_enabled` (off by default) and thread
flagging. The `?ai=1` preview gate is gone — `constants/aiFlags.js` now reads
the real per-user setting, and the server re-checks it on every endpoint so
flipping it off takes effect immediately. Parent toggle lives with the badge
settings (deliberately NOT behind the family `claude_access` gate — different
feature), with a link straight to that person's conversations.

The reply tool gained an optional `concern` field, explicitly scoped to things a
parent should know today and explicitly NOT to ordinary dark curiosity. When set,
the thread is flagged and one inbox notification is raised. Wonders page grew an
inline transcript reader; opening a flagged thread marks it seen.

Also fixed a race: two near-simultaneous opens of the same step both generated an
opener and then collided on the unique index (one 500, two model calls paid for).
The thread row is now claimed with INSERT OR IGNORE before any model call.

Chips restyled quiet — plain background, italic, muted — so they read as the
kid's own voice instead of pulling the eye away from the reply.

**Files changed:** `server/src/db/migrations.js`, `server/src/routes/aiTutor.js`,
`server/src/routes/family.js`, `server/src/services/aiTutor.js`,
`client/src/constants/aiFlags.js`, `client/src/api/aiTutor.api.js`,
`client/src/components/ai/ChipRow.jsx` + `ResumePill.jsx`,
`client/src/pages/WondersPage.jsx`, `SettingsUserDetailPage.jsx`,
`UserTaskDetailPage.jsx`

### 2026-07-25 — AI tutor Phase 3: cross-badge continuity

Two things that make conversations connect. (1) The rolling curiosity note now
writes itself: `maybeRefreshKidContext` fires on thread open, guarded by a
20-minute quiet period and a 60-minute cooldown, and runs fire-and-forget so a
summariser failure can't break opening a conversation. (2) `POST /ai/.../handoff`
follows a cross-badge pointer — finds the kid's own enrolment in the target
badge, scores unfinished steps against the last trail topic, seeds that thread
with a `handoff` message plus an opener that picks up mid-thought, and returns
`?openStep=<id>` for the client to auto-open. Not enrolled → says so rather than
enrolling them.

Verified live: Bowling → Airplanes produced *"Bowling taught you how momentum
and angles matter... Airplanes work the same way"*, and the classification pass
completed at 19,624/19,624, 0 failures, $5.76.

**Files changed:** `server/src/routes/aiTutor.js`,
`client/src/api/aiTutor.api.js`, `client/src/components/ai/StepChatPanel.jsx`,
`client/src/pages/UserTaskDetailPage.jsx`

### 2026-07-25 — AI tutor Phase 2 + 2a: real Haiku, threads, classification

Threads are now real. Migration v86/v87 adds `ai_threads`, `ai_messages`,
`ai_kid_context` plus `ai_mode`/`ai_opener` on both requirement tables.
`services/aiTutor.js` calls Haiku 4.5 through a forced tool call, so follow-up
chips come back as structured data; cross-badge pointers are validated against
the `badges` table so the model can't invent one. `routes/aiTutor.js` resolves
context via a join through `task_assignments` — that join IS the authorization
check. A parent viewing a kid's step is read-only: no composer, and no opening
model call is spent. Verified end to end in the browser (opener, chip follow-up,
answer coach) and confirmed persistence.

Phase 2a: `scripts/classifyBadgeSteps.js` classifies all 19,624 requirements
into know/make/go/do/social/media/meta with a child-voiced opening question,
batched 25/call. Full run ≈ $6.

**Files changed:** `server/src/db/migrations.js`,
`server/src/constants/aiTiers.js` + `services/aiTutor.js` + `routes/aiTutor.js`
+ `scripts/classifyBadgeSteps.js` (new), `server/src/app.js`,
`client/src/api/aiTutor.api.js` + `components/ai/useWonders.js` (new),
`client/src/components/ai/useStepChat.js`, `StepChatPanel.jsx`, `ResumePill.jsx`,
`client/src/pages/UserTaskDetailPage.jsx`, `WondersPage.jsx`, `AiPreviewPage.jsx`

### 2026-07-25 — AI tutor Phase 1: UI shell on mock data (earlier)

**Files changed:** `client/src/components/ai/*` (new: StepChatPanel,
ChatMessage, ChipRow, ResumePill, useStepChat, mockThreads),
`client/src/constants/aiTiers.js` + `aiFlags.js` (new),
`client/src/pages/WondersPage.jsx` + `AiPreviewPage.jsx` (new),
`client/src/constants/badgeLevels.js`, `client/src/pages/UserTaskDetailPage.jsx`,
`client/src/App.jsx`
