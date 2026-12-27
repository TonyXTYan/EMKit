import EMKitChecks
import Lean.Elab.Command
import Lean.Util.CollectAxioms
import Lean.Util.Path

/-! Run from lean/ after lake build. Check every declaration from the
EMKitChecks package, including definitions used by the public theorems. -/

open Lean Elab Command

#eval show CommandElabM Unit from do
  let env ← getEnv
  let modules := env.header.moduleNames
  let root := `EMKitChecks
  let some idx := modules.idxOf? root
    | throwError "Missing root module {root}"
  let imports := env.header.moduleData[idx]!.imports.map (·.module)
  forEachModuleInDir root.toString fun name => do
    let mod := root ++ name
    unless imports.contains mod do
      throwError "Missing `import {mod}` in {root}.lean"
  let mut count : Nat := 0
  let allowed := [``propext, ``Classical.choice, ``Quot.sound]
  for i in [:modules.size] do
    let mod := modules[i]!
    if root.isPrefixOf mod then
      unless ← (modToFilePath "." mod "lean").pathExists do
        throwError "Missing source file for compiled module {mod}"
      for decl in env.header.moduleData[i]!.constNames do
        let axioms ← liftCoreM <| collectAxioms decl
        for ax in axioms do
          unless allowed.contains ax do
            throwError "{decl} depends on unexpected axiom {ax}"
        count := count + 1
  if count == 0 then throwError "No EMKit declarations loaded"
  logInfo m!"Checked {count} EMKit declarations using only standard axioms."
