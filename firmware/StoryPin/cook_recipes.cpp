// REF: CONTRACTS §2ab — the recipes, one a day in this order. A story names them by id and gives each a line per
// step (the core checks the count against apps/core/src/12-validate.js RECIPES: keep the two the same).
#include "cook_kit.h"
#include <string.h>

static const uint16_t FLOUR = RGB(236, 224, 200), FLOUR_IN = RGB(250, 247, 238), SUGAR = RGB(236, 240, 252), SUGAR_IN = RGB(255, 236, 240);
static const uint16_t BUTTER = RGB(255, 214, 90), BUTTER_IN = RGB(255, 228, 130), EGG_ = RGB(240, 216, 176), YOLK = RGB(255, 196, 40);
static const uint16_t MILK = RGB(80, 130, 220), MILK_IN = RGB(252, 252, 246);

// REF: CONTRACTS §2ab (v1.26) — each day its own moves: sift, whisk, knead, a dough toss, a blow on the cocoa. Every
// recipe still starts by adding three things (butter, sugar, an egg first, as real baking does; then flour is sifted).
const Recipe RECIPES[] = {
  {"cookies", TRAY, STAR, {BLOCK, JAR, EGG}, {BUTTER, SUGAR, EGG_}, {BUTTER_IN, SUGAR_IN, YOLK},
   RGB(240, 214, 160), RGB(214, 150, 80), 0, FLOUR_IN, 6, {ADD, SIFT, ROLL, CUT, BAKE, TOP}, {SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE}},
  {"pancakes", STACK, STAR, {SACK, EGG, JUG}, {FLOUR, EGG_, MILK}, {FLOUR_IN, YOLK, MILK_IN},
   RGB(246, 226, 170), RGB(222, 160, 80), RGB(150, 80, 30), 0, 6, {ADD, WHISK, POUR, FLIP, TRACE, TOP}, {SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, BERRY}},
  {"cocoa", MUG, STAR, {JUG, JAR, JAR}, {MILK, RGB(110, 60, 40), SUGAR}, {MILK_IN, RGB(110, 62, 40), SUGAR_IN},
   RGB(124, 72, 46), RGB(140, 84, 54), 0, 0, 5, {ADD, HEAT, POUR, TOP, BLOW}, {SPRINKLE, SPRINKLE, SPRINKLE, MALLOW, SPRINKLE}},
  {"pizza", PIZZA, STAR, {SACK, JUG, JAR}, {FLOUR, RGB(90, 170, 230), RGB(220, 200, 150)}, {FLOUR_IN, RGB(190, 226, 250), RGB(214, 190, 140)},
   RGB(240, 218, 170), RGB(226, 172, 98), RGB(206, 50, 40), 0, 6, {ADD, KNEAD, FLIP, TRACE, TOP, BAKE}, {SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, PIZZATOP, SPRINKLE}},
  {"cupcakes", CUPS, STAR, {BLOCK, JAR, EGG}, {BUTTER, SUGAR, EGG_}, {BUTTER_IN, SUGAR_IN, YOLK},
   RGB(250, 226, 160), RGB(222, 164, 86), 0, FLOUR_IN, 6, {ADD, SIFT, WHISK, POUR, BAKE, TOP}, {SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, FROST}},
  {"ginger", TRAY, MAN, {SACK, JAR, JAR}, {FLOUR, RGB(200, 140, 60), RGB(240, 170, 30)}, {FLOUR_IN, RGB(196, 130, 60), RGB(244, 180, 40)},
   RGB(206, 150, 90), RGB(170, 100, 50), 0, 0, 6, {ADD, STIR, ROLL, CUT, BAKE, TOP}, {SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, SPRINKLE, BUTTON}},
  {"biscuits", TRAY, CARROT, {SACK, JAR, EGG}, {RGB(214, 190, 140), RGB(240, 130, 40), EGG_}, {RGB(222, 198, 150), RGB(244, 140, 50), YOLK},
   RGB(222, 180, 120), RGB(190, 130, 70), 0, 0, 5, {ADD, KNEAD, ROLL, CUT, BAKE}, {}},
};
const int RECIPE_N = sizeof RECIPES / sizeof RECIPES[0];

const Recipe *recipeById(const char *id) { for (auto &r : RECIPES) if (id && !strcmp(r.id, id)) return &r; return nullptr; }
int recipeSteps(const char *id) { const Recipe *r = recipeById(id); return r ? r->n : 0; }
int topWant(const Recipe &r, int k) {
  switch (r.top[k]) { case CHERRY: return 3; case BERRY: case MALLOW: return 5; default: return 6; }   // FROST: 3 then 3 cherries
}
