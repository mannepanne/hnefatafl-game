// ABOUT: Cross-plane billboard piece rendered with a GLSL alpha-mask shader.
// ABOUT: Exports TexturedPieceBody for reuse in the capture animation, and PieceErrorBoundary for error recovery.

import React, { useRef, useMemo, useState, useEffect } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import type { Piece } from '@/shared/game/types';

// ─── Texture types ─────────────────────────────────────────

export type TexturePieceType = 'king' | 'warrior';
type PieceView = 'front' | 'back' | 'left' | 'right';

export function getTextureUrl(pieceType: TexturePieceType, view: PieceView): string {
  return `/textures/${pieceType}/${view}.png`;
}

// ─── Error boundary for texture load failures ──────────────

interface PieceErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface PieceErrorBoundaryState {
  hasError: boolean;
}

export class PieceErrorBoundary extends React.Component<
  PieceErrorBoundaryProps,
  PieceErrorBoundaryState
> {
  constructor(props: PieceErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): PieceErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('[TexturedPiece] texture load failed:', error.message);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

// ─── Alpha-mask shader (removes white backgrounds) ────────

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uTextureFront;
  uniform sampler2D uTextureBack;
  uniform vec3 uTint;
  uniform float uTintStrength;
  uniform float uFlipH;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    // Back face naturally mirrors UV.x so the texture isn't seen in reverse.
    // uFlipH toggles that behaviour for whole-plane horizontal flip.
    bool flipX = gl_FrontFacing ? (uFlipH > 0.5) : (uFlipH < 0.5);
    vec2 uv = flipX ? vec2(1.0 - vUv.x, vUv.y) : vUv;
    vec4 texColor = gl_FrontFacing
      ? texture2D(uTextureFront, uv)
      : texture2D(uTextureBack, uv);

    float alpha = texColor.a * uOpacity;
    if (alpha < 0.01) discard;

    vec3 finalColor = mix(texColor.rgb, texColor.rgb * uTint, uTintStrength);
    gl_FragColor = vec4(finalColor, alpha);
  }
