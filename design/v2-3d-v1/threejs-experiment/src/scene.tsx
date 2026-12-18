// The 2.0 look, take 2: a lamp-lit card room seen from your chair.
// Real scale (1 unit = 1 m). Characters crowd a round table close to the
// camera; the room behind them falls into warm, out-of-focus darkness; one
// brass lamp does the lighting, and bloom, depth of field, grain and a
// vignette finish the frame. The flat UI sits on top in main.tsx.
import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Environment, Html, Lightformer, Sparkles } from "@react-three/drei";
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import * as THREE from "three";
import type { Seat } from "./textures";

export type Screen = "lobby" | "role" | "talk" | "vote" | "verdict" | "cards";

export type Assets = {
  felt: THREE.Texture;
  floor: THREE.Texture;
  back: THREE.Texture;
  envelope: THREE.Texture;
  role: THREE.Texture;
  verdict: THREE.Texture;
  placards: THREE.Texture[];
  cast: { tex: THREE.Texture; aspect: number }[];
  hand: THREE.Texture[];
};

const R = 1.3; // table radius
const TOP = 0.78; // felt height
const YOU = new THREE.Vector3(0, 1.3, 2.4);

/** Seats around the far half; 270° faces you. */
// Staged like a theatre: everyone sits on the far side, shoulder to shoulder,
// at slightly different depths so heads overlap the way Astra drew them.
const SEAT_DEG = [236, 253, 270, 287, 304];
const SEAT_R = [1.52, 1.66, 1.76, 1.64, 1.54];
export function seatAt(i: number, r = SEAT_R[i]) {
  const t = (SEAT_DEG[i] * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(t) * r, 0, Math.sin(t) * r);
}

type Shot = { pos: [number, number, number]; look: [number, number, number]; focus: [number, number, number] };
function shotFor(screen: Screen, caught: number): Shot {
  switch (screen) {
    case "lobby":
      return { pos: [0, 2.25, 4.1], look: [0, 1.0, -0.6], focus: [0, 1.15, -1.5] };
    case "role":
      return { pos: [0, 1.42, 2.25], look: [0, 0.9, 0.6], focus: [0, 1.15, 1.45] };
    case "talk":
      return { pos: [0, 1.42, 2.6], look: [0, 1.16, -1.1], focus: [0, 1.2, -1.6] };
    case "vote":
      return { pos: [0, 2.05, 3.0], look: [0, 0.9, -0.6], focus: [0, 1.0, -1.0] };
    case "verdict": {
      const c = seatAt(caught);
      return { pos: [c.x * 0.3, 1.4, 2.5], look: [c.x * 0.8, 1.15, c.z * 0.75], focus: [c.x, 1.2, c.z] };
    }
    case "cards":
      return { pos: [0, 1.45, 2.45], look: [0, 1.02, 0.7], focus: [0, 1.1, 1.55] };
  }
}

const damp = THREE.MathUtils.damp;
function dampV(v: THREE.Vector3, to: THREE.Vector3, k: number, dt: number) {
  v.set(damp(v.x, to.x, k, dt), damp(v.y, to.y, k, dt), damp(v.z, to.z, k, dt));
}
function dampE(e: THREE.Euler, to: THREE.Euler, k: number, dt: number) {
  e.set(damp(e.x, to.x, k, dt), damp(e.y, to.y, k, dt), damp(e.z, to.z, k, dt));
}

/** A handheld camera: eases between shots and never quite stops moving. */
function Rig({
  screen,
  caught,
  focus,
  dof,
}: {
  screen: Screen;
  caught: number;
  focus: THREE.Vector3;
  dof: React.RefObject<DepthOfFieldEffect | null>;
}) {
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 1, -0.5));
  const pos = useMemo(() => new THREE.Vector3(), []);
  const tgt = useMemo(() => new THREE.Vector3(), []);
  const f = useMemo(() => new THREE.Vector3(), []);
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = size.width / size.height < 1 ? 46 : 34;
    cam.near = 0.05;
    cam.updateProjectionMatrix();
  }, [camera, size]);
  useFrame((s, dt) => {
    const shot = shotFor(screen, caught);
    const aspect = size.width / size.height;
    const k = aspect < 0.46 ? 0.46 / aspect : 1;
    tgt.set(...shot.look);
    pos.set(...shot.pos).sub(tgt).multiplyScalar(k).add(tgt);
    const t = s.clock.elapsedTime;
    pos.x += Math.sin(t * 0.37) * 0.025 + Math.sin(t * 1.1) * 0.004;
    pos.y += Math.sin(t * 0.29) * 0.018;
    dampV(camera.position, pos, 2.2, dt);
    dampV(look.current, tgt, 2.2, dt);
    camera.lookAt(look.current);
    dampV(focus, f.set(...shot.focus), 3, dt);
    // The wrapper copies `target` once, so set the focus distance ourselves.
    if (dof.current) dof.current.cocMaterial.worldFocusDistance = camera.position.distanceTo(focus);
  });
  return null;
}

