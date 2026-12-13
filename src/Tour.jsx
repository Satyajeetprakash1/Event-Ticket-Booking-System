import React, { useEffect, useRef, useState } from "react";
import * as T from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const accents = [0x806cf9, 0xfca94d, 0x48c8ba, 0xee648c];
function build(scene, type, id, state, start, selected) {
  const field = type === "ground",
    arena = type === "stadium",
    accent = accents[id % 4];
  const shell = new T.Group();
  const batches = new Map();
  const chairs = [];
  const cube = new T.BoxGeometry(),
    round = new T.CylinderGeometry(1, 1, 1, 28),
    pine = new T.ConeGeometry(1, 1, 9);
  function part(
    shape,
    x,
    y,
    z,
    w,
    h,
    d,
    color,
    yaw = 0,
    group = scene,
    seat = null,
  ) {
    const key = (seat ? "seat" : group.uuid) + shape.uuid;
    if (!batches.has(key)) batches.set(key, { shape, group, items: [] });
    const transform = new T.Object3D();
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.y = yaw;
    transform.updateMatrix();
    batches.get(key).items.push({ matrix: transform.matrix, color, seat });
  }
  function box(...args) {
    part(cube, ...args);
  }
  scene.add(shell);
  const dark = 0x202343,
    white = 0xe0e6ff;
  part(round, 0, -0.48, 0, 29, 0.75, 25, field ? 0x468460 : 0x515973);
  part(round, 0, -0.05, 0, 21, 0.16, 18, field ? 0x74b778 : 0x848992);
  for (let i = 0; i < 40; i++) {
    const a = (i * 2 * Math.PI) / 40;
    const x = Math.sin(a) * 23,
      z = Math.cos(a) * 20;
    const h = 1.7 + ((i * 17) % 7) / 4;
    box(x, h / 3, z, 0.23, h, 0.23, 0x745346);
    part(pine, x, h, z, 1, h * 1.3, 1, i % 2 ? 0x2d7160 : 0x245957);
  }
  if (arena) {
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24;
      const x = Math.sin(a),
        z = Math.cos(a);
      for (let j = 0; j < 5; j++) {
        const r = 10 + j * 1.18;
        box(
          x * r,
          j * 0.49 + 0.25,
          z * r,
          2.25,
          0.68 + j * 0.98,
          1.3,
          i % 6 === 0 ? white : j % 2 ? accent : 0x3f4685,
          a,
        );
      }
      box(
        x * 16.6,
        3.1,
        z * 16.6,
        2.2,
        6.2,
        0.45,
        i % 4 ? 0x474e7f : accent,
        a,
        shell,
      );
      box(x * 15.9, 6.3, z * 15.9, 2.35, 0.35, 3.5, white, a);
    }
  } else if (!field) {
    box(0, 4, -10, 23, 8, 0.5, dark);
    for (const sign of [-1, 1]) {
      box(sign * 11, 4, 0, 0.5, 8, 20, dark);
      for (let z = -9; z < 10; z += 3)
        box(sign * 10.7, 4, z, 0.15, 7, 0.25, accent);
    }
    box(0, 8.25, 0, 23, 0.55, 21, white, 0, shell);
    box(0, 4, 10, 22, 8, 0.5, 0x394165, 0, shell);
    for (let x = -10; x <= 10; x += 2)
      box(x, 4, 10.3, 1.55, 6, 0.18, x === 0 ? accent : 0x9ed9eb, 0, shell);
    box(0, 3.7, 11.4, 9, 0.3, 3, accent, 0, shell);
  }
  box(0, 0.13, 0, 17, 0.18, 18, field ? 0x83c282 : 0x353650);
  // Raised performance deck, illuminated backdrop and speaker towers.
  box(0, 0.74, -6.8, 14, 1, 4, dark);
  box(0, 3.1, -8.5, 13, 4.4, 0.42, 0x14162b);
  box(0, 3.25, -8.18, 9, 3.12, 0.12, accent);
  for (let i = -13; i <= 13; i++)
    box(
      i * 0.31,
      3.25,
      -8.04,
      0.15,
      0.2 + Math.abs(Math.cos(i * 0.74)) * 1.95,
      0.1,
      white,
    );
  for (let s of [-1, 1]) {
    box(6.7 * s, 3.2, -6, 0.42, 5.8, 0.42, dark);
    box(5.6 * s, 2.5, -5.4, 1.1, 2.6, 1, dark);
    for (let i = 0; i < 5; i++)
      box(6.8 * s, 0.27, i * 2 - 2, 0.14, 0.1, 1.75, accent);
  }
  box(0, 6, -6, 14, 0.38, 0.5, dark);
  for (let i = -5; i <= 5; i++)
    box(i * 1.15, 5.75, -5.85, 0.48, 0.3, 0.4, i % 2 ? accent : 0xffec90);
  if (field) {
    for (let i = 0; i < 3; i++)
      box(0, 0.245, i * 4 - 1.7, 12, 0.05, 3.65, i % 2 ? 0x57a474 : 0x62ae7a);
    for (let side of [-1, 1])
      for (let z = -4; z < 10; z += 4) {
        box(side * 10, 1, z, 2.8, 2, 2.8, white);
        part(pine, side * 10, 2.65, z, 2.45, 1.6, 2.45, accent);
      }
    for (let i = 0; i < 60; i++) {
      const x = ((i % 10) - 4.5) * 1.12 + Math.sin(i * 49) * 0.27,
        z = Math.floor(i / 10) * 1.78 - 2.9 + Math.cos(i * 3.8) * 0.53;
      part(round, x, 0.59, z, 0.14, 0.65, 0.14, i % 3 ? dark : accent);
      part(round, x, 1, z, 0.12, 0.21, 0.12, 0xffce9c);
    }
  } else {
    const taken = new Set(state.taken);
    for (let row = 0; row < 8 && start + row * 10 < state.capacity; row++) {
      const h = row * (arena ? 0.46 : 0.21);
      const z = -2.8 + row * 1.42;
      box(0, 0.25 + h / 2, z, 12.6, h + 0.18, 1.42, 0x515575);
      for (let col = 0; col < 10; col++) {
        const seat = start + row * 10 + col + 1;
        if (seat > state.capacity) break;
        const x = (col - 4.5) * 1.08 + (col < 5 ? -0.58 : 0.58);
        const color = taken.has(seat)
          ? 0x777889
          : selected.includes(seat)
            ? 0xb6ff47
            : accent;
        box(x, h + 0.62, z, 0.88, 0.42, 0.82, color, 0, scene, seat);
        box(x, h + 1, z + 0.36, 0.89, 0.94, 0.21, color, 0, scene, seat);
      }
    }
  }
  const material = new T.MeshStandardMaterial({ roughness: 0.68 });
  for (const { shape, group, items } of batches.values()) {
    const mesh = new T.InstancedMesh(shape, material, items.length);
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, new T.Color(color));
    });
    if (items[0].seat) {
      mesh.userData.ids = items.map((x) => x.seat);
      chairs.push(mesh);
    }
    group.add(mesh);
  }
  return {
    shell,
    chairs,
    dispose() {
      scene.traverse((obj) => {
        if (obj.isInstancedMesh) obj.dispose();
      });
      for (const g of [cube, round, pine]) g.dispose();
      material.dispose();
    },
  };
}

