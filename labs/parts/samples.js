// Illustrative ¹H NMR puzzles. Shifts in ppm relative to TMS, J in Hz.
// Each group is one environment, in decreasing shift order. See docs/samples.md.
const group = (ppm, h, n, j, label) => ({ ppm, h, n, j, label });

export const samples = [
  {
    id: "ethyl-acetate", family: "esters", name: "Ethyl acetate", formula: "C₄H₈O₂", structure: "CH₃COOCH₂CH₃",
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
    id: "acetone", family: "ketones", name: "Acetone", formula: "C₃H₆O", structure: "CH₃COCH₃",
    groups: [group(2.17, 6, 0, 0, "Both CH₃ groups")],
    choices: ["methyl-acetate", "butan-2-one", "diethyl-ether"],
    hint: "Look for a symmetry that puts all six protons in the same environment.",
    why: "The two methyl groups are identical. The carbonyl between them carries no hydrogen, so all six protons give one singlet.",
  },
  {
    id: "diethyl-ether", family: "ethers", name: "Diethyl ether", formula: "C₄H₁₀O", structure: "CH₃CH₂OCH₂CH₃",
    groups: [
      group(3.48, 4, 3, 7, "Both OCH₂ groups"),
      group(1.21, 6, 2, 7, "Both CH₃ groups"),
    ],
    choices: ["pentan-3-one", "ethyl-acetate", "mtbe"],
    hint: "An ethyl group usually accounts for five protons. What would make its signals twice as large?",
    why: "Two equivalent ethyl groups give a 4H quartet and a 6H triplet. The quartet at 3.48 ppm places both CH₂ groups next to oxygen.",
  },
  {
    id: "methyl-acetate", family: "esters", name: "Methyl acetate", formula: "C₃H₆O₂", structure: "CH₃COOCH₃",
    groups: [
      group(3.67, 3, 0, 0, "OCH₃"),
      group(2.06, 3, 0, 0, "CH₃CO"),
    ],
    choices: ["acetone", "methyl-formate", "methyl-propanoate"],
    hint: "Find two different methyl groups, each with no neighbouring protons to split it.",
    why: "Each singlet accounts for three protons. Oxygen shifts one methyl group near 3.7 ppm and the carbonyl puts the other near 2 ppm.",
  },
  {
    id: "butan-2-one", family: "ketones", name: "Butan-2-one", formula: "C₄H₈O", structure: "CH₃COCH₂CH₃",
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
    id: "isopropyl-acetate", family: "esters", name: "Isopropyl acetate", formula: "C₅H₁₀O₂", structure: "CH₃COOCH(CH₃)₂",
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
    id: "methyl-propanoate", family: "esters", name: "Methyl propanoate", formula: "C₄H₈O₂", structure: "CH₃CH₂COOCH₃",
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
    id: "pentan-3-one", family: "ketones", name: "Pentan-3-one", formula: "C₅H₁₀O", structure: "CH₃CH₂COCH₂CH₃",
    groups: [
      group(2.41, 4, 3, 7.3, "Both CH₂ groups"),
      group(1.05, 6, 2, 7.3, "Both CH₃ groups"),
    ],
    choices: ["diethyl-ether", "3-methylbutan-2-one", "butan-2-one"],
    hint: "Two identical ethyl groups flank the same central group. Use the quartet position to identify it.",
    why: "A symmetric ketone gives just two signals. The 4H quartet near 2.4 ppm comes from the two CH₂ groups flanking the carbonyl.",
  },
  {
    id: "methyl-formate", family: "esters", name: "Methyl formate", formula: "C₂H₄O₂", structure: "HCOOCH₃",
    groups: [
      group(8.06, 1, 0, 0, "HCOO"),
      group(3.78, 3, 0, 0, "OCH₃"),
    ],
    choices: ["ethyl-formate", "methyl-acetate", "p-xylene"],
    hint: "The signal near 8 ppm accounts for only one hydrogen. Find a carbonyl carbon carrying that hydrogen.",
    why: "The formate proton sits near 8 ppm. The only other signal is a 3H singlet from the methyl group on oxygen.",
  },
  {
    id: "ethyl-formate", family: "esters", name: "Ethyl formate", formula: "C₃H₆O₂", structure: "HCOOCH₂CH₃",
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
    id: "tert-butyl-acetate", family: "esters", name: "tert-Butyl acetate", formula: "C₆H₁₂O₂", structure: "CH₃COOC(CH₃)₃",
    groups: [
      group(1.96, 3, 0, 0, "CH₃CO"),
      group(1.45, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["mtbe", "methyl-acetate", "isopropyl-acetate"],
    hint: "A 9H singlet suggests three identical methyl groups. Where does the remaining 3H singlet fall?",
    why: "The central carbon of the tert-butyl group has no hydrogen, leaving a 9H singlet. The other methyl group sits beside a carbonyl near 2 ppm.",
  },
  {
    id: "mtbe", family: "ethers", name: "Methyl tert-butyl ether", formula: "C₅H₁₂O", structure: "CH₃OC(CH₃)₃",
    groups: [
      group(3.22, 3, 0, 0, "OCH₃"),
      group(1.19, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["tert-butyl-acetate", "diethyl-ether", "methyl-acetate"],
    hint: "Three methyl groups are equivalent. The fourth is directly attached to oxygen.",
    why: "The 9H singlet comes from three identical methyl groups on a carbon with no hydrogen. The 3H singlet above 3 ppm belongs to OCH₃.",
  },
  {
    id: "p-xylene", family: "arenes", name: "p-Xylene", formula: "C₈H₁₀", structure: "p-CH₃C₆H₄CH₃",
    groups: [
      group(7.05, 4, 0, 0, "Ring protons"),
      group(2.30, 6, 0, 0, "Both CH₃ groups"),
    ],
    choices: ["mesitylene", "durene", "p-diethylbenzene"],
    hint: "Four protons far downfield share one environment. Look for a ring with identical groups opposite one another.",
    why: "Symmetry makes the four aromatic protons equivalent and the two methyl groups equivalent. That gives two singlets with areas in a 4 to 6 ratio.",
  },
  {
    id: "3-methylbutan-2-one", family: "ketones", name: "3-Methylbutan-2-one", formula: "C₅H₁₀O", structure: "CH₃COCH(CH₃)₂",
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
    id: "ethyl-propanoate", family: "esters", name: "Ethyl propanoate", formula: "C₅H₁₀O₂", structure: "CH₃CH₂COOCH₂CH₃",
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
  {
    id: "pinacolone", family: "ketones", name: "Pinacolone", formula: "C₆H₁₂O", structure: "CH₃COC(CH₃)₃",
    groups: [
      group(2.12, 3, 0, 0, "CH₃CO"),
      group(1.13, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["tert-butyl-acetate", "3-methylbutan-2-one", "acetone"],
    hint: "A 9H singlet accounts for three identical methyl groups. Look for another methyl group on the far side of a carbonyl.",
    why: "The tert-butyl group gives a 9H singlet near 1.1 ppm. The carbonyl separates it from a single methyl group near 2.1 ppm.",
  },
  {
    id: "dimethyl-ether", family: "ethers", name: "Dimethyl ether", formula: "C₂H₆O", structure: "CH₃OCH₃",
    groups: [group(3.27, 6, 0, 0, "Both OCH₃ groups")],
    choices: ["acetone", "methoxyethane", "diethyl-ether"],
    hint: "All six protons share one environment above 3 ppm. Which structure puts both methyl groups on oxygen?",
    why: "The two methyl groups are equivalent. Their direct bonds to oxygen shift the 6H singlet above 3 ppm.",
  },
  {
    id: "methoxyethane", family: "ethers", name: "Methoxyethane", formula: "C₃H₈O", structure: "CH₃OCH₂CH₃",
    groups: [
      group(3.44, 2, 3, 7, "OCH₂"),
      group(3.31, 3, 0, 0, "OCH₃"),
      group(1.19, 3, 2, 7, "Ethyl CH₃"),
    ],
    choices: ["diethyl-ether", "mtbe", "methyl-propanoate"],
    hint: "Inspect the close pair above 3 ppm. Only one of them shares a splitting with the triplet.",
    why: "An ethyl group gives a quartet and a triplet. The quartet and a separate 3H singlet both sit above 3 ppm because both carbons bond to oxygen.",
  },
  {
    id: "diisopropyl-ether", family: "ethers", name: "Diisopropyl ether", formula: "C₆H₁₄O", structure: "(CH₃)₂CHOCH(CH₃)₂",
    groups: [
      group(3.62, 2, 6, 6.1, "Both OCH groups"),
      group(1.12, 12, 1, 6.1, "Four CH₃ groups"),
    ],
    choices: ["diethyl-ether", "isopropyl-acetate", "2-chloropropane"],
    hint: "A septet suggests one CH beside two methyl groups. How many such CH groups does the integral indicate?",
    why: "Two equivalent isopropyl groups give a 2H septet and a 12H doublet. Each CH couples to six protons on its own side of the oxygen.",
  },
  {
    id: "benzene", family: "arenes", name: "Benzene", formula: "C₆H₆", structure: "C₆H₆",
    groups: [group(7.36, 6, 0, 0, "All ring protons")],
    choices: ["p-xylene", "mesitylene", "durene"],
    hint: "There is one aromatic signal and no signal from a side chain. Count the occupied positions on the ring.",
    why: "All six positions on the ring carry equivalent protons. They give one 6H singlet in the aromatic region.",
  },
  {
    id: "mesitylene", family: "arenes", name: "Mesitylene", formula: "C₉H₁₂", structure: "1,3,5-C₆H₃(CH₃)₃",
    groups: [
      group(6.80, 3, 0, 0, "Ring protons"),
      group(2.27, 9, 0, 0, "Three CH₃ groups"),
    ],
    choices: ["durene", "p-xylene", "p-diethylbenzene"],
    hint: "The ring signal accounts for three protons. Which structure places them at alternating positions?",
    why: "The ring alternates between hydrogens and methyl groups. Three equivalent ring protons and nine equivalent methyl protons give two singlets.",
  },
  {
    id: "durene", family: "arenes", name: "Durene", formula: "C₁₀H₁₄", structure: "1,2,4,5-C₆H₂(CH₃)₄",
    groups: [
      group(6.89, 2, 0, 0, "Ring protons"),
      group(2.21, 12, 0, 0, "Four CH₃ groups"),
    ],
    choices: ["mesitylene", "p-xylene", "p-diethylbenzene"],
    hint: "Only two hydrogens remain on the ring. Divide the other integral by three to count the methyl groups.",
    why: "Four equivalent methyl groups give a 12H singlet. The two ring protons sit opposite each other and share the signal near 6.9 ppm.",
  },
  {
    id: "p-diethylbenzene", family: "arenes", name: "p-Diethylbenzene", formula: "C₁₀H₁₄", structure: "p-CH₃CH₂C₆H₄CH₂CH₃",
    groups: [
      group(7.10, 4, 0, 0, "Ring protons"),
      group(2.62, 4, 3, 7.6, "Both CH₂ groups"),
      group(1.22, 6, 2, 7.6, "Both CH₃ groups"),
    ],
    choices: ["p-xylene", "durene", "pentan-3-one"],
    hint: "The quartet and triplet account for two ethyl groups. Look for a ring with four equivalent protons.",
    why: "Two identical ethyl groups sit opposite each other. Their CH₂ groups give a 4H quartet near 2.6 ppm, and the four ring protons share one signal.",
  },
  {
    id: "dichloromethane", family: "chloroalkanes", name: "Dichloromethane", formula: "CH₂Cl₂", structure: "ClCH₂Cl",
    groups: [group(5.30, 2, 0, 0, "CH₂Cl₂")],
    choices: ["1-2-dichloroethane", "1-1-dichloroethane", "chloroethane"],
    hint: "Both hydrogens are equivalent. A shift above 5 ppm suggests two chlorines on the same carbon.",
    why: "Two chlorines on one carbon pull electron density away from its two protons. With no other protons nearby, they give one singlet near 5.3 ppm.",
  },
  {
    id: "chloroethane", family: "chloroalkanes", name: "Chloroethane", formula: "C₂H₅Cl", structure: "ClCH₂CH₃",
    groups: [
      group(3.58, 2, 3, 7.2, "CH₂Cl"),
      group(1.50, 3, 2, 7.2, "CH₃"),
    ],
    choices: ["1-1-dichloroethane", "2-chloropropane", "1-2-dichloroethane"],
    hint: "A 2H quartet pairs with a 3H triplet. Find a single ethyl group with a chlorine at one end.",
    why: "The two protons on the carbon bonded to chlorine give the quartet near 3.6 ppm. Their coupling to three methyl protons produces the matching triplet.",
  },
  {
    id: "2-chloropropane", family: "chloroalkanes", name: "2-Chloropropane", formula: "C₃H₇Cl", structure: "CH₃CHClCH₃",
    groups: [
      group(4.18, 1, 6, 6.6, "CHCl"),
      group(1.52, 6, 1, 6.6, "Both CH₃ groups"),
    ],
    choices: ["chloroethane", "1-1-dichloroethane", "isopropyl-acetate"],
    hint: "A single proton couples to two identical methyl groups. Which carbon carries both that proton and a chlorine?",
    why: "The CH bonded to chlorine gives a 1H septet near 4.2 ppm. Both methyl groups see the same CH proton and together give a 6H doublet.",
  },
  {
    id: "1-2-dichloroethane", family: "chloroalkanes", name: "1,2-Dichloroethane", formula: "C₂H₄Cl₂", structure: "ClCH₂CH₂Cl",
    groups: [group(3.73, 4, 0, 0, "Both CH₂Cl groups")],
    choices: ["1-1-dichloroethane", "dichloromethane", "chloroethane"],
    hint: "The molecule has two identical ends. All four protons belong to a single environment.",
    why: "Each carbon bears one chlorine and two hydrogens. Symmetry and rapid rotation make all four protons equivalent, so only one singlet appears.",
  },
  {
    id: "1-1-dichloroethane", family: "chloroalkanes", name: "1,1-Dichloroethane", formula: "C₂H₄Cl₂", structure: "CHCl₂CH₃",
    groups: [
      group(5.88, 1, 3, 6.1, "CHCl₂"),
      group(2.06, 3, 1, 6.1, "CH₃"),
    ],
    choices: ["1-2-dichloroethane", "chloroethane", "2-chloropropane"],
    hint: "The quartet accounts for just one proton. Which structure puts two chlorines and a hydrogen on the same carbon?",
    why: "Two chlorines shift the CH proton near 5.9 ppm. Three methyl protons split it into a quartet, while the CH proton splits the methyl signal into a doublet.",
  },
];
