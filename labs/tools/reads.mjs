// Where to read more about each lab. front.mjs puts it on the lab's page, and stops if a part or a theorem is not there.
// `docs` is `[page, heading's address, words]`. `proofs` is `[file in lean/EMKitChecks, theorem, what it says]`, about the formulas alone.
export const docs = {
  nmr: ["labs", "", "NMR detective"],
  "spin-echo": ["nmr", "", "Proton NMR and the spin echo"],
  slab: ["slab", "", "Can a flat slab make an image?"],
  metasurface: ["metasurface", "", "Programmable metasurface"],
  poling: ["poling", "", "Pulse propagation in a poled crystal"],
  waveguide: ["guided-waves", "the-metal-guide", "Guided waves: the metal guide"],
  fibre: ["guided-waves", "the-glass-fibre", "Guided waves: the glass fibre"],
  pulse: ["guided-waves", "a-pulse-in-the-fibre", "Guided waves: a pulse in the fibre"],
  antenna: ["radio", "models", "EMKit Labs: models"],
  pcb: ["pcb", "", "Full-wave PCB sandbox"],
  radar: ["radio", "models", "EMKit Labs: models"],
  shape: ["radio", "outline-response", "EMKit Labs: outline response"],
  solid: ["radio", "3d-surface-response", "EMKit Labs: 3D surface response"],
};
export const proofs = {
  "spin-echo": [["Echo", "refocus", "after two equal waits round a half turn every packet is back in step, whatever its phase"]],
  slab: [["Slab", "faces", "the fields join on both faces of the slab"]],
  metasurface: [["Metasurface", "uniform_load", "the wave for a uniform sheet solves the same equation as the elimination does"]],
  poling: [["Poling", "midpoint_balance", "the exchange between the two colours keeps their power together"]],
  waveguide: [["Guided", "speeds", "the speed of the crests times the speed of the energy is the speed of light squared"],
    ["Guided", "cutoff", "below cutoff no wave with a real wavelength solves the equation"]],
  fibre: [["Guided", "circle", "the two numbers that shape a pattern, inside the core and outside it, always make up V together"],
    ["Guided", "between", "the index of every pattern lies between those of the two glasses"]],
  pulse: [["Guided", "soliton", "for the shape 1/cosh, what dispersion does and what the Kerr effect does add up to a turn of the phase that is the same everywhere"]],
  antenna: [["Radio", "array_bound", "the pattern of an array is never above the square of all its feeds together"]],
  pcb: [["Port", "power_balance", "reflected and accepted power add up to one"]],
  solid: [["Radio", "facet_bounds", "a facet returns something between 0 and the square of the cosine that it is seen under"]],
};