// ---------------------------------------------------------------- materials

const brass = new THREE.MeshPhysicalMaterial({ color: "#d2a453", metalness: 1, roughness: 0.28, clearcoat: 0.3, envMapIntensity: 1.8 });
const gold = new THREE.MeshPhysicalMaterial({ color: "#f0c25a", metalness: 1, roughness: 0.25, envMapIntensity: 2.4 });
const mahogany = new THREE.MeshPhysicalMaterial({ color: "#4a2414", roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.18 });
const darkWood = new THREE.MeshStandardMaterial({ color: "#2b1810", roughness: 0.55 });
const panel = new THREE.MeshStandardMaterial({ color: "#1c3326", roughness: 0.75 });
const panelDark = new THREE.MeshStandardMaterial({ color: "#142519", roughness: 0.8 });

// ---------------------------------------------------------------- the room

function Books({ x, z, w, rows, seed, rotY = 0 }: { x: number; z: number; w: number; rows: number; seed: number; rotY?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const books = useMemo(() => {
    const out: { p: THREE.Vector3; s: THREE.Vector3; c: THREE.Color; r: number }[] = [];
    const cols = ["#5b1f1c", "#3c2a18", "#2e3d25", "#6b4a22", "#7b2d26", "#24301f", "#8c6a3a", "#3a1f2a", "#c9b48a"];
    let rnd = seed * 9301;
    const rand = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
    for (let r = 0; r < rows; r++) {
      let cx = -w / 2 + 0.04;
      while (cx < w / 2 - 0.06) {
        const bw = 0.035 + rand() * 0.045;
        const bh = 0.24 + rand() * 0.12;
        const gap = rand() < 0.08 ? 0.12 : 0.004;
        out.push({
          p: new THREE.Vector3(cx + bw / 2, 0.42 + r * 0.42 + bh / 2, 0),
          s: new THREE.Vector3(bw, bh, 0.2),
          c: new THREE.Color(cols[Math.floor(rand() * cols.length)]).multiplyScalar(0.7 + rand() * 0.5),
          r: rand() < 0.06 ? 0.25 : 0,
        });
        cx += bw + gap;
      }
    }
    return out;
  }, [rows, seed, w]);
  useEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    books.forEach((b, i) => {
      q.setFromEuler(new THREE.Euler(0, 0, b.r));
      m.compose(b.p, q, b.s);
      ref.current!.setMatrixAt(i, m);
      ref.current!.setColorAt(i, b.c);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [books]);
  return (
    <group position={[x, 0, z]} rotation-y={rotY}>
      <mesh position={[0, 1.45, -0.14]} material={darkWood}>
        <boxGeometry args={[w + 0.12, 2.9, 0.06]} />
      </mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[(sd * (w + 0.06)) / 2, 1.45, -0.02]} material={mahogany}>
          <boxGeometry args={[0.06, 2.9, 0.3]} />
        </mesh>
      ))}
      {Array.from({ length: rows + 1 }, (_, r) => (
        <mesh key={r} position={[0, 0.4 + r * 0.42, -0.02]} material={mahogany}>
          <boxGeometry args={[w, 0.03, 0.3]} />
        </mesh>
      ))}
      <instancedMesh ref={ref} args={[undefined, undefined, books.length]}>
        <boxGeometry />
        <meshStandardMaterial roughness={0.7} />
      </instancedMesh>
    </group>
  );
}

