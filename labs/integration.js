// Catalogue metadata belongs to EMKit. The native declarations remain the
// source of control labels, starting values and the ranges used by the page.
function control(p, [role, placement, unit]) {
  const common = { role, placement, label: p.label, default: p.value, unit };
  if (p.kind === "range") return { ...common, min: p.min, max: p.max, step: p.step };
  if (p.kind === "choice") return { ...common, choices: p.options.map(([v, text]) => [v, text]) };
  throw new TypeError(`Unsupported control type "${p.kind}"`);
}

/** JSON records in demo order. Routes are relative to the built site root. */
export function manifest(demos) {
  const catalogue = {
    nmr: {
      level: "first course",
      tags: ["game", "educational"],
      model: "The spectrum adds first-order proton multiplets weighted by the molar amount of each compound.",
      limits: "The examples use rounded shifts and assume weak coupling, equal response per proton and no changes on mixing.",
      related: ["spin-echo"],
      claims: ["emkit/nmr/multiplets", "emkit/nmr/mixtures", "emkit/nmr/assignments"],
      // 'look' lets a player change frequency without dealing a new set.
      // The spectrometer frequency is still an instrument setting.
      fields: {
        mode: ["simulation", "inline", null],
        family: ["simulation", "inline", null],
        mhz: ["simulation", "menu", "MHz"],
        integrals: ["view", "menu", null],
      },
    },
    "spin-echo": {
      level: "second course",
      tags: ["educational", "sandbox"],
      model: "The Bloch equations give the mean magnetisation in the rotating frame for a Gaussian spread of static frequency offsets.",
      limits: "The model assumes instantaneous pulses and omits diffusion, coupling and receiver noise.",
      related: ["nmr"],
      claims: ["emkit/spin-echo/larmor", "emkit/spin-echo/refocusing", "emkit/spin-echo/packets"],
      fields: {
        echo: ["simulation", "inline", null],
        flip: ["simulation", "inline", "°"],
        tau: ["simulation", "inline", "ms"],
        spread: ["simulation", "menu", "Hz"],
        offset: ["simulation", "menu", "Hz"],
        t1: ["simulation", "menu", "ms"],
        t2: ["simulation", "menu", "ms"],
        channel: ["view", "menu", null],
      },
    },
  };
  return demos.map(({ name, title, line, params }) => {
    if (!Object.hasOwn(catalogue, name)) throw new RangeError(`Missing catalogue entry for "${name}"`);
    const { fields, ...entry } = catalogue[name];
    const controls = Object.fromEntries(Object.entries(params).map(([key, p]) => {
      if (!Object.hasOwn(fields, key)) throw new RangeError(`Unclassified control "${name}.${key}"`);
      return [key, control(p, fields[key])];
    }));
    return {
      name, title, area: "Magnetic resonance", purpose: line, ...entry, controls,
      routes: { lab: `lab/${name}/`, embed: `embed/${name}/`, standalone: `#${name}` },
    };
  });
}
