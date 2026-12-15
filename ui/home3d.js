// The home screen's picture: the player's own character standing in Coop's backyard with a mallet, on the same 3D stage
// the matches use (one WebGL view for the whole app: a phone has little memory for a second one). Built when the menus
// are shown and thrown away when a match starts, which builds its own yard.
import { THREE, grassTexture, mesh, mat } from '../lib/stage.js';
import { Figure, LOOKS } from '../lib/figure.js';
import { disposeTree } from '../lib/scenery.js';
import { buildYard, MOOD } from '../sims/croquet/scene.js';
import { LAWN, WICKETS, WICKET, STAKES, STAKE_R, COLORS, R } from '../sims/croquet/course.js';
import { malletMesh, tintMallet, ballMesh, V3, clamp, lerp, ease } from '../sims/common/kit.js';

/** Where the character stands (lawn frame, metres) and which way they face (degrees; 180 looks back down the lawn at the camera). */
export const SPOT = { x: 0.15, z: 4.6, yaw: 180 };
/**
 * The camera for a window of this shape: level with the character's chest, far enough back to take in the yard. The menus
 * cover the bottom of a phone, so the picture is slid up by `lift` (a share of its height) instead of tilting the camera
 * down, which keeps the sky in it. On a wide window the character stands a little closer and the picture is slid less.
 */
export function homeCamera(aspect = 0.5) {
  const wide = clamp((aspect - 0.6) / 1.0, 0, 1), d = lerp(8.4, 6.2, wide);
  return { pos: [SPOT.x + 0.6, 1.3, SPOT.z - d], target: [SPOT.x, 1.02, SPOT.z], lift: lerp(0.15, 0.04, wide) };
}

/**
 * Put the home scene on the stage. look: the character shown. mallet: { shaft, bands }, the colours of their mallet.
 * still: no idle motion (reduced motion). Returns { setLook(id), setMallet(colors), setStill(on), frame(), dispose() }.
 */
