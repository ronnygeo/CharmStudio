// Now playing (CONTRACTS §3 `now`): one JSON line on every change of clip or page, never per frame, so the app's
// Live tab can mirror the charm in step. Sent only while a phone is connected and secured.
#pragma once

void nowLoop();
void nowTest(bool on);               // tests: compose and log the line with no phone connected                      // every loop pass: sends when the clip, page, words or door changed
