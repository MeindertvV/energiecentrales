import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import type {
  BoilerHouseParams,
  ChimneyStackParams,
  DistrictHeatingStationParams,
  FlueGasCleaningParams,
  HyperbolicCoolingTowerParams,
  SlagBunkerParams,
  TippingHallParams,
  TransformerYardParams,
  TurbineHallParams,
  WasteBunkerParams,
  WetCoolingCellsParams,
} from '../../../types/scene3d';

export const TippingHallMesh: React.FC<{
  params: TippingHallParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#475569', xray }) => {
  const { widthM: w, lengthM: l, heightM: h, gateCount, hasRamp } = params;
  const gates = Math.max(1, Math.min(14, Math.round(gateCount)));

  return (
    <group>
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color={color}
          metalness={0.35}
          roughness={0.65}
          transparent={xray}
          opacity={xray ? 0.26 : 1}
        />
        <Edges color="#1e293b" threshold={15} />
      </mesh>

      {/* Luifel boven de stortpoorten (Westzijde) */}
      <mesh position={[-l * 0.5 - 1.8, h - 1.2, 0]} castShadow>
        <boxGeometry args={[3.6, 0.35, w * 0.94]} />
        <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.5} />
      </mesh>

      {/* Vrachtwagen-rolpoorten */}
      {Array.from({ length: gates }).map((_, idx) => {
        const zPos = -w * 0.42 + (gates === 1 ? w * 0.42 : (idx * w * 0.84) / (gates - 1));
        return (
          <mesh key={`gate-${idx}`} position={[-l * 0.5 - 0.06, 3.2, zPos]}>
            <boxGeometry args={[0.14, 5.2, Math.min(4.2, (w * 0.72) / gates)]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
        );
      })}

      {/* Oprit / manoeuvreerplaat */}
      {hasRamp && (
        <mesh position={[-l * 0.5 - 6, 0.25, 0]} receiveShadow>
          <boxGeometry args={[12, 0.5, w * 0.9]} />
          <meshStandardMaterial color="#334155" roughness={0.85} />
        </mesh>
      )}
    </group>
  );
};

