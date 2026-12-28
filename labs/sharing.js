// Settings for the two native labs. A link deals the game from its seed.
// It never records guesses, the score or a hidden answer.
import { defaults } from "./kit/define.js";
import { read } from "./kit/given.js";
import { ratioKeys } from "./parts/ratios.js";

const degree = Math.PI / 180;

function number(key, value, low = -Infinity, high = Infinity) {
  const n = Number(value);
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(n)) {
    throw new RangeError(`${key} needs a finite number.`);
  }
  if (n < low || n > high) throw new RangeError(`${key} must be between ${low} and ${high}.`);
  return n;
}

function flag(key, value) {
  if (["true", "on", "yes", "1"].includes(value)) return true;
  if (["false", "off", "no", "0"].includes(value)) return false;
  throw new RangeError(`${key} must be on or off.`);
}

// A manual edit must be exact. The sliders' fallback to the nearest legal
// value would silently accept an impossible field strength or pulse angle.
function parameter(key, p, value) {
  if (p.kind === "range") return number(key, value, p.min, p.max);
  if (typeof p.value === "boolean") return flag(key, value);
  const choice = p.options.find(([v]) => String(v) === value);
  if (!choice) throw new RangeError(`${key} must be one of ${p.options.map(([v]) => v).join(", ")}.`);
  return choice[0];
}

function unpack(part) {
  const pair = part.split("=");
  if (pair.length !== 2 || pair.some(word => !word.trim())) {
    throw new SyntaxError(`Expected name=value in "${part}".`);
  }
  try {
    return pair.map(word => decodeURIComponent(word.trim()));
  } catch {
    throw new SyntaxError(`Invalid URL encoding in "${part}".`);
  }
}

function spinSetting(d, key, value) {
  const { low, high } = d.pictures.stage;
  switch (key) {
    case "time": return number(key, value, 0, d.clock.end);
    case "speed": return number(key, value, 0.1, 10);
    case "play": return flag(key, value);
    case "above": return Number(flag(key, value));
    case "yaw": return number(key, value) * degree;
    case "pitch": return number(key, value, low / degree, high / degree) * degree;
    default: throw new RangeError(`Unknown setting "${key}" for ${d.title}.`);
  }
}

/** A query (with or without ?) or a list of name=value lines. Angles enter in degrees. */
export function decode(d, text) {
  const params = defaults(d);
  const options = { params };
  const seen = new Set();
  const input = text.trim().replace(/^\?/, "").trim();
  if (!input) return options;
  for (const part of input.split(/[&,;\r\n]\s*/)) {
    const [key, value] = unpack(part);
    const name = key.replace(/^p\./, "");
    if (seen.has(name)) throw new SyntaxError(`${name} was given twice.`);
    seen.add(name);
    if (Object.hasOwn(d.params, name)) {
      params[name] = parameter(name, d.params[name], value);
    } else if (key === "seed") {
      options.seed = number(key, value, 0, 2 ** 32 - 1);
      if (!Number.isInteger(options.seed)) throw new RangeError("The seed must be a whole number.");
    } else if (d.name === "nmr" && key === "blend") {
      if (!ratioKeys.includes(value)) throw new RangeError(`blend must be one of ${ratioKeys.join(", ")}.`);
      options.blend = value;
    } else if (d.name === "spin-echo") {
      options[key] = spinSetting(d, key, value);
    } else {
      throw new RangeError(`Unknown setting "${key}" for ${d.title}.`);
    }
  }
  if (params.mode === "mixture") options.blend ??= "1:1";
  else if (options.blend) throw new RangeError("blend requires mode=mixture.");
  return options;
}

/** Old links can outlive a setting. Keep every usable option and report the rest. */
export function readLink(d, search = "") {
  const shell = ["appearance", "canvas", "panel", "experience", "filter", "group", "layout", "readingSize", "readingMotion", "debug"];
  const query = new URLSearchParams();
  const extra = new Map();
  const wrong = [];
  for (const [key, value] of new URLSearchParams(String(search).replaceAll(";", "&"))) {
    if (shell.includes(key)) continue;
    if (["play", "speed", "blend"].includes(key)) {
      extra.set(key, value);
      continue;
    }
    const name = key.replace(/^p\./, "");
    if (key !== name && Object.hasOwn(d.params, name)) {
      try {
        query.set(name, parameter(name, d.params[name], value));
      } catch (error) {
        wrong.push(error.message);
      }
    } else query.set(key, value);
  }
  const result = read(d, query);
  result.wrong.push(...wrong);
  for (const [key, value] of extra) {
    try {
      if (key === "play") result.options.play = flag(key, value);
      else if (key === "speed" && d.name === "spin-echo") result.options.speed = spinSetting(d, key, value);
      else if (key === "blend" && result.options.params.mode === "mixture" && ratioKeys.includes(value)) {
        result.options.blend = value;
      } else result.wrong.push(`Unsupported ${key}=${value} for this experiment.`);
    } catch (error) {
      result.wrong.push(error.message);
    }
  }
  return result;
}

/** Capture the underlying turn and the destination of the overhead toggle, even mid-glide. */
export function snapshot(view) {
  const options = { params: { ...view.params } };
  if (view.seed != null) options.seed = view.seed;
  if (view.demo.name === "spin-echo") {
    Object.assign(options, { time: view.t, play: view.playing, speed: view.speed });
    const table = view.main.table;
    if (table) {
      if (table.yaw != null) options.yaw = table.yaw;
      if (table.pitch != null) options.pitch = table.pitch;
      options.above = table.goal;
    }
  } else if (view.params.mode === "mixture") {
    options.blend = view.shown?.frame.ratio ?? "1:1";
  }
  return options;
}

function changed(d, params = {}) {
  return Object.entries(params).filter(([key, value]) => value !== d.params[key].value);
}

/** Omit defaults. Explicit time and play matter even at zero or with reduced motion. */
export function encode(d, options = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of changed(d, options.params)) query.set("p." + key, value);
  if (options.seed != null) query.set("seed", options.seed);
  if (d.name === "spin-echo") {
    if (options.time != null) query.set("time", options.time);
    if (options.play != null) query.set("play", options.play ? "on" : "off");
    if (options.speed != null && options.speed !== 1) query.set("speed", options.speed);
    const home = d.pictures.stage.home();
    for (const key of ["yaw", "pitch"]) {
      if (options[key] != null && options[key] !== home[key]) query.set(key, options[key] / degree);
    }
    if (options.above) query.set("above", 1);
  } else if (options.params?.mode === "mixture" && options.blend && options.blend !== "1:1") {
    query.set("blend", options.blend);
  }
  return query.toString().replaceAll("%3A", ":");
}

/** For a module at the project root with a sized DOM element named element. */
export function asJavaScript(d, options = {}) {
  const { blend, params, ...rest } = options;
  const mountOptions = { params: Object.fromEntries(changed(d, params)), ...rest };
  const lines = ['import { mount } from "./labs/index.js";'];
  if (d.name === "nmr") {
    lines.push("// This mounts the spectrum. Use the iframe for the complete game.");
    mountOptions.play = false;
  }
  lines.push(`const view = mount(element, "${d.name}", ${JSON.stringify(mountOptions, null, 2)});`);
  if (blend && blend !== "1:1") lines.push(`view.act("blend", ${JSON.stringify(blend)});`);
  // mount pins a supplied time, even when play is true.
  if (rest.time != null && rest.play) lines.push("view.settled().then(() => view.play());");
  return lines.join("\n");
}
