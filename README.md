# assets-only

Storage only: the pictures of the labs on https://tonyxtyan.github.io/EMKit/ and the film at the top of its front page, kept off `main` so
that `main` stays small. This branch has its own root and shares no history with `main`, so it can't be merged into it by accident.

`pictures/intro.mp4` and its still are the film. The labs are in `thumbs/`, and on the site in `pictures/`: `thumbs/pcb.mp4` here is
https://tonyxtyan.github.io/EMKit/pictures/pcb.mp4. Until 1 January 2027 the site had stills alone, which were in `pictures/` here as well.

`main` names one commit of this branch in its `assets-only.lock`, and the build takes the files from exactly that commit. To add or replace
a picture, commit it here, and then put the number of that commit in the lock: the README on `main` has the steps.

Only ever add commits to this branch. Never force-push or rewrite it: older versions of the site still need theirs. Nothing here runs, and a
push here publishes nothing.

## `thumbs/`

The pictures of the labs on EMKit's own front page and on the [page of all kits](https://tonyxtyan.github.io/PhysicsKits/), which both take them from here at the commit in `assets-only.lock` on `main`. Each lab has a clip, 640 by 400 at 30 frames a second with no sound, and a still of it with the same name. A lab that looks different in dark and in light has two of each, `LAB-dark` and `LAB-light`, and the others one, `LAB`. `labs/tools/thumbs.mjs` on `main` records them from the labs' own code; the clips of the antenna, radar and slab labs are older than it.
