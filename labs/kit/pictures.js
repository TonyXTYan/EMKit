// The kinds of picture a demo can have. Each one draws on a canvas in a page and writes the same picture as SVG for a still, from
// the same state: { frame, params, t, w, h, theme, angle, keep, still, room, ratio }. None of them knows where its canvas is. `room` is
// how much of the height buttons take up at the bottom, and `ratio` how many pixels go to a point.

import { Recorder, SANS, SERIF } from "./draw.js";
import { taking } from "./words.js";

/*
 * What all of them may say about themselves:
 *   label      what the picture shows, for someone who cannot see it
 *   home       (aspect, state) => { yaw, pitch }, in radians: it can be turned, and this is how it starts
 *   low, high  how far it tips
 *   above      true if it also has a view from straight above; `home` then gives the turn there too, as `above`
 *   touch      (x, y, state) => a time to go to, or null, for a press or a drag at that place
 *   hand       what a hand can do on it: functions `down`, `move`, `up`, `cancel`, `over` (no button pressed) and `leave`, each
 *              called with a point { x, y, touch } in the picture, `key` with a key's name, and
 *              `lift` with it when it comes up, or with null once the picture has lost sight of the keys. Then come the state, with
 *              `floor(x, y)` for the place on the floor of a 3D picture, and the view, to `act` on or `set`. What they return false for goes on to
 *              turn the view as usual. `scroll: true` leaves a finger's up and down strokes to the page, and
 *              `scroll: "free"` does so too, but not for a stroke that `down` took hold with, unless `down` returns "loose": a
 *              press that may still become a scroll. What a hand is in the middle of belongs in `state.keep`, where `draw` finds it. `state.hands` is true there if hands are allowed at all
 *   dense      the most pixels it is drawn with for each point, 2 by default
 */

export const LARGEST = 4096; // pixels a side of a picture to keep: some phones draw nothing larger
/** The size of a picture on the screen, or as much of it as a film can have. */
export const within = (width, height) => {
  const by = Math.min(1, LARGEST / Math.max(width, height));
  return { width: Math.floor(width * by), height: Math.floor(height * by) };
};

/**
 * A picture drawn with a 2D context: `draw(c, state)`, on `state.w` by `state.h` points. The background is there already. A
 * still is made by the same function on a context that writes SVG, which has the calls listed in draw.js.
 */
export const canvas = (draw, more = {}) => ({
  ...more,
  live(element) {
    const c = element.getContext("2d");
    return {
      draw(state) {
        const [kx, ky] = [element.width / state.w, element.height / state.h];
        c.setTransform(kx, 0, 0, ky, 0, 0);
        c.globalAlpha = 1;
        c.fillStyle = state.theme.paper;
        c.fillRect(0, 0, state.w, state.h);
        begin(c);
        draw(c, state);
      },
      destroy() {},
    };
  },
  still(c, state) {
    begin(c);
    draw(c, state);
  },
});
function begin(c) {
  c.lineJoin = "round";
  c.lineCap = "butt";
  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font = `13px ${SANS}`;
}

/** Pins as words in a still or a film; on a page they are elements over the canvas. */
export function letter(c, pins, { w, h, theme }) {
  c.font = `italic 19px ${SERIF}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = theme.ink;
  for (const { text, at: [x, y] } of pins) if (Math.min(x, y, 1 - x, 1 - y) >= 0) c.fillText(text, x * w, y * h);
}

/** Where a picture is seen from: its own first view, turned by hand or by the page, or straight from above. */
export class Turntable {
  yaw = null;
  pitch = null;
  above = 0; // on the way from 0, the turned view, to 1
  goal = 0;
  constructor({ low = 0.12, high = 1.45 }) {
    Object.assign(this, { low, high });
  }
  turn(dx, dy) {
    if (this.yaw === null || this.above > 0) return false;
    this.yaw += dx;
    this.pitch = Math.min(Math.max(this.pitch + dy, this.low), this.high);
    return true;
  }
  /** Moves on towards the view it is going to. True while it is on the way. */
  advance(seconds) {
    if (this.above === this.goal) return false;
    const step = seconds / 0.7;
    this.above = this.goal > this.above ? Math.min(this.goal, this.above + step) : Math.max(this.goal, this.above - step);
    return true;
  }
  angles(home) {
    this.start ??= home;
    this.yaw ??= home.yaw;
    this.pitch ??= home.pitch;
    const s = this.above * this.above * (3 - 2 * this.above);
    return { yaw: this.yaw * (1 - s) + (home.above ?? 0) * s, pitch: this.pitch * (1 - s) + (Math.PI / 2 - 2e-4) * s, flat: s };
  }
}

/**
 * One of a demo's pictures as SVG text, drawn from a frame with no page and no graphics card. `width` and `height` are in points.
 * `yaw`, `pitch` and `above` turn it as they do a live one.
 */
export function draw(demo, { frame, params, t }, { picture = "stage", width = 640, height = 360, theme, yaw = null, pitch = null, above = 0, slide = null }) {
  const p = demo.pictures[picture];
  const c = new Recorder(`${demo.name}-`);
  const state = { frame, params, t, w: width, h: height, theme, keep: {}, still: true, slide: Boolean(slide), room: 0, ratio: 1 };
  if (p.home) {
    const table = Object.assign(new Turntable(p), { yaw, pitch, above });
    state.home = p.home(width / height, state);
    state.angle = table.angles(state.home);
  }
  taking(slide, () => p.still(c, state));
  return c.svg(width, height, { title: p.label, paper: theme.paper });
}