function Sconce({ x, y, z, rotY = 0 }: { x: number; y: number; z: number; rotY?: number }) {
  const l = useRef<THREE.PointLight>(null);
  useFrame((s) => {
    if (l.current) l.current.intensity = 1.6 + Math.sin(s.clock.elapsedTime * 7.3 + x) * 0.06;
  });
  return (
    <group position={[x, y, z]} rotation-y={rotY}>
      <mesh material={brass} position={[0, -0.12, 0.04]}>
        <cylinderGeometry args={[0.03, 0.05, 0.14, 16]} />
      </mesh>
      <mesh position={[0, 0.02, 0.1]} rotation-x={0.25}>
        <coneGeometry args={[0.13, 0.22, 6, 1, true]} />
        <meshStandardMaterial color="#ffd89a" emissive="#ffb84d" emissiveIntensity={4} side={THREE.DoubleSide} />
      </mesh>
      <pointLight ref={l} position={[0, 0.05, 0.25]} color="#ffb86a" distance={3.2} decay={1.8} />
    </group>
  );
}

function Room({ floor }: { floor: THREE.Texture }) {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial map={floor} roughness={0.55} color="#8a6a50" />
      </mesh>
      <mesh position={[0, 2, -3.6]} material={panel}>
        <planeGeometry args={[9, 4]} />
      </mesh>
      <mesh position={[0, 0.55, -3.58]} material={panelDark}>
        <boxGeometry args={[9, 1.1, 0.04]} />
      </mesh>
      <mesh position={[0, 1.12, -3.56]} material={mahogany}>
        <boxGeometry args={[9, 0.05, 0.06]} />
      </mesh>
      {Array.from({ length: 9 }, (_, k) => (
        <mesh key={k} position={[-4 + k, 2.35, -3.58]} material={panelDark}>
          <boxGeometry args={[0.7, 1.7, 0.02]} />
        </mesh>
      ))}
      <group position={[0, 0, -3.55]}>
        <mesh position={[0, 1.2, 0]}>
          <planeGeometry args={[1.2, 2.4]} />
          <meshStandardMaterial color="#050605" />
        </mesh>
        <mesh position={[0, 2.4, 0]}>
          <circleGeometry args={[0.6, 32, 0, Math.PI]} />
          <meshStandardMaterial color="#050605" />
        </mesh>
        <mesh position={[0, 2.4, 0.02]} material={mahogany}>
          <torusGeometry args={[0.66, 0.06, 12, 40, Math.PI]} />
        </mesh>
        {[-0.66, 0.66].map((x) => (
          <mesh key={x} position={[x, 1.2, 0.02]} material={mahogany}>
            <boxGeometry args={[0.12, 2.4, 0.08]} />
          </mesh>
        ))}
      </group>
      <Books x={-2.2} z={-3.42} w={2.0} rows={6} seed={3} />
      <Books x={2.2} z={-3.42} w={2.0} rows={6} seed={7} />
      <Books x={-3.4} z={-1.2} w={2.6} rows={6} seed={11} rotY={Math.PI / 2} />
      <Books x={3.4} z={-1.2} w={2.6} rows={6} seed={13} rotY={-Math.PI / 2} />
      <mesh position={[-3.55, 2, 0]} rotation-y={Math.PI / 2} material={panel}>
        <planeGeometry args={[8, 4]} />
      </mesh>
      <mesh position={[3.55, 2, 0]} rotation-y={-Math.PI / 2} material={panel}>
        <planeGeometry args={[8, 4]} />
      </mesh>
      <Sconce x={-0.95} y={2.15} z={-3.55} />
      <Sconce x={0.95} y={2.15} z={-3.55} />
      <Sconce x={-3.5} y={2.1} z={0.6} rotY={Math.PI / 2} />
      <Sconce x={3.5} y={2.1} z={0.6} rotY={-Math.PI / 2} />
    </group>
  );
}

// ---------------------------------------------------------------- lamp & table

