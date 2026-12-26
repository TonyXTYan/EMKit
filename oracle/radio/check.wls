(* Optional independent Wolfram Language check. Requires only reference.json. *)
ClearAll["Global`*"];
require[condition_, label_] := If[!TrueQ[condition], Print["Failed: ", label]; Exit[1]];
ref = Import[FileNameJoin[{DirectoryName[$InputFileName], "reference.json"}], "RawJSON"];
require[AssociationQ[ref], "reading reference.json"];
ref = ref /. x_Real :> Rationalize[x, 10^-12];

(* Parse fixed-point reference strings as exact decimals, without evaluating code. *)
decimal[s_String] := Module[{digits, parts, sign},
  require[StringMatchQ[s, RegularExpression["-?[0-9]+([.][0-9]+)?"]], s];
  sign = If[StringStartsQ[s, "-"], -1, 1];
  digits = StringDelete[s, "-"];
  parts = StringSplit[digits, "."];
  sign FromDigits[StringJoin[parts]]/10^If[Length[parts] == 1, 0, StringLength[Last[parts]]]
];
errors = {};
check[x_, expected_, label_] := Module[{delta},
  delta = Abs[N[x - decimal[expected], 70]];
  require[delta < 10^-45, {label, delta}];
  AppendTo[errors, delta];
];

(* Interference cross term and lossless Yee mode invariant. *)
require[TrueQ[FullSimplify[
  (a Cos[u]+b Cos[v])^2+(a Sin[u]+b Sin[v])^2 == a^2+b^2+2 a b Cos[u-v]]],
  "phasor addition"];
energy[x_, y_] := (1-q) (x-y)^2 + q (x+y)^2;
require[Expand[energy[2 (1-2 q) x-y, x]-energy[x,y]] == 0, "Yee invariant"];
require[3 (11/20)^2 == 363/400 < 1, "3D CFL"];
require[Resolve[ForAll[t, Implies[-1 <= t <= 1, 0 <= 3 t^2+17 t^32 <= 20 t^2]], Reals],
  "facet bounds"];

look[r_] := With[{az = r["az"] Degree, el = r["el"] Degree},
  {Cos[el] Sin[az], Cos[el] Cos[az], Sin[el]}];
Do[
  d = look[row];
  n = row["elements"];
  delta = 2 Pi row["spacing"] (d[[1]]-Sin[row["steering"] Degree]);
  af = Total[Exp[I delta Range[0, n-1]]]/n;
  p = If[row["backed"] && d[[2]] < 0, 0, (1-d[[3]]^2) Abs[af]^2];
  check[p, row["power"], "array"],
  {row, ref["arrays"]}
];

Do[
  d = look[row];
  normals = (Cross[#[[2]]-#[[1]], #[[3]]-#[[1]]] &) /@ ref["faces"];
  areas = Norm /@ normals;
  weights = ((3 #^2 + 17 #^32)/20 &) /@ ((Normalize[#].d &) /@ normals);
  MapThread[check[#1, #2, "facet"] &, {weights, row["weights"]}];
  check[areas.weights/Total[areas], row["power"], "mean return"];
  offsets = -Flatten[ref["faces"], 1].d;
  MapThread[check[#1, #2, "range offset"] &, {MinMax[offsets], row["span"]}],
  {row, ref["surfaces"]}
];

Do[
  c = 299792458;
  wavelength = c/(10^9 row["frequency"]);
  dr = c/(2 10^6 row["bandwidth"]);
  dv = wavelength/(2 10^-3 row["dwell"]);
  check[2 10^6 row["range"]/c, row["delay"], "delay"];
  check[2 row["speed"]/wavelength, row["doppler"], "Doppler"];
  check[dr, row["rangeResolution"], "range resolution"];
  check[dv, row["velocityResolution"], "speed resolution"];
  sample = (row["sample"]-{row["range"], row["speed"]})/{dr, dv};
  check[(Times @@ Sinc[Pi sample])^2, row["mapPower"], "range-Doppler power"],
  {row, ref["radar"]}
];
require[Length[errors] == 34, "fixture count"];
Print["Radio identities and ", Length[errors], " reference values checked. Largest absolute error ", Max[errors]];
Exit[0];
