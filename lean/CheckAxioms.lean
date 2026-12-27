import EMKitChecks
import Lean.Elab.Command
import Lean.Util.CollectAxioms

/-! Run from lean/ after lake build. Check every declaration from the
EMKitChecks package, including definitions used by the public theorems. -/

open Lean Elab Command

#eval show CommandElabM Unit from do
  let env ← getEnv
  let modules := env.header.moduleNames
  for file in ← System.FilePath.readDir "EMKitChecks" do
    if file.path.extension == some "lean" then
      let mod := Name.str `EMKitChecks (file.path.fileStem.getD "")
      unless modules.contains mod do
        throwError "Missing root import for {mod}"
  let mut count : Nat := 0
  let allowed := [``propext, ``Classical.choice, ``Quot.sound]
  for i in [:modules.size] do
    if (`EMKitChecks).isPrefixOf modules[i]! then
      for decl in env.header.moduleData[i]!.constNames do
        let axioms ← liftCoreM <| collectAxioms decl
        for ax in axioms do
          unless allowed.contains ax do
            throwError "{decl} depends on unexpected axiom {ax}"
        count := count + 1
  if count == 0 then throwError "No EMKit declarations loaded"
  logInfo m!"Checked {count} EMKit declarations using only standard axioms."
