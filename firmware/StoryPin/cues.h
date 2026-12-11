// Caption cues (CONTRACTS §2g): a voice with pauses reveals its page's words as they are said. story.json's
// "cues" maps a voice path to [[ms, chars], …]; the full line is laid out once and clipped, so nothing jumps.
#pragma once
#include <Arduino.h>

void cueSay(const char *text, int page, int pages);   // every say(): the words, all shown, any cue dropped
void cueVoice(const char *path);                      // that voice was asked for: cue the words on screen to it
void cueLoop();
const char *cueText(int &page, int &pages);   // the words on screen now and their page (for `now`)                                       // every loop pass: the next part when its time comes
