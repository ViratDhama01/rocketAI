import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { Camera, Moon, RotateCcw, Sun, Volume2, VolumeX } from "lucide-react";
import * as THREE from "three";
import { Billboard, Text } from "@react-three/drei";
import "./App.css";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const LANDING_ZONES = [
  { id: "shiv-shakti", label: "Shiv Shakti · Central Pad", heading: "Shiv Shakti", coordinates: "69.37° S · 32.32° E", offset: 0, sceneX: 0 },
  { id: "west-ridge", label: "West Ridge · Simulated", heading: "West Ridge", coordinates: "West approach · simulated target zone", offset: -0.22, sceneX: -2.4 },
  { id: "east-ridge", label: "East Ridge · Simulated", heading: "East Ridge", coordinates: "East approach · simulated target zone", offset: 0.22, sceneX: 2.4 },
];
const START_APPROACHES = [
  { id: "center", label: "Above target", x: 0 },
  { id: "west", label: "West approach", x: -0.28 },
  { id: "east", label: "East approach", x: 0.28 },
];
const VEHICLES = [
  { id: "vikram", label: "Vikram lunar lander", category: "Lander" },
  { id: "survey-lander", label: "Polar survey lander", category: "Lander" },
  { id: "pragyan", label: "Pragyan rover carrier", category: "Rover" },
  { id: "polar-rover", label: "Polar scout rover", category: "Rover" },
  { id: "lunar-rocket", label: "Lunar transfer rocket", category: "Rocket" },
  { id: "reusable-rocket", label: "Reusable lunar booster", category: "Rocket" },
];

function EnginePlume({ active, position = [0, 0, 0], rotation = [0, 0, 0], size = 1, length = 1 }) {
  const plume = useRef(null);
  const outerFlame = useRef(null);
  const innerFlame = useRef(null);
  const sparks = useRef(null);
  const particleData = useMemo(() => ({
    positions: new Float32Array(56 * 3),
    life: Float32Array.from({ length: 56 }, () => Math.random()),
  }), []);

  useFrame((_, delta) => {
    if (!plume.current) return;
    plume.current.visible = active;
    if (!active) return;
    const pulse = 0.9 + Math.sin(performance.now() * 0.03) * 0.1;
    const time = performance.now() * 0.001;
    plume.current.scale.set(size * pulse, length * (0.82 + Math.sin(time * 13) * 0.22), size * pulse);
    plume.current.rotation.z = Math.sin(time * 9) * 0.025;
    if (outerFlame.current) outerFlame.current.scale.set(0.9 + Math.sin(time * 17) * 0.13, 0.92 + Math.sin(time * 11) * 0.18, 0.9 + Math.cos(time * 15) * 0.12);
    if (innerFlame.current) innerFlame.current.scale.y = 0.92 + Math.sin(time * 21) * 0.12;
    if (sparks.current) {
      const attribute = sparks.current.geometry.attributes.position;
      const values = attribute.array;
      for (let i = 0; i < particleData.life.length; i += 1) {
        let life = particleData.life[i] - delta * (0.95 + (i % 4) * 0.18);
        if (life <= 0) life = 1;
        particleData.life[i] = life;
        const spread = (1 - life) * 0.27 * size;
        values[i * 3] = Math.sin(i * 17.3 + life * 6.2) * spread + Math.sin(time * 8 + i) * 0.018 * size;
        values[i * 3 + 1] = -0.1 - (1 - life) * 1.55;
        values[i * 3 + 2] = Math.cos(i * 13.7 + life * 6) * spread;
      }
      attribute.needsUpdate = true;
      sparks.current.geometry.computeBoundingSphere();
    }
  });

  return (
    <group position={position} rotation={rotation}>
      <group ref={plume} visible={active}>
        <mesh ref={outerFlame} position={[0, -0.96, 0]}><coneGeometry args={[0.38, 1.92, 32, 10]} /><meshBasicMaterial color="#ff4b18" transparent opacity={0.28} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
        <mesh position={[0, -0.76, 0]}><coneGeometry args={[0.26, 1.52, 28, 8]} /><meshBasicMaterial color="#ff8b22" transparent opacity={0.48} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
        <mesh ref={innerFlame} position={[0, -0.56, 0]}><coneGeometry args={[0.15, 1.12, 24, 8]} /><meshBasicMaterial color="#ffd05b" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
        <mesh position={[0, -0.3, 0]}><coneGeometry args={[0.065, 0.6, 20, 6]} /><meshBasicMaterial color="#fff4d2" transparent opacity={0.92} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
        <mesh position={[0, -0.045, 0]}><sphereGeometry args={[0.105, 16, 12]} /><meshBasicMaterial color="#fff0c2" transparent opacity={0.46} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} /></mesh>
        <points ref={sparks} position={[0, -0.02, 0]}>
          <bufferGeometry><bufferAttribute attach="attributes-position" args={[particleData.positions, 3]} /></bufferGeometry>
          <pointsMaterial color="#ffd27a" size={0.085} transparent opacity={0.88} sizeAttenuation blending={THREE.AdditiveBlending} depthWrite={false} />
        </points>
      </group>
    </group>
  );
}

function Lander({ simulation, running, vehicle, targetX = 0 }) {
  const action = simulation?.action ?? -1;
  const x = clamp((simulation?.x ?? 0) * 1.55 + targetX, -6, 6);
  const y = -0.28 + (simulation?.altitude ?? 1.35) * 2.0;
  const angle = simulation?.angle ?? 0;
  const active = running && !simulation?.done;
  const plumeLength = clamp(((simulation?.altitude ?? 1.4) * 2 + 0.6) / (1.92 * 1.32), 0.12, 1.5);
  const survey = vehicle === "survey-lander";
  const bodyColor = survey ? "#c6cdd4" : "#b6a16e";
  const deckColor = survey ? "#e1e6e8" : "#d9c48e";

  return (
    <group position={[x, y, 0]} rotation={[0, 0, angle]} scale={1.32}>
      <mesh castShadow position={[0, 1.02, 0]}><boxGeometry args={[1.08, 0.72, 0.9]} /><meshStandardMaterial color={bodyColor} metalness={0.72} roughness={0.38} /></mesh>
      <mesh castShadow position={[0, 1.42, 0]}><boxGeometry args={[0.88, 0.12, 0.72]} /><meshStandardMaterial color={deckColor} metalness={0.68} roughness={0.32} /></mesh>
      <mesh position={[0, 1.11, 0.456]}><boxGeometry args={[0.38, 0.24, 0.018]} /><meshStandardMaterial color="#172b48" metalness={0.4} roughness={0.25} emissive="#0c3558" emissiveIntensity={0.4} /></mesh>
      <mesh position={[0, 1.11, 0.47]}><circleGeometry args={[0.085, 24]} /><meshStandardMaterial color="#67e8f9" emissive="#0891b2" emissiveIntensity={0.6} /></mesh>
      {/* Faceted avionics, tank collars and panel seams give the lander readable scale. */}
      {[-1, 1].map((side) => <group key={`tank-${side}`} position={[side * 0.36, 0.62, 0]}><mesh castShadow><cylinderGeometry args={[0.09, 0.09, 0.43, 18]} /><meshStandardMaterial color="#82909a" metalness={0.72} roughness={0.28} /></mesh><mesh position={[0, 0.19, 0]}><torusGeometry args={[0.09, 0.012, 8, 20]} /><meshStandardMaterial color="#e8c777" metalness={0.68} roughness={0.24} /></mesh></group>)}
      {[-1, 1].flatMap((side) => Array.from({ length: 4 }, (_, i) => <mesh key={`panel-seam-${side}-${i}`} position={[side * 0.72 + (i - 1.5) * 0.075, 1.08, side * 0.055]}><boxGeometry args={[0.009, 0.48, 0.006]} /><meshBasicMaterial color="#6c9ab2" transparent opacity={0.64} /></mesh>))}
      <mesh position={[0, 1.69, 0.16]} rotation={[0.35, 0, 0]}><cylinderGeometry args={[0.16, 0.11, 0.045, 28]} /><meshStandardMaterial color="#aeb9c2" metalness={0.78} roughness={0.25} /></mesh>
      <mesh position={[0, 1.74, 0.16]}><sphereGeometry args={[0.075, 18, 12]} /><meshStandardMaterial color="#202a36" metalness={0.54} roughness={0.19} /></mesh>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * 0.72, 1.08, 0]}>
          <mesh castShadow><boxGeometry args={[0.42, 0.58, 0.08]} /><meshStandardMaterial color={survey ? "#43546b" : "#243f61"} metalness={0.55} roughness={0.3} /></mesh>
          <mesh position={[0, 0, side * 0.045]}><boxGeometry args={[0.3, 0.46, 0.012]} /><meshStandardMaterial color="#16476a" metalness={0.45} roughness={0.28} emissive="#0d3752" emissiveIntensity={0.25} /></mesh>
          {[-1, 1].map((stripe) => <mesh key={stripe} position={[stripe * 0.1, 0, side * 0.054]}><boxGeometry args={[0.025, 0.46, 0.008]} /><meshStandardMaterial color="#d5b66e" metalness={0.65} roughness={0.3} /></mesh>)}
        </group>
      ))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
        <group key={`${sx}-${sz}`}>
          <mesh castShadow position={[sx * 0.52, 0.35, sz * 0.44]} rotation={[sz * 0.19, 0, -sx * 0.34]}><cylinderGeometry args={[0.045, 0.055, 0.82, 12]} /><meshStandardMaterial color="#d8e0e8" metalness={0.72} roughness={0.26} /></mesh>
          <mesh castShadow position={[sx * 0.68, -0.015, sz * 0.55]}><cylinderGeometry args={[0.19, 0.16, 0.055, 20]} /><meshStandardMaterial color="#bac4ce" metalness={0.68} roughness={0.3} /></mesh>
          <mesh position={[sx * 0.52, 0.68, sz * 0.44]}><sphereGeometry args={[0.09, 16, 12]} /><meshStandardMaterial color="#e7c87b" metalness={0.72} roughness={0.25} /></mesh>
        </group>
      )))}
      <mesh castShadow position={[0, 0.53, 0]} rotation={[Math.PI, 0, 0]}><cylinderGeometry args={[0.2, 0.28, 0.26, 24]} /><meshStandardMaterial color="#37445a" metalness={0.8} roughness={0.22} /></mesh>
      <EnginePlume active={active && action === 2} position={[0, 0.24, 0]} size={0.94} length={plumeLength} />
      <EnginePlume active={active && action === 1} position={[-0.52, 0.56, 0]} rotation={[0, 0, -Math.PI / 2]} size={0.18} length={0.78} />
      <EnginePlume active={active && action === 3} position={[0.52, 0.56, 0]} rotation={[0, 0, Math.PI / 2]} size={0.18} length={0.78} />
      <mesh position={[0, 1.58, 0]}><cylinderGeometry args={[0.018, 0.025, 0.32, 10]} /><meshStandardMaterial color="#d5e1e8" metalness={0.65} roughness={0.3} /></mesh>
      <pointLight position={[0, 0.05, 0]} color="#ff9d45" intensity={action === 2 && active ? 11 : 0} distance={8} />
    </group>
  );
}

