import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Edges } from '@react-three/drei';
import type {
  CustomBuildingVolumeParams,
  CustomConveyorBridgeParams,
  CustomDuctPipeParams,
  CustomSiloTankParams,
  CustomSteelFrameParams,
} from '../../../types/scene3d';

interface SegmentBoxOrCylProps {
  from: [number, number, number];
  to: [number, number, number];
  profile: 'round' | 'rectangular';
  sizeA: number;
  sizeB: number;
  color: string;
}

const DuctSegment: React.FC<SegmentBoxOrCylProps> = ({
  from,
  to,
  profile,
  sizeA,
  sizeB,
  color,
}) => {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const diff = end.clone().sub(start);
  const len = diff.length();
  if (len < 0.08) return null;

  const mid = start.clone().addScaledVector(diff, 0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    diff.clone().normalize()
  );

  return (
    <group>
      <mesh position={mid} quaternion={quat} castShadow receiveShadow>
        {profile === 'round' ? (
          <cylinderGeometry args={[sizeA * 0.5, sizeA * 0.5, len, 20]} />
        ) : (
          <boxGeometry args={[sizeA, len, sizeB]} />
        )}
        <meshStandardMaterial color={color} metalness={0.62} roughness={0.34} />
      </mesh>
      {/* Kniestuk / bocht-aansluiting op eindpunt */}
      <mesh position={end} castShadow>
        {profile === 'round' ? (
          <sphereGeometry args={[sizeA * 0.53, 16, 16]} />
        ) : (
          <boxGeometry args={[sizeA * 1.04, sizeB * 1.04, sizeA * 1.04]} />
        )}
        <meshStandardMaterial color={color} metalness={0.62} roughness={0.34} />
      </mesh>
    </group>
  );
};

