// The live link to the parent's phone (apps/CONTRACTS.md §3): one GATT service, "StoryCharm".
// LE Secure Connections, DisplayOnly: the charm shows a 6-digit code, the phone types it, and bonds once.
// Every characteristic needs an encrypted, authenticated link, read from NimBLE per connection. Advertised
// whenever no phone is connected: 200-400 ms awake, 1 s while the screen is dark.
// The stack runs on its own task (NimBLE); commands are queued here and run by loop(), never in a callback.
#pragma once
#include <Arduino.h>

bool bleBegin();
void bleLoop(bool awake);                      // advertising: faster while the screen is on
bool bleWakeRequested();                       // true once after a bonded phone has encrypted its link
bool bleNextCommand(char *out, size_t n);      // one command line from the phone; false when none waits
void bleReply(const char *line, bool secret = false);   // "ok <cmd>" or "err <cmd> <reason>"; secret: not logged
void bleStatus(const char *json);
void bleNow(const char *json);                 // §3 now playing: the value, notified when secured
bool bleLinked();                              // a phone is connected and its link is encrypted              // the status value; notified when it changes
uint32_t blePasskey();                         // the code to show while pairing; 0 = none
bool blePairingChanged();                      // true once when the code appears or goes
void bleLog();                                 // one line: stack, advertising, connection, heap
