#include "caption.h"
#include "games.h"
#include <Arduino.h>
#include <math.h>
#include "board.h"
#include "font_story.h"
#include "spv.h"
#include "stage.h"
#include "dayset.h"

static const int W = 466, TOP = 284, H = 466 - TOP, R = 233;
static uint16_t *band = nullptr;

static uint16_t rgb(uint8_t r, uint8_t g, uint8_t b) { return (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3; }
static const uint16_t BG = rgb(22, 14, 36);
static uint16_t INK = rgb(251, 233, 195), GOLD = rgb(240, 200, 110), DIM = rgb(96, 80, 60);   // §2i: ui.ink, ui.dot, ui.dim
static uint16_t *bandBg = nullptr;
static int textTop = -1, textBottom = -1;      // ui.text: the box the lines must stay in (screen px)               // §2i: the story's band picture; null: the plain band

static uint16_t hex(const char *s, uint16_t dflt) {   // "#rrggbb"
  if (!s || s[0] != '#' || strlen(s) != 7) return dflt;
  long v = strtol(s + 1, nullptr, 16);
  return rgb(v >> 16, v >> 8, v);
}

void captionTheme(const char *bandJpg, const char *ink, const char *dot, const char *dim, int top, int bottom) {
  textTop = top > 0 && bottom > top ? top : -1; textBottom = bottom;
  INK = hex(ink, rgb(251, 233, 195)); GOLD = hex(dot, rgb(240, 200, 110)); DIM = hex(dim, rgb(96, 80, 60));
  if (!bandBg) bandBg = (uint16_t *)ps_malloc(W * H * 2);
  bool ok = bandBg && bandJpg && bandJpg[0] && jpegLoad(bandJpg, bandBg, W, H);
  if (!ok) { free(bandBg); bandBg = nullptr; }
  Serial.printf("StoryPin: [caption] band=%s text=%d..%d\n", ok ? bandJpg : "plain", textTop, textBottom);
}

bool captionBegin() {
  band = (uint16_t *)ps_malloc(W * H * 2);
  return band != nullptr;
}

static uint16_t blend(uint16_t bg, uint16_t fg, int a) {      // a: 0-15
  int r = ((bg >> 11) * (15 - a) + (fg >> 11) * a) / 15;
  int g = (((bg >> 5) & 63) * (15 - a) + ((fg >> 5) & 63) * a) / 15;
  int b = ((bg & 31) * (15 - a) + (fg & 31) * a) / 15;
  return r << 11 | g << 5 | b;
}

static int textWidth(const char *s, int n) {
  int w = 0;
  for (int i = 0; i < n; i++) if (s[i] >= 32 && s[i] < 127) w += STORY_GLYPHS[s[i] - 32].adv;
  return w;
}

static void drawText(const char *s, int n, int cx, int baseline) {
  int x = cx - textWidth(s, n) / 2;
  for (int i = 0; i < n; i++) {
    if (s[i] < 32 || s[i] > 126) continue;
    const StoryGlyph &gl = STORY_GLYPHS[s[i] - 32];
    for (int r = 0; r < gl.h; r++) {
      int y = baseline + gl.y + r - TOP;
      if (y < 0 || y >= H) continue;
      for (int c = 0; c < gl.w; c++) {
        int px = x + gl.x + c, k = r * gl.w + c;
        if (px < 0 || px >= W) continue;
        int a = (STORY_BITS[gl.off + k / 2] >> (k & 1 ? 0 : 4)) & 15;
        if (a) band[y * W + px] = blend(band[y * W + px], INK, a);
      }
    }
    x += gl.adv;
  }
}

static void dot(int cx, int cy, float rad, uint16_t c) {
  for (int y = (int)(cy - rad); y <= cy + rad; y++)
    for (int x = (int)(cx - rad); x <= cx + rad; x++)
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) <= rad * rad && y >= TOP && y < 466) band[(y - TOP) * W + x] = c;
}

// Greedy wrap into n lines at the given widths; the number of lines used (all of the text fits when i reaches len).
static int wrap(const char *text, const int *widths, int n, const char **lines, int *lens, bool &all) {
  int nl = 0, len = strlen(text), i = 0;
  while (nl < n) {
    while (i < len && text[i] == ' ') i++;
    if (i >= len) break;
    int best = -1;                              // the last word end that fits; at least one word
    for (int j = i; j <= len; j++) {
      if (j < len && text[j] != ' ') continue;
      bool fits = textWidth(text + i, j - i) <= widths[nl];
      if (fits || best < 0) best = j;
      if (!fits) break;
    }
    lines[nl] = text + i; lens[nl] = best - i; nl++; i = best;
  }
  while (i < len && text[i] == ' ') i++;
  all = i >= len;
  return nl;
}


