#pragma once
// REF: CONTRACTS §3d (v1.27) — a wake puts back the screen that was left: the chapter, the elf's home, a room.
void resumeNote(int today);           // stageFrame: what is on screen now (kept in RTC memory through a deep sleep)
bool resumeTake(int today);           // openToday after a deep-sleep wake, same day: put it back; false: the usual open
void resumeForget();                  // Start over: nothing to put back
