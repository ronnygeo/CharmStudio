// The words under the picture: the simulator's caption band, scaled from 240 to 466 px.
#pragma once

bool captionBegin();
void captionTheme(const char *bandJpg, const char *ink, const char *dot, const char *dim, int top = -1, int bottom = -1);   // §2i ui; bad: plain                                       // the PSRAM band buffer
void captionDraw(const char *text, int page, int pages, int chars = -1);   // wraps to the circle, page dots;
                                                                       // chars >= 0: only that many codepoints shown
