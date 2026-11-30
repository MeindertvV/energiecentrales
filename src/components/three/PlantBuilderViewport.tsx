import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, TransformControls } from '@react-three/drei';
import {
  Eye,
  Fan,
  Grid,
  Move,
  Redo2,
  RotateCw,
  Ruler,
  Satellite,
  ScanEye,
  Undo2,
  Wrench,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { PlantComponentInstance } from '../../types/scene3d';
import { GroundSatellitePlane } from './GroundSatellitePlane';
import { PlantComponentNode } from './PlantComponentNode';

const SceneContent: React.FC = () => {
  const plants = useAppStore((s) => s.plants);
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const activeComponents = useAppStore((s) => s.activeComponents);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const selectComponent = useAppStore((s) => s.selectComponent);
  const builderMode = useAppStore((s) => s.builderMode);
  const transformMode = useAppStore((s) => s.transformMode);
  const snapToGrid = useAppStore((s) => s.snapToGrid);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const showSatelliteGround = useAppStore((s) => s.showSatelliteGround);
  const showDimensions = useAppStore((s) => s.showDimensions);
  const animatePlant = useAppStore((s) => s.animatePlant);
  const updateComponent = useAppStore((s) => s.updateComponent);
  const commitTransformSnapshot = useAppStore((s) => s.commitTransformSnapshot);

  const selectedPlant = plants.find((p) => p.id === selectedPlantId);
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const dragBeforeRef = useRef<PlantComponentInstance[] | null>(null);

  const selectedTargetObj = selectedComponentId
    ? groupRefs.current[selectedComponentId] ?? undefined
    : undefined;

  return (
    <>
      <color attach="background" args={['#070d19']} />
      <fog attach="fog" args={['#070d19', 360, 950]} />

      {/* Industriële buitenbelichting */}
      <hemisphereLight args={['#dbeafe', '#1e293b', 0.72]} />
      <directionalLight
        position={[120, 180, 95]}
        intensity={1.55}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={10}
        shadow-camera-far={520}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[-90, 70, -80]} intensity={0.42} color="#93c5fd" />

      <OrbitControls
        makeDefault
        maxPolarAngle={Math.PI * 0.492}
        minDistance={18}
        maxDistance={460}
        target={[0, 12, 0]}
        enableDamping
        dampingFactor={0.08}
      />

      {selectedPlant && (
        <GroundSatellitePlane
          lat={selectedPlant.lat}
          lon={selectedPlant.lon}
          showSatellite={showSatelliteGround}
        />
      )}

      {/* Alle geplaatste 3D-componenten */}
      {activeComponents.map((comp) => {
        const rotRad = (comp.rotationYDeg * Math.PI) / 180;
        return (
          <group
            key={comp.id}
            ref={(el) => {
              groupRefs.current[comp.id] = el;
            }}
            position={comp.position}
            rotation={[0, rotRad, 0]}
          >
            <PlantComponentNode
              component={comp}
              isSelected={comp.id === selectedComponentId}
              xray={xrayMode}
              animate={animatePlant}
              showDimensions={showDimensions}
              onSelect={selectComponent}
            />
          </group>
        );
      })}

      {/* 3D Verplaats- en Roteer-Gizmo voor geselecteerd onderdeel in Bouwmodus */}
      {builderMode === 'edit' && selectedComponentId && selectedTargetObj && (
        <TransformControls
          object={selectedTargetObj}
          mode={transformMode}
          translationSnap={snapToGrid ? 1 : null}
          rotationSnap={snapToGrid ? (15 * Math.PI) / 180 : null}
          showX={transformMode === 'translate'}
          showZ={transformMode === 'translate'}
          showY={true}
          onMouseDown={() => {
            dragBeforeRef.current = JSON.parse(
              JSON.stringify(useAppStore.getState().activeComponents)
            );
          }}
          onObjectChange={() => {
            const obj = groupRefs.current[selectedComponentId];
            if (!obj) return;
            if (obj.position.y < 0) {
              obj.position.y = 0;
            }
            const nextPos: [number, number, number] = [
              Number(obj.position.x.toFixed(2)),
              Number(Math.max(0, obj.position.y).toFixed(2)),
              Number(obj.position.z.toFixed(2)),
            ];
            const nextRotDeg = Number(((obj.rotation.y * 180) / Math.PI).toFixed(1));
            updateComponent(
              selectedComponentId,
              { position: nextPos, rotationYDeg: nextRotDeg },
              false
            );
          }}
          onMouseUp={() => {
            if (dragBeforeRef.current) {
              commitTransformSnapshot(dragBeforeRef.current);
              dragBeforeRef.current = null;
            }
          }}
        />
      )}
    </>
  );
};

