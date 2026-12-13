// Poses for figures who are not striking: spectators sitting on a wall or standing about, the reactions they put on
// (cheering, clapping, a facepalm, a yawn, checking a phone, laughing, pointing, a gasp), and a walk and a hop for
// Brad leaving the lawn to clean his shoe. Pure posing: a pose is a function of time, so a reaction can be scrubbed by a
// test and two phones draw the same thing. Joint conventions are lib/figure.js's (degrees, the figure faces +z).
import { V3 } from './kit.js';

/** The reactions a spectator can put on. */
export const REACTIONS = ['idle', 'phone', 'chat', 'cheer', 'clap', 'facepalm', 'yawn', 'laugh', 'point', 'gasp'];

/** World point from the figure's own frame (metres, before its size): x its left, y up from the root, z ahead. */
function local(fig, x, y, z) { return fig.root.localToWorld(V3(x, y, z)); }
/** Put a hand at a point in the figure's frame, the elbow pointing out and down. */
function reach(fig, side, p, out = 0.6) {
  const s = side === 'L' ? 1 : -1, pole = local(fig, s * out, -0.4, -0.3).sub(fig.root.position);
  fig.ik('arm', side, local(fig, ...p), pole);
}
const wave = (t, hz, a = 1) => a * Math.sin(t * hz * Math.PI * 2);

/**
 * The upper body of a reaction: trunk and head angles, and where the hands go (figure frame, relative to the root) or arm
 * angles. t: seconds into the reaction; k: a per-person phase so a crowd does not move as one.
 */
function upper(kind, t, k, seated) {
  const sh = seated ? 0.52 : 1.4, chest = sh - 0.05, face = sh + 0.17;   // shoulder, chest and face heights in the figure frame
  switch (kind) {
    case 'cheer': { const b = Math.abs(wave(t + k, 1.6)) * 4;
      return { spine: [-4 - b, 0, 0], head: [-12, 0, 0], arms: { shoulderL: [168, 18 + wave(t + k, 3.2, 10), 0], shoulderR: [168, 18 - wave(t + k, 3.2, 10), 0], elbowL: [18, 0, 0], elbowR: [18, 0, 0] } }; }
    case 'clap': { const o = 0.05 + Math.abs(wave(t + k, 2.6)) * 0.09;
      return { spine: [6, 0, 0], head: [-4, 0, 0], hands: { L: [o, chest - 0.08, 0.3], R: [-o, chest - 0.08, 0.3] } }; }
    case 'facepalm': return { spine: [14, 0, 0], neck: [18, 0, 0], head: [16, 0, wave(t + k, 0.8, 6)], hands: { R: [0.0, face - 0.02, 0.17] }, arms: { shoulderL: [10, 8, 0], elbowL: [25, 0, 0] } };
    case 'yawn': { const u = Math.min(1, t / 0.8);
      return { spine: [-8 * u, 0, 0], head: [-22 * u, 0, 0], arms: { shoulderL: [60 + 105 * u, 12, 0], shoulderR: [60 + 105 * u, 12, 0], elbowL: [70 - 40 * u, 0, 0], elbowR: [70 - 40 * u, 0, 0] } }; }
    case 'phone': return { spine: [10, 0, 0], neck: [16, 0, 0], head: [22, 0, 0], hands: { L: [0.04, chest - 0.18, 0.28], R: [-0.03, chest - 0.17, 0.29] } };
    case 'laugh': { const r = Math.abs(wave(t + k, 2.4)) * 10;
      return { spine: [10 + r, 0, 0], head: [-14 + r * 0.6, 0, 0], hands: { L: [0.09, chest - 0.3, 0.2], R: [-0.02, face - 0.08, 0.16] } }; }
    case 'point': return { spine: [-2, 8, 0], head: [-4, 10, 0], arms: { shoulderR: [92, 6, 0], elbowR: [4, 0, 0], shoulderL: [15, 10, 0], elbowL: [80, 0, 0] } };
    case 'gasp': return { spine: [-10, 0, 0], head: [-8, 0, 0], hands: { L: [0.04, face - 0.1, 0.16], R: [-0.04, face - 0.1, 0.16] } };
    case 'chat': return { spine: [4, wave(k, 0.1, 14), 0], head: [0, 28 * Math.sign(Math.sin(k * 7) || 1), 0], arms: { shoulderL: [24, 10, 0], shoulderR: [24, 10, 0], elbowL: [70, 0, 0], elbowR: [70, 0, 0] } };
    default: return { spine: [2, 0, 0], head: [4, 0, 0], arms: seated
      ? { shoulderL: [-24, 14, 0], shoulderR: [-24, 14, 0], elbowL: [6, 0, 0], elbowR: [6, 0, 0] }   // leaning back on both hands
      : { shoulderL: [6, 8, 0], shoulderR: [6, 8, 0], elbowL: [12, 0, 0], elbowR: [12, 0, 0] } };
  }
}

