# Phase 3b: Library layout and the Look sheet

Status: built 9 December 2026 and checked in a browser at 412 px (light, slate and true black). Still to do: the manual check on the Pixel.

Sources: Spec 2.8 (Library feature row, Game pages themed by the game, revision history 2.6 to 2.8) and Design 2.8 (screen 1 Library, screen 7 Library: games, Library: list and grid, screen 8 Game detail, Games: hero image, Games: the Look sheet). CLAUDE.md "Library layout".

## Done

1. **Library header.**
   - The Books and Games switch is one full-width track and carries the counts ("Books 12", "Games 6"). The count line under it is gone. Counts use the same rule as the list: no Inbox, no passed items, no stories inside collections (`typeTotals`).
   - Search is a button beside the title. Tapping it opens the search field under the title, with a close button that also clears it. Results are rows in both views and search every type, as before.
   - The filter button moved to the top right, beside the light and dark switch.
   - The Inbox card is one slim row: "3 maybes to review / 1 is a game" on the left, Review on the right. It still counts every type. The 30-day flag stays on the Inbox screen.

2. **List or Grid.**
   - Two buttons beside the search button. The choice is kept on the device (`localStorage`, key `mlc.libraryView`), separately for Books and Games, and defaults to List. No Settings row.
   - Grid: three covers across, in the same order as the list (Reading now first) without section headings. Under each cover: the title (two lines at most) and one status label in words (`gridLabel`): the status (Unread, Playing, Finished…), Wishlist for an unstarted wishlist item, or the tally for an each-story collection ("2 of 3").
   - A book in progress with a known page count has a thin progress bar on its cover (`coverProgress`). Games have no bar (no measure of progress), and collections show their tally instead.
   - The Reading now card is in List only. Search, the status chips, filters and the slim Inbox row are the same in both views.
   - Game covers use the hero art, as in the list.

3. **Look sheet.**
   - The Hero and Palette rows left the game page. The page menu has a new first row, Look ("Hero image and palette"); Genre and tone stays as its own row.
   - Hero: the five options as thumbnails (Original, Converted, Shapes, Poster, Your own). The current one is outlined in ink and its name is bold. Options that need artwork are dimmed when the game has none. Shapes and Poster not drawn yet show the artwork they will be drawn from, and the sheet says they are drawn the first time you pick them; while drawing it says "Drawing shapes… a few seconds".
   - The Converted colours (5, 7, 9) and detail (More, Normal, Less) moved into the sheet, shown while Converted is chosen.
   - Palette: the four colours, where they came from, and Change. Change opens the Palette sheet with every earlier choice (an image from the artwork, recalculate, your own image, any image, generated colours); Done returns to Look.
   - The page behind updates as you choose.

## Tests
- `src/app/libraryView.test.ts`: List by default for both types, Books and Games kept separately, the choice survives a reload, damaged storage falls back to List.
- `src/domain/library.test.ts`: per-type counts for the switch, grid order, grid labels in words, progress bar only for books in progress.
- No change to the data model or the Repository: the view choice is a device preference, like the theme.

## Browser check (412 px)
Light, slate and true black: Books and Games in List and Grid, a status filter in Grid, the choice kept after a reload, search open with results, the game page without the Hero and Palette rows, the menu, the Look sheet (Shapes drawn on first choice, Converted controls), and Change and back.