function Lamp() {
  const g = useRef<THREE.Group>(null);
  const spot = useRef<THREE.SpotLight>(null);
  const shade = useMemo(() => {
    const pts = [
      [0.04, 0.32],
      [0.07, 0.3],
      [0.12, 0.22],
      [0.3, 0.1],
      [0.44, 0.02],
      [0.47, 0],
      [0.46, -0.015],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 64);
  }, []);
  useEffect(() => {
    if (spot.current) spot.current.target.position.set(0, TOP, -0.5);
  }, []);
  useFrame((s) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    g.current.rotation.z = Math.sin(t * 0.55) * 0.02;
    g.current.rotation.x = Math.sin(t * 0.41) * 0.012;
    if (spot.current) spot.current.target.updateMatrixWorld();
  });
  return (
    <group ref={g} position={[0, 3.6, -0.15]}>
      <mesh position={[0, -0.8, 0]}>
        <cylinderGeometry args={[0.008, 0.008, 1.6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <group position={[0, -1.6, 0]} scale={0.8}>
        <mesh geometry={shade} material={brass} castShadow />
        <mesh geometry={shade} scale={0.985}>
          <meshStandardMaterial color="#f3e1b8" emissive="#ffcf86" emissiveIntensity={1.4} side={THREE.BackSide} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <sphereGeometry args={[0.07, 24, 16]} />
          <meshBasicMaterial color={[6, 5, 3.4]} toneMapped={false} />
        </mesh>
        <spotLight
          ref={spot}
          position={[0, 0.02, 0]}
          angle={0.95}
          penumbra={0.75}
          intensity={26}
          distance={6}
          decay={1.5}
          color="#ffd59a"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0003}
          shadow-radius={6}
        />
      </group>
    </group>
  );
}

function CoinStack({ x, z, n, rot = 0 }: { x: number; z: number; n: number; rot?: number }) {
  return (
    <group position={[x, TOP, z]} rotation-y={rot}>
      {Array.from({ length: n }, (_, i) => (
        <mesh
          key={i}
          material={gold}
          position={[Math.sin(i * 2.1) * 0.004, 0.006 + i * 0.0115, Math.cos(i * 1.3) * 0.004]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[0.034, 0.034, 0.011, 32]} />
        </mesh>
      ))}
    </group>
  );
}

