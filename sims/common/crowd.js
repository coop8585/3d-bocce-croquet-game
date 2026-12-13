// Spectators who watch from the walls and react to the play: a cheer for a wicket, a groan for a miss, a laugh when
// Brad steps in it. Each is a simplified figure (Figure.simplify: about 9 draw calls, no shadow) posed by react.js.
// They hold still between reactions, so an idle lawn costs no frames: only a reaction asks the stage to draw.
import { Figure } from '../../lib/figure.js';
import { poseSpectator } from './react.js';

/** What each kind of moment makes people do (a reaction is picked per person from the list, by their seat). */
const MOODS = {
  great: ['cheer', 'clap', 'clap', 'cheer', 'point', 'clap'],
  bank: ['point', 'gasp', 'clap', 'point', 'gasp', 'clap'],
  miss: ['facepalm', 'yawn', 'phone', 'facepalm', 'laugh', 'yawn'],
  laugh: ['laugh', 'point', 'gasp', 'laugh', 'facepalm', 'laugh'],
  win: ['cheer', 'cheer', 'clap', 'cheer', 'cheer', 'clap'],
};
/** How they pass the time: their pose between reactions, by seat. */
const RESTING = ['idle', 'phone', 'chat', 'idle', 'chat', 'idle'];
const HOLD = 2.6;   // seconds a reaction lasts

export class Crowd {
  /**
   * @param {any} parent the group to add them to
   * @param {{x:number,z:number,yaw:number,ground?:number,seat?:number|null,look:string}[]} seats where each one is and who
   */
  constructor(parent, seats) {
    this.people = seats.map((p, i) => {
      const fig = new Figure({ look: p.look }).simplify(); parent.add(fig.root);
      const o = { fig, place: p, k: ((i * 0.618) % 1), rest: RESTING[i % RESTING.length], kind: '', t: 0, left: 0 };
      poseSpectator(fig, p, o.rest, 0, o.k);
      return o;
    });
  }
  /** Everyone reacts to a moment: 'great', 'bank', 'miss', 'laugh' or 'win'. */
  react(mood) {
    const list = MOODS[mood]; if (!list) return;
    this.people.forEach((o, i) => { o.kind = list[i % list.length]; o.t = 0; o.left = HOLD + (i % 3) * 0.25; });
  }
  /** Advance the reactions; true while anyone is still moving (the stage has to keep drawing). */
  tick(dt) {
    let busy = false;
    for (const o of this.people) {
      if (!o.kind) continue;
      o.t += dt; o.left -= dt;
      if (o.left <= 0) { o.kind = ''; poseSpectator(o.fig, o.place, o.rest, 0, o.k); }
      else poseSpectator(o.fig, o.place, o.kind, o.t, o.k);
      busy = true;
    }
    return busy;
  }
  get busy() { return this.people.some(o => o.kind); }
  dispose() {
    for (const { fig } of this.people) { fig.root.removeFromParent(); fig.root.traverse(n => { const m = /** @type {any} */ (n); if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    this.people = [];
  }
}
