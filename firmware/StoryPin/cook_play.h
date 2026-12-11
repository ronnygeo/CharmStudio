// REF: CONTRACTS §2ab — the cooking class's frame: the moves (step) and the picture (draw). Included once, by
// cook.cpp, for its state. WHY a second file: one file past 300 lines was the rule the charm's code keeps.

static float progress() {
  switch (cur()) {
    case ADD: return ck.blobs / 3.0f;
    case STIR: return ck.stir / 15.708f;
    case ROLL: return ck.dough;
    case CUT: return __builtin_popcount(ck.cut) / 3.0f;
    case POUR: return ck.r->dish == CUPS ? (ck.fill[0] + ck.fill[1] + ck.fill[2]) / 3 : ck.fill[0];
    case HEAT: return ck.heat;
    case FLIP: return ck.flips / 2.0f;
    case TRACE: return ck.traced / 650;
    case TOP: return topN / (float)topWant(*ck.r, ck.si);
    case SIFT: case KNEAD: case WHISK: case BLOW: return min(1.0f, ck.work);
    default: return 0;
  }
}
static void shook(uint32_t now) {                  // a shake: the step's own move, at its own spot
  Step s = cur();
  if (s == STIR || s == HEAT) { pourUntil = now + 700; lastIn = now; return; }
  if (s == SIFT || s == KNEAD || s == WHISK || s == BLOW) { tap(233, 300); if (s == SIFT) ck.work += 0.05f; return; }   // a shake sifts best
  if (s == TRACE || s == TOP) { tap(233 + (int)(gRand() * 160) - 80, 290 + (int)(gRand() * 40) - 20); return; }
  tap(233, s == ADD ? 150 : 298);
}
// v1.26: sift (slide or shake the sieve), knead (push the dough back and forth), whisk (swish fast): any movement
// counts, faster fills sooner; a tap or a shake always helps too (cook.cpp tap). BLOW also eases its steam here.
static void moves(const GameIn &in, uint32_t now, float dt) {
  Step s = cur(); float dx = in.down && wasDown && lastX >= 0 ? in.x - lastX : 0;
  if (in.down) lastX = in.x; else lastX = -1;
  if (s == SIFT) { if (fabsf(dx) > 1) { jig = constrain(jig + dx * 0.5f, -26.0f, 26.0f); siftAt = now; ck.work += fabsf(dx) / 900; } jig *= 0.88f; }
  if (s == KNEAD) { squish += (min(1.0f, fabsf(dx) / 10) - squish) * min(1.0f, dt * 10); toolX = in.down ? constrain((float)in.x, 150.0f, 316.0f) : toolX; ck.work += fabsf(dx) / 1300; }
  if (s == WHISK) { if (in.down) toolX = constrain((float)in.x, BOWL_X - 80.0f, BOWL_X + 80.0f); toolA += ((toolX - BOWL_X) / 80 - toolA) * 0.3f; ck.work += fabsf(dx) / 1500; }
  if ((int)(ck.work * 10) != tick) { tick = (int)(ck.work * 10); gBlip(gPenta(2 + tick % 6), 25); }
  if (ck.work < 1) return;
  if (s == SIFT && ck.blobs < 4) ck.blobC[ck.blobs++] = ck.r->sift;   // the flour is in the bowl from now on
  complete(s == KNEAD ? 233 : BOWL_X, s == SIFT ? BOWL_Y - 40 : s == BLOW ? 240 : 300);
}
static void step(const GameIn &in) {
  uint32_t now = millis(); float dt = in.dt;
  if (in.down) lastIn = now;
  uint32_t sh = magicShakes(); if (sh != shakeSeen) { shakeSeen = sh; if (!doneAt) shook(now); }
  if (chime >= 0 && now - chimeAt >= (uint32_t)chime * 110) { static const int N[3] = {784, 988, 1175}; gBlip(N[chime], 90); chime = chime < 2 ? chime + 1 : -1; }
  if (doneAt) { if (now - doneAt > 1000 && cur() != SERVE) enter(ck.si + 1); wasDown = in.down; return; }
  switch (cur()) {
    case ADD:
      if (anim >= 0 && now - animAt >= 520) {
        ck.added |= 1 << anim; ck.blobC[ck.blobs++] = ck.r->in[anim]; splashAt = now; splashC = ck.r->in[anim];
        gBlip(gPenta(ck.blobs + 4), 70); anim = -1;
        if (__builtin_popcount(ck.added) >= 3) complete(BOWL_X, BOWL_Y - 40);
      } break;
    case STIR:
      if (now < pourUntil) { spoonA += 7 * dt; ck.stir += 7 * dt; }
      else if (in.down && abs(in.x - BOWL_X) < 200 && in.y > 140) {
        float a = atan2f((in.y - BOWL_Y - 5) * 2.5f, in.x - BOWL_X);
        if (wasDown && lastX >= 0) { float d = a - spoonA; while (d > 3.14159f) d -= 6.28318f; while (d < -3.14159f) d += 6.28318f; if (fabsf(d) < 1.3f) ck.stir += fabsf(d); }
        spoonA = a; lastX = in.x;
      } else lastX = -1;
      if ((int)(ck.stir / 1.5708f) != tick) { tick = (int)(ck.stir / 1.5708f); gBlip(gPenta(2 + tick % 5), 30); }
      if (ck.stir >= 15.708f) complete(BOWL_X, BOWL_Y);
      break;
    case ROLL: {
      float was = pinX;
      if (in.down) { pinX = constrain((float)in.x, 140.0f, 326.0f); anim = -1; }
      else if (anim == 1) { pinX += constrain(pourX - pinX, -420 * dt, 420 * dt); if (fabsf(pourX - pinX) < 1) anim = -1; }
      ck.dough = min(1.0f, ck.dough + fabsf(pinX - was) / 1500);
      if ((int)(ck.dough * 16) != tick) { tick = (int)(ck.dough * 16); gBlip(330 + tick * 20, 25); }
      if (ck.dough >= 1) complete(233, 300);
    } break;
    case CUT:
      if (anim >= 0 && now - animAt >= 180 && tick != anim) { tick = anim; gBlip(262, 60); }   // the press: a soft thunk
      if (anim >= 0 && now - animAt >= 650) {
        ck.cut |= 1 << anim; int n = __builtin_popcount(ck.cut);
        gBlip(gPenta(3 + n), 80); pop(PIECE[anim][0], PIECE[anim][1], RGB(255, 255, 255)); anim = -1; tick = -1;
        gStill(paint, 0, false);
        if (n >= 3) complete(233, 300);
      } break;
    case BAKE:
      if (!bakeAt) break;
      ck.bake = min(1.0f, (now - bakeAt) / 4500.0f);
      if ((int)((now - bakeAt) / 500) != bakeTick) { bakeTick = (now - bakeAt) / 500; gBlip(bakeTick & 1 ? 1047 : 1319, 25); }
      if (ck.bake >= 1) { ck.baked = true; bakeAt = 0; complete(233, 298); }
      break;
    case POUR: {
      float dest = ck.r->dish == CUPS ? CUP[tgt][0] : 233;
      pourX += constrain(dest - pourX, -300 * dt, 300 * dt);
      pouring = fabsf(dest - pourX) < 2 && (in.down || now < pourUntil);
      if (!pouring) break;
      ck.fill[tgt] = min(1.0f, ck.fill[tgt] + dt / 1.4f);
      if ((int)(ck.fill[tgt] * 6) != tick) { tick = (int)(ck.fill[tgt] * 6); gBlip(gPenta(2 + tick), 35); }   // it fills, the note climbs
      if (ck.fill[tgt] >= 1) { pop((int)pourX, 300, RGB(255, 255, 255)); pourUntil = 0; tick = -1; if (ck.r->dish == CUPS && tgt < 2) tgt++; else complete(233, 300); }
    } break;
    case HEAT: {
      bool on = in.down || now < pourUntil;
      flame += ((on ? 1.0f : 0.2f) - flame) * min(1.0f, dt * 5);
      ck.heat = min(1.0f, ck.heat + dt * max(0.0f, flame - 0.3f) / 1.5f);
      if (flame > 0.6f && gRand() < dt * 4) gBlip(gPenta(5 + (int)(gRand() * 4)), 20);   // a bubble pops
      if (ck.heat >= 1) complete(233, 240);
    } break;
    case FLIP:
      if (in.down && !wasDown) downY = in.y;
      if (in.down && wasDown && anim < 0 && downY - in.y > 45) { anim = 0; animAt = now; gBlip(659, 40); }   // a flick up
      if (anim >= 0 && now - animAt >= 750) {
        anim = -1; ck.flips++; gBlip(1568, 30); pop(233, 320, RGB(255, 240, 200));
        if (ck.flips >= 2) { if (ck.r->dish == STACK) ck.baked = true; else ck.dough = 1; complete(233, 300); }
      } break;
    case TRACE:
      if (in.down && ck.nt < 198) {
        int16_t ox, oy; uint8_t kk; foodSpot(in.x, in.y, ox, oy, kk);
        float d = lastX < 0 ? 0 : hypotf(ox - lastX, oy - lastY);
        if (lastX < 0 || d >= 6) {
          if (lastX < 0 && ck.nt && ck.tx[ck.nt - 1] >= 0) ck.tx[ck.nt++] = -1;   // a new stroke
          ck.tx[ck.nt] = ox; ck.ty[ck.nt++] = oy; ck.traced += d; lastX = ox; lastY = oy;
          gStill(paintSeg, ck.nt - 1, false);
        }
      } else if (!in.down) lastX = -1;
      if (ck.traced >= 650 || ck.nt >= 198) complete(233, 280);
      break;
    case TOP: if (anim >= 0 && now - animAt >= 420) land(); break;
    case SIFT: case KNEAD: case WHISK: moves(in, now, dt); break;
    case BLOW: { float lv = blowLevel(); if (lv > 0.12f) { ck.work += dt * lv * 0.55f; puffAt = now; } moves(in, now, dt); } break;
    case SERVE:
      if (!over && now - stepAt > 4500 && !soundBusy()) { over = true; servedAt = millis() | 1; if (uint32_t d = today()) storySetNum('k', "done", d); Serial.println("StoryPin: [cook] served"); }
      break;
  }
  wasDown = in.down;
}