/**
 * Pose a spectator. place: { x, z, yaw (degrees, 0 faces +z), ground (the ground under the feet), seat (the height of the
 * ledge they sit on, or null to stand) }. kind: a REACTION; t: seconds into it; k: their own phase (0..1).
 */
export function poseSpectator(fig, { x, z, yaw = 0, ground = 0, seat = null }, kind = 'idle', t = 0, k = 0) {
  const size = fig.size || 1, sitting = seat != null, u = upper(kind, t, k, sitting);
  // seated: the hips on the ledge, thighs level, shins hanging (crossed at the ankle for some); standing: weight on one leg
  const pelvisY = sitting ? (seat - ground + 0.09) / size + 0.04 : 0.95 - (kind === 'cheer' ? Math.abs(wave(t + k, 1.6)) * 0.03 : 0);
  const cross = sitting && k > 0.5;
  const legs = sitting
    ? { hipL: [88, cross ? -4 : 6, 0], hipR: [88, cross ? -2 : 6, 0], kneeL: [cross ? 70 : 86, 0, 0], kneeR: [cross ? 96 : 86, 0, 0], ankleL: [-20, 0, 0], ankleR: [-20, 0, 0] }
    : { hipL: [2, 4, 0], hipR: [-4, 6, 0], kneeL: [4, 0, 0], kneeR: [10, 0, 0] };
  const joints = { pelvis: [sitting ? -6 : 0, 0, sitting ? 0 : 3], spine: u.spine, chest: [u.spine[0] * 0.5, u.spine[1] * 0.5, 0], neck: u.neck || [0, 0, 0], head: u.head, ...legs, ...(u.arms || {}) };
  fig.setFK({ root: [x, pelvisY, z], yaw, joints });
  fig.root.position.y = ground; fig.root.updateMatrixWorld(true);
  if (u.hands) for (const side of ['L', 'R']) if (u.hands[side]) reach(fig, side, u.hands[side]);
  fig.root.updateMatrixWorld(true);
}

/** A step of an ordinary walk, phase ph in cycles (one cycle = two steps). */
export function poseWalk(fig, { x, z, yaw, ground = 0 }, ph) {
  const a = Math.sin(ph * Math.PI * 2), c = Math.cos(ph * Math.PI * 2), bob = Math.abs(c) * 0.025;
  fig.setFK({ root: [x, 0.93 + bob, z], yaw, joints: { pelvis: [4, a * 4, 0], spine: [2, -a * 6, 0], chest: [2, -a * 4, 0],
    hipL: [24 * a, 3, 0], hipR: [-24 * a, 3, 0], kneeL: [8 + 34 * Math.max(0, -c), 0, 0], kneeR: [8 + 34 * Math.max(0, c), 0, 0], ankleL: [6, 0, 0], ankleR: [6, 0, 0],
    shoulderL: [-22 * a, 8, 0], shoulderR: [22 * a, 8, 0], elbowL: [22, 0, 0], elbowR: [22, 0, 0] } });
  fig.root.position.y = ground; fig.root.updateMatrixWorld(true);
}

/**
 * Brad and his shoe: stood on one leg with the right foot up behind him, looking over his shoulder at the sole (look),
 * or hopping away on the left foot (hop: the hop's phase in cycles, null when stood still).
 */
export function poseShoe(fig, { x, z, yaw, ground = 0 }, { hop = null, disgust = 1 } = {}) {
  const h = hop == null ? 0 : Math.abs(Math.sin(hop * Math.PI)) * 0.07;
  fig.setFK({ root: [x, 0.9 + h, z], yaw, joints: { pelvis: [8, -10 * disgust, -4], spine: [10, -14 * disgust, 0], chest: [6, -10 * disgust, 0], neck: [18, -20 * disgust, 0], head: [20, -26 * disgust, -6],
    hipL: [8, 4, 0], kneeL: [14, 0, 0], hipR: [-18, 10, 0], kneeR: [104, 0, 0], ankleR: [-30, 0, 0],
    shoulderL: [40, 62, 0], elbowL: [24, 0, 0], shoulderR: [-30, 30, 0], elbowR: [40, 0, 0] } });
  fig.root.position.y = ground; fig.root.updateMatrixWorld(true);
}