function Ashtray() {
  const geo = useMemo(() => {
    const pts = [
      [0, 0],
      [0.15, 0],
      [0.17, 0.02],
      [0.17, 0.04],
      [0.15, 0.045],
      [0.12, 0.02],
      [0, 0.018],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    return new THREE.LatheGeometry(pts, 48);
  }, []);
  return <mesh geometry={geo} material={brass} position={[0, TOP, -0.15]} castShadow receiveShadow />;
}

function Table({ felt }: { felt: THREE.Texture }) {
  return (
    <group>
      <mesh position={[0, TOP - 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[R, R, 0.06, 96]} />
        <meshStandardMaterial map={felt} roughness={1} color="#6f9a6d" />
      </mesh>
      <mesh position={[0, TOP + 0.005, 0]} rotation-x={Math.PI / 2} material={mahogany} castShadow receiveShadow>
        <torusGeometry args={[R + 0.04, 0.065, 24, 128]} />
      </mesh>
      <mesh position={[0, TOP - 0.1, 0]} material={mahogany}>
        <cylinderGeometry args={[R + 0.08, R - 0.05, 0.14, 96]} />
      </mesh>
      <mesh position={[0, TOP / 2 - 0.1, 0]} material={darkWood}>
        <cylinderGeometry args={[0.18, 0.4, TOP - 0.2, 32]} />
      </mesh>
      <Ashtray />
      <CoinStack x={-0.32} z={0.15} n={7} />
      <CoinStack x={-0.25} z={0.24} n={4} />
      <CoinStack x={0.36} z={0.05} n={9} />
      <CoinStack x={0.3} z={-0.55} n={5} />
      {SEAT_DEG.map((_, i) => {
        const p = seatAt(i, 1.0);
        return <CoinStack key={i} x={p.x + 0.12} z={p.z + 0.06} n={3 + ((i * 5) % 6)} rot={i} />;
      })}
      <CoinStack x={0.42} z={0.95} n={6} />
      <CoinStack x={0.52} z={0.88} n={3} />
    </group>
  );
}

// ---------------------------------------------------------------- characters

/**
 * A seated character cut-out, hands on the rim, turned to your chair.
 * Everyone breathes and sways a little; whoever has the spotlight (the
 * speaker, the caught Imposter, your pick) leans in and is lit, the rest
 * drop back into the shade.
 */
function Character({
  i,
  tex,
  aspect,
  name,
  note,
  focus,
  dim,
  tone,
}: {
  i: number;
  tex: THREE.Texture;
  aspect: number;
  name: string;
  note?: string;
  focus: boolean;
  dim: boolean;
  tone: string;
}) {
  const g = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const key = useRef<THREE.PointLight>(null);
  const base = useMemo(() => seatAt(i), [i]);
  const yaw = useMemo(() => Math.atan2(YOU.x - base.x, YOU.z - base.z), [base]);
  const H = 0.86;
  const W = H / aspect;
  const lean = useMemo(() => new THREE.Vector3(), []);
  useFrame((s, dt) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime + i * 1.7;
    g.current.rotation.z = Math.sin(t * 0.5) * 0.018 + Math.sin(t * 1.3) * 0.004;
    g.current.scale.y = 1 + Math.sin(t * 1.5) * 0.007;
    lean.set(0, 0, focus ? 0.12 : 0);
    dampV(g.current.position, lean, 4, dt);
    if (mat.current) {
      mat.current.emissiveIntensity = damp(mat.current.emissiveIntensity, focus ? 0.4 : dim ? 0.14 : 0.24, 4, dt);
      mat.current.color.setScalar(damp(mat.current.color.r, dim ? 0.72 : 1, 4, dt));
    }
    if (key.current) key.current.intensity = damp(key.current.intensity, focus ? 1.8 : 0, 4, dt);
  });
  return (
    <group position={[base.x, TOP - 0.035, base.z]} rotation-y={yaw}>
      <group ref={g}>
        <mesh position={[0, H / 2, 0]}>
          <planeGeometry args={[W, H]} />
          <meshStandardMaterial
            ref={mat}
            map={tex}
            transparent
            alphaTest={0.5}
            roughness={0.9}
            emissive="#ffe2bf"
            emissiveMap={tex}
            emissiveIntensity={0.2}
          />
        </mesh>
        {name && <Html position={[0, H + 0.05, 0]} center distanceFactor={2.4} zIndexRange={[10, 0]} pointerEvents="none">
          <div className={`m-tag ${focus ? "on" : ""} ${dim ? "dim" : ""}`} style={{ ["--tone" as string]: tone }}>
            <b>{name}</b>
            {note && <span>{note}</span>}
          </div>
        </Html>}
      </group>
      <pointLight ref={key} position={[0, H * 0.75, 0.7]} color="#ffd7a0" intensity={0} distance={1.6} decay={1.4} />
    </group>
  );
}

// ---------------------------------------------------------------- cards

function CardMesh({ face, back, scale = 1 }: { face: THREE.Texture; back: THREE.Texture; scale?: number }) {
  return (
    <group scale={scale}>
      <mesh castShadow>
        <boxGeometry args={[0.9, 1.26, 0.008]} />
        <meshStandardMaterial color="#0f1311" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.0045]}>
        <planeGeometry args={[0.9, 1.26]} />
        <meshPhysicalMaterial map={face} roughness={0.45} clearcoat={0.6} clearcoatRoughness={0.3} emissive="#ffffff" emissiveMap={face} emissiveIntensity={0.18} />
      </mesh>
      <mesh position={[0, 0, -0.0045]} rotation-y={Math.PI}>
        <planeGeometry args={[0.9, 1.26]} />
        <meshPhysicalMaterial map={back} roughness={0.45} clearcoat={0.6} clearcoatRoughness={0.3} emissive="#ffffff" emissiveMap={back} emissiveIntensity={0.08} />
      </mesh>
    </group>
  );
}

/** Cards lying face down on the felt, a little untidy. */
function TableCards({ back }: { back: THREE.Texture }) {
  const spots: [number, number, number][] = [
    [-0.5, -0.35, 0.3],
    [0.55, -0.25, -0.4],
    [-0.15, 0.45, 0.12],
  ];
  return (
    <>
      {spots.map(([x, z, r], k) => (
        <group key={k} position={[x, TOP + 0.004, z]} rotation={[-Math.PI / 2, 0, r]}>
          <CardMesh face={back} back={back} scale={0.17} />
        </group>
      ))}
    </>
  );
}

const S = 0.2; // role card scale (0.18 x 0.25 m)
const roleRest = { pos: new THREE.Vector3(0, TOP + 0.006, 1.0), rot: new THREE.Euler(Math.PI / 2, 0, 0.14) };
const roleUp = { pos: new THREE.Vector3(0, 1.17, 1.48), rot: new THREE.Euler(-0.32, 0, 0) };