export const PlantBuilderViewport: React.FC = () => {
  const plants = useAppStore((s) => s.plants);
  const selectedPlantId = useAppStore((s) => s.selectedPlantId);
  const selectComponent = useAppStore((s) => s.selectComponent);
  const selectedComponentId = useAppStore((s) => s.selectedComponentId);
  const builderMode = useAppStore((s) => s.builderMode);
  const setBuilderMode = useAppStore((s) => s.setBuilderMode);
  const transformMode = useAppStore((s) => s.transformMode);
  const setTransformMode = useAppStore((s) => s.setTransformMode);
  const snapToGrid = useAppStore((s) => s.snapToGrid);
  const setSnapToGrid = useAppStore((s) => s.setSnapToGrid);
  const xrayMode = useAppStore((s) => s.xrayMode);
  const setXrayMode = useAppStore((s) => s.setXrayMode);
  const showSatelliteGround = useAppStore((s) => s.showSatelliteGround);
  const setShowSatelliteGround = useAppStore((s) => s.setShowSatelliteGround);
  const showDimensions = useAppStore((s) => s.showDimensions);
  const setShowDimensions = useAppStore((s) => s.setShowDimensions);
  const animatePlant = useAppStore((s) => s.animatePlant);
  const setAnimatePlant = useAppStore((s) => s.setAnimatePlant);
  const undo = useAppStore((s) => s.undo);
  const redo = useAppStore((s) => s.redo);
  const undoCount = useAppStore((s) => s.undoStack.length);
  const redoCount = useAppStore((s) => s.redoStack.length);
  const removeComponent = useAppStore((s) => s.removeComponent);
  const duplicateComponent = useAppStore((s) => s.duplicateComponent);

  const selectedPlant = plants.find((p) => p.id === selectedPlantId);

  // Sneltoetsen in 3D-editor
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && selectedComponentId) {
        e.preventDefault();
        duplicateComponent(selectedComponentId);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedComponentId) {
        e.preventDefault();
        removeComponent(selectedComponentId);
        return;
      }
      if (e.key.toLowerCase() === 'w') setTransformMode('translate');
      if (e.key.toLowerCase() === 'e') setTransformMode('rotate');
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedComponentId, undo, redo, duplicateComponent, removeComponent, setTransformMode]);

  if (!selectedPlant) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Klik op een centrale op de kaart om haar 3D-installatie te openen en te bewerken.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full bg-slate-950 overflow-hidden select-none">
      <Canvas
        shadows
        camera={{ position: [108, 82, 128], fov: 42, near: 0.5, far: 1600 }}
        onPointerMissed={() => selectComponent(null)}
      >
        <SceneContent />
      </Canvas>

      {/* Linksboven: Actieve centrale info-pil */}
      <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-md rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 backdrop-blur-md shadow-xl">
        <div className="flex items-center gap-2">
          <span className="rounded bg-amber-500/20 border border-amber-500/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
            {selectedPlant.category}
          </span>
          <span className="text-xs font-bold text-white truncate">{selectedPlant.name}</span>
        </div>
        <div className="mt-0.5 text-[11px] text-slate-300">
          {selectedPlant.city} ({selectedPlant.bundesland}) &bull; {selectedPlant.incinerationLines}{' '}
          {selectedPlant.incinerationLines === 1 ? 'lijn' : 'lijnen'} &bull;{' '}
          {selectedPlant.throughputTonsPerYear.toLocaleString('nl-NL')} t/j &bull;{' '}
          {selectedPlant.powerElectricalMW} MW<sub>el</sub>
        </div>
      </div>

      {/* Rechtsboven: 3D-Editor & Zichtlagen Toolbar */}
      <div className="absolute top-3 right-3 z-10 flex flex-wrap items-center gap-1.5">
        {/* Bouw vs Inspectie */}
        <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 backdrop-blur-md shadow-lg">
          <button
            onClick={() => setBuilderMode('edit')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              builderMode === 'edit'
                ? 'bg-amber-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Bouwen
          </button>
          <button
            onClick={() => setBuilderMode('inspect')}
            className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              builderMode === 'inspect'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Bekijken
          </button>
        </div>

        {/* Transform tools */}
        {builderMode === 'edit' && (
          <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 backdrop-blur-md shadow-lg">
            <button
              onClick={() => setTransformMode('translate')}
              title="Verplaats onderdeel (W)"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
                transformMode === 'translate'
                  ? 'bg-slate-700 text-amber-300 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Move className="h-3.5 w-3.5" />
              Verplaats
            </button>
            <button
              onClick={() => setTransformMode('rotate')}
              title="Roteer onderdeel (E)"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
                transformMode === 'rotate'
                  ? 'bg-slate-700 text-amber-300 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              Roteer
            </button>
            <button
              onClick={() => setSnapToGrid(!snapToGrid)}
              title="Magnetisch 1m / 15° raster"
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
                snapToGrid ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Grid className="h-3.5 w-3.5" />
              1m
            </button>
          </div>
        )}

        {/* Zichtopties */}
        <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 backdrop-blur-md shadow-lg">
          <button
            onClick={() => setXrayMode(!xrayMode)}
            title="X-Ray modus: bekijk ketels, roosters en turbines binnenin"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
              xrayMode ? 'bg-cyan-500/25 text-cyan-300 font-semibold' : 'text-slate-400 hover:text-white'
            }`}
          >
            <ScanEye className="h-3.5 w-3.5" />
            X-Ray
          </button>
          <button
            onClick={() => setShowSatelliteGround(!showSatelliteGround)}
            title="Echte satellietfoto als 1:1 ondergrond"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
              showSatelliteGround
                ? 'bg-sky-500/20 text-sky-300 font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Satellite className="h-3.5 w-3.5" />
            Luchtfoto
          </button>
          <button
            onClick={() => setShowDimensions(!showDimensions)}
            title="Toon afmetingen in meters"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
              showDimensions
                ? 'bg-amber-500/20 text-amber-300 font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            Maten
          </button>
          <button
            onClick={() => setAnimatePlant(!animatePlant)}
            title="Draaiende A-frame ventilatoren & stoompluim"
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs transition ${
              animatePlant
                ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Fan className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Undo / Redo */}
        <div className="flex items-center rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 backdrop-blur-md shadow-lg">
          <button
            onClick={undo}
            disabled={undoCount === 0}
            title="Ongedaan maken (Ctrl+Z)"
            className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={redoCount === 0}
            title="Opnieuw uitvoeren (Ctrl+Y)"
            className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
