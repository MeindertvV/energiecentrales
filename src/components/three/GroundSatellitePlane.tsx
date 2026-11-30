import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';

interface GroundSatellitePlaneProps {
  lat: number;
  lon: number;
  showSatellite: boolean;
}

/**
 * Berekent Web-Mercator tile-coördinaten + pixel-offset binnen de centrale tegel
 * en projecteert een 3x3 satelliettegel-mozaïek op ware 1:1 meterschaal op Y = 0.
 * Gebruikt handmatige Image-loading zodat offline gebruik nooit de 3D-Canvas laat crashen.
 */
export const GroundSatellitePlane: React.FC<GroundSatellitePlaneProps> = ({
  lat,
  lon,
  showSatellite,
}) => {
  const [texture, setTexture] = useState<THREE.CanvasTexture | null>(null);

  const tileInfo = useMemo(() => {
    const zoom = 17;
    const n = Math.pow(2, zoom);
    const latRad = (lat * Math.PI) / 180;
    const xExact = ((lon + 180) / 360) * n;
    const yExact =
      ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

    const tileX = Math.floor(xExact);
    const tileY = Math.floor(yExact);
    const fracX = xExact - tileX; // 0..1 van West naar Oost binnen center tile
    const fracY = yExact - tileY; // 0..1 van Noord naar Zuid binnen center tile

    const earthCircumferenceM = 40075016.686;
    const tileSizeM = (earthCircumferenceM * Math.cos(latRad)) / n;

    return {
      zoom,
      tileX,
      tileY,
      // Verschuif het 3x3 mozaïek zodat exact (lat, lon) op [0, 0, 0] ligt
      offsetX: (0.5 - fracX) * tileSizeM,
      offsetZ: (0.5 - fracY) * tileSizeM,
      mosaicSizeM: tileSizeM * 3,
    };
  }, [lat, lon]);

  useEffect(() => {
    if (!showSatellite) {
      setTexture(null);
      return;
    }

    let cancelled = false;
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Donkere asfalt-achtergrond zolang tegels binnenkomen
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 768, 768);

    let loadedCount = 0;

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = tileInfo.tileX + dx;
        const ty = tileInfo.tileY + dy;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          if (cancelled) return;
          ctx.drawImage(img, (dx + 1) * 256, (dy + 1) * 256, 256, 256);
          loadedCount++;
          if (loadedCount >= 1) {
            const nextTex = new THREE.CanvasTexture(canvas);
            nextTex.colorSpace = THREE.SRGBColorSpace;
            nextTex.anisotropy = 4;
            nextTex.needsUpdate = true;
            setTexture(nextTex);
          }
        };
        img.onerror = () => {
          // Stil negeren wanneer geen netwerk beschikbaar is
        };
        img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${tileInfo.zoom}/${ty}/${tx}`;
      }
    }

    return () => {
      cancelled = true;
    };
  }, [tileInfo, showSatellite]);

  return (
    <group>
      {/* Ruim maaiveld */}
      <mesh rotation={[-Math.PI * 0.5, 0, 0]} position={[0, -0.08, 0]} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#0b1120" roughness={0.95} />
      </mesh>

      {/* Satelliettegel op 1:1 meterschaal OF industrieel kavelvlak */}
      {showSatellite && texture ? (
        <mesh
          rotation={[-Math.PI * 0.5, 0, 0]}
          position={[tileInfo.offsetX, -0.02, tileInfo.offsetZ]}
          receiveShadow
        >
          <planeGeometry args={[tileInfo.mosaicSizeM, tileInfo.mosaicSizeM]} />
          <meshStandardMaterial map={texture} roughness={0.88} metalness={0.05} />
        </mesh>
      ) : (
        <mesh rotation={[-Math.PI * 0.5, 0, 0]} position={[0, -0.03, 0]} receiveShadow>
          <planeGeometry args={[260, 220]} />
          <meshStandardMaterial color="#162032" roughness={0.9} />
        </mesh>
      )}

      {/* Metrisch bouwgrid (elke cel = 10 meter, hoofdassen op 260m) */}
      <gridHelper
        args={[280, 28, '#38bdf8', '#334155']}
        position={[0, 0.02, 0]}
      />
    </group>
  );
};