function RoleCard({ a, screen, open, onOpen }: { a: Assets; screen: Screen; open: boolean; onOpen: () => void }) {
  const g = useRef<THREE.Group>(null);
  useFrame((s, dt) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    const up = open && screen === "role";
    const p = (up ? roleUp : roleRest).pos.clone();
    if (up) p.y += Math.sin(t * 1.6) * 0.008;
    else if (screen === "role") p.y += Math.abs(Math.sin(t * 2.6)) * 0.02;
    dampV(g.current.position, p, 5, dt);
    const r = (up ? roleUp : roleRest).rot.clone();
    if (up) r.y = Math.sin(t * 0.9) * 0.06;
    dampE(g.current.rotation, r, 5, dt);
  });
  return (
    <group
      ref={g}
      visible={screen === "role" || screen === "talk" || screen === "vote"}
      position={roleRest.pos}
      rotation={roleRest.rot}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        if (screen === "role") onOpen();
      }}
    >
      <CardMesh face={a.role} back={a.back} scale={S} />
    </group>
  );
}

/** The verdict: the Imposter's card floats up over the pot and turns. */
function VerdictCard({ a, caught }: { a: Assets; caught: number }) {
  const g = useRef<THREE.Group>(null);
  const c = useMemo(() => seatAt(caught, 0.62), [caught]);
  useFrame((s, dt) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    dampV(g.current.position, new THREE.Vector3(c.x, 1.12 + Math.sin(t * 1.4) * 0.01, c.z + 0.35), 3, dt);
    g.current.rotation.y = damp(g.current.rotation.y, Math.sin(t * 0.7) * 0.12, 3, dt);
  });
  return (
    <group ref={g} position={[c.x, TOP, c.z]}>
      <CardMesh face={a.verdict} back={a.back} scale={0.24} />
      <pointLight position={[0, 0, 0.3]} color="#ff9b7a" intensity={1.2} distance={1.2} />
    </group>
  );
}

function Envelope({ i, tex, on, onPick }: { i: number; tex: THREE.Texture; on: boolean; onPick: () => void }) {
  const g = useRef<THREE.Group>(null);
  const base = useMemo(() => seatAt(i, 0.78), [i]);
  const glow = useRef<THREE.PointLight>(null);
  useFrame((s, dt) => {
    if (!g.current) return;
    const t = s.clock.elapsedTime;
    dampV(
      g.current.position,
      new THREE.Vector3(base.x * (on ? 0.8 : 1), on ? 1.02 + Math.sin(t * 2) * 0.012 : TOP + 0.003, base.z * (on ? 0.8 : 1)),
      6,
      dt,
    );
    dampE(g.current.rotation, new THREE.Euler(on ? -0.5 : -Math.PI / 2, 0, on ? 0 : (i - 2) * 0.2), 6, dt);
    if (glow.current) glow.current.intensity = damp(glow.current.intensity, on ? 1.2 : 0, 6, dt);
  });
  return (
    <group
      ref={g}
      position={[base.x, TOP, base.z]}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onPick();
      }}
    >
      <mesh castShadow>
        <planeGeometry args={[0.24, 0.17]} />
        <meshStandardMaterial map={tex} transparent alphaTest={0.4} side={THREE.DoubleSide} roughness={0.85} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={on ? 0.4 : 0.12} />
      </mesh>
      <pointLight ref={glow} position={[0, 0, 0.12]} color="#d6f56b" intensity={0} distance={0.6} />
    </group>
  );
}

function Hand({ a, picked, onPick }: { a: Assets; picked: number | null; onPick: (i: number) => void }) {
  return (
    <group position={[0, 1.06, 1.62]} rotation-x={-0.45}>
      {a.hand.map((tex, i) => (
        <HandCard key={i} i={i} n={a.hand.length} tex={tex} back={a.back} on={picked === i} picked={picked} onPick={() => onPick(i)} />
      ))}
    </group>
  );
}

