# Phase 3: reading calendar, Taste screen and the screens around them

Status: approved 9 December 2026, with the suggested answers (see Decisions). Built 9 December 2026; the manual check on the Pixel (task 7) is still to do.

Goal: the app shows your reading back to you. A monthly calendar of the days you read, a Taste screen that holds it, and the remaining gaps in the Inbox, collections, queue and reflections closed. No AI yet: the taste paragraph and Suggest looks are phase 4.

Source: spec section 4 (Library, Inbox, Collections, Queue, Taste profile, Reading calendar), section 11 (phase 3), the decisions on page 11 ("Reading calendar sits on the Taste screen"), design screen 11 (Taste) and the States page.

## Already built in phases 1 and 2
Inbox with keep, pass (one tap, Undo, optional reason), Find book and the 30-day flag. Collections in both modes with a derived tally, Log a story, favourite stories and contents from the catalogue. Queue with drag and arrows, reasons, add and remove. Reflections when finishing or dropping. This phase only fills the gaps below.

## Tasks

1. **Reading days.** Record the days you read (open question 1). A day is stored once, with the books read that day. Existing `started_at` and `finished_at` dates are counted the first time the app runs this version, so the calendar is not empty on day one. Included in export and import. Unit tests for recording and for backfilling.
2. **Reading calendar.** A month grid (Monday first, matching the UK locale) on the Taste screen, as in design screen 11: read days filled, today outlined, numbers in monospace, a label and not colour alone for read days. Previous and next month arrows; no months before the first recorded day. The header reads "December 2026 / 7 of 9 days". Tapping a day lists the books read that day. A streak as decided in open question 2.
3. **Taste screen.** The layout of design screen 11: profile card, "Draws you in" (green chips) and "Loses you" (coral chips), then the calendar. Before phase 4 there is no AI paragraph; the card says the profile is written when you tap Refresh, which arrives with the AI settings. The chips come from your own reflections (open question 3). "Updated" date and rating count shown as in the design.
4. **Chip to library.** Tapping a Taste chip opens the Library filtered to the books where that reflection answer was given (for example "Worked: Atmosphere"), with a clear way back to all books.
5. **Library filters.** The spec lists filters by status, ownership, tag and rating; today there are status chips and a search. Add ownership (Owned, Borrowed, Wishlist, Passed), tag and minimum rating (open question 4).
6. **Past reflections.** A book page shows its latest reflection today. Show earlier ones (a reread, a drop then a finish) as a short dated list, each editable.
7. **Check.** Unit tests for reading days, the calendar month (weeks, leap years, month edges), streak rules and filters. Browser check at 412 px in all three themes. A manual check on the Pixel: read across a few days, see the calendar fill in, tap a chip and land on the filtered library, all in airplane mode too.

## Done when
The Taste screen shows a real calendar from your own reading, its chips open a filtered Library, and every phase 3 screen in the spec works offline.

## Not in this phase
The AI taste paragraph, Reflect, Recommend, Suggest looks and provider settings (phase 4). Markdown export (phase 5). Yearly Wrapped (an idea, not planned).

## Decisions (approved 9 December 2026)
1. Reading days are recorded automatically from what you already do: starting, finishing, new pages read, dropping, logging or flagging a story, saving a reflection. No "Read today" button. **Changed 9 December 2026:** the calendar marks only start dates, finish dates (a logged story counts as a finish) and days you log progress (pages, or hours for games). Dropping, flagging and reflections no longer add days.
2. The streak is a quiet number ("Streak 2") beside the month header, shown only at 2 or more days. No badge, no reminders, nothing when it breaks. "7 of 9 days" is the main figure. **Changed 9 December 2026:** the streak is removed.

Added 9 December 2026: dates for things read before the app. "Mark as finished" is offered on books and games not yet started. The finish and drop sheets take an optional start date as well as the finish date. Something in progress has a "Started on" date that can be changed.
3. Before phase 4 the Taste chips count your own reflection answers given on 2 or more books, labelled "From your reflections".
4. Extra Library filters live in a sheet opened by a Filter button beside the search; active filters show as removable chips.

## Open questions (as asked)
1. **How is a reading day recorded?**
   - **Suggested: automatically, from what you already do.** Starting or finishing a book, updating pages read, logging or flagging a story, or saving a reflection marks today. Nothing extra to tap, and no prompt to "log today".
   - Or: a "Read today" button on the book page, as well as or instead of the above.
2. **The streak.** The spec says "a gentle streak", the design shows a small "STREAK 2", and the prototype says "There is no streak to protect".
   - **Suggested: a quiet number only.** "Streak 2" in monospace beside the month header, shown only at 2 or more days. No badge, no reminders and no message when it breaks. "7 of 9 days" is the main figure.
   - Or: no streak at all, only "7 of 9 days".
3. **Taste chips before AI.**
   - **Suggested: count your own reflection answers.** "Draws you in" shows the "What worked" answers given on 2 or more books; "Loses you" shows the "What did not" answers. They are your words, labelled "From your reflections". Phase 4 replaces them with the model's chips.
   - Or: leave the chips empty until phase 4 and show only the calendar.
4. **Where the extra Library filters go.**
   - **Suggested: a Filter button beside the search that opens a sheet** (ownership, tags, minimum rating), with the active filters shown as removable chips. The status chips stay as they are.
   - Or: more chips in the scrolling row.
