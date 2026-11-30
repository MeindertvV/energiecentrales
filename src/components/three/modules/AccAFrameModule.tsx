import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Edges } from '@react-three/drei';
import type {
  AccAFrameParams,
  AccSingleBayParams,
  StructuralAFrameParams,
} from '../../../types/scene3d';
import { computeAccAFrameApexHeight } from '../../../lib/componentCatalog';

/**
 * Pure hulpfunctie (ook gebruikt door unit-tests) die de exacte positie en X-rotatie
 * van het linker (-Z) en rechter (+Z) dakvlak van een A-Frame straat berekent,
 * zodat beide schuine buizenbundels gegarandeerd in de nok samenkomen (/^\).
 */
export function computeAFrameSlopeTransforms(
  tableHeightM: number,
  triangleRiseM: number,
  streetZ: number,
  halfBase: number
) {
  const slopeLength = Math.hypot(halfBase, triangleRiseM);
  // In Three.js (rechtshandig): rotatie +alpha rond +X kantelt de +Y top richting +Z!
  // Dus de flank op (streetZ - halfBase/2) moet +alpha draaien om naar streetZ toe te wijzen,
  // en de flank op (streetZ + halfBase/2) moet -alpha draaien om naar streetZ toe te wijzen.
  const alpha = Math.atan2(halfBase, triangleRiseM);
  const midY = tableHeightM + triangleRiseM * 0.5;

  return {
    slopeLength,
    alpha,
    northSlope: {
      position: [0, midY, streetZ - halfBase * 0.5] as [number, number, number],
      rotationX: +alpha,
    },
    southSlope: {
      position: [0, midY, streetZ + halfBase * 0.5] as [number, number, number],
      rotationX: -alpha,
    },
  };
}

/**
 * Bouwt een exact gecentreerd driehoekig prisma in het Y-Z vlak met dikte langs X:
 * basis van z = -halfBase tot +halfBase op y = 0, top op (z = 0, y = rise).
 */