export const CustomDuctPipeMesh: React.FC<{
  params: CustomDuctPipeParams;
  color?: string;
}> = ({ params, color = '#d97706' }) => {
  const {
    profile,
    diameterOrWidthM: sizeA,
    rectHeightM: sizeB,
    dxM,
    dzM,
    startElevationM: yStart,
    endElevationM: yEnd,
    bridgeElevationM: yBridge,
    hasSupportColumns,
  } = params;

  const waypoints: [number, number, number][] = useMemo(() => {
    const pts: [number, number, number][] = [[0, yStart, 0]];
    if (Math.abs(yBridge - yStart) > 0.15) {
      pts.push([0, yBridge, 0]);
    }
    if (Math.abs(dxM) > 0.15) {
      pts.push([dxM, yBridge, 0]);
    }
    if (Math.abs(dzM) > 0.15) {
      pts.push([dxM, yBridge, dzM]);
    }
    if (Math.abs(yEnd - yBridge) > 0.15) {
      pts.push([dxM, yEnd, dzM]);
    }
    return pts;
  }, [dxM, dzM, yStart, yBridge, yEnd]);

  // Automatische stalen pijpbrug-jukken onder het horizontale traject
  const supportPosts = useMemo(() => {
    if (!hasSupportColumns || yBridge < 2) return [];
    const posts: [number, number][] = [];
    const absX = Math.abs(dxM);
    if (absX >= 8) {
      const nX = Math.max(1, Math.floor(absX / 14));
      for (let i = 1; i <= nX; i++) {
        const frac = i / (nX + 1);
        posts.push([dxM * frac, 0]);
      }
    }
    const absZ = Math.abs(dzM);
    if (absZ >= 8) {
      const nZ = Math.max(1, Math.floor(absZ / 14));
      for (let i = 1; i <= nZ; i++) {
        const frac = i / (nZ + 1);
        posts.push([dxM, dzM * frac]);
      }
    }
    return posts;
  }, [dxM, dzM, yBridge, hasSupportColumns]);

  const supportClearanceY = Math.max(1, yBridge - sizeA * 0.55);

  return (
    <group>
      {waypoints.slice(0, -1).map((pt, idx) => (
        <DuctSegment
          key={`seg-${idx}`}
          from={pt}
          to={waypoints[idx + 1]}
          profile={profile}
          sizeA={sizeA}
          sizeB={sizeB}
          color={color}
        />
      ))}

      {supportPosts.map(([px, pz], idx) => (
        <group key={`sup-${idx}`} position={[px, 0, pz]}>
          <mesh position={[-sizeA * 0.55, supportClearanceY * 0.5, 0]} castShadow>
            <boxGeometry args={[0.35, supportClearanceY, 0.35]} />
            <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[sizeA * 0.55, supportClearanceY * 0.5, 0]} castShadow>
            <boxGeometry args={[0.35, supportClearanceY, 0.35]} />
            <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.4} />
          </mesh>
          <mesh position={[0, supportClearanceY, 0]}>
            <boxGeometry args={[sizeA * 1.5, 0.38, 0.45]} />
            <meshStandardMaterial color="#64748b" metalness={0.65} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

export const CustomSteelFrameMesh: React.FC<{
  params: CustomSteelFrameParams;
  color?: string;
}> = ({ params, color = '#eab308' }) => {
  const w = Math.max(2, params.widthM);
  const l = Math.max(2, params.lengthM);
  const h = Math.max(2, params.heightM);
  const levels = Math.max(1, Math.min(8, Math.round(params.levels)));
  const spacing = Math.max(2.5, params.baySpacingM);

  const nx = Math.max(1, Math.round(l / spacing));
  const nz = Math.max(1, Math.round(w / spacing));

  const xs = Array.from({ length: nx + 1 }, (_, i) => -l * 0.5 + (i * l) / nx);
  const zs = Array.from({ length: nz + 1 }, (_, j) => -w * 0.5 + (j * w) / nz);
  const ys = Array.from({ length: levels }, (_, k) => ((k + 1) * h) / levels);

  return (
    <group>
      {/* Kolommenraster */}
      {xs.map((xPos, ix) =>
        zs.map((zPos, iz) => (
          <mesh key={`scol-${ix}-${iz}`} position={[xPos, h * 0.5, zPos]} castShadow>
            <boxGeometry args={[0.38, h, 0.38]} />
            <meshStandardMaterial color={color} metalness={0.6} roughness={0.38} />
          </mesh>
        ))
      )}

      {/* Verdiepingsliggers & optionele roosterbordesvloeren */}
      {ys.map((yLvl, lvlIdx) => (
        <group key={`lvl-${lvlIdx}`} position={[0, yLvl, 0]}>
          {zs.map((zPos, iz) => (
            <mesh key={`bx-${iz}`} position={[0, 0, zPos]}>
              <boxGeometry args={[l + 0.35, 0.34, 0.28]} />
              <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
          {xs.map((xPos, ix) => (
            <mesh key={`bz-${ix}`} position={[xPos, 0, 0]}>
              <boxGeometry args={[0.28, 0.34, w + 0.35]} />
              <meshStandardMaterial color={color} metalness={0.6} roughness={0.4} />
            </mesh>
          ))}
          {params.hasDeckGrating && (
            <>
              <mesh position={[0, 0.18, 0]} receiveShadow>
                <boxGeometry args={[l, 0.08, w]} />
                <meshStandardMaterial
                  color="#475569"
                  metalness={0.7}
                  roughness={0.5}
                  transparent
                  opacity={0.82}
                />
              </mesh>
              {/* Veiligheidsreling op bovenste dek */}
              {lvlIdx === ys.length - 1 && (
                <mesh position={[0, 0.65, 0]}>
                  <boxGeometry args={[l + 0.1, 1.1, w + 0.1]} />
                  <meshStandardMaterial color="#facc15" wireframe />
                </mesh>
              )}
            </>
          )}
        </group>
      ))}

      {/* Kruisverbanden */}
      {params.hasBracing && xs.length >= 2 && (
        <group>
          {[zs[0], zs[zs.length - 1]].map((zSide, sIdx) => {
            const bayLen = xs[1] - xs[0];
            const dLen = Math.hypot(bayLen, h);
            const ang = Math.atan2(h, bayLen);
            const midX = (xs[0] + xs[1]) * 0.5;
            return (
              <React.Fragment key={`sbrace-${sIdx}`}>
                <mesh position={[midX, h * 0.5, zSide]} rotation={[0, 0, ang]}>
                  <boxGeometry args={[dLen, 0.16, 0.16]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.4} />
                </mesh>
                <mesh position={[midX, h * 0.5, zSide]} rotation={[0, 0, -ang]}>
                  <boxGeometry args={[dLen, 0.16, 0.16]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.4} />
                </mesh>
              </React.Fragment>
            );
          })}
        </group>
      )}

      {/* Schuine buitentrap */}
      {params.hasStairs && (
        <mesh
          position={[l * 0.5 + 1.2, h * 0.5, 0]}
          rotation={[Math.atan2(w * 0.5, h), 0, 0]}
          castShadow
        >
          <boxGeometry args={[1.3, Math.hypot(h, w * 0.5), 0.35]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.6} roughness={0.4} />
        </mesh>
      )}
    </group>
  );
};

export const CustomBuildingVolumeMesh: React.FC<{
  params: CustomBuildingVolumeParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#64748b', xray }) => {
  const { widthM: w, lengthM: l, heightM: h, elevationY, roofShape, roofHeightM: rh, facadeStyle } = params;

  const gableRoofGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-w * 0.5, 0);
    shape.lineTo(w * 0.5, 0);
    if (roofShape === 'mono_slope') {
      shape.lineTo(w * 0.5, rh);
      shape.lineTo(-w * 0.5, 0.2);
    } else {
      shape.lineTo(0, rh);
    }
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: l, bevelEnabled: false });
  }, [w, l, rh, roofShape]);

  const metalness = facadeStyle === 'architectural' ? 0.65 : facadeStyle === 'corrugated' ? 0.45 : 0.15;
  const roughness = facadeStyle === 'concrete' ? 0.85 : 0.48;

  return (
    <group position={[0, elevationY, 0]}>
      <mesh position={[0, h * 0.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[l, h, w]} />
        <meshStandardMaterial
          color={color}
          metalness={metalness}
          roughness={roughness}
          transparent={xray}
          opacity={xray ? 0.28 : 1}
        />
        <Edges color="#1e293b" threshold={15} />
      </mesh>

      {/* Lichtband bij glass_strip of architectural gevel */}
      {(facadeStyle === 'glass_strip' || facadeStyle === 'architectural') && (
        <mesh position={[0, h * 0.68, 0]}>
          <boxGeometry args={[l + 0.12, Math.min(2.6, h * 0.22), w + 0.12]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.2} metalness={0.3} transparent opacity={0.7} />
        </mesh>
      )}

      {/* Dakvormen */}
      {(roofShape === 'gable' || roofShape === 'mono_slope') && (
        <mesh
          geometry={gableRoofGeo}
          position={[-l * 0.5, h, 0]}
          rotation={[0, Math.PI * 0.5, 0]}
          castShadow
        >
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.5} />
        </mesh>
      )}

      {roofShape === 'arched' && (
        <mesh
          position={[0, h, 0]}
          rotation={[0, 0, Math.PI * 0.5]}
          scale={[1, 1, w / Math.max(1, rh * 2)]}
          castShadow
        >
          <cylinderGeometry args={[rh, rh, l, 24, 1, false, 0, Math.PI]} />
          <meshStandardMaterial color="#334155" metalness={0.55} roughness={0.42} />
        </mesh>
      )}
    </group>
  );
};

export const CustomSiloTankMesh: React.FC<{
  params: CustomSiloTankParams;
  color?: string;
}> = ({ params, color = '#e2e8f0' }) => {
  const { diameterM: d, cylinderHeightM: ch, onLegs, legHeightM: lh, coneRoof } = params;
  const r = d * 0.5;
  const baseY = onLegs ? lh : 0;

  return (
    <group>
      {/* Poten + conische uitlooptrechter OF vlakke fundatie */}
      {onLegs ? (
        <>
          {[0, 1, 2, 3].map((idx) => {
            const ang = (idx * Math.PI) / 2 + Math.PI * 0.25;
            return (
              <mesh
                key={`leg-${idx}`}
                position={[Math.cos(ang) * r * 0.78, lh * 0.5, Math.sin(ang) * r * 0.78]}
                castShadow
              >
                <boxGeometry args={[0.32, lh, 0.32]} />
                <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.4} />
              </mesh>
            );
          })}
          <mesh position={[0, lh - r * 0.45, 0]}>
            <coneGeometry args={[r * 0.96, r * 0.9, 24]} />
            <meshStandardMaterial color={color} metalness={0.55} roughness={0.35} />
          </mesh>
        </>
      ) : (
        <mesh position={[0, 0.25, 0]} receiveShadow>
          <cylinderGeometry args={[r * 1.12, r * 1.15, 0.5, 24]} />
          <meshStandardMaterial color="#475569" roughness={0.85} />
        </mesh>
      )}

      {/* Cilinderlichaam */}
      <mesh position={[0, baseY + ch * 0.5, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, ch, 26]} />
        <meshStandardMaterial color={color} metalness={0.58} roughness={0.32} />
      </mesh>

      {/* Kegeldak */}
      {coneRoof && (
        <mesh position={[0, baseY + ch + r * 0.32, 0]} castShadow>
          <coneGeometry args={[r * 1.02, r * 0.65, 26]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.65} roughness={0.35} />
        </mesh>
      )}

      {/* Kooiladder langs de cilinder */}
      <mesh position={[r + 0.35, baseY + ch * 0.5, 0]}>
        <cylinderGeometry args={[0.38, 0.38, ch, 10, 1, true]} />
        <meshStandardMaterial color="#f59e0b" wireframe />
      </mesh>
    </group>
  );
};

