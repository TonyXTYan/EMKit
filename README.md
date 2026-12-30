# assets-only

Storage only: the pictures of the labs on https://tonyxtyan.github.io/EMKit/ and the film at the top of its front page, kept off `main` so
that `main` stays small. This branch has its own root and shares no history with `main`, so it can't be merged into it by accident.

Every file is at the path where the site has it: `pictures/radar-dark.webp` here is https://tonyxtyan.github.io/EMKit/pictures/radar-dark.webp.

`main` names one commit of this branch in its `assets-only.lock`, and the build takes the files from exactly that commit. To add or replace
a picture, commit it here, and then put the number of that commit in the lock: the README on `main` has the steps.

Only ever add commits to this branch. Never force-push or rewrite it: older versions of the site still need theirs. Nothing here runs, and a
push here publishes nothing.

## `thumbs/`

The pictures of the labs on the [page of all kits](https://tonyxtyan.github.io/PhysicsKits/), which takes them from here at the commit in `assets-only.lock` on `main`. A lab that looks different in dark and in light has two, `LAB-dark.webp` and `LAB-light.webp`, and the others one, `LAB.webp`. A clip has the name of its picture. Each is 480 by 300 pixels, and its clip, where it has one, is 640 by 400 at 30 frames a second, with no sound. A picture may be larger, 8 by 5: that page makes its own smaller one. EMKit's own site has those in `pictures/` instead.
