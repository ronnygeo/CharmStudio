// The always-on face (CONTRACTS §3b): where the screen would go dark, a dim, mostly black face with the sleeps
// left (or the door) and a small star, redrawn once a second and moved a few pixels each minute (burn-in).
// A tap or press wakes the charm as from dark. Off below 10% on battery, back above 15% or on USB.
#pragma once

bool faceEnabled();                  // the aod setting (NVS, off by default)
void faceSet(bool on);
void faceDark();                     // the idle moment: the face, or a dark screen
void faceLoop();                     // every loop pass while dark: redraws at 1 Hz, follows the battery rules
