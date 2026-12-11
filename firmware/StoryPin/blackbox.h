#pragma once
// REF: CONTRACTS §3d (v1.27) — the black box: the last 16 starts, sleeps and power changes, kept in NVS.
void bbNote(const char *fmt, ...);    // print "StoryPin: <text>" and keep it (clock time, seconds since start)
void bbPrint();                       // "S": the kept lines, oldest first
