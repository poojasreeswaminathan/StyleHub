import React, {
  Component,
  Suspense,
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls, useGLTF } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  RotateCw,
  ZoomIn,
  ZoomOut,
  Compass,
  Eye,
  EyeOff,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { CustomDesignElement } from '../../types';
import { TShirtColorOption } from '../../data/customTshirt';
import {
  BACK_PRINT_RECT,
  createCottonBumpCanvas,
  FRONT_PRINT_RECT,
  paintTShirtTextureCanvas,
  TEX_HEIGHT,
  TEX_WIDTH,
} from '../../utils/tshirtTextureCanvas';
import './TShirt3DViewer.css';

export type ViewMode3D = 'front' | 'back' | '360';

export interface TShirt3DViewerHandle {
  captureFullTShirtPng: (side: 'front' | 'back') => Promise<Blob>;
}

interface TShirt3DViewerProps {
  color: TShirtColorOption;
  modelUrl?: string;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  activeSide: 'front' | 'back';
  viewMode: ViewMode3D;
  showPrintGuide: boolean;
  selectedId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<CustomDesignElement>) => void;
  onCommitHistory?: () => void;
  onViewModeChange: (mode: ViewMode3D) => void;
  onTogglePrintGuide: () => void;
}

class WebGLErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err?.message || 'Unable to initialize 3D WebGL viewer.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="viewer3d-fallback" role="alert">
          <AlertTriangle size={28} />
          <h3>3D Viewer Unavailable</h3>
          <p>{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

interface ShirtMeshProps {
  color: TShirtColorOption;
  modelUrl?: string;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  activeSide: 'front' | 'back';
  showPrintGuide: boolean;
  selectedId?: string | null;
  onSelectElement?: (id: string | null) => void;
  onUpdateElement?: (id: string, patch: Partial<CustomDesignElement>) => void;
  onDragStateChange?: (draggingId: string | null, committed?: boolean) => void;
  onTextureReady?: (ctx: { offscreenCanvas: HTMLCanvasElement; canvasTexture: THREE.CanvasTexture }) => void;
}

function uvToPrintCoords(
  uv: THREE.Vector2
): { side: 'front' | 'back'; xPct: number; yPct: number } | null {
  const px = uv.x * TEX_WIDTH;
  const py = (1 - uv.y) * TEX_HEIGHT;

  const checkRect = (
    side: 'front' | 'back',
    r: { x: number; y: number; w: number; h: number }
  ) => {
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return {
        side,
        xPct: Math.max(8, Math.min(92, Math.round(((px - r.x) / r.w) * 1000) / 10)),
        yPct: Math.max(8, Math.min(92, Math.round(((py - r.y) / r.h) * 1000) / 10)),
      };
    }
    return null;
  };

  return checkRect('front', FRONT_PRINT_RECT) || checkRect('back', BACK_PRINT_RECT);
}