static void hint(uint32_t now) {                   // the move, acted out by a ghost finger (show, don't tell)
  float press = (now % 1100) / 1100.0f;
  switch (cur()) {
    case ADD: for (int k = 0; k < 3; k++) if (!(ck.added >> k & 1)) { ghost(SLOT[k][0], SLOT[k][1], press); break; } break;
    case STIR: ghost(BOWL_X + (int)(70 * cosf(now / 400.0f)), BOWL_Y + 5 + (int)(12 * sinf(now / 400.0f)), 0); break;
    case ROLL: ghost(233 + (int)(90 * sinf(now / 380.0f)), 305, 0); break;
    case CUT: for (int k = 0; k < 3; k++) if (!(ck.cut >> k & 1)) { ghost(PIECE[k][0], PIECE[k][1], press); break; } break;
    case BAKE: if (!bakeAt) ghost(233, 298, press); break;
    case POUR: case HEAT: ghost(233, 300, (now % 1600) / 1600.0f); break;
    case FLIP: ghost(233, 380 - (int)(90 * press), 0); break;
    case TRACE: ghost(233 + (int)(100 * sinf(now / 500.0f)), 290 + (int)(30 * sinf(now / 170.0f)), 0); break;
    case TOP: ghost(233 + (int)(60 * sinf(now / 1300.0f)), 290, press); break;
    case SIFT: case WHISK: ghost(BOWL_X + (int)(70 * sinf(now / 260.0f)), cur() == SIFT ? BOWL_Y - 70 : BOWL_Y, 0); break;
    case KNEAD: ghost(233 + (int)(60 * sinf(now / 220.0f)), 312, 0); break;
    case BLOW: ghost(233, 290, press); break;
    default: break;
  }
}
static void steam(int x0, int y0, float a) {
  uint32_t now = millis();
  for (int w = 0; w < 3; w++) for (int s = 0; s < 5; s++) {
    int up = (now / 14 + s * 30 + w * 40) % 150, y = y0 - up, x = x0 - 43 + w * 43 + (int)(8 * sinf(y / 20.0f + w));
    fxDisc(x, y, 11, RGB(255, 255, 255), (int)(a * 100 * (1 - up / 150.0f)));
  }
}
static void draw() {
  uint32_t now = millis(), t = now - stepAt;
  switch (cur()) {
    case ADD: {
      contents(pot(), 0, 0);
      for (int k = 0; k < 3; k++) {
        if (ck.added >> k & 1) continue;
        if (k == anim && ck.r->item[k] == EGG) { float u = min(1.0f, (now - animAt) / 520.0f);   // up, then it splits over the bowl
          if (u < 0.5f) eggCrack(SLOT[k][0] + (int)((BOWL_X - SLOT[k][0]) * u * 2), SLOT[k][1] + (int)((BOWL_Y - 70 - SLOT[k][1]) * u * 2), 1.5f - 0.6f * u, 0);
          else eggSplit(BOWL_X, BOWL_Y - 70, (u - 0.5f) * 2, ck.r->in[k]); }
        else if (k == anim) { float u = min(1.0f, (now - animAt) / 520.0f); item(ck.r->item[k], ck.r->look[k], SLOT[k][0] + (int)((BOWL_X - SLOT[k][0]) * u), SLOT[k][1] + (int)((BOWL_Y - 10 - SLOT[k][1]) * u - 160 * u * (1 - u)), 1.5f - 0.9f * u); }
        else if (ck.cracked >> k & 1) { float w = now - crackAt < 450 ? sinf((now - crackAt) / 35.0f) * (1 - (now - crackAt) / 450.0f) : 0; eggCrack(SLOT[k][0], SLOT[k][1], 1.5f, w); }
        else { float b = sinf(now / 320.0f + k * 2.1f); item(ck.r->item[k], ck.r->look[k], SLOT[k][0], SLOT[k][1] + (int)(5 * b), 1.5f + 0.06f * b); }   // WHY 1.5: at 1 they read as crumbs
      }
      if (now - splashAt < 420) { float u = (now - splashAt) / 420.0f; for (int j = 0; j < 8; j++) { float a = j * 0.785f; gBall(BOWL_X + (int)(80 * u * cosf(a)), BOWL_Y - (int)(70 * sinf(3.14159f * u) * (0.6f + 0.4f * fabsf(sinf(a)))), 6 - (int)(3 * u), splashC); } }
    } break;
    case SIFT: contents(pot(), 0, 0); powder(min(1.0f, ck.work), now - siftAt); sieve(BOWL_X, BOWL_Y - 74, jig + (now - siftAt < 300 ? 8 * sinf((now - siftAt) / 25.0f) : 0)); break;
    case WHISK: contents(pot(), min(1.0f, ck.work), toolA * 2); froth(min(1.0f, ck.work), now); whisk((int)toolX, BOWL_Y + 4, toolA); break;
    case KNEAD: doughBall(min(1.0f, ck.work), squish, (int)toolX - 233); break;
    case BLOW: { float hot = max(0.0f, 1 - min(1.0f, ck.work)), bend = now - puffAt < 600 ? 1 - (now - puffAt) / 600.0f : 0;
      for (int k = 0; k < 3; k++) { int up = (now / 12 + k * 50) % 150; fxDisc(233 - 40 + k * 40 + (int)(bend * up * 0.5f), 236 - up, 12, RGB(255, 255, 255), (int)(hot * 150 * (1 - up / 150.0f))); }
      if (bend > 0) for (int k = 0; k < 4; k++) fxDisc(150 + (int)(120 * (1 - bend)) + k * 14, 210 + k * 6, 4, RGB(200, 230, 255), (int)(200 * bend)); } break;
    case STIR: contents(pot(), min(1.0f, ck.stir / 15.708f), spoonA); spoon(BOWL_X + (int)(70 * cosf(spoonA)), BOWL_Y + 5 + (int)(12 * sinf(spoonA))); break;
    case HEAT: {
      contents(true, min(1.0f, ck.heat * 1.5f), now / 900.0f);   // v1.26: it melts together as it warms
      for (int j = 0; j < (int)(ck.heat * 8 + flame * 4); j++) { uint32_t ph = (now / 230 + j * 7) % 5; fxRing(233 + (j * 53) % 170 - 85, 287 + (j * 29) % 14 - 7, 2 + ph, RGB(255, 250, 240), 220 - ph * 40); }
      flames(233, BOWL_Y + 104, flame); if (ck.heat > 0.2f) steam(233, 250, ck.heat);
    } break;
    case ROLL: dough(ck.dough); pin((int)pinX, 305); break;
    case CUT: if (anim >= 0) {
        uint32_t u = now - animAt; int x = PIECE[anim][0], y = PIECE[anim][1], cy = u < 180 ? y - (int)(90 * (1 - (u / 180.0f) * (u / 180.0f))) : u < 300 ? y + 3 : u < 450 ? y - (int)((u - 300) / 5) : y - 30;
        if (u < 450) { piece(ck.r->shape, x, cy, 41, RGB(196, 204, 216)); piece(ck.r->shape, x, cy, 35, ck.r->raw); }
        else { float s = 1 + 0.25f * sinf(3.14159f * min(1.0f, (u - 450) / 200.0f)); piece(ck.r->shape, x, y - 3 - (int)(30 * (1 - (u - 450) / 200.0f)), (int)(34 * s), ck.r->raw); }
      } break;
    case POUR: {
      Dish d = ck.r->dish; static float tl = 0.5f; tl += ((pouring ? 0.9f : 0.5f) - tl) * 0.2f;
      if (d == CUPS) for (int k = 0; k < 3; k++) filled(CUPS, k, ck.fill[k]); else filled(d == MUG ? MUG : STACK, 0, ck.fill[0]);
      int lx = (int)pourX - 4, ly = d == CUPS ? 210 : d == MUG ? 168 : 196, ty = d == CUPS ? CUP[tgt][1] - 30 : d == MUG ? 254 : 338;
      if (pouring) for (int y = ly; y < ty; y++) { int x = lx + (int)(3 * sinf(y / 9.0f + now / 60.0f)); for (int i = -6; i <= 6; i++) fxBlend(x + i, y, ck.r->raw, 255); }
      tipped(pot(), lx, ly, tl, ck.r->raw);
    } break;
    case BAKE: if (doneAt) {                   // v1.26: the ding, the door opens, the tray comes out in a puff of steam
        float u = min(1.0f, (now - doneAt) / 450.0f); served(0.55f + 0.45f * u, 233, 300); steam(233, 250, 1 - u); break; }
      if (bakeAt) ovenGlow(ck.bake, now);
      served(0.5f + 0.06f * ck.bake, 233, 300); ovenLive(bakeAt ? ck.bake : ck.baked ? 1 : 0, bakeAt ? 0.4f + 0.5f * ck.bake + 0.1f * sinf(now / 90.0f) : 0); break;
    case FLIP: { float h = 0, sq = 1, u = anim >= 0 ? min(1.0f, (now - animAt) / 750.0f) : 0; if (anim >= 0) { h = 170 * sinf(3.14159f * u); sq = max(0.12f, fabsf(cosf(6.28318f * u))); }
      if (ck.r->dish == PIZZA) { int y = 330 - (int)h; eFill(233, y + 5, 124, (int)(42 * sq) + 2, mix565(ck.r->raw, RGB(120, 80, 40), 0.35f)); eFill(233, y, 120, (int)(40 * sq) + 1, ck.r->raw);
        eRing(233, y, 120, (int)(40 * sq) + 1, 6, mix565(ck.r->raw, RGB(255, 230, 170), 0.3f)); }   // a dough toss: it spins wider
      else pancake(233, 334 - (int)h, sq, min(1.0f, ck.flips / 2.0f + 0.5f * u)); } break;
    case TRACE: if (lastX >= 0) { gBar(lastX - 10, lastY - 66, 20, 44, ck.r->trace); gBar(lastX - 5, lastY - 24, 10, 14, RGB(250, 250, 246)); fxStar(lastX, lastY, 8, RGB(255, 255, 255), 220); } break;
    case TOP: if (anim >= 0) { float u = min(1.0f, (now - animAt) / 420.0f); dropDraw(falling, (int)(130 * (1 - u * u))); } break;
    case SERVE: lights(now); for (int k = 0; k < 8; k++) { float a = k * 0.785f + now / 900.0f; fxStar(233 + (int)(178 * cosf(a)), 290 + (int)(118 * sinf(a)), 9, k & 1 ? RGB(255, 255, 255) : RGB(255, 212, 0), 230); }
      steam(233, 230, ck.r->dish == MUG || ck.baked ? 1 : 0.5f); break;
  }
  int hop = now - hopAt < 500 ? (int)(26 * sinf(3.14159f * (now - hopAt) / 500.0f)) : 0;
  Step c = cur(); bool glad = doneAt || c == SERVE || now - hopAt < 900;
  if (c == TOP && anim >= 0) elfLook(falling.x, falling.y); else if (c == ADD && anim >= 0) elfLook(BOWL_X, BOWL_Y - 40);
  else if (c == BAKE) elfLook(233, 290); else if (c == FLIP) elfLook(233, 200); else elfLook(BOWL_X, BOWL_Y);
  elfLantern(ELF_X, ELF_Y - hop, glad ? 1 : progress(), glad ? 1 : 0.4f * progress(), now);   // it wags harder as the step fills
  elfPeek(ELF_X, ELF_Y - hop, glad, now);
  elfChefHat(ELF_X, ELF_Y - hop);
  if (cur() == SERVE) for (int k = 0; k < 3; k++) { int up = (now / 9 + k * 50) % 150; gHeart(ELF_X - 20 + k * 20, ELF_Y - 40 - up, 7, RGB(255, 120, 160)); }
  for (auto &p : pops) if (p.at) gPop(p.x, p.y, 0, now - p.at, p.c);
  if (cur() != SERVE && cur() != BAKE) meter(progress());
  if (t < 420) { float u = t / 420.0f; int r = 20 + (int)(220 * u); fxRing(233, 240, r, RGB(255, 255, 255), (int)(220 * (1 - u))); for (int k = 0; k < 8; k++) fxStar(233 + (int)(r * cosf(k * 0.785f)), 240 + (int)(r * sinf(k * 0.785f)), 7, RGB(255, 236, 160), (int)(255 * (1 - u))); }
  if (!doneAt && now - lastIn > 5500 && t > 3000 && !soundBusy()) hint(now);
}

static void begin() {
  int p = gamePlace(), k = pickFor(p);
  memset(&ck, 0, sizeof ck);
  ck.r = k >= 0 ? recipeById(storyStr(list(p)[k]["id"])) : nullptr;
  if (!ck.r) ck.r = &RECIPES[0];
  if (uint32_t d = today()) { storySetNum('k', "day", d); storySetNum('k', "idx", max(k, 0)); }
  over = wasDown = pouring = false; bakeAt = pourUntil = hopAt = splashAt = 0; memset(pops, 0, sizeof pops);
  flame = 0.2f; pinX = 233; spoonA = 0; tick = bakeTick = -1; chime = -1; shakeSeen = magicShakes(); lastIn = millis();
  Serial.printf("StoryPin: [cook] begin recipe=%s idx=%d\n", ck.r->id, k);
  enter(0);
}
static int score() { return 0; }
static bool isOver() { return over; }
extern const GameDef GAME_COOK;
static void finish() { blowStop(); }            // left or served: the mic goes off
const GameDef GAME_COOK = {"cook", 0, RGB(84, 40, 36), RGB(182, 122, 70), begin, step, draw, tap, score, isOver, nullptr, finish, true};