function RocketVehicle({ simulation, running, vehicle, targetX = 0 }) {
  const body = useRef(null);
  const fall = useRef(0);
  const action = simulation?.action ?? -1;
  const active = running && !simulation?.done;
  const plumeLength = clamp(((simulation?.altitude ?? 1.4) * 2 + 0.5) / (1.92 * 1.25), 0.12, 1.55);
  const x = clamp((simulation?.x ?? 0) * 1.55 + targetX, -6, 6);
  const y = -0.28 + (simulation?.altitude ?? 1.35) * 2.0;
  const silver = vehicle === "reusable-rocket";
  const shell = silver ? "#dbe5ec" : "#f0f1eb";
  const boosterX = 0.68;
  const failed = Boolean(simulation?.done && simulation?.landing_failure);
  useFrame((_, delta) => {
    if (!body.current) return;
    const blend = 1 - Math.exp(-delta * 1.45);
    fall.current += ((failed ? 1 : 0) - fall.current) * blend;
    const direction = Math.sign(simulation?.angle || simulation?.angular_velocity || 1);
    body.current.rotation.z = (simulation?.angle ?? 0) + direction * fall.current * 1.08;
    body.current.position.y = y - fall.current * 0.42;
  });
  return (
    <group ref={body} position={[x, y, 0]} rotation={[0, 0, simulation?.angle ?? 0]} scale={1.2}>
      {/* LVM3-inspired three-body silhouette: core stage and two strap-on boosters. */}
      <mesh castShadow position={[0, 1.15, 0]}><cylinderGeometry args={[0.28, 0.33, 1.9, 40]} /><meshStandardMaterial color={shell} metalness={0.48} roughness={0.3} /></mesh>
      <mesh castShadow position={[0, 2.19, 0]}><cylinderGeometry args={[0.27, 0.28, 0.22, 40]} /><meshStandardMaterial color="#aebac2" metalness={0.72} roughness={0.25} /></mesh>
      <mesh castShadow position={[0, 2.48, 0]}><cylinderGeometry args={[0.275, 0.27, 0.38, 40]} /><meshStandardMaterial color="#f7f7f0" metalness={0.28} roughness={0.25} /></mesh>
      <mesh castShadow position={[0, 2.78, 0]}><coneGeometry args={[0.275, 0.25, 40]} /><meshStandardMaterial color="#f5f4ed" metalness={0.26} roughness={0.26} /></mesh>
      {/* Indian tricolour identification bands on the upper core stage. */}
      {[["#f28c28", 2.62], ["#f5f5ed", 2.56], ["#138808", 2.50]].map(([color, bandY]) => <mesh key={color} position={[0, bandY, 0]}><cylinderGeometry args={[0.278, 0.278, 0.035, 40]} /><meshStandardMaterial color={color} roughness={0.42} /></mesh>)}
      <Billboard position={[0, 1.66, 0.306]}><Text fontSize={0.105} color="#26384b" outlineWidth={0.006} outlineColor="#f8f8f2" anchorX="center" anchorY="middle">ISRO</Text></Billboard>
      <Billboard position={[0, 1.48, 0.307]}><Text fontSize={0.09} color="#26384b" outlineWidth={0.005} outlineColor="#f8f8f2" anchorX="center" anchorY="middle">भारत</Text></Billboard>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * boosterX, 0.98, 0]}>
          <mesh castShadow position={[0, 0.34, 0]}><cylinderGeometry args={[0.22, 0.24, 1.42, 32]} /><meshStandardMaterial color={shell} metalness={0.38} roughness={0.32} /></mesh>
          <mesh castShadow position={[0, 1.12, 0]}><coneGeometry args={[0.22, 0.22, 32]} /><meshStandardMaterial color={shell} metalness={0.35} roughness={0.3} /></mesh>
          <mesh position={[0, -0.38, 0]}><cylinderGeometry args={[0.24, 0.24, 0.09, 32]} /><meshStandardMaterial color="#87939c" metalness={0.72} roughness={0.3} /></mesh>
          <Billboard position={[0, 0.42, 0.235]}><Text fontSize={0.08} color="#26384b" outlineWidth={0.004} outlineColor="#f8f8f2" anchorX="center" anchorY="middle">{side < 0 ? "ISRO" : "INDIA"}</Text></Billboard>
          <mesh castShadow position={[0, -0.47, 0]}><cylinderGeometry args={[0.15, 0.18, 0.14, 24]} /><meshStandardMaterial color="#3d4854" metalness={0.82} roughness={0.24} /></mesh>
        </group>
      ))}
      {/* Four simple deployable landing struts make the lander silhouette read at touchdown. */}
      {[-1, 1].flatMap((side) => [-1, 1].map((depth) => <group key={`${side}-${depth}`}><mesh castShadow position={[side * 0.46, 0.25, depth * 0.32]} rotation={[depth * 0.12, 0, -side * 0.42]}><cylinderGeometry args={[0.025, 0.04, 0.72, 12]} /><meshStandardMaterial color="#aebbc4" metalness={0.72} roughness={0.28} /></mesh><mesh castShadow position={[side * 0.59, -0.09, depth * 0.4]} rotation={[0, 0, 0]}><cylinderGeometry args={[0.1, 0.1, 0.035, 18]} /><meshStandardMaterial color="#384451" metalness={0.62} roughness={0.32} /></mesh></group>))}
      <EnginePlume active={active && action === 2} position={[0, 0.08, 0]} size={0.78} length={plumeLength} />
      {[-1, 1].map((side) => <EnginePlume key={side} active={active && action === 2} position={[side * boosterX, 0.38, 0]} size={0.34} length={plumeLength * 0.86} />)}
      <EnginePlume active={active && action === 1} position={[-0.38, 0.58, 0.31]} rotation={[0, 0, -Math.PI / 2]} size={0.14} length={0.72} />
      <EnginePlume active={active && action === 3} position={[0.38, 0.58, 0.31]} rotation={[0, 0, Math.PI / 2]} size={0.14} length={0.72} />
      <pointLight position={[0, 0.06, 0]} color="#ff8b35" intensity={action === 2 && active ? 15 : 0} distance={9} />
    </group>
  );
}