function HandCard({
  i,
  n,
  tex,
  back,
  on,
  picked,
  onPick,
}: {
  i: number;
  n: number;
  tex: THREE.Texture;
  back: THREE.Texture;
  on: boolean;
  picked: number | null;
  onPick: () => void;
}) {
  const g = useRef<THREE.Group>(null);
  const off = i - (n - 1) / 2;
  useFrame((s, dt) => {
    if (!g.current) return;
    const x = on ? 0 : off * 0.085 + (picked !== null ? Math.sign(i - picked) * 0.07 : 0);
    dampV(g.current.position, new THREE.Vector3(x, on ? 0.06 : -Math.abs(off) * 0.014, on ? 0.05 : i * 0.003), 7, dt);
    g.current.rotation.z = damp(g.current.rotation.z, on ? Math.sin(s.clock.elapsedTime) * 0.02 : -off * 0.13, 7, dt);
    g.current.scale.setScalar(damp(g.current.scale.x, on ? 0.2 : 0.14, 7, dt));
  });
  return (
    <group
      ref={g}
      scale={0.14}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation();
        onPick();
      }}
    >
      <CardMesh face={tex} back={back} />
    </group>
  );
}

// ---------------------------------------------------------------- the frame

export function Stage({
  a,
  screen,
  seats,
  notes,
  roleOpen,
  onRoleOpen,
  vote,
  onVote,
  card,
  onCard,
  speaker,
  caught,
}: {
  a: Assets;
  screen: Screen;
  seats: Seat[];
  notes: (string | undefined)[];
  roleOpen: boolean;
  onRoleOpen: () => void;
  vote: number | null;
  onVote: (i: number) => void;
  card: number | null;
  onCard: (i: number) => void;
  speaker: number;
  caught: number;
}) {
  const focus = useMemo(() => new THREE.Vector3(0, 1.1, -1.4), []);
  const dof = useRef<DepthOfFieldEffect>(null);
  const lit = (i: number) =>
    (screen === "talk" && i === speaker) || (screen === "verdict" && i === caught) || (screen === "vote" && i === vote);
  const anyLit = screen === "talk" || screen === "verdict" || (screen === "vote" && vote !== null);
  return (
    <>
      <color attach="background" args={["#070807"]} />
      <fog attach="fog" args={["#0b0d09", 3.2, 8.5]} />
      <ambientLight intensity={0.06} color="#a8c4a0" />
      <hemisphereLight args={["#3a4a32", "#120c08", 0.18]} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="circle" intensity={3} color="#ffd59a" position={[0, 3, 0]} rotation-x={Math.PI / 2} scale={2} />
        <Lightformer form="rect" intensity={0.8} color="#ffb86a" position={[-3, 2, -2]} rotation-y={Math.PI / 3} scale={[2, 1, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffb86a" position={[3, 2, -2]} rotation-y={-Math.PI / 3} scale={[2, 1, 1]} />
        <Lightformer form="rect" intensity={0.35} color="#7fa07a" position={[0, 1, 4]} scale={[6, 2, 1]} />
      </Environment>
      <Rig screen={screen} caught={caught} focus={focus} dof={dof} />
      <Room floor={a.floor} />
      <Lamp />
      <Table felt={a.felt} />
      <TableCards back={a.back} />
      <Sparkles count={60} scale={[1.6, 1.6, 1.6]} position={[0, 1.7, -0.15]} size={1.4} speed={0.12} opacity={0.5} color="#ffe2a8" />
      {a.cast.map((c, i) => (
        <Character
          key={i}
          i={i}
          tex={c.tex}
          aspect={c.aspect}
          name={screen === "role" || screen === "cards" ? "" : seats[i].name}
          note={screen === "talk" ? notes[i] : undefined}
          focus={lit(i)}
          dim={anyLit && !lit(i)}
          tone={seats[i].tone}
        />
      ))}
      <RoleCard a={a} screen={screen} open={roleOpen} onOpen={onRoleOpen} />
      {screen === "verdict" && <VerdictCard a={a} caught={caught} />}
      {screen === "vote" && seats.map((_, i) => <Envelope key={i} i={i} tex={a.envelope} on={vote === i} onPick={() => onVote(i)} />)}
      {screen === "cards" && <Hand a={a} picked={card} onPick={onCard} />}
      <EffectComposer multisampling={4}>
        <DepthOfField ref={dof} worldFocusDistance={4} worldFocusRange={1.6} bokehScale={2.6} height={540} />
        <Bloom mipmapBlur intensity={0.7} luminanceThreshold={0.75} luminanceSmoothing={0.2} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Noise blendFunction={BlendFunction.OVERLAY} opacity={0.18} />
        <Vignette offset={0.25} darkness={0.75} />
      </EffectComposer>
    </>
  );
}
