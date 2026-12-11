// The morning door (CONTRACTS §2j): the first time a dated chapter opens on its day, a sleeping door waits for a
// whisper (a word-length sound over the room level, never recognised), then opens onto the chapter. It opens
// anyway after listen.tries misses, on BLE "door open", or on a tap when the mics will not start.
#pragma once

extern bool doorShowing;
bool doorWanted(int chapter);        // a door today for that chapter, not yet opened, not a preview
bool doorShow(int chapter);
void doorCancel();                   // another chapter was asked for while it showed: mics off, no door          // false: no door picture (the chapter opens as before)
void doorTap();                      // a tap or press while it shows
void doorLoop(bool dark);            // every loop pass
void doorClipEnd();                  // the door's clip reached its end (stage.cpp)
const char *doorBle();
void doorTestTries(int n);           // tests: open after n misses instead of listen.tries (0 = the story's)               // "opened", "already" or "none"