function createTriangleBulkheadGeometry(thicknessX: number, halfBase: number, rise: number) {
  const hx = thicknessX * 0.5;
  const geom = new THREE.BufferGeometry();

  const positions = new Float32Array([
    // Westvlak (-hx), normaal (-1, 0, 0)
    -hx, 0, -halfBase,
    -hx, rise, 0,
    -hx, 0, halfBase,

    // Oostvlak (+hx), normaal (+1, 0, 0)
    hx, 0, -halfBase,
    hx, 0, halfBase,
    hx, rise, 0,

    // Ondervlak
    -hx, 0, -halfBase,
    -hx, 0, halfBase,
    hx, 0, halfBase,
    -hx, 0, -halfBase,
    hx, 0, halfBase,
    hx, 0, -halfBase,

    // Noordelijke schuine zijde
    -hx, 0, -halfBase,
    hx, 0, -halfBase,
    hx, rise, 0,
    -hx, 0, -halfBase,
    hx, rise, 0,
    -hx, rise, 0,

    // Zuidelijke schuine zijde
    -hx, 0, halfBase,
    -hx, rise, 0,
    hx, rise, 0,
    -hx, 0, halfBase,
    hx, rise, 0,
    hx, 0, halfBase,
  ]);

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

interface FanRotorProps {
  position: [number, number, number];
  diameter: number;
  animate: boolean;
}

const AxialFanUnit: React.FC<FanRotorProps> = ({ position, diameter, animate }) => {
  const rotorRef = useRef<THREE.Group>(null);
  const radius = diameter * 0.5;

  useFrame((_, delta) => {
    if (animate && rotorRef.current) {
      rotorRef.current.rotation.y += delta * 2.8;
    }
  });

  return (
    <group position={position}>
      {/* Stalen ventilator-inlaatconus (Einströmdüse) onder het ventilatordek */}
      <mesh castShadow receiveShadow>
        <cylinderGeometry args={[radius * 1.0, radius * 1.08, 1.25, 28, 1, true]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.58}
          roughness={0.42}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Motor- en tandwielkastbrug */}
      <mesh position={[0, -0.35, 0]}>
        <cylinderGeometry args={[radius * 0.16, radius * 0.19, 1.15, 14]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.5, 0]}>
        <boxGeometry args={[diameter * 0.98, 0.18, 0.24]} />
        <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.4} />
      </mesh>

      {/* Draaiende axiaalbladen (7 schoepen zoals bij moderne LuKo's) */}
      <group ref={rotorRef} position={[0, 0.08, 0]}>
        {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
          const angle = (idx * Math.PI * 2) / 7;
          return (
            <group key={idx} rotation={[0, angle, 0]}>
              <mesh position={[radius * 0.54, 0, 0]} rotation={[0.3, 0, 0]}>
                <boxGeometry args={[radius * 0.78, 0.06, radius * 0.2]} />
                <meshStandardMaterial color="#e2e8f0" metalness={0.45} roughness={0.32} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
};

export const AccAFrameMesh: React.FC<{
  params: AccAFrameParams;
  color?: string;
  animate: boolean;
  xray: boolean;
}> = ({ params, color = '#94a3b8', animate, xray }) => {
  const streets = Math.max(1, Math.min(10, Math.round(params.streets)));
  const bays = Math.max(1, Math.min(12, Math.round(params.baysPerStreet)));
  const bayW = Math.max(6, params.bayWidthM);
  const bayL = Math.max(6, params.bayLengthM);
  const tableH = Math.max(5, params.tableHeightM);
  const steamDia = Math.max(0.8, params.steamDuctDiameterM);
  const fanDia = Math.min(bayW * 0.84, bayL * 0.84, params.fanDiameterM);

  const totalLength = bays * bayL; // Lengterichting van de straten langs X
  const totalWidth = streets * bayW; // Breedte over alle straten langs Z

  const { triangleRiseM, roofApexY, steamHeaderCenterY, halfBaseM: halfBase } = computeAccAFrameApexHeight({
    tableHeightM: tableH,
    bayWidthM: bayW,
    apexAngleDeg: params.apexAngleDeg,
    steamDuctDiameterM: steamDia,
  });

  // Driehoekige kop- en tussenschotten (Schottwände) die exact de A-vorm vullen
  const endGableGeo = useMemo(
    () => createTriangleBulkheadGeometry(0.24, halfBase, triangleRiseM),
    [halfBase, triangleRiseM]
  );
  const innerPartitionGeo = useMemo(
    () => createTriangleBulkheadGeometry(0.12, halfBase * 0.98, triangleRiseM * 0.98),
    [halfBase, triangleRiseM]
  );

  // Kolomposities onder het tafeldek
  const colPositionsX = useMemo(
    () => Array.from({ length: bays + 1 }, (_, i) => -totalLength * 0.5 + i * bayL),
    [bays, bayL, totalLength]
  );
  const colPositionsZ = useMemo(
    () => Array.from({ length: streets + 1 }, (_, j) => -totalWidth * 0.5 + j * bayW),
    [streets, bayW, totalWidth]
  );

  const manifoldX = -totalLength * 0.5 - steamDia * 0.9;
  const manifoldY = Math.max(3.5, tableH - 1.5);
  const riserHeight = Math.max(1, steamHeaderCenterY - manifoldY);

  return (
    <group>
      {/* 1. Stalen draagtafel (kolommen, vakwerkliggers en windbokken) */}
      {colPositionsX.map((cx, ix) =>
        colPositionsZ.map((cz, iz) => {
          // Plaats kolommen op de omtrek en om de straat voor realistische open doorstroom
          const isOuter =
            ix === 0 ||
            ix === colPositionsX.length - 1 ||
            iz === 0 ||
            iz === colPositionsZ.length - 1;
          if (!isOuter && ix % 2 !== 0) return null;
          return (
            <mesh key={`col-${ix}-${iz}`} position={[cx, tableH * 0.5, cz]} castShadow receiveShadow>
              <boxGeometry args={[0.52, tableH, 0.52]} />
              <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.38} />
            </mesh>
          );
        })
      )}

      {/* Hoofdliggers onder het ventilatordek */}
      {colPositionsZ.map((cz, iz) => (
        <React.Fragment key={`lbeam-${iz}`}>
          <mesh position={[0, tableH - 0.38, cz]} castShadow>
            <boxGeometry args={[totalLength + 0.6, 0.72, 0.45]} />
            <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
          </mesh>
          {(iz === 0 || iz === colPositionsZ.length - 1) && (
            <mesh position={[0, tableH * 0.52, cz]}>
              <boxGeometry args={[totalLength, 0.34, 0.32]} />
              <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.45} />
            </mesh>
          )}
        </React.Fragment>
      ))}

      {colPositionsX.map((cx, ix) => (
        <mesh key={`cbeam-${ix}`} position={[cx, tableH - 0.38, 0]} castShadow>
          <boxGeometry args={[0.45, 0.72, totalWidth + 0.6]} />
          <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
        </mesh>
      ))}

      {/* K- / Kruisverbanden in de buitenste langsgevels */}
      {[colPositionsZ[0], colPositionsZ[colPositionsZ.length - 1]].map((cz, sideIdx) => {
        const diagLen = Math.hypot(bayL, tableH * 0.5);
        const diagAng = Math.atan2(tableH * 0.5, bayL);
        const xFirst = -totalLength * 0.5 + bayL * 0.5;
        const xLast = totalLength * 0.5 - bayL * 0.5;
        return (
          <group key={`brace-${sideIdx}`}>
            {[xFirst, ...(bays >= 3 ? [xLast] : [])].map((bx, bIdx) => (
              <React.Fragment key={`xb-${bIdx}`}>
                <mesh position={[bx, tableH * 0.26, cz]} rotation={[0, 0, diagAng]}>
                  <boxGeometry args={[diagLen, 0.2, 0.2]} />
                  <meshStandardMaterial color="#eab308" metalness={0.5} roughness={0.45} />
                </mesh>
                <mesh position={[bx, tableH * 0.26, cz]} rotation={[0, 0, -diagAng]}>
                  <boxGeometry args={[diagLen, 0.2, 0.2]} />
                  <meshStandardMaterial color="#eab308" metalness={0.5} roughness={0.45} />
                </mesh>
              </React.Fragment>
            ))}
          </group>
        );
      })}

      {/* 2. Horizontaal Ventilatordek */}
      <mesh position={[0, tableH, 0]} receiveShadow>
        <boxGeometry args={[totalLength + 0.3, 0.24, totalWidth + 0.3]} />
        <meshStandardMaterial
          color="#1e293b"
          metalness={0.5}
          roughness={0.55}
          transparent={xray}
          opacity={xray ? 0.3 : 1}
        />
      </mesh>

      {/* 3. Alle A-Frame Straten (/^\ naast elkaar) */}
      {Array.from({ length: streets }).map((_, sIdx) => {
        const streetZ = -totalWidth * 0.5 + (sIdx + 0.5) * bayW;
        const { slopeLength, northSlope, southSlope } = computeAFrameSlopeTransforms(
          tableH,
          triangleRiseM,
          streetZ,
          halfBase
        );

        return (
          <group key={`street-${sIdx}`}>
            {/* Axiaalventilatoren onder elke sectie */}
            {Array.from({ length: bays }).map((__, bIdx) => {
              const bayX = -totalLength * 0.5 + (bIdx + 0.5) * bayL;
              return (
                <AxialFanUnit
                  key={`fan-${sIdx}-${bIdx}`}
                  position={[bayX, tableH - 0.55, streetZ]}
                  diameter={fanDia}
                  animate={animate}
                />
              );
            })}

            {/* Noordelijke schuine rippenbuisbundel (/ kantelt omhoog naar streetZ) */}
            <mesh
              position={northSlope.position}
              rotation={[northSlope.rotationX, 0, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[totalLength - 0.16, slopeLength, 0.38]} />
              <meshStandardMaterial
                color={color}
                metalness={0.72}
                roughness={0.28}
                transparent={xray}
                opacity={xray ? 0.38 : 1}
              />
              <Edges color="#1e293b" threshold={12} />
            </mesh>

            {/* Zuidelijke schuine rippenbuisbundel (\ kantelt omhoog naar streetZ) */}
            <mesh
              position={southSlope.position}
              rotation={[southSlope.rotationX, 0, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[totalLength - 0.16, slopeLength, 0.38]} />
              <meshStandardMaterial
                color={color}
                metalness={0.72}
                roughness={0.28}
                transparent={xray}
                opacity={xray ? 0.38 : 1}
              />
              <Edges color="#1e293b" threshold={12} />
            </mesh>

            {/* Sub-bundel profiellijsten (4 warmtewisselaarpakketten per sectie voor echt lamellen-uiterlijk) */}
            {Array.from({ length: bays * 3 }).map((__, ribIdx) => {
              const rx =
                -totalLength * 0.5 + ((ribIdx + 0.5) * totalLength) / (bays * 3);
              return (
                <React.Fragment key={`subbundle-${sIdx}-${ribIdx}`}>
                  <mesh
                    position={[rx, northSlope.position[1], northSlope.position[2]]}
                    rotation={[northSlope.rotationX, 0, 0]}
                  >
                    <boxGeometry args={[0.1, slopeLength * 0.96, 0.44]} />
                    <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
                  </mesh>
                  <mesh
                    position={[rx, southSlope.position[1], southSlope.position[2]]}
                    rotation={[southSlope.rotationX, 0, 0]}
                  >
                    <boxGeometry args={[0.1, slopeLength * 0.96, 0.44]} />
                    <meshStandardMaterial color="#334155" metalness={0.65} roughness={0.4} />
                  </mesh>
                </React.Fragment>
              );
            })}

            {/* Zware A-spant draagframes op elke sectiegrens */}
            {colPositionsX.map((cx, ix) => (
              <group key={`aframe-truss-${sIdx}-${ix}`}>
                <mesh
                  position={[cx, northSlope.position[1], northSlope.position[2]]}
                  rotation={[northSlope.rotationX, 0, 0]}
                >
                  <boxGeometry args={[0.32, slopeLength + 0.18, 0.56]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.38} />
                </mesh>
                <mesh
                  position={[cx, southSlope.position[1], southSlope.position[2]]}
                  rotation={[southSlope.rotationX, 0, 0]}
                >
                  <boxGeometry args={[0.32, slopeLength + 0.18, 0.56]} />
                  <meshStandardMaterial color="#1e293b" metalness={0.65} roughness={0.38} />
                </mesh>

                {/* Driehoekige kamer-scheidingswanden (Schottwände) op kopgevels en tussen ventilatoren */}
                {(ix === 0 || ix === colPositionsX.length - 1) ? (
                  <mesh
                    geometry={endGableGeo}
                    position={[cx, tableH, streetZ]}
                    castShadow
                    receiveShadow
                  >
                    <meshStandardMaterial
                      color="#475569"
                      metalness={0.48}
                      roughness={0.52}
                      transparent={xray}
                      opacity={xray ? 0.25 : 1}
                    />
                    <Edges color="#0f172a" threshold={15} />
                  </mesh>
                ) : (
                  <mesh geometry={innerPartitionGeo} position={[cx, tableH, streetZ]}>
                    <meshStandardMaterial
                      color="#334155"
                      transparent
                      opacity={xray ? 0.15 : 0.75}
                    />
                  </mesh>
                )}
              </group>
            ))}

            {/* 4. Grote Stoomverdeelleiding (Dampfverteilerleitung) exact in/op de A-frame nok */}
            <mesh
              position={[0, steamHeaderCenterY, streetZ]}
              rotation={[0, 0, Math.PI * 0.5]}
              castShadow
              receiveShadow
            >
              <cylinderGeometry args={[steamDia * 0.5, steamDia * 0.5, totalLength + 1.2, 26]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.78} roughness={0.22} />
            </mesh>

            {/* Korte stoominlaat-stutzen van de nokleiding in elk A-frame pakket */}
            {Array.from({ length: bays }).map((__, bIdx) => {
              const bx = -totalLength * 0.5 + (bIdx + 0.5) * bayL;
              return (
                <mesh key={`stutzen-${sIdx}-${bIdx}`} position={[bx, roofApexY, streetZ]}>
                  <boxGeometry args={[bayL * 0.55, steamDia * 0.7, steamDia * 0.85]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.3} />
                </mesh>
              );
            })}

            {/* Stijgleiding (Steigleitung) aan de voorzijde vanaf de hoofd-stoomverdeler naar deze A-frame nok */}
            <group>
              <mesh position={[manifoldX, manifoldY + riserHeight * 0.5, streetZ]} castShadow>
                <cylinderGeometry args={[steamDia * 0.44, steamDia * 0.44, riserHeight, 20]} />
                <meshStandardMaterial color="#d97706" metalness={0.58} roughness={0.34} />
              </mesh>
              <mesh position={[manifoldX, steamHeaderCenterY, streetZ]} castShadow>
                <sphereGeometry args={[steamDia * 0.5, 16, 16]} />
                <meshStandardMaterial color="#d97706" metalness={0.58} roughness={0.34} />
              </mesh>
              <mesh
                position={[
                  (manifoldX - totalLength * 0.5) * 0.5,
                  steamHeaderCenterY,
                  streetZ,
                ]}
                rotation={[0, 0, Math.PI * 0.5]}
              >
                <cylinderGeometry
                  args={[steamDia * 0.46, steamDia * 0.46, Math.abs(manifoldX + totalLength * 0.5) + 0.8, 20]}
                />
                <meshStandardMaterial color="#e2e8f0" metalness={0.75} roughness={0.25} />
              </mesh>
            </group>

            {/* Condensaat-verzamelleidingen onderaan de beide voeten van het A-frame */}
            {[-halfBase - 0.18, halfBase + 0.18].map((zOff, cIdx) => (
              <mesh
                key={`cond-${sIdx}-${cIdx}`}
                position={[0, tableH + 0.28, streetZ + zOff]}
                rotation={[0, 0, Math.PI * 0.5]}
              >
                <cylinderGeometry args={[0.22, 0.22, totalLength + 0.4, 12]} />
                <meshStandardMaterial color="#cbd5e1" metalness={0.72} roughness={0.28} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* 5. Dwars-hoofdstoomverdeler (Abdampf-Verteilerrohr) aan de kopzijde + Condensaattank onder het dek */}
      <mesh
        position={[manifoldX, manifoldY, 0]}
        rotation={[Math.PI * 0.5, 0, 0]}
        castShadow
      >
        <cylinderGeometry
          args={[
            steamDia * 0.54,
            steamDia * 0.54,
            Math.max(steamDia * 1.6, (streets - 1) * bayW + steamDia * 1.4),
            24,
          ]}
        />
        <meshStandardMaterial color="#d97706" metalness={0.58} roughness={0.34} />
      </mesh>

      {/* Horizontale Condensaat-verzamelvat (Kondensatbehälter) onder de LuKo-tafel */}
      <mesh
        position={[-totalLength * 0.25, Math.min(3.2, tableH * 0.3), 0]}
        rotation={[0, 0, Math.PI * 0.5]}
        castShadow
      >
        <cylinderGeometry args={[1.15, 1.15, Math.min(12, totalLength * 0.42), 20]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.68} roughness={0.32} />
      </mesh>

      {/* 6. Windwanden rondom (vier zijden), van het ventilatordek tot windwallHeightM erboven */}
      {params.hasWindwalls && (
        <group position={[0, tableH + params.windwallHeightM * 0.5, 0]}>
          {[-1, 1].map((side) => (
            <mesh key={`ww-long-${side}`} position={[0, 0, side * (totalWidth * 0.5 + 0.18)]} castShadow receiveShadow>
              <boxGeometry args={[totalLength + 0.52, params.windwallHeightM, 0.16]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.35}
                roughness={0.6}
                transparent={xray}
                opacity={xray ? 0.2 : 1}
              />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <mesh key={`ww-end-${side}`} position={[side * (totalLength * 0.5 + 0.18), 0, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.16, params.windwallHeightM, totalWidth + 0.52]} />
              <meshStandardMaterial
                color="#cbd5e1"
                metalness={0.35}
                roughness={0.6}
                transparent={xray}
                opacity={xray ? 0.2 : 1}
              />
            </mesh>
          ))}
        </group>
      )}

      {/* 7. Inspectie-trappentoren & bordes */}
      {params.hasWalkways && (
        <group position={[totalLength * 0.5 + 1.4, 0, totalWidth * 0.5 - 1.5]}>
          <mesh position={[0, tableH * 0.5, 0]} castShadow>
            <boxGeometry args={[2.2, tableH, 2.6]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.5} wireframe />
          </mesh>
          <mesh position={[0, tableH, 0]}>
            <boxGeometry args={[2.6, 0.22, 3.2]} />
            <meshStandardMaterial color="#eab308" metalness={0.55} roughness={0.45} />
          </mesh>
        </group>
      )}
    </group>
  );
};

export const AccSingleBayMesh: React.FC<{
  params: AccSingleBayParams;
  color?: string;
  animate: boolean;
  xray: boolean;
}> = ({ params, color, animate, xray }) => {
  return (
    <AccAFrameMesh
      params={{
        streets: 1,
        baysPerStreet: 1,
        bayWidthM: params.bayWidthM,
        bayLengthM: params.bayLengthM,
        tableHeightM: params.tableHeightM,
        apexAngleDeg: params.apexAngleDeg,
        steamDuctDiameterM: params.steamDuctDiameterM,
        fanDiameterM: params.fanDiameterM,
        hasWindwalls: false,
        windwallHeightM: 2.0,
        hasWalkways: false,
      }}
      color={color}
      animate={animate}
      xray={xray}
    />
  );
};

export const StructuralAFrameMesh: React.FC<{
  params: StructuralAFrameParams;
  color?: string;
  xray: boolean;
}> = ({ params, color = '#f59e0b', xray }) => {
  const span = Math.max(8, params.spanWidthM);
  const len = Math.max(8, params.lengthM);
  const apexH = Math.max(8, params.apexHeightM);
  const count = Math.max(2, Math.min(16, Math.round(params.frameCount)));

  const halfSpan = span * 0.5;
  const { slopeLength: legLength, northSlope, southSlope } = computeAFrameSlopeTransforms(
    0,
    apexH,
    0,
    halfSpan
  );
  const tieHeight = apexH * 0.46;
  const tieWidth = span * (1 - tieHeight / apexH);

  const xs = useMemo(
    () =>
      Array.from({ length: count }, (_, i) =>
        -len * 0.5 + (count === 1 ? 0 : (i * len) / (count - 1))
      ),
    [count, len]
  );

  return (
    <group>
      {/* Echte A-portalen (/-\) */}
      {xs.map((xPos, idx) => (
        <group key={`portal-${idx}`} position={[xPos, 0, 0]}>
          <mesh
            position={[0, northSlope.position[1], northSlope.position[2]]}
            rotation={[northSlope.rotationX, 0, 0]}
            castShadow
          >
            <boxGeometry args={[0.55, legLength, 0.55]} />
            <meshStandardMaterial color={color} metalness={0.6} roughness={0.38} />
          </mesh>
          <mesh
            position={[0, southSlope.position[1], southSlope.position[2]]}
            rotation={[southSlope.rotationX, 0, 0]}
            castShadow
          >
            <boxGeometry args={[0.55, legLength, 0.55]} />
            <meshStandardMaterial color={color} metalness={0.6} roughness={0.38} />
          </mesh>
          {/* Horizontale A-dwarsbalk */}
          <mesh position={[0, tieHeight, 0]} castShadow>
            <boxGeometry args={[0.45, 0.48, tieWidth]} />
            <meshStandardMaterial color={color} metalness={0.6} roughness={0.38} />
          </mesh>
        </group>
      ))}

      {/* Nokbalk en gordingen */}
      <mesh position={[0, apexH, 0]} castShadow>
        <boxGeometry args={[len + 0.6, 0.5, 0.5]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.65} roughness={0.35} />
      </mesh>
      {[0.3, 0.65].map((frac, pIdx) => {
        const zOff = halfSpan * (1 - frac);
        const yOff = apexH * frac;
        return (
          <React.Fragment key={`purlin-${pIdx}`}>
            <mesh position={[0, yOff, -zOff]}>
              <boxGeometry args={[len, 0.25, 0.25]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, yOff, zOff]}>
              <boxGeometry args={[len, 0.25, 0.25]} />
              <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.4} />
            </mesh>
          </React.Fragment>
        );
      })}

      {/* Optionele dakbeplating op het A-portaal */}
      {params.hasRoofCladding && (
        <>
          <mesh
            position={[0, northSlope.position[1], northSlope.position[2]]}
            rotation={[northSlope.rotationX, 0, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[len, legLength, 0.16]} />
            <meshStandardMaterial
              color="#475569"
              metalness={0.45}
              roughness={0.55}
              transparent={xray}
              opacity={xray ? 0.3 : 0.92}
            />
          </mesh>
          <mesh
            position={[0, southSlope.position[1], southSlope.position[2]]}
            rotation={[southSlope.rotationX, 0, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[len, legLength, 0.16]} />
            <meshStandardMaterial
              color="#475569"
              metalness={0.45}
              roughness={0.55}
              transparent={xray}
              opacity={xray ? 0.3 : 0.92}
            />
          </mesh>
        </>
      )}
    </group>
  );
};
