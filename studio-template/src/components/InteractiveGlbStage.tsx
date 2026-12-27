import { useText } from '../language';
import React, { useEffect, useRef, useState } from 'react';
import { DemoReference } from './DemoReference';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw, Grid3X3, Loader2 } from 'lucide-react';

function releaseMesh(root: THREE.Object3D, originals?: Map<THREE.Mesh, THREE.Material | THREE.Material[]>) {
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const original = originals?.get(mesh) ?? mesh.material;
    for (const material of Array.isArray(original) ? original : [original]) materials.add(material);
  });
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    texture.dispose();
    if (texture.image instanceof ImageBitmap) texture.image.close();
  }
}

export interface InteractiveGlbStageProps {
  glbPath: string;
  label?: string;
  onReadyChange?: (ready: boolean) => void;
  cameraPreset?: 'game' | 'side' | 'front' | 'orbit';
  mirrorLR?: boolean;
  motionStyle?: 'natural' | 'snappy' | 'anime';
  currentFrame?: number;
  totalFrames?: number;
  isPlaying?: boolean;
  inPlace?: boolean;
  rotYOffset?: number;
  clayOverride?: boolean;
  hideHud?: boolean;
  darkMode?: boolean;
}

export const InteractiveGlbStage: React.FC<InteractiveGlbStageProps> = ({
  glbPath,
  label,
  onReadyChange,
  cameraPreset,
  mirrorLR = false,
  motionStyle = 'natural',
  currentFrame,
  totalFrames = 36,
  isPlaying = false,
  inPlace = true,
  rotYOffset = 0,
  clayOverride = false,
  hideHud = false,
  darkMode = false,
}) => {
  const ui = useText();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(() =>
    cameraPreset ? cameraPreset === 'orbit' : true
  );
  const [wireframe, setWireframe] = useState(false);
  const refresh = useRef<() => void>(() => {});

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelRef = useRef<THREE.Object3D | null>(null);
  const motionGroupRef = useRef<THREE.Group | null>(null);
  const origMatsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
  const clayMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const baseRotYRef = useRef<number>(Math.PI * 0.12);

  const framingRef = useRef<{
    center: THREE.Vector3;
    dist: number;
    isWide: boolean;
  } | null>(null);

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(),
    target: new THREE.Vector3(),
  });

  const animPropsRef = useRef({
    mirrorLR,
    motionStyle,
    currentFrame,
    totalFrames,
    isPlaying,
    inPlace,
    rotYOffset,
  });
  animPropsRef.current = {
    mirrorLR,
    motionStyle,
    currentFrame,
    totalFrames,
    isPlaying,
    inPlace,
    rotYOffset,
  };

  const applyCameraPreset = (preset: 'game' | 'side' | 'front' | 'orbit', immediate = false) => {
    const framing = framingRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!framing || !camera || !controls) return;

    const { center, dist, isWide } = framing;
    let azimuth = 0;
    let elev = isWide ? 0.52 : 0.22;

    if (preset === 'game') {
      azimuth = 0.42;
      elev = isWide ? 0.5 : 0.24;
    } else if (preset === 'side') {
      azimuth = Math.PI / 2;
      elev = 0.12;
    } else if (preset === 'front') {
      azimuth = 0;
      elev = 0.1;
    } else {
      azimuth = 0.3;
      elev = isWide ? 0.52 : 0.24;
    }

    const horiz = dist * Math.cos(elev);
    const goalPos = new THREE.Vector3(
      center.x + Math.sin(azimuth) * horiz,
      center.y + dist * Math.sin(elev),
      center.z + Math.cos(azimuth) * horiz
    );

    if (immediate) {
      camera.position.copy(goalPos);
      controls.target.copy(center);
      controls.update();
      cameraGoalRef.current.active = false;
    } else {
      cameraGoalRef.current.pos.copy(goalPos);
      cameraGoalRef.current.target.copy(center);
      cameraGoalRef.current.active = true;
    }
  };

  useEffect(() => {
    if (!cameraPreset) return;
    setAutoRotate(cameraPreset === 'orbit');
    applyCameraPreset(cameraPreset, false);
  }, [cameraPreset]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    if (modelRef.current) {
      modelRef.current.rotation.y = baseRotYRef.current + rotYOffset;
    }
  }, [rotYOffset]);

  useEffect(() => {
    const root = modelRef.current;
    if (!root) return;
    if (!clayMatRef.current) {
      clayMatRef.current = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.68,
        metalness: 0.08,
      });
    }
    clayMatRef.current.wireframe = wireframe;

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const orig = origMatsRef.current.get(mesh);
      if (clayOverride) {
        mesh.material = clayMatRef.current!;
      } else if (orig) {
        mesh.material = orig;
        const mats = Array.isArray(orig) ? orig : [orig];
        mats.forEach((m) => {
          if (m && 'wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        });
      }
    });
  }, [wireframe, clayOverride, loading]);

  useEffect(() => {
    refresh.current();
  }, [autoRotate, cameraPreset, clayOverride, currentFrame, inPlace, isPlaying, loading, mirrorLR, motionStyle, rotYOffset, totalFrames, wireframe]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let rafId = 0;

    setLoading(true);
    setError(null);
    onReadyChange?.(false);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 220);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = pmrem.fromScene(room, 0.04);
    room.dispose();
    scene.environment = environment.texture;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 2.05);
    keyLight.position.set(4.5, 6.5, 5.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 1.15);
    rimLight.position.set(-4.5, 3.8, -4.0);
    scene.add(rimLight);

    const grid = new THREE.GridHelper(
      3.4,
      14,
      darkMode ? 0x334155 : 0xcbd5e1,
      darkMode ? 0x1e293b : 0xe2e8f0
    );
    grid.position.y = -0.002;
    scene.add(grid);

    const motionGroup = new THREE.Group();
    scene.add(motionGroup);
    motionGroupRef.current = motionGroup;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 100);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.15;
    controls.enablePan = false;
    controls.addEventListener('start', () => {
      cameraGoalRef.current.active = false;
    });
    controlsRef.current = controls;

    const manager=new THREE.LoadingManager();
    if(glbPath.startsWith('blob:'))manager.setURLModifier(url=>{
      if(url!==glbPath&&!url.startsWith('blob:'))throw Error('This model must contain its own resources.');
      return url;
    });
    const loader = new GLTFLoader(manager);
    loader.setMeshoptDecoder(MeshoptDecoder);
    let loadedRoot: THREE.Object3D | null = null;
    const origMats = origMatsRef.current;
    origMats.clear();

    loader.load(
      glbPath,
      (gltf) => {
        if (cancelled) {
          releaseMesh(gltf.scene);
          return;
        }
        const root = gltf.scene;
        loadedRoot = root;
        modelRef.current = root;

        const isRawSculpt = glbPath.includes('-raw.glb');
        if (isRawSculpt) {
          const rawClay = new THREE.MeshStandardMaterial({
            color: 0x94a3b8,
            roughness: 0.62,
            metalness: 0.12,
          });
          root.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              m.geometry?.computeVertexNormals();
              m.material = rawClay;
            }
          });
        }

        root.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            origMats.set(m, m.material);
          }
        });

        root.updateMatrixWorld(true);
        const rawBox = new THREE.Box3().setFromObject(root);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);

        const normScale = 1.9 / maxDim;
        root.scale.multiplyScalar(normScale);

        const isWide = rawSize.x > rawSize.y * 1.45 || rawSize.z > rawSize.y * 1.45;
        const baseRotY = (isWide ? -Math.PI * 0.16 : Math.PI * 0.12) + (isRawSculpt ? -Math.PI / 2 : 0);
        baseRotYRef.current = baseRotY;
        root.rotation.y = baseRotY + animPropsRef.current.rotYOffset;
        root.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(root);
        const center = new THREE.Vector3();
        box.getCenter(center);

        root.position.x -= center.x;
        root.position.z -= center.z;
        root.position.y -= box.min.y;
        motionGroup.add(root);

        const finalBox = new THREE.Box3().setFromObject(root);
        const sphere = new THREE.Sphere();
        finalBox.getBoundingSphere(sphere);

        const fovRad = THREE.MathUtils.degToRad(35);
        const dist = (sphere.radius / Math.sin(fovRad / 2)) * 1.14;
        const elev = isWide ? 0.52 : 0.25;

        framingRef.current = {
          center: sphere.center.clone(),
          dist,
          isWide,
        };

        if (cameraPreset) {
          applyCameraPreset(cameraPreset, true);
        } else {
          camera.position.set(
            sphere.center.x,
            sphere.center.y + dist * elev,
            sphere.center.z + dist * Math.cos(elev)
          );
          controls.target.set(sphere.center.x, sphere.center.y, sphere.center.z);
          controls.update();
        }

        refresh.current();
        setLoading(false);
        onReadyChange?.(true);
      },
      undefined,
      () => {
        if (cancelled) return;
        setError('Could not load 3D mesh');
        setLoading(false);
        onReadyChange?.(true);
      }
    );

    // Don't repaint a stationary model, a covered viewport or a hidden tab.
    // Damping/pose transitions keep drawing only until they settle.
    let visible = false;
    let covered = false;
    let settle = 0;
    const schedule = () => {
      if (!cancelled && !rafId && visible && !covered && !document.hidden && loadedRoot)
        rafId = requestAnimationFrame(animate);
    };
    refresh.current = () => {
      if (typeof animPropsRef.current.currentFrame === 'number') settle = 24;
      schedule();
    };
    const animate = () => {
      rafId = 0;
      if (cancelled || !visible || covered || document.hidden) return;

      // Smoothly transition camera preset if active
      if (cameraGoalRef.current.active) {
        camera.position.lerp(cameraGoalRef.current.pos, 0.14);
        controls.target.lerp(cameraGoalRef.current.target, 0.14);
        if (camera.position.distanceTo(cameraGoalRef.current.pos) < 0.015) {
          camera.position.copy(cameraGoalRef.current.pos);
          controls.target.copy(cameraGoalRef.current.target);
          cameraGoalRef.current.active = false;
        }
      }

      // Procedural frame-synced mocap animation + mirrorLR
      const mg = motionGroupRef.current;
      if (mg) {
        const {
          mirrorLR: mirror,
          motionStyle: style,
          currentFrame: frame,
          totalFrames: total,
          inPlace: stayInPlace,
        } = animPropsRef.current;

        const signX = mirror ? -1 : 1;

        if (typeof frame === 'number') {
          const safeTotal = Math.max(2, total || 36);
          const norm = Math.max(0, Math.min(1, (frame - 1) / (safeTotal - 1)));
          const t = norm * Math.PI * 2;
          const arc = Math.max(0, Math.sin(norm * Math.PI));

          const amp = style === 'anime' ? 1.55 : style === 'snappy' ? 1.24 : 0.92;
          const snapPow = style === 'anime' ? 0.54 : style === 'snappy' ? 0.74 : 1.08;

          // Anticipation dip on early frames + expressive vertical launch arc
          const crouchDip = norm < 0.28 ? Math.sin((norm / 0.28) * Math.PI) : 0;
          const bounceY = Math.pow(arc, snapPow) * 0.34 * amp - crouchDip * 0.05 * amp;

          const targetPosY = Math.max(-0.04, bounceY);
          const targetPosZ = stayInPlace ? 0 : Math.sin(t) * 0.32 * amp;
          const targetPosX = stayInPlace ? 0 : Math.cos(t) * 0.08 * amp;

          const targetRotX = (Math.sin(t) * 0.14 + crouchDip * 0.12) * amp;
          const targetRotY = Math.sin(t) * 0.22 * amp;
          const targetRotZ = Math.cos(t) * 0.075 * amp;

          const squash = 1 + Math.sin(t * 2) * 0.032 * amp - crouchDip * 0.05 * amp;
          const stretchX = 1 - (squash - 1) * 0.45;

          const blend = 0.26;
          mg.position.x = THREE.MathUtils.lerp(mg.position.x, targetPosX, blend);
          mg.position.y = THREE.MathUtils.lerp(mg.position.y, targetPosY, blend);
          mg.position.z = THREE.MathUtils.lerp(mg.position.z, targetPosZ, blend);

          mg.rotation.x = THREE.MathUtils.lerp(mg.rotation.x, targetRotX, blend);
          mg.rotation.y = THREE.MathUtils.lerp(mg.rotation.y, targetRotY, blend);
          mg.rotation.z = THREE.MathUtils.lerp(mg.rotation.z, targetRotZ, blend);

          mg.scale.set(
            signX * Math.abs(stretchX),
            Math.max(0.84, squash),
            Math.abs(stretchX)
          );
        } else {
          mg.position.set(0, 0, 0);
          mg.rotation.set(0, 0, 0);
          mg.scale.set(signX, 1, 1);
        }
      }

      controls.update();
      renderer.render(scene, camera);
      if (controls.autoRotate || cameraGoalRef.current.active || settle > 0) {
        settle = Math.max(0, settle - 1);
        schedule();
      }
    };
    controls.addEventListener('change', schedule);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    });
    visibility.observe(container);
    const overlay = () => {
      const modal = document.querySelector('dialog:modal');
      covered = !!modal && !modal.contains(container);
      schedule();
    };
    overlay();
    document.addEventListener('toggle', overlay, true);
    document.addEventListener('visibilitychange', schedule);

    const resizeObs = new ResizeObserver(() => {
      if (!container || cancelled) return;
      const w = Math.max(container.clientWidth, 100);
      const h = Math.max(container.clientHeight, 100);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      schedule();
    });
    resizeObs.observe(container);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      refresh.current = () => {};
      document.removeEventListener('toggle', overlay, true);
      document.removeEventListener('visibilitychange', schedule);
      visibility.disconnect();
      resizeObs.disconnect();
      controls.removeEventListener('change', schedule);
      controls.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      modelRef.current = null;
      motionGroupRef.current = null;
      framingRef.current = null;
      if (loadedRoot) releaseMesh(loadedRoot,origMats);
      origMats.clear();
      if (clayMatRef.current) {
        clayMatRef.current.dispose();
        clayMatRef.current = null;
      }
      grid.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glbPath]);

  return (
    <div
      className={`relative w-full h-full studio-3d-backdrop rounded-xl border overflow-hidden select-none ${
        darkMode ? 'border-slate-800 bg-slate-950' : 'border-slate-200/90'
      }`}
    >
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {!hideHud && (
        <>
          {/* Top-left live 3D badge */}
          <div
            className={`absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-1 rounded-md backdrop-blur border shadow-xs text-[10.5px] font-semibold ${
              darkMode
                ? 'bg-slate-900/90 border-slate-700 text-slate-200'
                : 'bg-white/90 border-slate-200/80 text-slate-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
            <span>{ui('Live 3D Orbit')}</span>
            {label && (
              <span className={darkMode ? 'text-slate-400 font-normal' : 'text-slate-400 font-normal'}>
                · {label}
              </span>
            )}
          </div>

          {/* Top-right compact viewport controls */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              title={ui('Toggle Turntable Spin')}
              className={`p-1.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
                autoRotate
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                    : 'bg-white/90 border-slate-200 text-slate-500 hover:text-slate-800'
              }`}
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setWireframe((v) => !v)}
              title={ui('Toggle Wireframe')}
              className={`p-1.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
                wireframe
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                  : darkMode
                    ? 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                    : 'bg-white/90 border-slate-200 text-slate-500 hover:text-slate-800'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
            </button>
          </div>
        </>
      )}

      {loading && (
        <div
          className={`absolute inset-0 flex items-center justify-center backdrop-blur-[1px] ${
            darkMode ? 'bg-slate-950/60' : 'bg-slate-50/60'
          }`}
        >
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-xs text-[12px] ${
              darkMode
                ? 'bg-slate-900 border-slate-700 text-slate-200'
                : 'bg-white border-slate-200 text-slate-600'
            }`}
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
            <span>{ui('Loading GLB mesh…')}</span>
          </div>
        </div>
      )}

      {error && (glbPath.startsWith('blob:')?<div role="alert" className="absolute inset-0 grid place-items-center">{ui('Could not display this model.')}</div>:<DemoReference path={glbPath}/>)}
    </div>
  );
};
