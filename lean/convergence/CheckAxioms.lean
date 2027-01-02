import EMKitConvergence
import Lean.Elab.Command
import Lean.Util.CollectAxioms

/-! Run from lean/convergence/ after lake build. Check every declaration,
including definitions used by the public theorems. -/

open Lean Elab Command

#eval show CommandElabM Unit from do
  let env ← getEnv
  let some idx := env.header.moduleNames.idxOf? `EMKitConvergence
    | throwError "Missing module EMKitConvergence"
  let names := env.header.moduleData[idx]!.constNames
  let allowed := [``propext, ``Classical.choice, ``Quot.sound]
  for decl in names do
    for ax in ← liftCoreM <| collectAxioms decl do
      unless allowed.contains ax do
        throwError "{decl} depends on unexpected axiom {ax}"
  if names.isEmpty then throwError "No declarations loaded"
  logInfo m!"Checked {names.size} EMKitConvergence declarations using only standard axioms."