export const CustomConveyorBridgeMesh: React.FC<{
  params: CustomConveyorBridgeParams;
  color?: string;
}> = ({ params, color = '#0284c7' }) => {
  const { lengthM: len, widthM: w, startHeightM: y1, endHeightM: y2, hasSupportTowers } = params;
  const dy = y2 - y1;
  const bridgeLen = Math.hypot(len, dy);
  const pitch = Math.atan2(dy, len);
  const midX = len * 0.5;
  const midY = (y1 + y2) * 0.5;

  return (
    <group>
      {/* Schuine transportgalerij vanaf [0, y1, 0] naar [len, y2, 0] */}
      <mesh position={[midX, midY, 0]} rotation={[0, 0, pitch]} castShadow receiveShadow>
        <boxGeometry args={[bridgeLen, w * 0.88, w]} />
        <meshStandardMaterial color={color} metalness={0.45} roughness={0.48} />
        <Edges color="#0c4a6e" threshold={15} />
      </mesh>

      {/* Tussensteunbok halverwege */}
      {hasSupportTowers && midY > 2.5 && (
        <group position={[midX, (midY - w * 0.45) * 0.5, 0]}>
          <mesh position={[0, 0, -w * 0.38]} castShadow>
            <boxGeometry args={[0.42, midY - w * 0.45, 0.42]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, w * 0.38]} castShadow>
            <boxGeometry args={[0.42, midY - w * 0.45, 0.42]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.4} />
          </mesh>
        </group>
      )}
    </group>
  );
};
