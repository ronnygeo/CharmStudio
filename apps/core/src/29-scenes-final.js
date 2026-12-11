/* The last word on scenes: every scene, however it was registered (home, workshop, places, sky surprises), draws in its
   own room (LOOK) and under the same vignette. Before this, a scene that did not set LOOK drew in whatever room the
   previous clip left behind, so the kitchen could come out in library wood. */
for(const n of Object.keys(SCENES)){const sc=SCENES[n];
  for(const k of["place","chapter"])if(typeof sc[k]==="function"&&!sc[k].looked)sc[k]=looked(n,sc[k]);
}
