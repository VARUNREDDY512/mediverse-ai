import { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Sphere, Float, Stars, Trail, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

// ── DNA Strand ───────────────────────────────────────────────
function DNAStrand({ offset = 0, color = '#0B5ED7', emissive = '#00D4FF' }) {
  const groupRef = useRef();
  const count = 60;

  const { positions, rungPositions } = useMemo(() => {
    const positions = [];
    const rungPositions = [];
    for (let i = 0; i < count; i++) {
      const t = (i / count) * Math.PI * 5 + offset;
      const y = (i / count) * 5 - 2.5;
      positions.push(new THREE.Vector3(Math.cos(t) * 0.7, y, Math.sin(t) * 0.7));
    }
    // Rungs every 5
    for (let i = 0; i < count; i += 5) {
      const t = (i / count) * Math.PI * 5 + offset;
      const t2 = (i / count) * Math.PI * 5 + offset + Math.PI;
      const y = (i / count) * 5 - 2.5;
      const p1 = new THREE.Vector3(Math.cos(t) * 0.7, y, Math.sin(t) * 0.7);
      const p2 = new THREE.Vector3(Math.cos(t2) * 0.7, y, Math.sin(t2) * 0.7);
      rungPositions.push({ p1, p2, mid: p1.clone().lerp(p2, 0.5) });
    }
    return { positions, rungPositions };
  }, [offset]);

  useFrame((_, delta) => {
    if (groupRef.current) groupRef.current.rotation.y += delta * 0.18;
  });

  return (
    <group ref={groupRef}>
      {positions.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color={color} emissive={emissive} emissiveIntensity={0.8} />
        </mesh>
      ))}
      {rungPositions.map(({ p1, p2, mid }, i) => {
        const len = p1.distanceTo(p2);
        const dir = new THREE.Vector3().subVectors(p2, p1).normalize();
        const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        return (
          <group key={`rung-${i}`}>
            <mesh position={mid} quaternion={quat}>
              <cylinderGeometry args={[0.012, 0.012, len, 6]} />
              <meshStandardMaterial color="#00D4FF" emissive="#00D4FF" emissiveIntensity={0.4} transparent opacity={0.6} />
            </mesh>
            {/* Rung end caps */}
            <mesh position={p1}>
              <sphereGeometry args={[0.06, 10, 10]} />
              <meshStandardMaterial color="#00D4FF" emissive="#00D4FF" emissiveIntensity={1} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

// ── Mouse-reactive camera controller ────────────────────────
function MouseReactive() {
  const { camera } = useThree();
  const mouse = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e) => {
      mouse.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  useFrame(() => {
    camera.position.x += (mouse.current.x * 1.2 - camera.position.x) * 0.04;
    camera.position.y += (mouse.current.y * 0.8 - camera.position.y) * 0.04;
    camera.lookAt(0, 0, 0);
  });

  return null;
}

// ── Main exported component ──────────────────────────────────
export default function DNAScene({ className = '' }) {
  const [contextLost, setContextLost] = useState(false);
  const cleanupRef = useRef(null);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, []);

  const handleCreated = ({ gl }) => {
    cleanupRef.current?.();

    const canvas = gl.domElement;
    const onContextLost = (event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);

    cleanupRef.current = () => {
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('webglcontextrestored', onContextRestored, false);
    };
  };

  return (
    <div className={`relative w-full h-full ${className}`}>
      {contextLost && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(0,212,255,0.16),rgba(11,94,215,0.08)_45%,transparent_75%)]"
        />
      )}
      <Canvas
        camera={{ position: [0, 0, 6], fov: 48 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={handleCreated}
        style={{
          background: 'transparent',
          opacity: contextLost ? 0 : 1,
          transition: 'opacity 300ms ease',
        }}
      >
        <ambientLight intensity={0.3} />
        <pointLight position={[4, 4, 4]} intensity={2} color="#0B5ED7" />
        <pointLight position={[-4, -2, 2]} intensity={1.5} color="#00D4FF" />
        <pointLight position={[0, 4, -4]} intensity={1} color="#3B82F6" />

        <Stars radius={100} depth={60} count={2000} factor={3} saturation={0.5} fade speed={0.3} />
        <Sparkles count={60} scale={6} size={1.5} speed={0.25} color="#00D4FF" />

        <Float speed={1.5} rotationIntensity={0.15} floatIntensity={0.4}>
          <DNAStrand offset={0} color="#0B5ED7" emissive="#00D4FF" />
          <DNAStrand offset={Math.PI} color="#00D4FF" emissive="#0B5ED7" />
        </Float>


        <MouseReactive />
      </Canvas>
    </div>
  );
}
