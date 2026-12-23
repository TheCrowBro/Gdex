# How a page is laid out

The owner's rule (22 December 2026): **pages give the key information and are not overwhelming.** This is how Vdex does it, and
how every Tourbook page and every new tool does. `tests/specs/x00-calm.cjs` checks what can be counted.

1. **A head is *title · ⋯ More · one main button*.** One filled button on a page's head, for what people come to do (+ New, + Add).
2. **A tool used now and then goes under More**, with an icon, a short name and one line saying what it does. Never a second
   row of buttons, and never a new section on the record. At most 8 rows in a More; a tool that does not apply is left out.
3. **One way in for each thing on a page.** More never repeats a button that is already on the page.
4. **A closed box says where it stands** in one short line ("2 rooms booked", "No files yet"). Boxes start closed, under quiet
   headings. The person opens what they need; nothing inside is needed to understand the page.
5. **Something due shows itself; nothing due shows nothing.** One line (`dueLine`) under the head when a string change is due or a
   pitch needs chasing. No empty panels, no zero counts, no "nothing here yet" on a page about something else.
6. **A tool opens in a sheet**: its own title, one main button, the answer first (the total, the next date), then the list, then
   the rest under a closed "More details" fold or the sheet's own More.
7. **Lists stay short.** The next few, then "Show all (n)". Past, done and archived things are folded, with a count.
8. **A form asks for what it needs first.** At most five fields in view; the others in a closed fold.
9. **An empty tool says what it is for in one sentence**, with one button to start.
10. **Words are plain and few.** A label is one to three words, a line is one sentence, and it says what happens.
11. **Every menu is in alphabetical order**, by the names on screen (the owner, 23 December 2026): the section menu, its bonus
   tracks, ☰ Menu, every ⋯ More, Settings and the Tools tabs (`byName` in js/util.js; nobody sorts by hand). A choice with an
   order of its own keeps it: a booking's status, tabs of a page, the roles, forms.
