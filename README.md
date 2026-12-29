# assets-only

Storage only: the pictures of the labs on https://tonyxtyan.github.io/EMKit/ and the film at the top of its front page, kept off `main` so
that `main` stays small. This branch has its own root and shares no history with `main`, so it can't be merged into it by accident.

Every file is at the path where the site has it: `pictures/radar-dark.webp` here is https://tonyxtyan.github.io/EMKit/pictures/radar-dark.webp.

`main` names one commit of this branch in its `assets-only.lock`, and the build takes the files from exactly that commit. To add or replace
a picture, commit it here, and then put the number of that commit in the lock: the README on `main` has the steps.

Only ever add commits to this branch. Never force-push or rewrite it: older versions of the site still need theirs. Nothing here runs, and a
push here publishes nothing.