const TShirtModelMesh: React.FC<ShirtMeshProps> = ({
  color,
  modelUrl = '/models/tshirt.glb',
  frontElements,
  backElements,
  activeSide,
  showPrintGuide,
  selectedId,
  onSelectElement,
  onUpdateElement,
  onDragStateChange,
  onTextureReady,
}) => {
  const gltf = useGLTF(modelUrl || '/models/tshirt.glb');
  const draggingRef = useRef<{ id: string; moved: boolean } | null>(null);

  const { offscreenCanvas, canvasTexture, bumpTexture } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = TEX_WIDTH;
    canvas.height = TEX_HEIGHT;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;

    const bumpCanvas = createCottonBumpCanvas();
    const bump = new THREE.CanvasTexture(bumpCanvas);
    bump.wrapS = THREE.RepeatWrapping;
    bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(14, 14);
    bump.needsUpdate = true;

    return { offscreenCanvas: canvas, canvasTexture: tex, bumpTexture: bump };
  }, []);

  useEffect(() => {
    onTextureReady?.({ offscreenCanvas, canvasTexture });
  }, [offscreenCanvas, canvasTexture, onTextureReady]);

  // Clone scene once so multiple mounts never mutate cached GLTF materials
  const clonedScene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);

  useEffect(() => {
    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.material = new THREE.MeshStandardMaterial({
          map: canvasTexture,
          bumpMap: bumpTexture,
          bumpScale: 0.0032,
          color: new THREE.Color('#ffffff'),
          roughness: color.isLight ? 0.88 : 0.84,
          metalness: 0.01,
          vertexColors: true,
          side: THREE.DoubleSide,
        });
      }
    });
  }, [clonedScene, canvasTexture, bumpTexture, color.isLight]);

  // Repaint dynamic CanvasTexture whenever design or color changes
  useEffect(() => {
    let cancelled = false;
    paintTShirtTextureCanvas(offscreenCanvas, {
      color,
      frontElements,
      backElements,
      activeSide,
      showPrintGuide,
    }).then(() => {
      if (!cancelled) {
        canvasTexture.needsUpdate = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [offscreenCanvas, canvasTexture, color, frontElements, backElements, activeSide, showPrintGuide]);

  useEffect(() => {
    return () => {
      canvasTexture.dispose();
      bumpTexture.dispose();
    };
  }, [canvasTexture, bumpTexture]);

  useEffect(() => {
    const endDrag = () => {
      if (draggingRef.current) {
        const wasMoved = draggingRef.current.moved;
        draggingRef.current = null;
        onDragStateChange?.(null, wasMoved);
      }
    };
    window.addEventListener('pointerup', endDrag);
    return () => window.removeEventListener('pointerup', endDrag);
  }, [onDragStateChange]);

  const handlePointerDown = (e: { uv?: THREE.Vector2; stopPropagation: () => void }) => {
    if (!e.uv || !onUpdateElement || !onSelectElement) return;
    const hit = uvToPrintCoords(e.uv);
    if (!hit || hit.side !== activeSide) return;

    const list = hit.side === 'front' ? frontElements : backElements;
    if (list.length === 0) return;

    const matched = [...list].reverse().find((el) => {
      const halfW = Math.max(12, el.width / 2);
      const halfH = Math.max(10, (el.height || el.width * 0.6) / 2);
      return Math.abs(hit.xPct - el.x) <= halfW && Math.abs(hit.yPct - el.y) <= halfH;
    });

    const targetId =
      matched?.id || (selectedId && list.some((el) => el.id === selectedId) ? selectedId : null);
    if (!targetId) return;

    e.stopPropagation();
    onSelectElement(targetId);
    draggingRef.current = { id: targetId, moved: false };
    onDragStateChange?.(targetId, false);
  };

  const handlePointerMove = (e: { uv?: THREE.Vector2; stopPropagation: () => void }) => {
    if (!draggingRef.current || !e.uv || !onUpdateElement) return;
    const hit = uvToPrintCoords(e.uv);
    if (!hit || hit.side !== activeSide) return;

    e.stopPropagation();
    draggingRef.current.moved = true;
    onUpdateElement(draggingRef.current.id, { x: hit.xPct, y: hit.yPct });
  };

  return (
    <group
      position={[0, 0.06, 0]}
      scale={1.18}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
    >
      <primitive object={clonedScene} />
    </group>
  );
};

interface CameraRigProps {
  viewMode: ViewMode3D;
  zoomStepSignal: { delta: number; seq: number } | null;
  resetSignal: number;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

const CameraRig: React.FC<CameraRigProps> = ({
  viewMode,
  zoomStepSignal,
  resetSignal,
  controlsRef,
}) => {
  const { camera } = useThree();
  const isAnimatingRef = useRef(false);
  const targetPosRef = useRef(new THREE.Vector3(0, 0.08, 2.45));

  useEffect(() => {
    if (viewMode === 'front') {
      const dist = camera.position.length() || 2.45;
      targetPosRef.current.set(0, 0.08, Math.max(1.6, Math.min(3.4, dist)));
      isAnimatingRef.current = true;
    } else if (viewMode === 'back') {
      const dist = camera.position.length() || 2.45;
      targetPosRef.current.set(0, 0.08, -Math.max(1.6, Math.min(3.4, dist)));
      isAnimatingRef.current = true;
    } else {
      isAnimatingRef.current = false;
    }
  }, [viewMode, resetSignal, camera]);

  useEffect(() => {
    if (!zoomStepSignal || !controlsRef.current) return;
    const ctrl = controlsRef.current;
    const offset = camera.position.clone().sub(ctrl.target);
    const currentDist = offset.length();
    const nextDist = THREE.MathUtils.clamp(currentDist + zoomStepSignal.delta, 1.35, 3.6);
    offset.setLength(nextDist);
    camera.position.copy(ctrl.target).add(offset);
    ctrl.update();
  }, [zoomStepSignal, camera, controlsRef]);

  useFrame((_, delta) => {
    if (!isAnimatingRef.current || !controlsRef.current) return;
    const step = 1 - Math.exp(-delta * 6.5);
    camera.position.lerp(targetPosRef.current, step);
    controlsRef.current.update();
    if (camera.position.distanceTo(targetPosRef.current) < 0.015) {
      camera.position.copy(targetPosRef.current);
      controlsRef.current.update();
      isAnimatingRef.current = false;
    }
  });

  return null;
};

interface CaptureBridgeProps {
  captureRef: React.MutableRefObject<((side: 'front' | 'back') => Promise<Blob>) | null>;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
  textureCtxRef: React.MutableRefObject<{
    offscreenCanvas: HTMLCanvasElement;
    canvasTexture: THREE.CanvasTexture;
  } | null>;
  color: TShirtColorOption;
  modelUrl?: string;
  frontElements: CustomDesignElement[];
  backElements: CustomDesignElement[];
  activeSide: 'front' | 'back';
  showPrintGuide: boolean;
}

const CaptureBridge: React.FC<CaptureBridgeProps> = ({
  captureRef,
  controlsRef,
  textureCtxRef,
  color,
  frontElements,
  backElements,
  activeSide,
  showPrintGuide,
}) => {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    captureRef.current = async (side: 'front' | 'back') => {
      const texCtx = textureCtxRef.current;
      if (texCtx) {
        await paintTShirtTextureCanvas(texCtx.offscreenCanvas, {
          color,
          frontElements,
          backElements,
          activeSide: side,
          showPrintGuide: false,
        });
        texCtx.canvasTexture.needsUpdate = true;
      }

      const prevSize = new THREE.Vector2();
      gl.getSize(prevSize);
      const prevPixelRatio = gl.getPixelRatio();
      const prevPos = camera.position.clone();
      const prevTarget = controlsRef.current
        ? controlsRef.current.target.clone()
        : new THREE.Vector3(0, 0, 0);
      const persp = camera as THREE.PerspectiveCamera;
      const prevAspect = persp.aspect;

      const exportW = 1200;
      const exportH = 1500;
      gl.setPixelRatio(1);
      gl.setSize(exportW, exportH, false);
      persp.aspect = exportW / exportH;
      persp.updateProjectionMatrix();

      camera.position.set(0, 0.02, side === 'front' ? 3.35 : -3.35);
      camera.lookAt(0, 0.02, 0);
      camera.updateMatrixWorld();

      gl.render(scene, camera);

      const blob = await new Promise<Blob>((resolve, reject) => {
        gl.domElement.toBlob(
          (b) => {
            if (!b || b.size === 0) {
              reject(new Error('Failed to capture 3D T-shirt PNG.'));
              return;
            }
            resolve(b);
          },
          'image/png'
        );
      });

      gl.setPixelRatio(prevPixelRatio);
      gl.setSize(prevSize.x, prevSize.y, false);
      persp.aspect = prevAspect;
      persp.updateProjectionMatrix();
      camera.position.copy(prevPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(prevTarget);
        controlsRef.current.update();
      }
      gl.render(scene, camera);

      if (texCtx && showPrintGuide) {
        await paintTShirtTextureCanvas(texCtx.offscreenCanvas, {
          color,
          frontElements,
          backElements,
          activeSide,
          showPrintGuide: true,
        });
        texCtx.canvasTexture.needsUpdate = true;
      }

      return blob;
    };

    return () => {
      captureRef.current = null;
    };
  }, [
    gl,
    scene,
    camera,
    captureRef,
    controlsRef,
    textureCtxRef,
    color,
    frontElements,
    backElements,
    activeSide,
    showPrintGuide,
  ]);

  return null;
};

export const TShirt3DViewer = forwardRef<TShirt3DViewerHandle, TShirt3DViewerProps>(({
  color,
  modelUrl,
  frontElements,
  backElements,
  activeSide,
  viewMode,
  showPrintGuide,
  selectedId,
  onSelectElement,
  onUpdateElement,
  onCommitHistory,
  onViewModeChange,
  onTogglePrintGuide,
}, ref) => {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const captureFnRef = useRef<((side: 'front' | 'back') => Promise<Blob>) | null>(null);
  const textureCtxRef = useRef<{
    offscreenCanvas: HTMLCanvasElement;
    canvasTexture: THREE.CanvasTexture;
  } | null>(null);
  const [zoomStepSignal, setZoomStepSignal] = useState<{ delta: number; seq: number } | null>(null);
  const [resetSignal, setResetSignal] = useState(0);
  const [isUserInteracting, setIsUserInteracting] = useState(false);
  const [isDraggingElement, setIsDraggingElement] = useState(false);

  useImperativeHandle(ref, () => ({
    captureFullTShirtPng: async (side: 'front' | 'back') => {
      if (!captureFnRef.current) {
        throw new Error('3D T-shirt viewer is still initializing. Please try again.');
      }
      return captureFnRef.current(side);
    },
  }), []);

  const handleZoom = (delta: number) => {
    setZoomStepSignal((prev) => ({ delta, seq: (prev?.seq || 0) + 1 }));
  };

  const handleResetCamera = () => {
    onViewModeChange(activeSide);
    setResetSignal((s) => s + 1);
  };

  return (
    <div className="viewer3d-card">
      {/* Top 3D Controls Bar */}
      <div className="viewer3d-topbar">
        <div className="viewer3d-mode-pills" role="tablist" aria-label="3D T-Shirt View Mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'front'}
            className={`viewer3d-mode-btn ${viewMode === 'front' ? 'is-active' : ''}`}
            onClick={() => onViewModeChange('front')}
          >
            Front
            {frontElements.length > 0 && (
              <span className="viewer3d-pill-count">{frontElements.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'back'}
            className={`viewer3d-mode-btn ${viewMode === 'back' ? 'is-active' : ''}`}
            onClick={() => onViewModeChange('back')}
          >
            Back
            {backElements.length > 0 && (
              <span className="viewer3d-pill-count">{backElements.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === '360'}
            className={`viewer3d-mode-btn ${viewMode === '360' ? 'is-active' : ''}`}
            onClick={() => onViewModeChange('360')}
          >
            <RotateCw size={13} />
            <span>360°</span>
          </button>
        </div>

        <div className="viewer3d-tool-group">
          <button
            type="button"
            className="viewer3d-icon-btn"
            onClick={() => handleZoom(-0.32)}
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn size={15} />
          </button>
          <button
            type="button"
            className="viewer3d-icon-btn"
            onClick={() => handleZoom(0.32)}
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut size={15} />
          </button>
          <button
            type="button"
            className="viewer3d-icon-btn"
            onClick={handleResetCamera}
            title="Reset Camera"
            aria-label="Reset Camera"
          >
            <Compass size={15} />
          </button>
          <button
            type="button"
            className={`viewer3d-guide-btn ${showPrintGuide ? 'is-active' : ''}`}
            onClick={onTogglePrintGuide}
            title={showPrintGuide ? 'Hide print guide on 3D shirt' : 'Show print guide on 3D shirt'}
          >
            {showPrintGuide ? <Eye size={14} /> : <EyeOff size={14} />}
            <span>Guide</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Canvas */}
      <div className="viewer3d-stage" aria-label="Interactive 3D T-Shirt Preview">
        <WebGLErrorBoundary>
          <Canvas
            shadows
            dpr={[1, 2]}
            camera={{ position: [0, 0.08, 2.45], fov: 38, near: 0.1, far: 25 }}
            gl={{ preserveDrawingBuffer: true, antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
          >
            <color attach="background" args={['#f6f7fa']} />
            <ambientLight intensity={0.62} />
            <directionalLight
              position={[2.8, 3.6, 3.4]}
              intensity={1.25}
              castShadow
              shadow-mapSize-width={1024}
              shadow-mapSize-height={1024}
            />
            <directionalLight position={[-3.0, 2.0, -2.5]} intensity={0.55} color="#fff6f8" />
            <directionalLight position={[0, -2.2, 2.2]} intensity={0.22} />

            {/* Self-contained studio lightformers (no external HDRI fetch required) */}
            <Environment resolution={256}>
              <group rotation={[-Math.PI / 4, 0, 0]}>
                <Lightformer
                  form="rect"
                  intensity={1.6}
                  position={[0, 4, 3]}
                  scale={[8, 4, 1]}
                  color="#ffffff"
                />
                <Lightformer
                  form="rect"
                  intensity={0.9}
                  position={[-5, 1, 1]}
                  rotation-y={Math.PI / 2}
                  scale={[6, 4, 1]}
                  color="#ffeef3"
                />
                <Lightformer
                  form="rect"
                  intensity={0.9}
                  position={[5, 1, -1]}
                  rotation-y={-Math.PI / 2}
                  scale={[6, 4, 1]}
                  color="#f0f4ff"
                />
              </group>
            </Environment>

            <Suspense fallback={null}>
              <TShirtModelMesh
                color={color}
                modelUrl={modelUrl}
                frontElements={frontElements}
                backElements={backElements}
                activeSide={activeSide}
                showPrintGuide={showPrintGuide}
                selectedId={selectedId}
                onSelectElement={onSelectElement}
                onUpdateElement={onUpdateElement}
                onDragStateChange={(draggingId, committed) => {
                  setIsDraggingElement(Boolean(draggingId));
                  if (committed) onCommitHistory?.();
                }}
                onTextureReady={(ctx) => {
                  textureCtxRef.current = ctx;
                }}
              />
              <CaptureBridge
                captureRef={captureFnRef}
                controlsRef={controlsRef}
                textureCtxRef={textureCtxRef}
                color={color}
                frontElements={frontElements}
                backElements={backElements}
                activeSide={activeSide}
                showPrintGuide={showPrintGuide}
              />
              <ContactShadows
                position={[0, -0.92, 0]}
                opacity={0.32}
                scale={4.2}
                blur={2.4}
                far={2.2}
              />
            </Suspense>

            <CameraRig
              viewMode={viewMode}
              zoomStepSignal={zoomStepSignal}
              resetSignal={resetSignal}
              controlsRef={controlsRef}
            />

            <OrbitControls
              ref={controlsRef}
              makeDefault
              enabled={!isDraggingElement}
              enablePan={false}
              enableDamping
              dampingFactor={0.08}
              minDistance={1.35}
              maxDistance={3.6}
              minPolarAngle={Math.PI * 0.22}
              maxPolarAngle={Math.PI * 0.78}
              autoRotate={viewMode === '360' && !isUserInteracting}
              autoRotateSpeed={2.2}
              onStart={() => setIsUserInteracting(true)}
              onEnd={() => setIsUserInteracting(false)}
              touches={{
                ONE: THREE.TOUCH.ROTATE,
                TWO: THREE.TOUCH.DOLLY_ROTATE,
              }}
            />
          </Canvas>
        </WebGLErrorBoundary>

        <div className="viewer3d-loading-badge">
          <Suspense
            fallback={
              <span className="viewer3d-spinner">
                <Loader2 size={14} className="studio-spin" /> Loading 3D Model...
              </span>
            }
          >
            <span className="viewer3d-hint">
              Drag to rotate 360° · Scroll or pinch to zoom · Editing{' '}
              <strong>{activeSide.toUpperCase()}</strong> print
            </span>
          </Suspense>
        </div>
      </div>
    </div>
  );
});

TShirt3DViewer.displayName = 'TShirt3DViewer';

useGLTF.preload('/models/tshirt.glb');