export default function Tour({ event, state, selected, choose, start }) {
  const holder = useRef(),
    control = useRef();
  const repaint = useRef(),
    occupied = useRef(new Set());
  const [view, setView] = useState("Inside"),
    [failed, fail] = useState(false);
  const type = event.venue_type;
  useEffect(() => {
    const node = holder.current;
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true });
    } catch {
      fail(true);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    const canvas = renderer.domElement;
    node.appendChild(canvas);
    const camera = new T.PerspectiveCamera(49, 1, 0.1, 150);
    const scene = new T.Scene();
    scene.background = new T.Color(0xadbfe5);
    scene.add(new T.HemisphereLight(0xf0f6ff, 0xc6a8ff, 1.8));
    const sun = new T.DirectionalLight(0xffedd9, 2.1);
    sun.position.set(8, 16, 5);
    scene.add(sun);
    const model = build(scene, type, event.id, state, start, selected);
    const orbit = new OrbitControls(camera, canvas);
    orbit.maxPolarAngle = Math.PI * 0.494;
    orbit.minDistance = 2;
    orbit.maxDistance = 65;
    const render = () => renderer.render(scene, camera);
    repaint.current = (taken, selection) => {
      occupied.current = new Set(taken);
      for (const mesh of model.chairs) {
        mesh.userData.ids.forEach((id, index) => {
          const color = occupied.current.has(id)
            ? 0x777889
            : selection.includes(id)
              ? 0xb6ff47
              : accents[event.id % 4];
          mesh.setColorAt(index, new T.Color(color));
        });
        mesh.instanceColor.needsUpdate = true;
      }
      render();
    };
    orbit.addEventListener("change", render);
    const resize = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = node;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    });
    resize.observe(node);
    let frame;
    function move(name, animate = true) {
      cancelAnimationFrame(frame);
      model.shell.visible = name === "Outside";
      const height = type === "stadium" ? 5 : type === "ground" ? 1.75 : 3;
      const [pos, target] = {
        Inside: [
          [5, 12, 16],
          [0, 1, 0],
        ],
        Outside: [
          [25, 19, 30],
          [0, 1, 0],
        ],
        Audience: [
          [0, height, 7],
          [0, 3, -7],
        ],
        Stage: [
          [0, 3.6, -5],
          [0, 1, 5],
        ],
      }[name];
      const from = camera.position.clone(),
        focus = orbit.target.clone(),
        begin = performance.now();
      const duration =
        animate && !matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 620
          : 0;
      function tick() {
        const t = duration
          ? Math.min(1, (performance.now() - begin) / duration)
          : 1;
        const k = t * t * (3 - 2 * t);
        camera.position.lerpVectors(from, new T.Vector3(...pos), k);
        orbit.target.lerpVectors(focus, new T.Vector3(...target), k);
        orbit.update();
        render();
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      tick();
    }
    control.current = move;
    move(view, false);
    let down;
    canvas.onpointerdown = (e) => {
      cancelAnimationFrame(frame);
      down = [e.clientX, e.clientY];
    };
    canvas.onclick = (e) => {
      if (
        !down ||
        model.shell.visible ||
        Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
      )
        return;
      const ray = new T.Raycaster();
      ray.setFromCamera(
        {
          x: (2 * e.offsetX) / canvas.clientWidth - 1,
          y: 1 - (2 * e.offsetY) / canvas.clientHeight,
        },
        camera,
      );
      const hit = ray.intersectObjects(model.chairs)[0];
      if (!hit) return;
      const id = hit.object.userData.ids[hit.instanceId];
      if (!occupied.current.has(id))
        choose((prev) =>
          prev.includes(id) ? prev.filter((n) => n !== id) : [...prev, id],
        );
    };
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      orbit.dispose();
      model.dispose();
      renderer.dispose();
      canvas.remove();
      control.current = null;
      repaint.current = null;
    };
  }, [event.id, type, state.capacity, start]);
  useEffect(() => {
    repaint.current?.(state.taken, selected);
  }, [state, selected, start]);
  return (
    <div className="tour">
      <div className="cameras">
        {["Inside", "Outside", "Audience", "Stage"].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={view === name}
            onClick={() => {
              setView(name);
              control.current?.(name);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="viewport" ref={holder}>
        {failed && (
          <p>
            Enable WebGL for the tour. Booking is available in the selector.
          </p>
        )}
      </div>
      <p>3D simulation · Drag to look around, scroll or pinch to zoom.</p>
    </div>
  );
}
