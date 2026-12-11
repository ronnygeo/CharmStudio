// Walk-throughs (CONTRACTS §2ac): the parent's Preview of every chapter, and the child's story so far, which the
// star starts on a day whose story is found: chapter 1 from page one, each day's in turn up to today, then home.
// Both run with `preview` on, so nothing they show is saved as found.
#pragma once

extern bool retell;                   // the story so far is playing (only while `preview` is on too)
bool retellOn();
void retellStart();                   // the star again on a finished day
bool retellToToday();                 // v1.27 Start over > From the top: day 1 on, today's for real
bool retellBack();                    // the small button on a chapter's first page: the chapter before
void retellEnd();                     // after today's chapter: home, as the day left it
int chapterBefore(int i);             // the open chapter before i (-1: none); up to today's
int chapterAfter(int i);              // the open chapter after i, up to today's (-1: none)