function LandingDust({ simulation, running, targetX }) {
  const points = useRef(null);
  const pulse = useRef(0);
  const wasDone = useRef(false);
  const wasContacted = useRef(false);
  const count = 320;
  const particles = useMemo(() => ({
    positions: new Float32Array(count * 3),
    age: Float32Array.from({ length: count }, (_, i) => (i % 17) / 17),
    angle: Float32Array.from({ length: count }, (_, i) => i * 2.399963),
    speed: Float32Array.from({ length: count }, (_, i) => 0.7 + ((i * 13) % 100) / 70),
  }), []);
  const lowThrust = running && !simulation?.done && simulation?.action === 2 && (simulation?.altitude ?? 9) < 0.7;
  const contacted = Boolean(simulation?.left_leg_contact || simulation?.right_leg_contact);
  const x = clamp((simulation?.x ?? 0) * 1.55 + targetX, -6, 6);
  useFrame((_, delta) => {
    if (!points.current) return;
    if (contacted && !wasContacted.current) pulse.current = 1.3;
    if (simulation?.done && !wasDone.current) pulse.current = 1.5;
    wasContacted.current = contacted;
    wasDone.current = Boolean(simulation?.done);
    pulse.current = Math.max(0, pulse.current - delta * 0.36);
    const emitting = lowThrust || pulse.current > 0;
    const position = points.current.geometry.attributes.position;
    for (let i = 0; i < count; i += 1) {
      let age = particles.age[i] + delta * (0.68 + (i % 5) * 0.07);
      if (age >= 1) age = emitting ? (i % 23) / 23 : 1;
      particles.age[i] = age;
      const spread = (0.12 + age * 2.35) * particles.speed[i];
      const angle = particles.angle[i] + Math.sin(age * 7 + i) * 0.16;
      position.array[i * 3] = Math.cos(angle) * spread;
      position.array[i * 3 + 1] = 0.02 + Math.sin(age * Math.PI) * 0.34 - age * age * 0.24;
      position.array[i * 3 + 2] = Math.sin(angle) * spread;
    }
    position.needsUpdate = true;
    points.current.visible = emitting;
    points.current.material.opacity = lowThrust ? 0.7 : 0.58 * pulse.current;
  });
  return <points ref={points} position={[x, -0.47, 0]} frustumCulled={false} visible={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[particles.positions, 3]} /></bufferGeometry><pointsMaterial color="#c9c0b0" size={0.14} sizeAttenuation transparent opacity={0.5} depthWrite={false} /></points>;
}

function RoverVehicle({ simulation, running, vehicle, targetX = 0 }) {
  const action = simulation?.action ?? -1;
  const active = running && !simulation?.done;
  const x = clamp((simulation?.x ?? 0) * 1.55 + targetX, -6, 6);
  const y = -0.28 + (simulation?.altitude ?? 1.35) * 2.0;
  const polar = vehicle === "polar-rover";
  return (
    <group position={[x, y, 0]} rotation={[0, 0, simulation?.angle ?? 0]}>
      {/* Descent frame carries the selected rover visual to the target zone. */}
      <mesh castShadow position={[0, 0.78, 0]}><boxGeometry args={[0.92, 0.2, 0.74]} /><meshStandardMaterial color="#3d5265" metalness={0.72} roughness={0.3} /></mesh>
      <mesh castShadow position={[0, 1.0, 0]}><boxGeometry args={[0.66, 0.36, 0.55]} /><meshStandardMaterial color={polar ? "#d6d7c9" : "#c0a768"} metalness={0.62} roughness={0.36} /></mesh>
      <mesh castShadow position={[0, 1.29, 0]} rotation={[0, 0, -0.15]}><boxGeometry args={[1.12, 0.055, 0.7]} /><meshStandardMaterial color="#173b5a" metalness={0.46} roughness={0.25} emissive="#0b2b44" emissiveIntensity={0.26} /></mesh>
      {Array.from({ length: 4 }, (_, col) => Array.from({ length: 3 }, (_, row) => <mesh key={`solar-cell-${col}-${row}`} position={[-0.42 + col * 0.28, 1.323, -0.25 + row * 0.25]} rotation={[0, 0, -0.15]}><boxGeometry args={[0.24, 0.008, 0.2]} /><meshStandardMaterial color={(col + row) % 2 ? "#316485" : "#224c70"} metalness={0.36} roughness={0.2} emissive="#1a4564" emissiveIntensity={0.22} /></mesh>))}
      {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => <group key={`${sx}-${sz}`} position={[sx * 0.52, 0.36, sz * 0.42]}>
        <mesh position={[0, 0, 0]}><torusGeometry args={[0.17, 0.05, 12, 32]} /><meshStandardMaterial color="#aeb9c1" metalness={0.68} roughness={0.3} /></mesh>
        {Array.from({ length: 14 }, (_, tread) => { const angle = (tread / 14) * Math.PI * 2; return <mesh key={tread} position={[Math.cos(angle) * 0.17, Math.sin(angle) * 0.17, 0]} rotation={[0, 0, angle]}><boxGeometry args={[0.052, 0.023, 0.12]} /><meshStandardMaterial color="#d3d5cf" metalness={0.62} roughness={0.34} /></mesh>; })}
        <mesh rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.084, 0.084, 0.13, 20]} /><meshStandardMaterial color="#576b7b" metalness={0.6} roughness={0.28} /></mesh>
        <mesh position={[0, 0, 0.071]}><circleGeometry args={[0.042, 16]} /><meshStandardMaterial color="#d1ac5e" metalness={0.72} roughness={0.25} /></mesh>
      </group>))}
      {[-1, 1].map((side) => <mesh key={`bogie-${side}`} position={[side * 0.38, 0.39, 0]} rotation={[0, 0, side * 0.26]}><cylinderGeometry args={[0.035, 0.035, 0.55, 12]} /><meshStandardMaterial color="#aebbc4" metalness={0.72} roughness={0.28} /></mesh>)}
      <mesh position={[0, 1.46, 0]}><cylinderGeometry args={[0.035, 0.045, 0.42, 10]} /><meshStandardMaterial color="#bbc8d2" metalness={0.65} roughness={0.3} /></mesh>
      <mesh position={[0, 1.68, 0]}><boxGeometry args={[0.3, 0.16, 0.22]} /><meshStandardMaterial color="#e7d69d" metalness={0.65} roughness={0.24} emissive="#6a5322" emissiveIntensity={0.2} /></mesh>
      {[-1, 1].map((side) => <group key={`camera-${side}`} position={[side * 0.095, 1.71, 0.12]}><mesh><cylinderGeometry args={[0.055, 0.055, 0.055, 16]} /><meshStandardMaterial color="#303b48" metalness={0.74} roughness={0.2} /></mesh><mesh position={[0, 0, 0.031]}><circleGeometry args={[0.032, 18]} /><meshStandardMaterial color="#65c7e8" emissive="#2185a2" emissiveIntensity={0.75} /></mesh></group>)}
      <EnginePlume active={active && action === 2} position={[0, 0.58, 0]} size={0.72} length={1.45} />
      <EnginePlume active={active && action === 1} position={[-0.58, 0.74, 0]} rotation={[0, 0, -Math.PI / 2]} size={0.22} />
      <EnginePlume active={active && action === 3} position={[0.58, 0.74, 0]} rotation={[0, 0, Math.PI / 2]} size={0.22} />
    </group>
  );
}

function RewardFloater({ popup, onExpire }) {
  const group = useRef(null);
  const age = useRef(0);
  useFrame((_, delta) => {
    if (!group.current) return;
    age.current += delta;
    group.current.position.y += delta * 0.55;
    const scale = 1 + Math.sin(Math.min(age.current / 0.22, 1) * Math.PI) * 0.16;
    group.current.scale.setScalar(scale);
    if (age.current >= 1.15) onExpire(popup.id);
  });
  return <group ref={group} position={popup.position}><Billboard><Text fontSize={0.38} color={popup.positive ? "#77ffbd" : "#ff827d"} outlineWidth={0.035} outlineColor="#07101a" anchorX="center" anchorY="middle">{popup.label}</Text></Billboard></group>;
}

