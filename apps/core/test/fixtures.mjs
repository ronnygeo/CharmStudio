// A small dated "advent" story: two lead-up days, two doors, an eve and an epilogue.
// It carries only what the countdown, epilogue, morning-door and cast rules need.
const chapter = (title, date, extra = {}) => {
  const k = Object.assign({ scene: "cave", letter: title + ".", pages: ["A page.", "Tap it!"], found: "Yes!" }, extra);
  const lines = ["## Chapter: " + title, "when: " + date, "scene: " + k.scene, "find: { x: 120, y: 90, taps: 2 }", 'letter: "' + k.letter + '"'];
  if (k.word) lines.push("magic_word: " + k.word);
  if (k.after) lines.push('after_found: "' + k.after + '"');
  if (k.epilogue) lines.push("epilogue: true", "finale: true");
  lines.push("pages:", ...k.pages.map(p => '- "' + p + '"'), 'found: "' + k.found + '"');
  return lines.join("\n") + (k.acts || "") + "\n";
};
const act = (title, pages, reveal) => ["", "", "### Act: " + title, "scene: window", "find: { x: 120, y: 100, taps: 2 }",
  "pages:", ...pages.map(p => '- "' + p + '"'), 'reveal: "' + reveal + '"'].join("\n");

const CAST = act("The First Window", ["Look at the window.", "Something is shining.", "Tap the window!"], "A star!")
  + act("The Party Hat", ["Put on the party hat.", "Cap: Ooh! A new head! (pause) Hee hee, your hair tickles!", "Tap the cap to hear more."],
    "Cap: Oh-ho! (pause) So curious! (pause) And loves the sea, (long pause) Splash!");

export const advent = () => ["---", "charm: 1", "title: The Winter Hunt", "banner: Story Charm", "child: Sam",
  "countdown: Door 1 opens!", "door: on", "voices: { Cap: af_bella 0.65 }", "---", "",
  chapter("Getting Ready", "2026-11-28", { after: "3 sleeps until Door 1!" }),
  chapter("Almost Time", "2026-11-29", { after: "2 sleeps until Door 1!" }),
  chapter("The First Piece", "2026-12-01", { letter: "Door 1: The First Piece.", pages: ["One.", "Two.", "Three.", "Tap it!"], acts: CAST }),
  chapter("A Present", "2026-12-02", { letter: "Door 2: A Present for {n}.", word: "red mitten" }),
  chapter("The Eve", "2026-12-24"),
  chapter("The Morning After", "2026-12-25", { epilogue: true }),
  "## Home", "scene: home", "words: Tap the sky!", "",
  "## Surprise: A Shooting Star", "id: shooting-star", "in: home", "zone: [0,0,466,120]", "scene: shooting-star", "words: Whoosh!", "sound: whoosh", "",
  "## Surprise: Star Pictures", "id: twinkle", "in: home", "zone: [0,0,466,120]", "scene: twinkle", "words: Look up!", "sound: chimes", ""].join("\n");
