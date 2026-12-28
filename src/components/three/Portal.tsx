"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Html, OrbitControls, Stars } from "@react-three/drei";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import type { Group, Mesh } from "three";
import { SECTIONS } from "@/components/shell/sections";
import { signed } from "@/lib/format";

export interface DayBar { day: string; pnl: number }
const NEON = "#39ff88", VOLT = "#2fa8ff", LOSS = "#ff5470", SILVER = "#c3ccd6";

function Rings({ animate }: { animate: boolean }) {
  const a = useRef<Mesh>(null), b = useRef<Mesh>(null), c = useRef<Mesh>(null);
  useFrame((_, dt) => {
    if (!animate) return;
    a.current!.rotation.z += dt * 0.15; b.current!.rotation.z -= dt * 0.25; c.current!.rotation.z += dt * 0.4;
  });
  return (
    <group position={[0, 1.25, -3]} scale={0.86}>
      <mesh ref={a}><torusGeometry args={[3.4, 0.035, 12, 120]} /><meshBasicMaterial color={VOLT} /></mesh>
      <mesh ref={b}><torusGeometry args={[2.9, 0.02, 8, 64]} /><meshBasicMaterial color={NEON} wireframe /></mesh>
      <mesh ref={c}><torusGeometry args={[2.45, 0.015, 8, 6]} /><meshBasicMaterial color={SILVER} /></mesh>
    </group>
  );
}

function Skyline({ bars, onHover }: { bars: DayBar[]; onHover: (b: DayBar | null) => void }) {
  const max = Math.max(1, ...bars.map((b) => Math.abs(b.pnl)));
  const group = useRef<Group>(null);
  useFrame((_, dt) => { const g = group.current!; if (g.scale.y < 1) g.scale.y = Math.min(1, g.scale.y + dt * 1.4); });
  const step = Math.min(0.45, 6.4 / Math.max(bars.length, 1));
  const left = (-step * bars.length) / 2;
  return (
    <group ref={group} scale={[1, 0.01, 1]} position={[0, -0.35, 0.8]}>
      {bars.map((b, i) => {
        const h = Math.max(0.05, (Math.abs(b.pnl) / max) * 1.1), color = b.pnl >= 0 ? NEON : LOSS;
        return (
          <mesh key={b.day} position={[left + i * step + step / 2, (b.pnl >= 0 ? h : -h) / 2, 0]}
            onPointerOver={(e) => { e.stopPropagation(); onHover(b); }} onPointerOut={() => onHover(null)}>
            <boxGeometry args={[step * 0.62, h, 0.35]} />
            <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.55} transparent opacity={0.88} metalness={0.4} roughness={0.3} />
          </mesh>
        );
      })}
    </group>
  );
}

function Nodes({ animate }: { animate: boolean }) {
  const router = useRouter();
  const ref = useRef<Group>(null);
  const [hover, setHover] = useState<string | null>(null);
  const items = useMemo(() => SECTIONS.filter((s) => s.href !== "/" && s.href !== "/settings"), []);
  // Html labels mounted before the first frame can be silently dropped, so wait for one.
  const [drawn, setDrawn] = useState(false);
  useFrame(() => { if (!drawn) setDrawn(true); });
  useFrame((s) => { if (animate && ref.current && !hover) ref.current.position.y = Math.sin(s.clock.elapsedTime) * 0.06; });
  return (
    <group ref={ref}>
      {items.map((s, i) => {
        const t = (i / (items.length - 1)) * Math.PI;
        const pos: [number, number, number] = [-Math.cos(t) * 4.6, 0.55 + Math.sin(t) * 2.45, -1.5];
        const on = hover === s.href;
        return (
          <mesh key={s.href} position={pos} scale={on ? 1.5 : 1} onClick={() => router.push(s.href)}
            onPointerOver={() => { setHover(s.href); document.body.style.cursor = "pointer"; }} onPointerOut={() => { setHover(null); document.body.style.cursor = ""; }}>
            <octahedronGeometry args={[0.2]} />
            <meshStandardMaterial color={on ? NEON : VOLT} emissive={on ? NEON : VOLT} emissiveIntensity={0.9} />
            {drawn && <Html center position={[0, -0.42, 0]} zIndexRange={[10, 0]}>
              <button onClick={() => router.push(s.href)} className={`hidden whitespace-nowrap text-[11px] font-semibold sm:block ${on ? "text-neon" : "text-silver"}`}>{s.label}</button>
            </Html>}
          </mesh>
        );
      })}
    </group>
  );
}

export default function Portal({ bars }: { bars: DayBar[] }) {
  const [hover, setHover] = useState<DayBar | null>(null);
  const animate = typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = typeof window !== "undefined" && window.innerWidth < 640;
  return (
    <div className="relative h-full w-full">
      <Canvas dpr={[1, 1.75]} camera={{ position: [0, 1.8, narrow ? 12.5 : 8.2], fov: 46 }} frameloop={animate ? "always" : "demand"} aria-label="3D view of recent daily profit and loss with section portals">
        <ambientLight intensity={0.5} />
        <pointLight position={[4, 6, 4]} intensity={60} color={VOLT} />
        <pointLight position={[-5, 2, 3]} intensity={30} color={NEON} />
        <Stars radius={40} depth={30} count={900} factor={2.4} fade speed={animate ? 0.6 : 0} />
        <gridHelper args={[30, 40, VOLT, "#10222e"]} position={[0, -1.75, 0]} />
        <Rings animate={animate} />
        <Skyline bars={bars} onHover={setHover} />
        <Nodes animate={animate} />
        <OrbitControls enableZoom={false} enablePan={false} target={[0, 0.85, 0]} autoRotate={false} minAzimuthAngle={-0.6} maxAzimuthAngle={0.6} minPolarAngle={1} maxPolarAngle={1.65} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-2 left-3 text-xs text-mute">
        {hover ? <span className="num text-white">{hover.day}: {signed(hover.pnl)}</span> : bars.length ? `Daily P&L, last ${bars.length} trading days · drag to orbit` : "No closed trades yet. Record one to build your skyline."}
      </div>
    </div>
  );
}