function SpaceStars() {
  const positions = useMemo(() => {
    const count = 1800;
    const values = new Float32Array(count * 3);
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i += 1) {
      const y = 1 - (i / (count - 1)) * 2;
      const radius = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const distance = 52 + ((i * 37) % 90) * 0.48;
      values[i * 3] = Math.cos(theta) * radius * distance;
      values[i * 3 + 1] = y * distance;
      values[i * 3 + 2] = Math.sin(theta) * radius * distance;
    }
    return values;
  }, []);
  return <points frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry><pointsMaterial color="#d7e4ff" size={1.25} sizeAttenuation={false} transparent opacity={0.78} /></points>;
}

function GalaxyBand({ night }) {
  const material = useRef(null);
  const { positions, colors } = useMemo(() => {
    const count = 3600;
    const points = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const normal = new THREE.Vector3(0.26, 0.78, 0.57).normalize();
    const basisA = new THREE.Vector3().crossVectors(normal, new THREE.Vector3(0, 0, 1)).normalize();
    const basisB = new THREE.Vector3().crossVectors(normal, basisA).normalize();
    const colorChoices = [new THREE.Color("#90b8ff"), new THREE.Color("#e5c9ff"), new THREE.Color("#fff0d1"), new THREE.Color("#c0d8ff")];
    for (let i = 0; i < count; i += 1) {
      const angle = i * 2.399963;
      const latitude = (Math.random() + Math.random() + Math.random() - 1.5) * 0.105;
      const radial = 78 + ((i * 19) % 280) * 0.045;
      const direction = basisA.clone().multiplyScalar(Math.cos(angle)).addScaledVector(basisB, Math.sin(angle)).multiplyScalar(Math.cos(latitude)).addScaledVector(normal, Math.sin(latitude));
      points.set([direction.x * radial, direction.y * radial, direction.z * radial], i * 3);
      const color = colorChoices[(i * 13) % colorChoices.length];
      const glow = 0.5 + ((i * 29) % 100) / 140;
      colors[i * 3] = color.r * glow;
      colors[i * 3 + 1] = color.g * glow;
      colors[i * 3 + 2] = color.b * glow;
    }
    return { positions: points, colors };
  }, []);
  useFrame(() => { if (material.current) material.current.opacity += ((night ? 0.78 : 0.34) - material.current.opacity) * 0.035; });
  return <points frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /><bufferAttribute attach="attributes-color" args={[colors, 3]} /></bufferGeometry><pointsMaterial ref={material} size={0.42} sizeAttenuation transparent opacity={night ? 0.78 : 0.34} vertexColors blending={THREE.AdditiveBlending} depthWrite={false} /></points>;
}

function SkyNebula({ night }) {
  const material = useRef(null);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2048; canvas.height = 1024;
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "lighter";
    const bandPath = () => {
      context.beginPath();
      for (let x = -120; x <= canvas.width + 120; x += 12) {
        const centerY = canvas.height * 0.5 + Math.sin((x / canvas.width) * Math.PI * 2) * 78 + Math.sin((x / canvas.width) * Math.PI * 6) * 18;
        if (x === -120) context.moveTo(x, centerY); else context.lineTo(x, centerY);
      }
    };
    bandPath();
    context.lineCap = "round";
    context.shadowColor = "rgba(119, 148, 255, 0.42)";
    context.shadowBlur = 86;
    context.strokeStyle = "rgba(126, 147, 255, 0.16)";
    context.lineWidth = 132;
    context.stroke();
    context.shadowBlur = 36;
    context.strokeStyle = "rgba(189, 174, 255, 0.14)";
    context.lineWidth = 56;
    context.stroke();
    context.shadowBlur = 0;
    context.strokeStyle = "rgba(230, 234, 255, 0.12)";
    context.lineWidth = 14;
    context.stroke();
    const palette = ["rgba(91, 126, 255, 0.075)", "rgba(166, 121, 255, 0.085)", "rgba(92, 202, 255, 0.07)", "rgba(246, 224, 255, 0.075)"];
    for (let x = 0; x < canvas.width; x += 36) {
      const centerY = canvas.height * 0.5 + Math.sin((x / canvas.width) * Math.PI * 2) * 78 + Math.sin((x / canvas.width) * Math.PI * 6) * 18;
      const radius = 76 + 42 * (0.5 + 0.5 * Math.sin(x * 0.0041));
      const cloud = context.createRadialGradient(x, centerY, 2, x, centerY, radius);
      cloud.addColorStop(0, palette[(Math.floor(x / 36)) % palette.length]);
      cloud.addColorStop(1, "rgba(50, 80, 180, 0)");
      context.fillStyle = cloud;
      context.fillRect(x - radius, centerY - radius, radius * 2, radius * 2);
    }
    context.globalAlpha = 1;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);
  useFrame(() => { if (material.current) material.current.opacity += ((night ? 0.76 : 0.3) - material.current.opacity) * 0.035; });
  return <mesh frustumCulled={false}><sphereGeometry args={[125, 64, 48]} /><meshBasicMaterial ref={material} map={texture} side={THREE.BackSide} transparent opacity={night ? 0.76 : 0.3} depthWrite={false} fog={false} /></mesh>;
}

function SceneLighting({ night }) {
  const background = useRef(null);
  const fog = useRef(null);
  const ambient = useRef(null);
  const sun = useRef(null);
  const fill = useRef(null);
  const dayColor = useMemo(() => new THREE.Color("#182638"), []);
  const nightColor = useMemo(() => new THREE.Color("#02040c"), []);
  useFrame(() => {
    const blend = 0.035;
    if (background.current) background.current.lerp(night ? nightColor : dayColor, blend);
    if (fog.current) fog.current.color.lerp(night ? nightColor : dayColor, blend);
    if (ambient.current) ambient.current.intensity += ((night ? 0.22 : 0.52) - ambient.current.intensity) * blend;
    if (sun.current) sun.current.intensity += ((night ? 0.75 : 2.1) - sun.current.intensity) * blend;
    if (fill.current) fill.current.intensity += ((night ? 4.5 : 8.5) - fill.current.intensity) * blend;
  });
  return <>
    <color ref={background} attach="background" args={[dayColor]} />
    <fog ref={fog} attach="fog" args={[dayColor, 35, 90]} />
    <ambientLight ref={ambient} intensity={night ? 0.22 : 0.52} />
    <directionalLight ref={sun} position={[-8, 10, 5]} intensity={night ? 0.75 : 2.1} castShadow shadow-mapSize={[2048, 2048]} />
    <pointLight ref={fill} position={[4, 4, -5]} color="#7399ef" intensity={night ? 4.5 : 8.5} distance={32} />
  </>;
}

function IndianFlagTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 384; canvas.height = 240;
    const context = canvas.getContext("2d");
    context.fillStyle = "#ff9933"; context.fillRect(0, 0, 384, 80);
    context.fillStyle = "#fffdf5"; context.fillRect(0, 80, 384, 80);
    context.fillStyle = "#138808"; context.fillRect(0, 160, 384, 80);
    context.strokeStyle = "#1a3c8b"; context.lineWidth = 5;
    context.beginPath(); context.arc(192, 120, 24, 0, Math.PI * 2); context.stroke();
    context.lineWidth = 2;
    for (let spoke = 0; spoke < 24; spoke += 1) {
      const angle = (spoke / 24) * Math.PI * 2;
      context.beginPath(); context.moveTo(192, 120); context.lineTo(192 + Math.cos(angle) * 23, 120 + Math.sin(angle) * 23); context.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
}

