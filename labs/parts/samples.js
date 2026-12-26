// Illustrative ¹H NMR puzzles. Shifts in ppm relative to TMS, J in Hz.
// Each group is one environment, in decreasing shift order. See docs/samples.md.
const group = (ppm, h, n, j, label) => ({ ppm, h, n, j, label });

export const samples = [
  {
    id: "ethyl-acetate", name: "Ethyl acetate", formula: "C₄H₈O₂", structure: "CH₃COOCH₂CH₃",
    groups: [
      group(4.12, 2, 3, 7.1, "OCH₂"),
      group(2.05, 3, 0, 0, "CH₃CO"),
      group(1.26, 3, 2, 7.1, "Ethyl CH₃"),
    ],
    choices: ["methyl-propanoate", "butan-2-one", "methyl-acetate"],
    hint: "The quartet and triplet have the same spacing. Which end of that pair sits next to oxygen?",
    why: "The 2H quartet near 4 ppm puts the ethyl group on oxygen. A separate 3H singlet near 2 ppm reveals a methyl group beside a carbonyl.",
  },
  {
    id: "acetone", name: "Acetone", formula: "C₃H₆O", structure: "CH₃COCH₃",
    groups: [group(2.17, 6, 0, 0, "Both CH₃ groups")],
    choices: ["methyl-acetate", "butan-2-one", "diethyl-ether"],
    hint: "Look for a symmetry that puts all six protons in the same environment.",
    why: "The two methyl groups are identical. The carbonyl between them carries no hydrogen, so all six protons give one singlet.",
  },
  {
    id: "diethyl-ether", name: "Diethyl ether", formula: "C₄H₁₀O", structure: "CH₃CH₂OCH₂CH₃",
    groups: [
      group(3.48, 4, 3, 7, "Both OCH₂ groups"),
      group(1.21, 6, 2, 7, "Both CH₃ groups"),
    ],
    choices: ["pentan-3-one", "ethyl-acetate", "mtbe"],
    hint: "An ethyl group usually accounts for five protons. What would make its signals twice as large?",
    why: "Two equivalent ethyl groups give a 4H quartet and a 6H triplet. The quartet at 3.48 ppm places both CH₂ groups next to oxygen.",
  },
  {
    id: "methyl-acetate", name: "Methyl acetate", formula: "C₃H₆O₂", structure: "CH₃COOCH₃",
    groups: [
      group(3.67, 3, 0, 0, "OCH₃"),
      group(2.06, 3, 0, 0, "CH₃CO"),
    ],
    choices: ["acetone", "methyl-formate", "methyl-propanoate"],
    hint: "Find two different methyl groups, each with no neighbouring protons to split it.",
    why: "Each singlet accounts for three protons. Oxygen shifts one methyl group near 3.7 ppm and the carbonyl puts the other near 2 ppm.",
  },
  {
    id: "butan-2-one", name: "Butan-2-one", formula: "C₄H₈O", structure: "CH₃COCH₂CH₃",
    groups: [
      group(2.45, 2, 3, 7.3, "COCH₂"),
      group(2.14, 3, 0, 0, "CH₃CO"),
      group(1.05, 3, 2, 7.3, "Ethyl CH₃"),
    ],
    choices: ["ethyl-acetate", "pentan-3-one", "methyl-propanoate"],
    hint: "The ethyl quartet lies much closer to 2 ppm than to 4 ppm. What is next to that CH₂?",
    why: "A carbonyl sits between an isolated methyl group and an ethyl group. Both the 3H singlet and the 2H quartet fall near 2–2.5 ppm.",
  },
  {
    id: "isopropyl-acetate", name: "Isopropyl acetate", formula: "C₅H₁₀O₂", structure: "CH₃COOCH(CH₃)₂",
    groups: [
      group(5.00, 1, 6, 6.3, "OCH"),
      group(2.03, 3, 0, 0, "CH₃CO"),
      group(1.23, 6, 1, 6.3, "Both CH₃ on CH"),
    ],
    choices: ["3-methylbutan-2-one", "ethyl-propanoate", "ethyl-acetate"],
    hint: "A septet comes from six neighbouring protons. Look for two identical methyl groups attached to one CH.",
    why: "The septet and 6H doublet identify an isopropyl group. Its CH lies near 5 ppm because it is bonded to oxygen, and the acetate methyl gives a singlet.",
  },
  {
    id: "methyl-propanoate", name: "Methyl propanoate", formula: "C₄H₈O₂", structure: "CH₃CH₂COOCH₃",
    groups: [
      group(3.68, 3, 0, 0, "OCH₃"),
      group(2.32, 2, 3, 7.5, "CH₂CO"),
      group(1.14, 3, 2, 7.5, "Ethyl CH₃"),
    ],
    choices: ["ethyl-acetate", "methyl-acetate", "butan-2-one"],
    hint: "Which group gives the signal closest to 4 ppm, an isolated CH₃ or a split CH₂?",
    why: "The 3H singlet at 3.68 ppm belongs to OCH₃. The 2H quartet near 2.3 ppm puts the ethyl group on the carbonyl side of the ester.",
  },
  {
    id: "pentan-3-one", name: "Pentan-3-one", formula: "C₅H₁₀O", structure: "CH₃CH₂COCH₂CH₃",
    groups: [
      group(2.41, 4, 3, 7.3, "Both CH₂ groups"),
      group(1.05, 6, 2, 7.3, "Both CH₃ groups"),
    ],
    choices: ["diethyl-ether", "3-methylbutan-2-one", "butan-2-one"],
    hint: "Two identical ethyl groups flank the same central group. Use the quartet position to identify it.",
    why: "A symmetric ketone gives just two signals. The 4H quartet near 2.4 ppm comes from the two CH₂ groups flanking the carbonyl.",
  },
  {
    id: "methyl-formate", name: "Methyl formate", formula: "C₂H₄O₂", structure: "HCOOCH₃",
    groups: [
      group(8.06, 1, 0, 0, "HCOO"),
      group(3.78, 3, 0, 0, "OCH₃"),
    ],
    choices: ["ethyl-formate", "methyl-acetate", "p-xylene"],
    hint: "The signal near 8 ppm accounts for only one hydrogen. Find a carbonyl carbon carrying that hydrogen.",
    why: "The formate proton sits near 8 ppm. The only other signal is a 3H singlet from the methyl group on oxygen.",
  },
  {
    id: "ethyl-formate", name: "Ethyl formate", formula: "C₃H₆O₂", structure: "HCOOCH₂CH₃",
    groups: [
      group(8.05, 1, 0, 0, "HCOO"),
      group(4.25, 2, 3, 7.1, "OCH₂"),
      group(1.30, 3, 2, 7.1, "Ethyl CH₃"),
    ],
    choices: ["methyl-acetate", "ethyl-acetate", "methyl-formate"],
    hint: "Match the 1H signal near 8 ppm first. Then use the quartet and triplet to identify the rest.",
    why: "A single proton on the carbonyl carbon indicates a formate. The 2H quartet above 4 ppm and 3H triplet identify the ethyl group on oxygen.",
  },
  {
    id: "tert-butyl-acetate", name: "tert-Butyl acetate", formula: "C₆H₁₂O₂", structure: "CH₃COOC(CH₃)₃",
    groups: [
      group(1.96, 3, 0, 0, "CH₃CO"),
      group(1.45, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["mtbe", "methyl-acetate", "isopropyl-acetate"],
    hint: "A 9H singlet suggests three identical methyl groups. Where does the remaining 3H singlet fall?",
    why: "The central carbon of the tert-butyl group has no hydrogen, leaving a 9H singlet. The other methyl group sits beside a carbonyl near 2 ppm.",
  },
  {
    id: "mtbe", name: "Methyl tert-butyl ether", formula: "C₅H₁₂O", structure: "CH₃OC(CH₃)₃",
    groups: [
      group(3.22, 3, 0, 0, "OCH₃"),
      group(1.19, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["tert-butyl-acetate", "diethyl-ether", "methyl-acetate"],
    hint: "Three methyl groups are equivalent. The fourth is directly attached to oxygen.",
    why: "The 9H singlet comes from three identical methyl groups on a carbon with no hydrogen. The 3H singlet above 3 ppm belongs to OCH₃.",
  },
  {
    id: "p-xylene", name: "p-Xylene", formula: "C₈H₁₀", structure: "p-CH₃C₆H₄CH₃",
    groups: [
      group(7.05, 4, 0, 0, "Ring protons"),
      group(2.30, 6, 0, 0, "Both CH₃ groups"),
    ],
    choices: ["methyl-formate", "ethyl-formate", "acetone"],
    hint: "Four protons far downfield share one environment. Look for a ring with identical groups opposite one another.",
    why: "Symmetry makes the four aromatic protons equivalent and the two methyl groups equivalent. That gives two singlets with areas in a 4 to 6 ratio.",
  },
  {
    id: "3-methylbutan-2-one", name: "3-Methylbutan-2-one", formula: "C₅H₁₀O", structure: "CH₃COCH(CH₃)₂",
    groups: [
      group(2.60, 1, 6, 6.9, "COCH"),
      group(2.13, 3, 0, 0, "CH₃CO"),
      group(1.09, 6, 1, 6.9, "Both CH₃ on CH"),
    ],
    choices: ["isopropyl-acetate", "pentan-3-one", "butan-2-one"],
    hint: "A 6H doublet points to an isopropyl group. Check whether the CH signal is nearer 2.5 or 5 ppm.",
    why: "One CH coupled to six equivalent protons gives a septet. Its position near 2.6 ppm places it beside a carbonyl, with a single methyl group on the other side.",
  },
  {
    id: "ethyl-propanoate", name: "Ethyl propanoate", formula: "C₅H₁₀O₂", structure: "CH₃CH₂COOCH₂CH₃",
    groups: [
      group(4.13, 2, 3, 7.1, "OCH₂"),
      group(2.33, 2, 3, 7.5, "CH₂CO"),
      group(1.26, 3, 2, 7.1, "CH₃ of OCH₂CH₃"),
      group(1.14, 3, 2, 7.5, "CH₃ of CH₃CH₂CO"),
    ],
    choices: ["ethyl-acetate", "methyl-propanoate", "isopropyl-acetate"],
    hint: "Zoom in near 1.2 ppm. Two similar triplets belong to different ethyl groups.",
    why: "Each triplet pairs with a quartet of the same spacing. One CH₂ is on oxygen near 4.1 ppm, the other on the carbonyl side near 2.3 ppm.",
  },
];