// 1-3 lines. With ui.text: centred in [top, bottom], gap = min(33, room / (n-1)), each line as wide as the round
// screen's chord at its own height. Without: the simulator's baselines 346/328/315 and widths 384/365/322.
static int layout(const char *text, const char **lines, int *lens, int *base) {
  static const int WIDTHS[3] = {384, 365, 322};
  if (textTop < 0) {
    bool all;
    int nl = wrap(text, WIDTHS, 3, lines, lens, all);
    int y0 = nl == 1 ? 346 : nl == 2 ? 328 : 315;
    for (int k = 0; k < nl; k++) base[k] = y0 + k * 33;
    return nl;
  }
  const int A = STORY_FONT_ASCENT, D = STORY_FONT_DESCENT, box = textBottom - textTop;
  int nl = 0;
  for (int n = 1; n <= 3; n++) {
    int gap = n > 1 ? min(33, (box - A - D) / (n - 1)) : 0, h = A + D + gap * (n - 1), top = textTop + (box - h) / 2, w[3];
    for (int k = 0; k < n; k++) {
      base[k] = top + A + k * gap;
      int far = max(abs(base[k] - A - R), abs(base[k] + D - R));
      w[k] = far < R ? 2 * (int)sqrtf(R * R - far * far) - 16 : 0;
    }
    bool all;
    nl = wrap(text, w, n, lines, lens, all);
    if (all) break;
  }
  return nl;
}

void captionDraw(const char *text, int page, int pages, int chars) {
  if (gameOn()) return;                           // §2aa: a game has the whole screen; the words come back when it ends
  // v1.21: a panel has the whole screen too. WHY: a line still being read redrew its words over Settings' Preview button.
  static bool panelHid = false;
  if (settings || updating || daySetting) { if (!panelHid) { panelHid = true; Serial.println("StoryPin: [caption] hidden=panel"); } return; }
  panelHid = false;
  static bool hid = false;
  if (spvFull() || spvHandover()) {               // full screen (its words are in the picture), or the band waits
    if (!hid) { hid = true; Serial.println("StoryPin: [caption] hidden=full-screen clip"); }
    return;
  }
  hid = false;
  if (!band) return;
  if (bandBg) memcpy(band, bandBg, W * H * 2);   // the story's own band, already cut to the round screen
  else {
    for (int y = 0; y < H; y++) {               // the band, cut to the round screen
      int dy = TOP + y - R, half = dy * dy < R * R ? (int)sqrtf(R * R - dy * dy) : 0;
      for (int x = 0; x < W; x++) band[y * W + x] = abs(x - R) <= half ? BG : 0;
    }
    for (int x = 20; x < W - 20; x++) band[1 * W + x] = DIM;   // the gold rule, as the simulator's 55% line
  }
  // Greedy wrap to the circle's chord: the simulator's widths 198/188/166 at 240 px, scaled.
  const char *lines[3]; int lens[3], base[3], nl = layout(text, lines, lens, base);
  int len = strlen(text);
  if (chars <= 0 && nl)                         // where the ink lands, to check it against the rope (y 284-293)
    Serial.printf("StoryPin: [caption] lines=%d top=%d bottom=%d\n", nl, base[0] - STORY_FONT_ASCENT, base[nl - 1] + STORY_FONT_DESCENT);
  int cut = len;                                // chars >= 0: the byte after that many UTF-8 codepoints
  if (chars >= 0) { int c = 0; for (cut = 0; cut < len; cut++) if (((uint8_t)text[cut] & 0xC0) != 0x80 && c++ == chars) break; }
  for (int k = 0; k < nl; k++) {                // laid out whole, then clipped: the lines never move
    int x = W / 2 - textWidth(lines[k], lens[k]) / 2, n = constrain(cut - (int)(lines[k] - text), 0, lens[k]);
    drawText(lines[k], n, x + textWidth(lines[k], n) / 2, base[k]);
  }
  for (int k = 0; k < pages && pages > 1; k++)
    dot(W / 2 + (int)((k - (pages - 1) / 2.0f) * 17), 419, k == page ? 4.6f : 3.3f, k == page ? GOLD : DIM);
  gfx->draw16bitRGBBitmap(0, TOP, band, W, H);
}