function DeployedIndianFlag({ landed, position }) {
  const group = useRef(null);
  const cloth = useRef(null);
  const texture = IndianFlagTexture();
  const progress = useRef(0);
  useFrame((state, delta) => {
    const goal = landed ? 1 : 0;
    progress.current += (goal - progress.current) * (1 - Math.exp(-delta * 1.7));
    if (group.current) {
      group.current.visible = landed;
      group.current.position.y = -0.52 - (1 - progress.current) * 0.78;
    }
    const geometry = cloth.current?.geometry;
    if (geometry) {
      const attribute = geometry.attributes.position;
      const phase = state.clock.elapsedTime * 2.1;
      for (let i = 0; i < attribute.count; i += 1) {
        const u = i % 21;
        const v = Math.floor(i / 21);
        const along = u / 20;
        const height = 1 - v / 12;
        attribute.setXYZ(i, along * 1.08, height * 0.68, Math.sin(phase - along * 5.5 + height * 0.7) * 0.12 * along + Math.sin(phase * 0.57 + along * 8) * 0.024 * along);
      }
      attribute.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  });
  return <group ref={group} position={position}>
    <mesh position={[0, 0.88, 0]} castShadow><cylinderGeometry args={[0.025, 0.035, 1.76, 12]} /><meshStandardMaterial color="#ccd6df" metalness={0.7} roughness={0.28} /></mesh>
    <mesh ref={cloth} position={[0, 1.44, 0.02]} castShadow><planeGeometry args={[1.08, 0.68, 20, 12]} /><meshStandardMaterial map={texture} side={THREE.DoubleSide} roughness={0.82} metalness={0.02} emissive="#49350f" emissiveIntensity={0.16} /></mesh>
  </group>;
}

function EarthInDistance() {
  const earthMap = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const context = canvas.getContext("2d");
    const ocean = context.createLinearGradient(0, 0, 0, 512);
    ocean.addColorStop(0, "#1c5a91");
    ocean.addColorStop(0.5, "#1762a5");
    ocean.addColorStop(1, "#103c73");
    context.fillStyle = ocean;
    context.fillRect(0, 0, 1024, 512);

    const continents = [
      [[.08,.25],[.12,.18],[.18,.16],[.23,.21],[.28,.24],[.31,.31],[.27,.36],[.24,.42],[.19,.43],[.18,.51],[.14,.49],[.12,.42],[.09,.38]],
      [[.25,.48],[.30,.49],[.33,.55],[.32,.62],[.30,.69],[.29,.77],[.26,.84],[.24,.76],[.23,.67],[.22,.59]],
      [[.40,.26],[.44,.21],[.50,.20],[.54,.24],[.59,.21],[.65,.22],[.70,.19],[.76,.22],[.81,.27],[.87,.28],[.91,.34],[.86,.38],[.81,.36],[.77,.41],[.70,.39],[.66,.43],[.61,.40],[.58,.44],[.55,.40],[.52,.37],[.47,.39],[.44,.34],[.41,.33]],
      [[.47,.39],[.52,.38],[.56,.43],[.58,.50],[.56,.58],[.54,.66],[.51,.71],[.49,.66],[.47,.59],[.45,.53],[.44,.46]],
      [[.77,.59],[.81,.56],[.86,.58],[.88,.63],[.85,.68],[.81,.69],[.77,.65]],
      [[.91,.45],[.94,.43],[.96,.46],[.95,.51],[.92,.52]],
    ];
    for (const outline of continents) {
      const path = new Path2D();
      outline.forEach(([x, y], index) => index ? path.lineTo(x * canvas.width, y * canvas.height) : path.moveTo(x * canvas.width, y * canvas.height));
      path.closePath();
      context.fillStyle = "#71976f";
      context.fill(path);
      context.strokeStyle = "#9bb389";
      context.lineWidth = 2;
      context.stroke(path);
      context.globalAlpha = 0.22;
      context.fillStyle = "#c3ba91";
      context.fill(path);
      context.globalAlpha = 1;
    }
    context.fillStyle = "#d7e7ed";
    context.globalAlpha = 0.82;
    context.beginPath();
    context.ellipse(512, 17, 300, 13, 0, 0, Math.PI * 2);
    context.ellipse(512, 496, 230, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 0.14;
    for (let band = 0; band < 7; band += 1) {
      context.beginPath();
      const y = 90 + band * 56;
      for (let x = -40; x <= 1064; x += 8) {
        const waveY = y + Math.sin(x * 0.025 + band * 1.7) * 8 + Math.sin(x * 0.008 + band) * 12;
        if (x === -40) context.moveTo(x, waveY); else context.lineTo(x, waveY);
      }
      context.strokeStyle = "#edf5ff";
      context.lineWidth = 5 + (band % 3) * 2;
      context.stroke();
    }
    context.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
  return (
    <group position={[-8.2, 4.85, -15]} rotation={[0.12, -0.2, -0.16]}>
      <mesh><sphereGeometry args={[1.85, 64, 48]} /><meshBasicMaterial map={earthMap} fog={false} /></mesh>
      <mesh><sphereGeometry args={[1.97, 64, 48]} /><meshBasicMaterial color="#63b6ff" transparent opacity={0.16} side={THREE.BackSide} fog={false} /></mesh>
      <mesh position={[0, 0, 0]}><sphereGeometry args={[2.04, 64, 48]} /><meshBasicMaterial color="#65bfff" transparent opacity={0.08} side={THREE.BackSide} fog={false} blending={THREE.AdditiveBlending} /></mesh>
    </group>
  );
}
function DistantPlanet({ position, radius, colors, rings = false }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 256;
    const context = canvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
    context.fillStyle = gradient; context.fillRect(0, 0, canvas.width, canvas.height);
    context.globalAlpha = 0.23;
    for (let band = 0; band < 18; band += 1) {
      const y = band * 15 + Math.sin(band * 1.7) * 7;
      context.beginPath();
      context.moveTo(0, y);
      for (let x = 0; x <= canvas.width; x += 16) context.lineTo(x, y + Math.sin(x * 0.022 + band) * 5 + Math.sin(x * 0.007 + band * 2) * 6);
      context.strokeStyle = band % 3 === 0 ? "#fff1d2" : "#382a32";
      context.lineWidth = 5 + (band % 4) * 2;
      context.stroke();
    }
    context.globalAlpha = 1;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [colors]);
  return <group position={position}>
    <mesh><sphereGeometry args={[radius, 48, 36]} /><meshBasicMaterial map={map} fog={false} /></mesh>
    <mesh><sphereGeometry args={[radius * 1.08, 40, 32]} /><meshBasicMaterial color={rings ? "#e4cda2" : colors[0]} transparent opacity={0.09} side={THREE.BackSide} fog={false} /></mesh>
    {rings && <mesh rotation={[Math.PI / 2.35, 0.12, -0.22]}><ringGeometry args={[radius * 1.35, radius * 2.05, 72]} /><meshBasicMaterial color="#d9c39b" transparent opacity={0.52} side={THREE.DoubleSide} depthWrite={false} /></mesh>}
  </group>;
}

function DistantPlanets() {
  return <>
    <DistantPlanet position={[15, 9, -28]} radius={1.05} colors={["#683b39", "#d98155", "#9b513d", "#e4a16b"]} />
    <DistantPlanet position={[25, 13, -34]} radius={1.45} colors={["#846a4c", "#e1c99a", "#ad8e64", "#f2dfb4"]} rings />
    <DistantPlanet position={[-3, 16, -34]} radius={1.75} colors={["#9b6248", "#e3bf91", "#b87f60", "#edd6b6"]} />
  </>;
}

function LandingStation({ targetX = 0, simulation, running }) {
  const guide = useRef(null);
  const touchdownGlow = useRef(null);
  const flash = useRef(0);
  const wasContacted = useRef(false);
  const wasDone = useRef(false);
  const successColor = useMemo(() => new THREE.Color("#64efbd"), []);
  const failureColor = useMemo(() => new THREE.Color("#ff777f"), []);
  const idleColor = useMemo(() => new THREE.Color("#f3b94f"), []);
  const contacted = Boolean(simulation?.left_leg_contact || simulation?.right_leg_contact);
  useFrame((_, delta) => {
    if (contacted && !wasContacted.current) flash.current = 1.35;
    if (simulation?.done && !wasDone.current) flash.current = 1.6;
    wasContacted.current = contacted;
    wasDone.current = Boolean(simulation?.done);
    flash.current = Math.max(0, flash.current - delta * 0.42);
    const nearThrust = running && simulation?.action === 2 && (simulation?.altitude ?? 8) < 0.8;
    const glow = flash.current + (nearThrust ? 0.42 : 0);
    if (guide.current) {
      const color = simulation?.done ? (simulation.safe_landing ? successColor : failureColor) : idleColor;
      guide.current.color.lerp(color, 1 - Math.exp(-delta * 3));
      guide.current.opacity = 0.76 + Math.min(glow, 1.6) * 0.14;
    }
    if (touchdownGlow.current) touchdownGlow.current.intensity += ((0.2 + glow * 1.55) - touchdownGlow.current.intensity) * (1 - Math.exp(-delta * 4));
  });
  return (
    <group position={[targetX, -0.2, 0]}>
      <mesh receiveShadow position={[0, -0.2, 0]}>
        <cylinderGeometry args={[2.45, 2.72, 0.24, 96]} />
        <meshStandardMaterial color="#3f4652" metalness={0.5} roughness={0.72} />
      </mesh>
      <mesh position={[0, -0.065, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.85, 1.91, 96]} /><meshBasicMaterial ref={guide} color="#f3b94f" transparent opacity={0.76} />
      </mesh>
      <mesh position={[0, -0.062, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.28, 0.32, 48]} /><meshBasicMaterial color="#b9d7f1" />
      </mesh>
      {/* Landing guide bars on the pad */}
      {[0, 1, 2, 3].map((i) => <mesh key={i} position={[0, -0.058, 0]} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 4]}><boxGeometry args={[0.055, 1.2, 0.008]} /><meshBasicMaterial color="#b7a06d" transparent opacity={0.6} /></mesh>)}
      {/* Marker lights */}
      {Array.from({ length: 8 }, (_, i) => {
        const angle = (i / 8) * Math.PI * 2;
        return <group key={i} position={[Math.cos(angle) * 2.12, -0.035, Math.sin(angle) * 2.12]}><mesh><cylinderGeometry args={[0.065, 0.08, 0.075, 16]} /><meshStandardMaterial color="#c4cbd3" metalness={0.72} roughness={0.24} /></mesh><pointLight position={[0, 0.12, 0]} color="#f0c875" intensity={0.28} distance={1.4} /></group>;
      })}
      <pointLight ref={touchdownGlow} position={[0, 0.42, 0]} color="#8edbff" intensity={0.2} distance={5.5} decay={2} />
    </group>
  );
}