export function createHomeScene(stage, { look = 'polo', still = false, mallet: malletColors = null } = {}) {
  const S = stage.scene, root = new THREE.Group(); root.name = 'home'; S.add(root);
  stage.controls.enabled = false;
  stage.setMood(MOOD);
  const yard = buildYard(); root.add(yard.group);
  const own = new THREE.Group(); root.add(own);   // everything made here (the yard disposes of itself)
  { // the lawn: level here (a match draws its grade), with a skirt that runs down to the yard
    const M = 5, g = new THREE.PlaneGeometry(LAWN.half * 2 + M * 2, LAWN.len + M * 2, 24, 40); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + LAWN.len / 2, out = clamp(Math.hypot(Math.max(0, Math.abs(x) - LAWN.half), Math.max(0, -z, z - LAWN.len)) / M, 0, 1);
      p.setXYZ(i, x, lerp(0, -0.35, ease(out)), z);
    }
    g.computeVertexNormals();
    const t = grassTexture('#6aa946', '#5e9c3d', 10, 0.05); t.repeat.set(4, 7);
    own.add(mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 }), { cast: false, receive: true }));
  }
  const wire = mat(0xf4f3ef, { rough: 0.4, metal: 0.2 });
  for (const w of WICKETS) {
    const g = new THREE.Group(), half = WICKET.width / 2, leg = WICKET.height - half;
    for (const sx of [-1, 1]) { const c = mesh(new THREE.CylinderGeometry(WICKET.wire, WICKET.wire, leg + 0.08, 8), wire); c.position.set(sx * half, leg / 2 - 0.04, 0); g.add(c); }
    const arch = mesh(new THREE.TorusGeometry(half, WICKET.wire, 8, 20, Math.PI), wire); arch.position.y = leg; g.add(arch);
    g.position.set(w.x, 0, w.z); own.add(g);
  }
  for (const id of ['start', 'turn']) {
    const st = STAKES[id], g = new THREE.Group();
    const post = mesh(new THREE.CylinderGeometry(STAKE_R, STAKE_R, 0.46, 12), mat(0xf2ead8, { rough: 0.6 })); post.position.y = 0.23; g.add(post);
    COLORS.slice(0, 4).forEach((c, i) => { const band = mesh(new THREE.CylinderGeometry(STAKE_R + 0.002, STAKE_R + 0.002, 0.045, 12), mat(c.hex, { rough: 0.5 })); band.position.y = 0.42 - i * 0.05; g.add(band); });
    g.position.set(st.x, 0, st.z); own.add(g);
  }
  // a few balls at the character's feet
  [[-0.42, -0.5, 0], [-0.62, -0.38, 1], [0.5, -0.62, 3]].forEach(([dx, dz, c]) => { const b = ballMesh(R, COLORS[c].hex); b.position.set(SPOT.x + dx, R, SPOT.z + dz); own.add(b); });
  const mallet = malletMesh(); tintMallet(mallet, malletColors); own.add(mallet);

  /** @type {Figure|null} */ let fig = null;
  let t = 0, since = 1, disposed = false, lookNow = '', active = true;
  const camAt = V3();
  function pose() {
    if (!fig) return;
    const k = fig.size || 1, sway = Math.sin(t * 0.55) * 1.2, breath = Math.sin(t * 1.5);
    // weight on the left leg, the right hand resting on the mallet, the left hand on the hip
    fig.setFK({ root: [SPOT.x, 0.945 + breath * 0.002, SPOT.z], yaw: SPOT.yaw + sway * 0.6, joints: {
      pelvis: [0, 0, 3 + sway * 0.4], spine: [2 + breath * 0.6, -3, -2], chest: [1 + breath * 0.7, -2, 0],
      hipL: [2, 4, 0], hipR: [-5, 9, 0], kneeL: [3, 0, 0], kneeR: [12, 0, 0],
      shoulderL: [8, 30, 0], elbowL: [80, 0, 0], shoulderR: [14, 14, 0], elbowR: [20, 0, 0] } });
    fig.root.position.y = 0; fig.root.updateMatrixWorld(true);
    const W = (x, y, z) => fig.root.localToWorld(V3(x, y, z));
    const out = side => W((side === 'L' ? 1 : -1) * 0.7, -0.4, -0.35).sub(fig.root.position);
    // the mallet stands on its head beside the right foot, leaning in to the hand
    const tip = W(-0.36 / k, 0.036 / k, 0.2 / k), top = W(-0.3 / k, 0.036 / k + 0.9 / k, 0.13 / k);
    const y = top.clone().sub(tip).normalize(), x = V3(1, 0, 0).applyQuaternion(fig.root.quaternion), z = V3().crossVectors(x, y).normalize();
    mallet.position.copy(tip); mallet.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V3().crossVectors(y, z), y, z));
    fig.ik('arm', 'R', tip.clone().addScaledVector(y, 0.86), out('R'));
    fig.ik('arm', 'L', W(0.2, 1.0, 0.03), W(0.9, 0.1, -0.5).sub(fig.root.position));
    camAt.copy(stage.camera.position); camAt.y = 1.6;
    fig.lookAt(camAt, 0.45);
    fig.root.updateMatrixWorld(true);
  }
  function setLook(id) {
    if (disposed || id === lookNow || !LOOKS[id]) return;
    if (fig) { own.remove(fig.root); disposeTree(fig.root); }
    lookNow = id; fig = new Figure({ look: id }); own.add(fig.root);
    fig.setGrip('R', 0.85); fig.setGrip('L', 0.25);
    pose(); stage.invalidate(3);
  }
  /** Point the camera for the window as it is now (called when it changes shape). */
  function frame() {
    if (disposed) return;
    const w = stage.host.clientWidth || 1, h = stage.host.clientHeight || 1, c = homeCamera(w / h);
    stage.goTo(c, { instant: true }); stage.camera.setViewOffset(w, h, 0, Math.round(h * c.lift), w, h); stage.shadowFocus(V3(SPOT.x, 0, SPOT.z), 4); stage.invalidate(3);
  }
  setLook(look); frame();
  const onResize = () => { stage.resize(); frame(); }; window.addEventListener('resize', onResize);
  // the idle: a slow sway and breath, drawn about 30 times a second and only while the menus are on screen
  const off = stage.onFrame(dt => {
    if (disposed || still || !active || document.hidden) return;
    t += dt; since += dt; if (since < 1 / 30) return;
    since = 0; pose(); stage.invalidate(1);
  });
  return {
    setLook, frame,
    /** The idle runs only while it can be seen (the Play screen): a screen of cards over it leaves the picture still, which spares the battery. */
    setActive(on) { active = !!on; },
    /** The colours of the mallet in the character's hand: { shaft, bands }, or null for the stock one. */
    setMallet(colors) { if (disposed) return; tintMallet(mallet, colors); stage.invalidate(2); },
    /** Stop or start the idle sway (the Reduce motion setting). */
    setStill(on) { still = !!on; },
    get look() { return lookNow; },
    dispose() {
      if (disposed) return; disposed = true;
      off(); window.removeEventListener('resize', onResize);
      stage.camera.clearViewOffset(); S.remove(root); disposeTree(own); yard.dispose(); stage.resetMood();
    },
  };
}
