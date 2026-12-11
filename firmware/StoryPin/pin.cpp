#include "pin.h"
#include <Preferences.h>
#include "story.h"

extern Preferences prefs;
static char id[16];
static bool loaded = false;

const char *pinId() {
  if (!loaded) { loaded = true; strlcpy(id, prefs.getString("pin", "").c_str(), sizeof id); }
  return id;
}

int pinChapter() {
  if (!pinId()[0] || !storyOk()) return -1;
  int i = storyFindChapter(id);
  if (i < 0) { Serial.printf("StoryPin: [pin] set=off (%s is not in this story)\n", id); pinClear(); }
  return i;
}

bool pinSet(const char *c) {
  if (storyFindChapter(c) < 0) return false;
  strlcpy(id, c, sizeof id); loaded = true;
  prefs.putString("pin", id);
  Serial.printf("StoryPin: [pin] set=%s\n", id);
  return true;
}

void pinClear() {
  id[0] = 0; loaded = true;
  prefs.remove("pin");
  Serial.println("StoryPin: [pin] set=off");
}