function LunarTerrain() {
  const surfaceMap = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 256;
    const context = canvas.getContext("2d");
    const image = context.createImageData(canvas.width, canvas.height);
    let seed = 7319;
    for (let i = 0; i < image.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const grain = 94 + (seed % 48);
      image.data[i] = grain + 8;
      image.data[i + 1] = grain + 5;
      image.data[i + 2] = grain;
      image.data[i + 3] = 255;
    }
    context.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(14, 14);
    return texture;
  }, []);
  const terrain = useMemo(() => {
    const geometry = new THREE.CircleGeometry(36, 192);
    const positions = geometry.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getY(i);
      const radial = Math.hypot(x, z);
      const roughness = Math.sin(x * 1.7) * Math.cos(z * 1.35) * 0.012 + Math.sin((x - z) * 2.4) * 0.008;
      const distantRim = Math.exp(-Math.pow((radial - 17.5) / 0.85, 2)) * 0.24;
      const farCrater = Math.exp(-Math.pow((radial - 11.8) / 0.52, 2)) * 0.13 - Math.exp(-Math.pow((radial - 11.8) / 1.5, 2)) * 0.12;
      const relief = Math.sin(x * 0.34) * 0.045 + Math.cos(z * 0.27) * 0.04 + Math.sin((x + z) * 0.18) * 0.028 + roughness + distantRim + farCrater;
      positions.setZ(i, relief);
    }
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  const rocks = useMemo(() => Array.from({ length: 190 }, (_, i) => {
    const angle = i * 2.399963;
    const radius = 3.9 + ((i * 17) % 257) / 10;
    const size = 0.045 + ((i * 11) % 23) / 100;
    const elongation = 0.62 + ((i * 7) % 65) / 100;
    return { position: [Math.cos(angle) * radius, -0.49 + size * 0.2, Math.sin(angle) * radius], size, scale: [1 + (i % 4) * 0.12, elongation, 0.82 + (i % 3) * 0.14], rotation: [i * 0.31, i * 0.72, i * 0.13] };
  }), []);
  const regolith = useMemo(() => {
    const count = 2200;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = i * 2.399963;
      const radius = 3.15 + ((i * 73) % 3100) / 100;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = -0.505 + Math.sin(x * 0.34) * 0.045 + Math.cos(z * 0.27) * 0.04 + Math.sin((x + z) * 0.18) * 0.028;
      positions.set([x, y, z], i * 3);
    }
    return positions;
  }, []);
  const craters = [[4.8, -2.9, 0.54], [-5.4, 3.1, 0.42], [7.2, 2.6, 0.68], [-7.4, -3.5, 0.58], [10.1, -5.8, 0.92], [-12.4, -7.5, 1.18], [15.2, 4.6, 1.42], [-18.5, 8.5, 1.7]];
  return (
    <group>
      <mesh geometry={terrain} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, 0]} receiveShadow>
        <meshStandardMaterial color="#a5a09a" map={surfaceMap} roughness={1} metalness={0} />
      </mesh>
      <points frustumCulled={false}><bufferGeometry><bufferAttribute attach="attributes-position" args={[regolith, 3]} /></bufferGeometry><pointsMaterial color="#d2c8b6" size={0.028} sizeAttenuation transparent opacity={0.26} depthWrite={false} /></points>
      {rocks.map((rock, i) => <mesh key={i} position={rock.position} rotation={rock.rotation} scale={rock.scale} castShadow receiveShadow><dodecahedronGeometry args={[rock.size, 0]} /><meshStandardMaterial color={i % 4 === 0 ? "#87837c" : i % 3 === 0 ? "#777a80" : "#9a9285"} roughness={0.98} /></mesh>)}
      {craters.map(([x, z, r], i) => (
        <group key={i} position={[x, -0.49, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r * 0.9, r * 1.22, 48]} /><meshStandardMaterial color="#6e6c68" roughness={1} transparent opacity={0.5} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><torusGeometry args={[r * 0.83, r * 0.11, 8, 48]} /><meshStandardMaterial color="#a09b90" roughness={1} /></mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[r * 0.68, r, 48]} /><meshStandardMaterial color="#414650" roughness={1} /></mesh>
          <mesh position={[0, -0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[r * 0.67, 48]} /><meshStandardMaterial color="#393d46" roughness={1} /></mesh>
        </group>
      ))}
    </group>
  );
}

function CameraFollower({ simulation, controls, targetX, cameraMode, vehicle }) {
  const { camera } = useThree();
  const previousMode = useRef(cameraMode);
  const transitionTime = useRef(0);
  useFrame((_, delta) => {
    if (!controls.current || !simulation) return;
    if (previousMode.current !== cameraMode) {
      previousMode.current = cameraMode;
      transitionTime.current = 1.25;
    }
    const follow = 1 - Math.exp(-delta * 1.9);
    const targetXNow = targetX + clamp((simulation.x ?? 0) * 1.55, -5.8, 5.8);
    const category = VEHICLES.find((item) => item.id === vehicle)?.category;
    const focusHeight = category === "Rocket" ? 0.9 : category === "Rover" ? 0.65 : 0.72;
    const targetY = -0.28 + (simulation.altitude ?? 0) * 2 + focusHeight;
    const dx = (targetXNow - controls.current.target.x) * follow;
    const dy = (targetY - controls.current.target.y) * follow;
    controls.current.target.x += dx;
    controls.current.target.y += dy;
    camera.position.x += dx;
    camera.position.y += dy;
    if (transitionTime.current > 0) {
      const targetDistance = cameraMode === "close" ? 8.2 : 16.8;
      const offset = camera.position.clone().sub(controls.current.target);
      const distance = Math.max(offset.length(), 0.01);
      const nextDistance = THREE.MathUtils.damp(distance, targetDistance, 3.2, delta);
      camera.position.copy(controls.current.target).addScaledVector(offset.normalize(), nextDistance);
      transitionTime.current = Math.max(0, transitionTime.current - delta);
    }
    controls.current.update();
  });
  return null;
}

function Scene({ simulation, running, vehicle, landingZone, scorePopups, onPopupExpire, night, cameraMode }) {
  const controls = useRef(null);
  const selected = VEHICLES.find((item) => item.id === vehicle) ?? VEHICLES[0];
  const zone = LANDING_ZONES.find((item) => item.id === landingZone) ?? LANDING_ZONES[0];
  return (
    <Canvas camera={{ position: [8.2, 5.1, 14.2], fov: 43, near: 0.1, far: 150 }} shadows dpr={[1, 2]}>
      <SceneLighting night={night} />
      <SkyNebula night={night} />
      <Stars radius={110} depth={75} count={3000} factor={2.6} saturation={0.32} fade speed={running ? 0.18 : 0} />
      <SpaceStars />
      <GalaxyBand night={night} />
      <EarthInDistance />
      <DistantPlanets />
      <LunarTerrain />
      <LandingStation targetX={zone.sceneX} simulation={simulation} running={running} />
      <LandingDust simulation={simulation} running={running} targetX={zone.sceneX} />
      {selected.category === "Rocket" ? <RocketVehicle simulation={simulation} running={running} vehicle={vehicle} targetX={zone.sceneX} /> : selected.category === "Rover" ? <RoverVehicle simulation={simulation} running={running} vehicle={vehicle} targetX={zone.sceneX} /> : <Lander simulation={simulation} running={running} vehicle={vehicle} targetX={zone.sceneX} />}
      <DeployedIndianFlag landed={Boolean(simulation?.done && simulation?.safe_landing)} position={[zone.sceneX + 1.55, 0, 0.9]} />
      {scorePopups.map((popup) => <RewardFloater key={popup.id} popup={popup} onExpire={onPopupExpire} />)}
      <OrbitControls ref={controls} target={[0, 1.15, 0]} enablePan={false} enableDamping dampingFactor={0.06} minDistance={cameraMode === "close" ? 5 : 9} maxDistance={cameraMode === "close" ? 15 : 28} maxPolarAngle={Math.PI * 0.48} />
      <CameraFollower simulation={simulation} controls={controls} targetX={zone.sceneX} cameraMode={cameraMode} vehicle={vehicle} />
    </Canvas>
  );
}

