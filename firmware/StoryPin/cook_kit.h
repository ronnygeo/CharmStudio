// REF: CONTRACTS §2ab — the cooking class's shared kit: the recipes (cook_recipes.cpp), the state of the dish
// on the counter (cook.cpp) and the drawing of it (cook_draw.cpp, cook_dish.cpp). Nothing stored but two numbers.
#pragma once
#include <Arduino.h>

constexpr uint16_t RGB(int r, int g, int b) { return (uint16_t)((r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3); }
enum Step : uint8_t { ADD, STIR, ROLL, CUT, BAKE, POUR, HEAT, FLIP, TRACE, TOP, SIFT, KNEAD, WHISK, BLOW, SERVE };
enum Dish : uint8_t { TRAY, STACK, MUG, PIZZA, CUPS };   // what is served: cut pieces, pancakes, a mug, a pizza, cupcakes
enum Shape : uint8_t { STAR, MAN, CARROT };                  // a tray's cutter
enum Item : uint8_t { SACK, JAR, EGG, JUG, BLOCK };        // how an ingredient comes
enum Top : uint8_t { SPRINKLE, BERRY, MALLOW, PIZZATOP, BUTTON, FROST, CHERRY };
struct Recipe {
  const char *id; Dish dish; Shape shape;
  Item item[3]; uint16_t look[3], in[3];          // each ingredient: how it comes, its colour, its colour in the bowl
  uint16_t raw, baked, trace, sift;                // batter or dough, the same baked, a drizzle, what SIFT snows in
  uint8_t n; Step step[6]; Top top[6];             // top[k]: what step k drops when it is TOP
};
extern const Recipe RECIPES[];
extern const int RECIPE_N;
const Recipe *recipeById(const char *id);
int recipeSteps(const char *id);                   // 0: not a recipe this firmware knows
int topWant(const Recipe &r, int k);               // how many drops step k (a TOP) wants

struct Drop { int16_t x, y; uint8_t top, k; };     // a topping that landed
struct Cook {
  const Recipe *r; int si;                         // the recipe, the step on show
  uint8_t added, cracked; int blobs; uint16_t blobC[4];   // ADD: which are in (in landing order); an egg cracked
  float stir, dough, heat, fill[3], work;          // STIR radians, ROLL, HEAT, POUR per target; SIFT KNEAD WHISK BLOW 0..1
  uint8_t cut; bool baked; float bake; int flips;  // CUT pieces (bits), BAKE done / 0..1 while on, FLIP count
  Drop drop[20]; int nd;                           // TOP: landed toppings
  int16_t tx[200], ty[200]; int nt; float traced;  // TRACE: the drizzle's points (x -1: the finger lifted), px drawn
};
extern Cook ck;

// Where things stand: the same spots in every scene, so a cut star is where it baked and where it is served.
static const int BOWL_X = 233, BOWL_Y = 282;        // the bowl's rim
static const int16_t PIECE[3][2] = {{153, 300}, {233, 316}, {313, 300}};   // a tray's three pieces
static const int16_t CUP[3][2] = {{150, 330}, {233, 342}, {316, 330}};     // three cupcake cases
static const int ELF_X = 380, ELF_Y = 372;          // the elf, peeking over the counter

// cook_draw.cpp: the kitchen and the things in it.
void eFill(int cx, int cy, int rx, int ry, uint16_t c, int a = 255);
void eRing(int cx, int cy, int rx, int ry, int th, uint16_t c, int a = 255);
uint16_t mix565(uint16_t a, uint16_t b, float t);
void kitchen();                                    // the wall, the lights, the counter: into the backdrop
void vessel(bool pot);                             // the bowl or the pot, empty, at its spot
void contents(bool pot, float mixed, float ang);   // what is in it, swirling as it is stirred
void item(Item k, uint16_t c, int x, int y, float s);
void spoon(int x, int y);
void pin(int x, int y);
void dough(float p);                               // the dough, rolled out p of the way
void tipped(bool pot, int x, int y, float ang, uint16_t c);   // the bowl or pot tipped to pour; lip at x,y
void flames(int x, int y, float h);
void elfPeek(int x, int y, bool happy, uint32_t ms);
void oven();                                       // the oven, door shut, light off: into the backdrop
void ovenLive(float t, float glow);                // its timer at t (0..1) and the light in its window
void stove();                                      // HEAT: the hob under the pot
void ghost(int x, int y, float press);             // the hint finger
void meter(float p);                               // five stars at the bottom that light as a step fills
// cook_dish.cpp: the food itself.
void piece(Shape s, int x, int y, int r, uint16_t c, int a = 255);
void target(Dish d, int k);                        // POUR's pan, mug or cases, empty, into the backdrop
void filled(Dish d, int k, float f);               // and what was poured into one
void served(float sc, int ox, int oy);             // the dish as it is now: toppings, drizzle; sc < 1: in the oven
void dropDraw(const Drop &d, int dy);              // one topping, dy above where it lands
void foodSpot(int x, int y, int16_t &ox, int16_t &oy, uint8_t &k);   // where a topping tapped at x,y lands; k: its piece
void traceDraw(int i);                             // the drizzle's point i and its line from the one before
void pancake(int x, int y, float sq, float done);  // FLIP's pancake, squashed to sq, browned done of the way
Top topNow();                                      // TOP: what the next tap drops (cupcakes: frosting, then cherries)
// cook_tools.cpp: the new tools, the elf's chef look and the oven's light.
void sieve(int x, int y, float jig);               // SIFT: the sieve over the bowl, shaken jig px sideways
void powder(float p, uint32_t ms);                 // SIFT: the soft mound growing in the bowl, and the snow above it
void whisk(int x, int y, float a);                 // WHISK: three wire loops, tilted a
void froth(float p, uint32_t ms);                  // WHISK: bubbles on the batter as it whips up
void doughBall(float p, float squish, int dx);     // KNEAD: the dough, smoother as p fills, squashed as it is pushed
void eggCrack(int x, int y, float s, float wob);   // ADD: a cracked egg, wobbling
void eggSplit(int x, int y, float u, uint16_t yolk);   // ADD: the egg's two halves parting, the yolk dropping
void elfLantern(int x, int y, float wag, float glow, uint32_t ms);   // the elf's lantern tail, behind it
void elfChefHat(int x, int y);                         // its chef's hat
void elfEyes(int x, int y, int, int, uint32_t ms);  // eyes that follow what is happening (elfLook)
void elfLook(int x, int y);                        // where the elf looks: the bowl, the oven, a falling topping
void ovenGlow(float t, uint32_t ms);               // BAKE: the warm light in the window, pulsing
void lights(uint32_t ms);                          // the fairy lights twinkling (SERVE)