`;

// ─── Double-sided textured plane ───────────────────────────

function TexturePlane({
  frontUrl,
  backUrl,
  width,
  height,
  rotation,
  tint,
  tintStrength,
  flipH = false,
}: {
  frontUrl: string;
  backUrl: string;
  width: number;
  height: number;
  rotation: [number, number, number];
  tint: [number, number, number];
  tintStrength: number;
  flipH?: boolean;
}) {
  const frontTex = useLoader(THREE.TextureLoader, frontUrl);
  const backTex = useLoader(THREE.TextureLoader, backUrl);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uTextureFront: { value: frontTex },
        uTextureBack: { value: backTex },
        uTint: { value: new THREE.Vector3(...tint) },
        uTintStrength: { value: tintStrength },
        uFlipH: { value: flipH ? 1.0 : 0.0 },
        uOpacity: { value: 1.0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: true,
    });
  }, [frontTex, backTex, tint, tintStrength, flipH]);

  // Dispose the material wrapper on unmount; textures are intentionally left
  // undisposed — useLoader caches them globally and other pieces share them.
  useEffect(() => () => { material.dispose(); }, [material]);

  return (
    <mesh rotation={rotation}>
      <planeGeometry args={[width, height]} />
      <primitive object={material} attach="material" />
    </mesh>
  );
}

// ─── Tint constants ─────────────────────────────────────────
// Module-level so the useMemo dep identity in TexturePlane is stable across re-renders.
const TINT_DEFENDER: [number, number, number] = [1.0, 1.0, 1.0];
const TINT_ATTACKER: [number, number, number] = [0.55, 0.40, 0.28];

// ─── Reusable body (cross-planes only) ─────────────────────
// Exported so the capture animation can reuse the textured look.
// Base sits at y=0 of this component; the top extends upward from there.
// No shadow disc, no selection/hover glow.

interface TexturedPieceBodyProps {
  pieceType: TexturePieceType;
  isDefender: boolean;
  isKing: boolean;
}

export function TexturedPieceBody({
  pieceType,
  isDefender,
  isKing,
}: TexturedPieceBodyProps) {
  const scale = (isKing ? 1.2 : 1.0) * 1.2;
  const planeWidth = 1.1 * scale;
  const planeHeight = 1.25 * scale;

  const tint = isDefender ? TINT_DEFENDER : TINT_ATTACKER;
  const tintStrength = isDefender ? 0.0 : 0.7;

  const urls = useMemo(() => ({
    front: getTextureUrl(pieceType, 'front'),
    back: getTextureUrl(pieceType, 'back'),
    left: getTextureUrl(pieceType, 'left'),
    right: getTextureUrl(pieceType, 'right'),
  }), [pieceType]);

  // Shift the planes down so the illustrated feet land at y=0 (= REST_Y in world space).
  // The 1152×921 sources resize to 1024×1024 with contain-fit letterboxing; measured
  // UV positions of the artwork feet: warriors ~14.5% from bottom, kings ~12.8%.
  // Formula: planeHeight*(0.5 - uvFeet) centres the plane so the feet sit at group y=0.
  const uvFeet = pieceType === 'king' ? 0.128 : 0.145;
  const bodyY = planeHeight * (0.5 - uvFeet);
  return (
    <group position={[0, bodyY, 0]}>
      <TexturePlane
        frontUrl={urls.front}
        backUrl={urls.back}
        width={planeWidth}
        height={planeHeight}
        rotation={[0, 0, 0]}
        tint={tint}
        tintStrength={tintStrength}
      />
      <TexturePlane
        frontUrl={urls.right}
        backUrl={urls.left}
        width={planeWidth}
        height={planeHeight}
        rotation={[0, Math.PI / 2, 0]}
        tint={tint}
        tintStrength={tintStrength}
        flipH
      />
    </group>
  );
}

// ─── Cross-plane piece (4 views) ────────────────────────────

interface TexturedPieceProps {
  piece: Piece;
  isSelected: boolean;
  onClick: () => void;
  isPlayerPiece: boolean;
  pieceType: TexturePieceType;
}

// Resting Y — lower than lathe pieces so the textured base
// sits flush on the board surface (board top ≈ y 0.1).
const REST_Y = 0.12;
const SELECTED_Y = 0.4;

export default function TexturedPiece({
  piece,
  isSelected,
  onClick,
  isPlayerPiece,
  pieceType,
}: TexturedPieceProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const initialPos = useRef<[number, number, number]>([
    piece.position.col - 5,
    REST_Y,
    piece.position.row - 5,
  ]);

  const targetX = piece.position.col - 5;
  const targetZ = piece.position.row - 5;

  const isKing = piece.type === 'king';
  const isDefender = piece.side === 'defenders';

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    const pos = groupRef.current.position;

    const moveSpeed = Math.min(delta * 8, 1);
    pos.x += (targetX - pos.x) * moveSpeed;
    pos.z += (targetZ - pos.z) * moveSpeed;

    const dx = targetX - pos.x;
    const dz = targetZ - pos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const liftY = dist > 0.05 ? Math.min(dist * 0.12, 0.2) : 0;

    const targetY = (isSelected ? SELECTED_Y : REST_Y) + liftY;
    pos.y += (targetY - pos.y) * delta * 8;

    if (isSelected) {
      groupRef.current.rotation.y += delta * 1.5;
    } else {
      groupRef.current.rotation.y *= 0.95;
    }
  });

  const baseRadius = isKing ? 0.37 : 0.32;

  return (
    <group
      ref={groupRef}
      position={initialPos.current}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (isPlayerPiece) document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = 'default';
      }}
    >
      <TexturedPieceBody
        pieceType={pieceType}
        isDefender={isDefender}
        isKing={isKing}
      />

      {/* Ground shadow disc */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[baseRadius, 24]} />
        <meshStandardMaterial
          color={isDefender ? '#d4c8b0' : '#6b5030'}
          roughness={0.8}
          transparent
          opacity={0.4}
        />
      </mesh>

      {/* Hover glow */}
      {hovered && isPlayerPiece && (
        <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseRadius - 0.02, baseRadius + 0.06, 32]} />
          <meshStandardMaterial
            color="#d4a843"
            transparent
            opacity={0.4}
            emissive="#d4a843"
            emissiveIntensity={0.3}
          />
        </mesh>
      )}

      {/* Selection glow ring */}
      {isSelected && (
        <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseRadius + 0.06, baseRadius + 0.16, 32]} />
          <meshStandardMaterial
            color="#7d9c4a"
            transparent
            opacity={0.8}
            emissive="#7d9c4a"
            emissiveIntensity={0.5}
          />
        </mesh>
      )}
    </group>
  );
}
