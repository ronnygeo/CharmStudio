#include "clock.h"
#include <Preferences.h>
#include <sys/time.h>

static Preferences cp;
static const time_t Y2026 = 1767225600;   // 2026-01-01 00:00 UTC

// POSIX TZ has the sign backwards: five hours behind UTC is "LOC+5".
static void applyOffset(long off) {
  char tz[24];
  long a = labs(off);
  snprintf(tz, sizeof tz, "LOC%c%ld:%02ld", off <= 0 ? '+' : '-', a / 3600, (a % 3600) / 60);
  setenv("TZ", tz, 1);
  tzset();
}

static bool trial = false;                // a test date (USB "T…,test"): shown, never saved as the floor

// GOT: after deep sleep the RTC still has the time; only a real power-off loses it. The floor is restored
// only then, and a test date once saved as the floor came back as "3 sleeps", so test dates are never saved.
void clockBegin() {
  cp.begin("clock", false);
  applyOffset(cp.getLong("off", 0));
  time_t saved = (time_t)cp.getLong64("utc", 0), now = time(nullptr);
  if (now < Y2026 && saved >= Y2026) {                    // powered off since: the story never goes backwards
    struct timeval tv = { saved, 0 };
    settimeofday(&tv, nullptr);
    Serial.printf("StoryPin: [clockBegin] restored=%lld (clock was unset)\n", (long long)saved);
  } else Serial.printf("StoryPin: [clockBegin] kept=%lld floor=%lld ok=%d\n", (long long)now, (long long)saved, clockOk());
}

void clockSet(time_t utc, long offset, bool test) {
  if (utc < Y2026) {                                      // GOT: a mistyped command set 1970 and saved it as the floor
    Serial.printf("StoryPin: [clockSet] utc=%lld refused: before 2026\n", (long long)utc);
    return;
  }
  struct timeval tv = { utc, 0 };
  settimeofday(&tv, nullptr);
  applyOffset(offset);
  trial = test;
  Serial.printf("StoryPin: [clockSet] utc=%lld off=%ld %s\n", (long long)utc, offset, test ? "test (not saved)" : "saved");
  if (test) return;
  cp.putLong("off", offset);
  cp.putLong64("utc", (int64_t)utc);                      // replaces the floor, also when it moves backwards
}

void clockSetLocal(time_t utc) {
  struct timeval tv = { utc, 0 };
  settimeofday(&tv, nullptr);
  trial = false;
  cp.putLong64("utc", (int64_t)utc);
}

void clockSave() {
  time_t now = time(nullptr);
  if (!trial && now >= Y2026) cp.putLong64("utc", (int64_t)now);
}

bool clockOk() { return time(nullptr) >= Y2026; }

void clockNet() {
  configTime(0, 0, "pool.ntp.org", "time.google.com");    // GOT: this resets TZ to UTC, so put ours back
  applyOffset(cp.getLong("off", 0));
}