async function api(path, options = {}) {
  const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  if (!response.ok) throw new Error(`Backend returned ${response.status}`);
  return response.json();
}

function createAudioRig() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  const context = new AudioContextClass();
  const master = context.createGain();
  master.gain.value = 0.32;
  master.connect(context.destination);

  const engine = context.createOscillator();
  engine.type = "sawtooth";
  engine.frequency.value = 54;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 150;
  const engineGain = context.createGain();
  engineGain.gain.value = 0.0001;
  engine.connect(filter).connect(engineGain).connect(master);
  engine.start();

  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < channel.length; i += 1) channel[i] = (Math.random() * 2 - 1) * 0.28;
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const noiseFilter = context.createBiquadFilter();
  noiseFilter.type = "lowpass";
  noiseFilter.frequency.value = 260;
  const noiseGain = context.createGain();
  noiseGain.gain.value = 0.0001;
  noise.connect(noiseFilter).connect(noiseGain).connect(master);
  noise.start();
  return { context, master, engine, engineGain, filter, noiseGain };
}

export default function App() {
  const [simulation, setSimulation] = useState(null);
  const [apiOnline, setApiOnline] = useState(false);
  const [running, setRunning] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [cameraMode, setCameraMode] = useState("wide");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [nightMode, setNightMode] = useState(false);
  const [error, setError] = useState("");
  const [startAltitude, setStartAltitude] = useState(1.4);
  const [landingZone, setLandingZone] = useState("shiv-shakti");
  const [startApproach, setStartApproach] = useState("center");
  const [vehicle, setVehicle] = useState("vikram");
  const [scorePopups, setScorePopups] = useState([]);
  const busy = useRef(false);
  const audio = useRef(null);
  const scoreAccumulator = useRef(0);
  const lastPopupStep = useRef(-1);
  const flightHistory = useRef([]);

  const resetSimulation = async (altitude = startAltitude, autoStart = true) => {
    setError("");
    setIsReplaying(false);
    scoreAccumulator.current = 0;
    lastPopupStep.current = -1;
    setScorePopups([]);
    const approach = START_APPROACHES.find((item) => item.id === startApproach) ?? START_APPROACHES[0];
    try {
      const state = await api("/api/reset", { method: "POST", body: JSON.stringify({ altitude, landing_zone: landingZone, start_x: approach.x }) });
      flightHistory.current = [state];
      setSimulation(state);
      setApiOnline(true);
      setRunning(autoStart);
    } catch {
      setApiOnline(false);
      setError("Start the PPO backend to connect the trained model.");
    }
  };

  const toggleSound = async () => {
    if (soundEnabled) {
      const rig = audio.current;
      audio.current = null;
      setSoundEnabled(false);
      if (rig) await rig.context.close();
      return;
    }
    audio.current = createAudioRig();
    if (audio.current) {
      await audio.current.context.resume();
      setSoundEnabled(true);
    }
  };

  const replayFlight = () => {
    if (flightHistory.current.length < 2) return;
    scoreAccumulator.current = 0;
    lastPopupStep.current = -1;
    setScorePopups([]);
    setIsReplaying(true);
  };

  useEffect(() => { resetSimulation(1.4, false); }, []);

  useEffect(() => {
    if (!isReplaying || flightHistory.current.length < 2) return undefined;
    const tape = flightHistory.current;
    let cursor = 0;
    setRunning(false);
    setSimulation(tape[0]);
    const interval = window.setInterval(() => {
      cursor = Math.min(cursor + 1, tape.length - 1);
      setSimulation(tape[cursor]);
      if (cursor >= tape.length - 1) setIsReplaying(false);
    }, 45);
    return () => window.clearInterval(interval);
  }, [isReplaying]);

  useEffect(() => {
    if (!simulation || !simulation.episode_steps) return;
    scoreAccumulator.current += Number(simulation.reward ?? 0);
    const shouldEmit = simulation.episode_steps % 5 === 0 || simulation.done;
    if (!shouldEmit || lastPopupStep.current === simulation.episode_steps) return;
    lastPopupStep.current = simulation.episode_steps;
    const delta = scoreAccumulator.current;
    scoreAccumulator.current = 0;
    if (Math.abs(delta) < 0.6) return;
    const id = `${simulation.episode_steps}-${Math.round(performance.now())}`;
    const value = Math.abs(delta) >= 10 ? Math.round(Math.abs(delta)) : Math.abs(delta).toFixed(1);
    const label = `${delta > 0 ? "+" : "−"}${value} pts`;
    const activeVehicle = VEHICLES.find((item) => item.id === vehicle) ?? VEHICLES[0];
    const popupHeight = activeVehicle.category === "Rocket" ? 3.8 : activeVehicle.category === "Rover" ? 2.8 : 2.65;
    const zone = LANDING_ZONES.find((item) => item.id === simulation.landing_zone) ?? LANDING_ZONES[0];
    const position = [clamp((simulation.x ?? 0) * 1.55 + zone.sceneX, -6, 6), -0.28 + (simulation.altitude ?? 0) * 2.0 + popupHeight, 0];
    setScorePopups((current) => {
      const previous = current.slice(-1);
      const stackedPosition = [position[0], position[1] + previous.length * 0.46, position[2]];
      return [...previous, { id, label, positive: delta > 0, position: stackedPosition }];
    });
  }, [simulation?.episode_steps, vehicle]);

  useEffect(() => {
    const rig = audio.current;
    if (!rig) return;
    const active = soundEnabled && running && !simulation?.done;
    const action = simulation?.action;
    const thrust = active && action === 2 ? 0.18 : active && (action === 1 || action === 3) ? 0.06 : 0.008;
    const now = rig.context.currentTime;
    rig.engineGain.gain.setTargetAtTime(thrust, now, 0.16);
    rig.noiseGain.gain.setTargetAtTime(thrust * 0.48, now, 0.2);
    rig.engine.frequency.setTargetAtTime(action === 2 ? 62 : 48, now, 0.2);
    rig.filter.frequency.setTargetAtTime(action === 2 ? 185 : 115, now, 0.2);
  }, [simulation?.action, simulation?.done, running, soundEnabled]);

  useEffect(() => {
    const rig = audio.current;
    if (!soundEnabled || !rig || !simulation?.done) return;
    const context = rig.context;
    const success = simulation.safe_landing;
    [success ? 660 : 220, success ? 880 : 165].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, context.currentTime + index * 0.16);
      gain.gain.exponentialRampToValueAtTime(success ? 0.14 : 0.08, context.currentTime + index * 0.16 + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.16 + 0.65);
      oscillator.connect(gain).connect(rig.master);
      oscillator.start(context.currentTime + index * 0.16);
      oscillator.stop(context.currentTime + index * 0.16 + 0.7);
    });
  }, [simulation?.done, simulation?.safe_landing, soundEnabled]);

  useEffect(() => () => { if (audio.current) audio.current.context.close(); }, []);

  const removeScorePopup = (id) => setScorePopups((current) => current.filter((popup) => popup.id !== id));

  useEffect(() => {
    if (!apiOnline || !running || isReplaying) return undefined;
    let cancelled = false;
    let timer;
    const tick = async () => {
      if (!busy.current) {
        busy.current = true;
        try {
          const next = await api("/api/step", { method: "POST" });
          if (!cancelled) {
            if (next.episode_steps > 0 && flightHistory.current.at(-1)?.episode_steps !== next.episode_steps) {
              flightHistory.current.push(next);
              if (flightHistory.current.length > 2001) flightHistory.current.shift();
            }
            setSimulation(next);
            if (next.done) setRunning(false);
          }
        } catch {
          if (!cancelled) {
            setApiOnline(false);
            setRunning(false);
            setError("The PPO backend connection was interrupted.");
          }
        } finally { busy.current = false; }
      }
      if (!cancelled) timer = window.setTimeout(tick, 100);
    };
    timer = window.setTimeout(tick, 100);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [apiOnline, running, isReplaying]);

  const bothLegs = simulation?.left_leg_contact && simulation?.right_leg_contact;
  const statusText = !apiOnline ? "CONNECTING" : isReplaying ? "FLIGHT REPLAY" : simulation?.done ? simulation.safe_landing ? "SOFT LANDING" : simulation.landing_failure ? "LANDING FAILED" : "EPISODE COMPLETE" : running ? "PPO GUIDANCE ACTIVE" : "READY TO DESCEND";
  const statusClass = apiOnline && (!simulation?.done || simulation.safe_landing) ? "online" : "offline";
  const activeZoneId = simulation?.episode_steps ? simulation.landing_zone : landingZone;
  const activeZone = LANDING_ZONES.find((item) => item.id === activeZoneId) ?? LANDING_ZONES[0];

  return (
    <main className="studio">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon" aria-hidden="true"><span>अ</span></div>
          <div><h1>CHANDRAYAAN · MISSION CONTROL</h1><p>PPO lunar descent · selectable landing zones</p></div>
        </div>
        <div className={`status ${statusClass}`}><span className="status-dot" /> {statusText}</div>
      </header>

      <section className="hero">
        <div>
          <div className="eyebrow">TARGET ZONE &nbsp; / &nbsp; {LANDING_ZONES.find((item) => item.id === landingZone)?.coordinates}</div>
          <h2>{LANDING_ZONES.find((item) => item.id === landingZone)?.heading} <span>Landing</span></h2>
          <p className="subtitle">Choose a landing zone and approach point for the trained PPO descent.</p>
        </div>
        <div className="mission-controls">
          <button className="sound-button" type="button" onClick={toggleSound} aria-pressed={soundEnabled} title={soundEnabled ? "Turn sound off" : "Turn sound on"}>
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />} {soundEnabled ? "Sound on" : "Enable sound"}
          </button>
          <button className="mode-button" type="button" onClick={() => setNightMode((value) => !value)} title={nightMode ? "Switch to day lighting" : "Switch to night lighting"} aria-pressed={nightMode}>
            {nightMode ? <Moon size={16} /> : <Sun size={16} />} {nightMode ? "Night mode" : "Day mode"}
          </button>
          <button className="camera-button" type="button" onClick={() => setCameraMode((mode) => mode === "close" ? "wide" : "close")} aria-pressed={cameraMode === "close"} title={cameraMode === "close" ? "Switch to wide camera" : "Switch to close-up camera"}>
            <Camera size={16} /> {cameraMode === "close" ? "Wide view" : "Close-up"}
          </button>
          {simulation?.done && flightHistory.current.length > 1 && <button className="replay-button" type="button" onClick={replayFlight} disabled={isReplaying}>
            <RotateCcw size={15} /> {isReplaying ? "Replaying" : "Replay flight"}
          </button>}
          <button className="pause-button" type="button" disabled={!apiOnline || simulation?.done || !simulation?.episode_steps || isReplaying} onClick={() => setRunning((value) => !value)}>
            {running ? "Ⅱ  Pause descent" : "▶  Resume descent"}
          </button>
          <button className="primary-button" type="button" onClick={() => resetSimulation(startAltitude, true)}>
            {simulation?.episode_steps ? "↻  New landing" : "Begin descent"}
          </button>
        </div>
      </section>

      <section className="control-strip" aria-label="Flight configuration">
        <div className="selector-field target-field">
          <label htmlFor="target-choice">TARGET LANDING AREA</label>
          <select id="target-choice" value={landingZone} onChange={(event) => setLandingZone(event.target.value)}>
            {LANDING_ZONES.map((zone) => <option key={zone.id} value={zone.id}>{zone.label}</option>)}
          </select>
          <small>Applied on next landing · moves the target pad</small>
        </div>
        <div className="selector-field approach-field">
          <label htmlFor="approach-choice">STARTING APPROACH</label>
          <select id="approach-choice" value={startApproach} onChange={(event) => setStartApproach(event.target.value)}>
            {START_APPROACHES.map((approach) => <option key={approach.id} value={approach.id}>{approach.label}</option>)}
          </select>
          <small>Applied on next landing · relative to selected pad</small>
        </div>
        <div className="selector-field vehicle-field">
          <label htmlFor="vehicle-choice">VEHICLE MODEL</label>
          <select id="vehicle-choice" value={vehicle} onChange={(event) => setVehicle(event.target.value)}>
            <optgroup label="Lunar landers"><option value="vikram">Vikram lander</option><option value="survey-lander">Polar survey lander</option></optgroup>
            <optgroup label="Rovers"><option value="pragyan">Pragyan rover carrier</option><option value="polar-rover">Polar scout rover</option></optgroup>
            <optgroup label="Rockets"><option value="lunar-rocket">Lunar transfer rocket</option><option value="reusable-rocket">Reusable lunar booster</option></optgroup>
          </select>
          <small>Display model · PPO landing physics stays the same</small>
        </div>
        <div className="selector-field altitude-field">
          <label htmlFor="start-altitude">STARTING ALTITUDE <output>{startAltitude.toFixed(1)} sim units</output></label>
          <input id="start-altitude" type="range" min="1.0" max="2.2" step="0.1" value={startAltitude} onChange={(event) => setStartAltitude(Number(event.target.value))} />
          <small>Applied to the next landing · higher starts take longer</small>
        </div>
      </section>

      {error && <div className="connection-error"><span>{error}</span><button type="button" onClick={() => resetSimulation(startAltitude, true)}>Retry connection</button></div>}

      <section className="viewport" aria-label={`Live PPO-controlled landing at ${activeZone.label}`}>
        <Scene simulation={simulation} running={running} vehicle={vehicle} landingZone={activeZoneId} scorePopups={scorePopups} onPopupExpire={removeScorePopup} night={nightMode} cameraMode={cameraMode} />
        <div className="scene-topline"><span className="live-indicator"><i /> {isReplaying ? "FLIGHT REPLAY" : running ? "LIVE DESCENT" : simulation?.done ? (simulation.safe_landing ? "TOUCHDOWN CONFIRMED" : simulation.landing_failure ? "UNSTABLE TOUCHDOWN · POINTS DEDUCTED" : "FLIGHT ENDED") : apiOnline ? "READY · SELECT ALTITUDE" : "SIMULATION PAUSED"}</span><span className="scene-label">{VEHICLES.find((item) => item.id === vehicle)?.label.toUpperCase()} · PPO AUTOPILOT</span></div>
        <div className="scene-coordinates"><b>{activeZone.label.toUpperCase()}</b><span>{activeZone.coordinates}</span></div>
        <div className="altitude-ruler"><span>DESCENT ALTITUDE · ENV UNITS</span><b>{simulation ? Math.max(0, simulation.altitude).toFixed(2) : "—"}</b></div>
      </section>

      <section className="metrics" aria-label="Live simulation telemetry">
        <article><p>ALTITUDE · ENV UNITS</p><h3>{simulation ? <>{Math.max(0, simulation.altitude).toFixed(2)} <span>SIM</span></> : "—"}</h3><small>{bothLegs ? <span className="green">● BOTH LANDING LEGS CONTACT</span> : simulation?.safe_landing ? <span className="green">● STABLE TOUCHDOWN · {LANDING_ZONES.find((item) => item.id === landingZone)?.heading.toUpperCase()}</span> : `Target zone · ${activeZone.heading}`}</small></article>
        <article><p>VERTICAL SPEED · ENV UNITS/STEP</p><h3 className="orange">{simulation ? simulation.vertical_velocity.toFixed(2) : "—"}</h3><small>Stability tracked by the policy</small></article>
        <article><p>ACTIVE CONTROL</p><h3>{simulation?.action_name ?? "Awaiting policy"}</h3><small>Trained deterministic PPO action</small></article>
        <article><p>MISSION POINTS</p><h3 className={simulation?.episode_reward >= 0 ? "green" : "orange"}>{simulation ? `${simulation.episode_reward.toFixed(0)} PTS` : "—"}</h3><small>{simulation?.safe_landing ? "Soft landing confirmed" : simulation?.done && simulation?.landing_failure ? "Landing failed · 100 point penalty" : simulation?.done ? "Flight complete · review result" : `${simulation?.episode_steps ?? 0} flight steps so far`}</small></article>
      </section>
      <footer>CHANDRAYAAN-3 PPO SIMULATION &nbsp;|&nbsp; SELECTED ZONE · {LANDING_ZONES.find((item) => item.id === landingZone)?.heading.toUpperCase()} &nbsp;|&nbsp; MODEL · BEST_MODEL.ZIP</footer>
    </main>
  );
}