export const WasteBunkerMesh: React.FC<{
  params: WasteBunkerParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#64748b', xray }) => {
  const { widthM: w, lengthM: l, heightM: h, craneCount } = params;
  const craneH = h * 0.75;

  return (
    <group>
      {/* Massieve betonnen afvalbunker */}
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color={color}
          metalness={0.15}
          roughness={0.82}
          transparent={xray}
          opacity={xray ? 0.25 : 1}
        />
        <Edges color="#334155" threshold={15} />
      </mesh>

      {/* Kraanbaan-lichtstraat op het dak */}
      <mesh position={[0, h + 1.4, 0]} castShadow>
        <boxGeometry args={[l * 0.82, 2.8, w * 0.92]} />
        <meshStandardMaterial
          color="#38bdf8"
          metalness={0.3}
          roughness={0.25}
          transparent
          opacity={xray ? 0.2 : 0.55}
        />
      </mesh>

      {/* Interne kraanbrug + poliepgrijper zichtbaar bij X-Ray */}
      {Array.from({ length: Math.max(1, Math.min(3, craneCount)) }).map((_, cIdx) => {
        const zOff = (cIdx - (craneCount - 1) * 0.5) * (w * 0.42);
        return (
          <group key={`crane-${cIdx}`} position={[0, craneH, zOff]}>
            <mesh>
              <boxGeometry args={[l * 0.88, 0.9, 1.4]} />
              <meshStandardMaterial color="#eab308" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, -4, 0]}>
              <sphereGeometry args={[1.4, 10, 10]} />
              <meshStandardMaterial color="#ea580c" metalness={0.5} roughness={0.5} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export const BoilerHouseMesh: React.FC<{
  params: BoilerHouseParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#334155', xray }) => {
  const lines = Math.max(1, Math.min(8, Math.round(params.lines)));
  const lineW = Math.max(8, params.lineWidthM);
  const totalW = lines * lineW;
  const l = Math.max(16, params.lengthM);
  const h = Math.max(24, params.heightM);

  return (
    <group>
      {/* Ketelhuis-schil per verbrandingslijn zodat de lijnen architectonisch herkenbaar zijn */}
      {Array.from({ length: lines }).map((_, idx) => {
        const zCenter = -totalW * 0.5 + (idx + 0.5) * lineW;
        return (
          <group key={`bline-${idx}`} position={[0, 0, zCenter]}>
            <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
              <boxGeometry args={[l, h, lineW - 0.35]} />
              <meshStandardMaterial
                color={color}
                metalness={0.45}
                roughness={0.55}
                transparent={xray}
                opacity={xray ? 0.22 : 1}
              />
              <Edges color="#0f172a" threshold={15} />
            </mesh>

            {/* Dakontluchter / ketellantaarn per lijn */}
            <mesh position={[-l * 0.12, h + 1.3, 0]} castShadow>
              <boxGeometry args={[l * 0.5, 2.6, lineW * 0.4]} />
              <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.45} />
            </mesh>

            {/* Interne roosteroven + stoomketel + keteltrommel (zichtbaar bij X-Ray!) */}
            <group>
              {/* Vuurhaard / Rooster */}
              <mesh position={[-l * 0.22, 7, 0]}>
                <boxGeometry args={[l * 0.38, 9, lineW * 0.52]} />
                <meshStandardMaterial
                  color="#ea580c"
                  emissive="#c2410c"
                  emissiveIntensity={xray ? 0.65 : 0.1}
                  roughness={0.5}
                />
              </mesh>
              {/* Eerste/tweede/derde trek stoomketel */}
              <mesh position={[l * 0.06, h * 0.52, 0]}>
                <boxGeometry args={[l * 0.48, h * 0.76, lineW * 0.55]} />
                <meshStandardMaterial color="#94a3b8" metalness={0.7} roughness={0.3} />
              </mesh>
              {/* Stoomtrommel bovenin */}
              <mesh position={[-l * 0.05, h * 0.86, 0]} rotation={[0, 0, Math.PI * 0.5]}>
                <cylinderGeometry args={[1.35, 1.35, l * 0.36, 16]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.8} roughness={0.2} />
              </mesh>
            </group>
          </group>
        );
      })}

      {/* Externe trappentoren & liftkoker */}
      {params.hasStairTower && (
        <mesh position={[-l * 0.28, h * 0.52, totalW * 0.5 + 2.1]} castShadow>
          <boxGeometry args={[5.2, h * 1.04, 4.2]} />
          <meshStandardMaterial color="#1e293b" metalness={0.4} roughness={0.6} />
          <Edges color="#fbbf24" threshold={15} />
        </mesh>
      )}
    </group>
  );
};

export const FlueGasCleaningMesh: React.FC<{
  params: FlueGasCleaningParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#3b82f6', xray }) => {
  const lines = Math.max(1, Math.min(8, Math.round(params.lines)));
  const lineW = Math.max(8, params.lineWidthM);
  const totalW = lines * lineW;
  const l = Math.max(16, params.lengthM);
  const h = Math.max(18, params.heightM);
  const scrubbers = Math.max(1, Math.min(3, Math.round(params.scrubberCountPerLine)));

  return (
    <group>
      {Array.from({ length: lines }).map((_, idx) => {
        const zCenter = -totalW * 0.5 + (idx + 0.5) * lineW;
        return (
          <group key={`rgr-${idx}`} position={[0, 0, zCenter]}>
            {/* Hoofdframe / filterhal */}
            <mesh position={[l * 0.08, h * 0.48, 0]} castShadow receiveShadow>
              <boxGeometry args={[l * 0.65, h * 0.85, lineW - 1.2]} />
              <meshStandardMaterial
                color={color}
                metalness={0.35}
                roughness={0.55}
                transparent={xray}
                opacity={xray ? 0.28 : 0.92}
              />
              <Edges color="#1e3a8a" threshold={15} />
            </mesh>

            {/* Cilindrische sproeidrogers / gaswassers vooraan */}
            {Array.from({ length: scrubbers }).map((__, sIdx) => {
              const sOffsetZ =
                scrubbers === 1 ? 0 : (sIdx - (scrubbers - 1) * 0.5) * (lineW * 0.44);
              const scrubRad = Math.min(2.4, lineW * 0.19);
              return (
                <mesh
                  key={`scrub-${idx}-${sIdx}`}
                  position={[-l * 0.34, h * 0.52, sOffsetZ]}
                  castShadow
                >
                  <cylinderGeometry args={[scrubRad, scrubRad * 0.88, h * 0.96, 20]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.32} />
                </mesh>
              );
            })}

            {/* SCR / DeNOx reactorblok & zuigtrekventilator aan uitlaatzijde */}
            <mesh position={[l * 0.42, h * 0.42, 0]} castShadow>
              <boxGeometry args={[l * 0.18, h * 0.65, lineW * 0.58]} />
              <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.4} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

export const ChimneyStackMesh: React.FC<{
  params: ChimneyStackParams;
  color?: string;
  animate: boolean;
}> = ({ params, color = '#cbd5e1', animate }) => {
  const { heightM: h, baseDiameterM: baseD, topDiameterM: topD, flues, aviationStripes, hasMonitoringPlatform } = params;
  const puffRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame(({ clock }) => {
    if (!animate) return;
    const t = clock.getElapsedTime();
    puffRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const cycle = (t * 0.28 + idx * 0.33) % 1;
      mesh.position.y = h + 3 + cycle * 24;
      mesh.position.x = cycle * 6;
      const scale = 1 + cycle * 2.4;
      mesh.scale.set(scale, scale * 0.75, scale);
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.28;
    });
  });

  const flueCount = Math.max(1, Math.min(4, Math.round(flues)));
  const topRad = topD * 0.5;

  return (
    <group>
      {/* Schoorsteenmantel */}
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[topRad, baseD * 0.5, h, 28]} />
        <meshStandardMaterial color={color} roughness={0.7} metalness={0.18} />
      </mesh>

      {/* Rood-witte luchtvaartwaarschuwingsbanden bovenin */}
      {aviationStripes && (
        <>
          <mesh position={[0, h * 0.94, 0]}>
            <cylinderGeometry args={[topRad * 1.02, topRad * 1.05, h * 0.06, 28]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
          <mesh position={[0, h * 0.88, 0]}>
            <cylinderGeometry args={[topRad * 1.05, topRad * 1.08, h * 0.06, 28]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.5} />
          </mesh>
          <mesh position={[0, h * 0.82, 0]}>
            <cylinderGeometry args={[topRad * 1.08, topRad * 1.11, h * 0.06, 28]} />
            <meshStandardMaterial color="#dc2626" roughness={0.5} />
          </mesh>
        </>
      )}

      {/* Emissiemeetbordes op ~62% hoogte */}
      {hasMonitoringPlatform && (
        <mesh position={[0, h * 0.62, 0]} castShadow>
          <cylinderGeometry args={[topRad * 1.48, topRad * 1.48, 0.45, 28]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.45} />
        </mesh>
      )}

      {/* Individuele rookgasbuizen bovenop de mantel */}
      {Array.from({ length: flueCount }).map((_, idx) => {
        const angle = (idx * Math.PI * 2) / flueCount;
        const offset = flueCount === 1 ? 0 : topRad * 0.45;
        const flueRad = flueCount === 1 ? topRad * 0.58 : topRad * 0.3;
        return (
          <mesh
            key={`flue-${idx}`}
            position={[Math.cos(angle) * offset, h + 2.2, Math.sin(angle) * offset]}
          >
            <cylinderGeometry args={[flueRad, flueRad, 4.6, 18]} />
            <meshStandardMaterial color="#475569" metalness={0.75} roughness={0.3} />
          </mesh>
        );
      })}

      {/* Subtiele schone waterdamppluim */}
      {animate &&
        [0, 1, 2].map((idx) => (
          <mesh
            key={`puff-${idx}`}
            ref={(el) => {
              puffRefs.current[idx] = el;
            }}
            position={[0, h + 5, 0]}
          >
            <sphereGeometry args={[topRad * 0.7, 12, 12]} />
            <meshStandardMaterial color="#e2e8f0" transparent opacity={0.2} depthWrite={false} />
          </mesh>
        ))}
    </group>
  );
};

export const TurbineHallMesh: React.FC<{
  params: TurbineHallParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#0f766e', xray }) => {
  const { widthM: w, lengthM: l, heightM: h } = params;

  return (
    <group>
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color={color}
          metalness={0.42}
          roughness={0.52}
          transparent={xray}
          opacity={xray ? 0.25 : 1}
        />
        <Edges color="#134e4a" threshold={15} />
      </mesh>

      {/* Daklichtstraat */}
      <mesh position={[0, h + 0.45, 0]}>
        <boxGeometry args={[l * 0.76, 0.9, w * 0.35]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.25} metalness={0.2} />
      </mesh>

      {/* Interne stoomturbine + generator op tafelblad (zichtbaar bij X-Ray) */}
      <group position={[0, h * 0.38, 0]}>
        <mesh position={[0, -h * 0.19, 0]}>
          <boxGeometry args={[l * 0.68, h * 0.36, w * 0.42]} />
          <meshStandardMaterial color="#475569" roughness={0.75} />
        </mesh>
        {/* Hogedruk/lagedruk turbinehuis */}
        <mesh position={[-l * 0.14, 1.8, 0]} rotation={[0, 0, Math.PI * 0.5]}>
          <cylinderGeometry args={[2.1, 1.5, l * 0.28, 20]} />
          <meshStandardMaterial color="#f59e0b" metalness={0.65} roughness={0.3} />
        </mesh>
        {/* Generator */}
        <mesh position={[l * 0.16, 1.9, 0]}>
          <boxGeometry args={[l * 0.24, 3.6, 3.8]} />
          <meshStandardMaterial color="#0284c7" metalness={0.55} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
};

export const WetCoolingCellsMesh: React.FC<{
  params: WetCoolingCellsParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#64748b', xray }) => {
  const cells = Math.max(1, Math.min(10, Math.round(params.cells)));
  const s = Math.max(6, params.cellSizeM);
  const h = Math.max(6, params.heightM);
  const totalLen = cells * s;

  return (
    <group>
      {/* Koelwaterbassin + cellenkast */}
      <mesh position={[0, h * 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[totalLen, h * 0.9, s]} />
        <meshStandardMaterial
          color={color}
          metalness={0.3}
          roughness={0.65}
          transparent={xray}
          opacity={xray ? 0.35 : 1}
        />
        <Edges color="#1e293b" threshold={15} />
      </mesh>

      {/* Diffusor-uitblaasringen bovenop elke cel */}
      {Array.from({ length: cells }).map((_, idx) => {
        const xPos = -totalLen * 0.5 + (idx + 0.5) * s;
        return (
          <mesh key={`wcell-${idx}`} position={[xPos, h * 0.9 + 1.5, 0]} castShadow>
            <cylinderGeometry args={[s * 0.38, s * 0.34, 3.0, 22, 1, true]} />
            <meshStandardMaterial color="#cbd5e1" side={THREE.DoubleSide} roughness={0.5} />
          </mesh>
        );
      })}
    </group>
  );
};

export const HyperbolicCoolingTowerMesh: React.FC<{
  params: HyperbolicCoolingTowerParams;
  color?: string;
}> = ({ params, color = '#cbd5e1' }) => {
  const { baseDiameterM: baseD, topDiameterM: topD, heightM: h } = params;

  const latheGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    const rBase = baseD * 0.5;
    const rTop = topD * 0.5;
    const rThroat = Math.min(rBase, rTop) * 0.86;
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const y = frac * h;
      // Vloeiende hyperboloïde insnoering op 74% hoogte
      const t = (frac - 0.74) / 0.74;
      const rad =
        frac <= 0.74
          ? rThroat + (rBase - rThroat) * t * t
          : rThroat + (rTop - rThroat) * Math.pow((frac - 0.74) / 0.26, 2);
      pts.push(new THREE.Vector2(rad, y));
    }
    return new THREE.LatheGeometry(pts, 32);
  }, [baseD, topD, h]);

  return (
    <group>
      <mesh position={[0, 1.2, 0]} receiveShadow>
        <cylinderGeometry args={[baseD * 0.54, baseD * 0.55, 2.4, 32]} />
        <meshStandardMaterial color="#475569" roughness={0.8} />
      </mesh>
      <mesh geometry={latheGeo} position={[0, 2.2, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={color} side={THREE.DoubleSide} roughness={0.78} />
      </mesh>
    </group>
  );
};

export const DistrictHeatingStationMesh: React.FC<{
  params: DistrictHeatingStationParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#ea580c', xray }) => {
  const { tankDiameterM: d, tankHeightM: th, pumpHallLengthM: pl } = params;

  return (
    <group>
      {/* Geïsoleerde Fernwärme-accumulatortank */}
      <mesh position={[-pl * 0.35, th * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[d * 0.5, d * 0.5, th, 28]} />
        <meshStandardMaterial color={color} metalness={0.45} roughness={0.42} />
      </mesh>
      <mesh position={[-pl * 0.35, th + 0.8, 0]}>
        <cylinderGeometry args={[d * 0.1, d * 0.5, 1.6, 28]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.35} />
      </mesh>

      {/* Warmtewisselaar- en pompenhal */}
      <mesh position={[d * 0.42 + pl * 0.22, 5.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[pl, 11, Math.max(12, d * 0.95)]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.35}
          roughness={0.6}
          transparent={xray}
          opacity={xray ? 0.3 : 1}
        />
        <Edges color="#0f172a" threshold={15} />
      </mesh>
    </group>
  );
};

export const SlagBunkerMesh: React.FC<{
  params: SlagBunkerParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#57534e', xray }) => {
  const { widthM: w, lengthM: l, heightM: h } = params;
  return (
    <group>
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color={color}
          roughness={0.78}
          metalness={0.2}
          transparent={xray}
          opacity={xray ? 0.3 : 1}
        />
        <Edges color="#292524" threshold={15} />
      </mesh>
    </group>
  );
};

export const TransformerYardMesh: React.FC<{
  params: TransformerYardParams;
  color?: string;
}> = ({ params, color = '#475569' }) => {
  const { widthM: w, lengthM: l, transformerCount } = params;
  const count = Math.max(1, Math.min(5, Math.round(transformerCount)));

  return (
    <group>
      {/* Grindbed / fundatieplaat */}
      <mesh position={[0, 0.2, 0]} receiveShadow>
        <boxGeometry args={[l, 0.4, w]} />
        <meshStandardMaterial color="#334155" roughness={0.9} />
      </mesh>

      {/* Step-up trafo's met scheidings-brandmuren */}
      {Array.from({ length: count }).map((_, idx) => {
        const xOff = (idx - (count - 1) * 0.5) * (l / Math.max(count, 1.5));
        return (
          <group key={`trafo-${idx}`} position={[xOff, 0.4, 0]}>
            <mesh position={[0, 2.2, 0]} castShadow>
              <boxGeometry args={[3.4, 4.4, 4.8]} />
              <meshStandardMaterial color={color} metalness={0.65} roughness={0.38} />
            </mesh>
            {/* Hoogspannings-doorvoeringen */}
            {[-1.2, 0, 1.2].map((bz, bIdx) => (
              <mesh key={`bush-${bIdx}`} position={[0, 5.2, bz]} rotation={[0, 0, 0.12]}>
                <cylinderGeometry args={[0.16, 0.24, 1.8, 10]} />
                <meshStandardMaterial color="#7c2d12" roughness={0.35} />
              </mesh>
            ))}
            {/* Betonnen brandmuur tussen trafo's */}
            {idx < count - 1 && (
              <mesh position={[l / (count * 2), 3.2, 0]} castShadow>
                <boxGeometry args={[0.35, 6.4, 6.8]} />
                <meshStandardMaterial color="#94a3b8" roughness={0.85} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* Hoogspanningsportaal */}
      <mesh position={[0, 9.5, -w * 0.42]}>
        <boxGeometry args={[l * 0.85, 0.45, 0.45]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.35} />
      </mesh>
      {[-l * 0.38, l * 0.38].map((px, pIdx) => (
        <mesh key={`portal-col-${pIdx}`} position={[px, 4.8, -w * 0.42]}>
          <boxGeometry args={[0.5, 9.6, 0.5]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
};
