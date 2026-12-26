import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demos, manifest } from "@tonyxtyan/emkit/labs";

test("the catalogue is plain JSON with working relations and documented claims", () => {
  const labs = manifest(demos);
  assert.deepEqual(JSON.parse(JSON.stringify(labs)), labs);
  assert.deepEqual(labs.map(lab => lab.name), demos.map(demo => demo.name));
  for (const lab of labs) {
    const demo = demos.find(d => d.name === lab.name);
    assert.equal(lab.title, demo.title);
    for (const text of [lab.area, lab.purpose, lab.model, lab.limits]) assert.ok(text.trim());
    assert.ok(["intro", "first course", "second course", "advanced"].includes(lab.level));
    assert.ok(lab.tags.length && lab.related.length && lab.claims.length);
    for (const name of lab.related) assert.ok(labs.some(other => other !== lab && other.name === name));
    for (const id of lab.claims) assert.ok(id.startsWith(`emkit/${lab.name}/`));
    assert.deepEqual(lab.routes, {
      lab: `lab/${lab.name}/`, embed: `embed/${lab.name}/`, standalone: `#${lab.name}`,
    });
  }
  const evidence = readFileSync(new URL("../docs/shared-evidence.md", import.meta.url), "utf8");
  const claims = Array.from(evidence.matchAll(/^\| `(emkit\/[^`]+)` \|/gm), match => match[1]);
  assert.deepEqual(labs.flatMap(lab => lab.claims).sort(), claims.sort());
});

test("catalogue controls retain native types, units and limits independently of rendering flags", () => {
  const units = { mhz: "MHz", flip: "°", tau: "ms", spread: "Hz", offset: "Hz", t1: "ms", t2: "ms" };
  for (const demo of demos) {
    const [{ controls }] = manifest([demo]);
    assert.deepEqual(Object.keys(controls), Object.keys(demo.params));
    for (const [key, p] of Object.entries(demo.params)) {
      const c = controls[key];
      assert.equal(c.role, ["integrals", "channel"].includes(key) ? "view" : "simulation");
      assert.equal(c.placement, ["mode", "family", "echo", "flip", "tau"].includes(key) ? "inline" : "menu");
      assert.equal(c.label, p.label);
      assert.equal(c.default, p.value);
      assert.equal(c.unit, units[key] ?? null);
      if (p.kind === "range") assert.deepEqual([c.min, c.max, c.step], [p.min, p.max, p.step]);
      else {
        assert.deepEqual(c.choices, p.options);
        assert.notEqual(c.choices[0], p.options[0], "catalogue edits must leave native options alone");
      }
    }
  }
});

test("a new native setting needs an explicit role and placement", () => {
  const demo = demos.find(d => d.name === "nmr");
  const params = { ...demo.params, extra: demo.params.integrals };
  assert.throws(() => manifest([{ ...demo, params }]), /Unclassified control "nmr.extra"/);
});
