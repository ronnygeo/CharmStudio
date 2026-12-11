// A pinned day (CONTRACTS §3 `pin`): the app picks a chapter and the charm opens it as today's story instead of
// the calendar (no door; acts first as usual) through sleep and restarts, until the pin is cleared.
#pragma once

int pinChapter();                    // the pinned chapter's index, -1 when none (or no longer in the story)
const char *pinId();                 // "" when none
bool pinSet(const char *id);         // false: no such chapter
void pinClear();
