// Optional integration test with Playwright, outside the dependency-free suite.
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const {chromium}=createRequire(import.meta.url)("playwright");
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH,
  args:process.argv.includes("--swiftshader")?["--enable-unsafe-webgpu","--enable-unsafe-swiftshader",
    "--use-angle=swiftshader","--use-vulkan=swiftshader","--enable-features=Vulkan"]:[]
});
try {
  const page=await browser.newPage();
  page.on("console",msg=>console.log(msg.text()));
  await page.route("**/*",route=>{
    const url=new URL(route.request().url());
    if (url.origin!=="http://localhost") return route.abort();
    if (url.pathname==="/") return route.fulfill({contentType:"text/html",body:"<!doctype html>"});
    if (!/^\/(js\/[A-Za-z]+\.js|tests\/volume-reference\.mjs)$/.test(url.pathname)) return route.abort();
    return route.fulfill({contentType:"text/javascript",body:readFileSync(new URL(".."+url.pathname,import.meta.url))});
  });
  await page.goto("http://localhost/");
  const report=await page.evaluate(async()=>{
    const {evolve}=await import("/js/volumeKernels.js");
    const {mixed,plane,worst}=await import("/tests/volume-reference.mjs");
    const adapter=await navigator.gpu?.requestAdapter();
    if (!adapter) throw Error("WebGPU unavailable. Try --swiftshader.");
    const device=await adapter.requestDevice();
    try {
      const wave=plane(), exact=await evolve(wave,{device,steps:259});
      const grid=mixed(), {e,h}=await evolve(grid,{steps:77});
      const heterogeneous=await evolve(grid,{steps:77,device});
      let refused=false;
      try {
        await evolve({...grid,initialE:grid.initialE.with(12,1e100)},{device,steps:1});
      } catch (error) {refused=error instanceof RangeError;}
      return {adapter:adapter.info?.description,backend:exact.backend,plane:worst(exact,wave),
        mixed:worst(heterogeneous,{expectedE:e,expectedH:h}),refused};
    } finally {device.destroy();}
  });
  console.log(report);
  assert.equal(report.backend,"webgpu-f32");
  assert.ok(report.plane<5e-5 && report.mixed<5e-5 && report.refused);
} finally {await browser.close();}
