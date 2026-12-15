import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ArrowLeft, Camera, Pause, Play, RefreshCw, Trophy, Users, Volume2, VolumeX } from 'lucide-react';
import { api } from '../api';
import { FORMATIONS } from '../formations';
import { soundEngine } from '../sound';
import type { ClubState, MatchMode, Player } from '../types';

interface MatchEngine3DProps {
  clubState: ClubState;
  mode: MatchMode;
  opponentName: string;
  onExit: () => void;
  onMatchRecorded: () => Promise<void>;
}

interface SimPlayer {
  id: number;
  name: string;
  ovr: number;
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  specialAbility: string | null;
  team: 'home' | 'away';
  role: string;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  stamina: number;
  cooldown: number;
  mesh: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

const PITCH_W = 68;
const PITCH_L = 105;
const HALF_W = PITCH_W / 2;
const HALF_L = PITCH_L / 2;
const GOAL_HALF_W = 3.66;
const GOAL_H = 2.44;
const MATCH_DURATION_SEC = 120; // 2 real minutes = 90 match minutes

function createPitchTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1536;
  const ctx = canvas.getContext('2d')!;

  // Alternating mowed grass stripes
  const stripes = 14;
  const stripeH = canvas.height / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1e6b34' : '#23783b';
    ctx.fillRect(0, i * stripeH, canvas.width, stripeH);
  }

  // Crisp white pitch lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 6;
  const pad = 32;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;

  ctx.strokeRect(pad, pad, w, h);

  // Halfway line & center circle
  ctx.beginPath();
  ctx.moveTo(pad, canvas.height / 2);
  ctx.lineTo(canvas.width - pad, canvas.height / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 115, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 8, 0, Math.PI * 2);
  ctx.fill();

  // Top & Bottom Penalty Boxes
  const penW = 480;
  const penH = 210;
  const goalW = 240;
  const goalH = 75;

  ctx.strokeRect((canvas.width - penW) / 2, pad, penW, penH);
  ctx.strokeRect((canvas.width - goalW) / 2, pad, goalW, goalH);

  ctx.strokeRect((canvas.width - penW) / 2, canvas.height - pad - penH, penW, penH);
  ctx.strokeRect((canvas.width - goalW) / 2, canvas.height - pad - goalH, goalW, goalH);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

function createJerseyTexture(primaryHex: string, secondaryHex: string, shirtNum: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, 128, 128);
  // Vertical stripe accent
  ctx.fillStyle = secondaryHex;
  ctx.fillRect(52, 0, 24, 128);
  // Collar
  ctx.fillRect(36, 0, 56, 14);
  // Shirt Number
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#06152B';
  ctx.lineWidth = 4;
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeText(String(shirtNum), 64, 68);
  ctx.fillText(String(shirtNum), 64, 68);
  return new THREE.CanvasTexture(c);
}

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];
const HAIR_COLORS = [0x1e1b18, 0x4a3520, 0x2c221e, 0x8d6e63, 0x0f172a];

let cachedFaceImg: HTMLImageElement | null = null;
const pendingFaceCallbacks: Array<(img: HTMLImageElement) => void> = [];

function getRealFaceImage(cb: (img: HTMLImageElement) => void) {
  if (cachedFaceImg && cachedFaceImg.complete && cachedFaceImg.naturalWidth > 0) {
    cb(cachedFaceImg);
    return;
  }
  pendingFaceCallbacks.push(cb);
  if (!cachedFaceImg) {
    cachedFaceImg = new Image();
    cachedFaceImg.src = '/assets/player_face.jpg';
    cachedFaceImg.onload = () => {
      if (!cachedFaceImg) return;
      const list = pendingFaceCallbacks.splice(0, pendingFaceCallbacks.length);
      list.forEach((fn) => fn(cachedFaceImg!));
    };
  }
}

function createPhotoFaceTexture(skinHex: number, hairHex: number, index: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const skinColor = '#' + skinHex.toString(16).padStart(6, '0');
  const hairColor = '#' + hairHex.toString(16).padStart(6, '0');

  const drawBaseAndFace = (img?: HTMLImageElement) => {
    ctx.fillStyle = skinColor;
    ctx.fillRect(0, 0, 512, 256);

    // Hair on top & back of head
    ctx.fillStyle = hairColor;
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillRect(0, 0, 152, 180);
    ctx.fillRect(360, 0, 152, 180);

    if (img) {
      // Composite the real photographic face cleanly onto the front window (x: 184..328, y: 40..220)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(256, 134, 68, 86, 0, 0, Math.PI * 2);
      ctx.clip();
      // Crop just the face area from player_face.jpg (24%..76% X, 12%..76% Y)
      const sx = img.naturalWidth * 0.24;
      const sy = img.naturalHeight * 0.12;
      const sw = img.naturalWidth * 0.52;
      const sh = img.naturalHeight * 0.64;
      ctx.drawImage(img, sx, sy, sw, sh, 176, 36, 160, 190);

      // Very light skin tone tint (source-atop) so the photographic face stays bright & crisp
      ctx.globalAlpha = index % 5 === 0 ? 0.0 : 0.16;
      ctx.fillStyle = skinColor;
      ctx.fillRect(176, 36, 160, 190);
      ctx.restore();
    }
  };

  drawBaseAndFace();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  getRealFaceImage((img) => {
    drawBaseAndFace(img);
    tex.needsUpdate = true;
  });
  return tex;
}

// Smooth organic LatheGeometry profiles for human anatomy
function createHumanTorsoGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.17, -0.27), // hip/waist bottom
    new THREE.Vector2(0.165, -0.14), // narrow waist
    new THREE.Vector2(0.195, 0.02), // ribcage
    new THREE.Vector2(0.225, 0.16), // chest / pecs
    new THREE.Vector2(0.215, 0.24), // upper shoulders
    new THREE.Vector2(0.10, 0.27), // collar
  ];
  return new THREE.LatheGeometry(pts, 20);
}

function createHumanLimbGeo(topR: number, midR: number, botR: number, len: number): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(botR, -len),
    new THREE.Vector2(midR, -len * 0.45),
    new THREE.Vector2(topR, 0),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

const SHARED_TORSO_GEO = createHumanTorsoGeo();
const SHARED_THIGH_GEO = createHumanLimbGeo(0.102, 0.088, 0.068, 0.42);
const SHARED_CALF_GEO = createHumanLimbGeo(0.072, 0.078, 0.048, 0.40);
const SHARED_UPPER_ARM_GEO = createHumanLimbGeo(0.072, 0.064, 0.052, 0.26);
const SHARED_FOREARM_GEO = createHumanLimbGeo(0.052, 0.048, 0.036, 0.26);

function createPlayerMesh(
  primaryHex: string,
  secondaryHex: string,
  index: number
): {
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
} {
  const group = new THREE.Group();
  const skinColor = SKIN_TONES[index % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[index % HAIR_COLORS.length];

  // Shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 18),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  const shortsMat = new THREE.MeshStandardMaterial({ color: secondaryHex, roughness: 0.78 });
  const sockMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.58 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.38 });
  const bootAccentMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  // Sculpted Human Legs (Hip-pivoted Thigh + Knee + Muscular Calf + Boot)
  const buildLeg = (sideX: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(sideX, 0.88, 0);

    // Shorts sleeve
    const shortsLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.24, 14), shortsMat);
    shortsLeg.position.y = -0.12;
    shortsLeg.castShadow = true;
    legPivot.add(shortsLeg);

    // Sculpted thigh
    const thigh = new THREE.Mesh(SHARED_THIGH_GEO, skinMat);
    thigh.castShadow = true;
    legPivot.add(thigh);

    // Knee cap
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), skinMat);
    knee.position.y = -0.42;
    legPivot.add(knee);

    // Sculpted calf with team sock
    const calf = new THREE.Mesh(SHARED_CALF_GEO, sockMat);
    calf.position.y = -0.42;
    calf.castShadow = true;
    legPivot.add(calf);

    // Sculpted football boot
    const bootUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.14, 8, 12), bootMat);
    bootUpper.rotation.x = Math.PI / 2;
    bootUpper.position.set(0, -0.82, 0.05);
    bootUpper.castShadow = true;
    legPivot.add(bootUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.025, 0.25), bootAccentMat);
    sole.position.set(0, -0.865, 0.05);
    legPivot.add(sole);

    return legPivot;
  };

  const leftLeg = buildLeg(-0.115);
  const rightLeg = buildLeg(0.115);
  group.add(leftLeg);
  group.add(rightLeg);

  // Pelvis / Shorts waist
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.195, 16, 12), shortsMat);
  pelvis.scale.set(1.08, 0.68, 0.78);
  pelvis.position.y = 0.92;
  pelvis.castShadow = true;
  group.add(pelvis);

  // Sculpted Athletic Torso / Jersey
  const jerseyTex = createJerseyTexture(primaryHex, secondaryHex, index + 1);
  const torsoMat = new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.72 });
  const torso = new THREE.Mesh(SHARED_TORSO_GEO, torsoMat);
  torso.scale.set(1.16, 1.0, 0.76);
  torso.position.y = 1.25;
  torso.rotation.y = Math.PI;
  torso.castShadow = true;
  group.add(torso);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.078, 0.14, 14), skinMat);
  neck.position.y = 1.56;
  group.add(neck);

  // Sculpted Shoulder-Pivoted Arms (Deltoid + Upper Arm + Forearm + Hand)
  const sleeveMat = new THREE.MeshStandardMaterial({ color: primaryHex, roughness: 0.72 });
  const buildArm = (sideX: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideX, 1.45, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), sleeveMat);
    armPivot.add(shoulder);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.065, 0.16, 12), sleeveMat);
    sleeve.position.y = -0.08;
    sleeve.castShadow = true;
    armPivot.add(sleeve);

    const upperArm = new THREE.Mesh(SHARED_UPPER_ARM_GEO, skinMat);
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearm = new THREE.Mesh(SHARED_FOREARM_GEO, skinMat);
    forearm.position.y = -0.26;
    forearm.castShadow = true;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
    hand.scale.set(0.85, 1.2, 0.65);
    hand.position.y = -0.54;
    armPivot.add(hand);

    return armPivot;
  };

  const leftArm = buildArm(-0.295);
  const rightArm = buildArm(0.295);
  group.add(leftArm);
  group.add(rightArm);

  // Realistic Human Head + Photographic Face Texture facing +Z
  const faceTex = createPhotoFaceTexture(skinColor, hairColor, index);
  const headMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.48 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.178, 28, 24), headMat);
  head.scale.set(0.92, 1.15, 0.98);
  head.position.y = 1.76;
  head.rotation.y = -Math.PI / 2;
  head.castShadow = true;
  group.add(head);

  // Ears
  [-0.162, 0.162].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    ear.scale.set(0.5, 1.15, 0.8);
    ear.position.set(ex, 1.75, -0.01);
    group.add(ear);
  });

  // Natural Hair Volume
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.88 });
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.182, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48),
    hairMat
  );
  hairCap.scale.set(0.94, 1.14, 1.02);
  hairCap.position.set(0, 1.78, -0.015);
  group.add(hairCap);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

function createGoal(zPos: number, facingSign: number): THREE.Group {
  const goal = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const postGeo = new THREE.CylinderGeometry(0.07, 0.07, GOAL_H, 10);

  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_W, GOAL_H / 2, 0);
  goal.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_W, GOAL_H / 2, 0);
  goal.add(rightPost);

  const barGeo = new THREE.CylinderGeometry(0.07, 0.07, GOAL_HALF_W * 2 + 0.14, 10);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, GOAL_H, 0);
  goal.add(crossbar);

  // Netting box
  const netMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    wireframe: true,
    transparent: true,
    opacity: 0.35,
  });
  const netGeo = new THREE.BoxGeometry(GOAL_HALF_W * 2, GOAL_H, 2.2);
  const net = new THREE.Mesh(netGeo, netMat);
  net.position.set(0, GOAL_H / 2, facingSign * 1.1);
  goal.add(net);

  goal.position.set(0, 0, zPos);
  return goal;
}

export const MatchEngine3D: React.FC<MatchEngine3DProps> = ({
  clubState,
  mode,
  opponentName,
  onExit,
  onMatchRecorded,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const radarRef = useRef<HTMLCanvasElement>(null);

  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [cameraMode, setCameraMode] = useState<'broadcast' | 'pro' | 'close'>('broadcast');
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [matchMinute, setMatchMinute] = useState(0);
  const [bannerText, setBannerText] = useState<string | null>('KICK-OFF!');
  const [activePlayerName, setActivePlayerName] = useState(clubState.starters[9]?.name || 'Striker');
  const [activeAbility, setActiveAbility] = useState<string | null>(null);
  const [fullTime, setFullTime] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<{
    coins: number;
    gems: number;
    xp: number;
    ratingDelta: number;
  } | null>(null);

  // Live mutable refs for the 60fps loop
  const pausedRef = useRef(false);
  const cameraModeRef = useRef<'broadcast' | 'pro' | 'close'>('broadcast');
  const startersRef = useRef<Player[]>([...clubState.starters]);
  const subsRef = useRef<Player[]>([...clubState.subs]);
  const [subTrigger, setSubTrigger] = useState(0);

  const statsRef = useRef({
    homeGoals: 0,
    awayGoals: 0,
    shots: 0,
    passes: 0,
    tackles: 0,
    homePossTicks: 1,
    totalPossTicks: 2,
    scorerIds: [] as number[],
    elapsedSec: 0,
    recorded: false,
  });

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSunset = clubState.club.equipped_stadium_theme === 'theme_sunset';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isSunset ? 0x2b192e : 0x071324);
    scene.fog = new THREE.FogExp2(isSunset ? 0x2b192e : 0x071324, 0.0045);

    const camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.5,
      350
    );
    camera.position.set(52, 30, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight(isSunset ? 0xffd7ba : 0xcbd5e1, 0.75);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(isSunset ? 0xff9e64 : 0xffffff, 1.35);
    dirLight.position.set(35, 55, 25);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -65;
    dirLight.shadow.camera.right = 65;
    dirLight.shadow.camera.top = 65;
    dirLight.shadow.camera.bottom = -65;
    scene.add(dirLight);

    // Stadium surround apron
    const apronGeo = new THREE.PlaneGeometry(110, 145);
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x0f291e, roughness: 0.95 });
    const apron = new THREE.Mesh(apronGeo, apronMat);
    apron.rotation.x = -Math.PI / 2;
    apron.position.y = -0.02;
    apron.receiveShadow = true;
    scene.add(apron);

    // Pitch
    const pitchGeo = new THREE.PlaneGeometry(PITCH_W, PITCH_L);
    const pitchMat = new THREE.MeshStandardMaterial({
      map: createPitchTexture(),
      roughness: 0.85,
    });
    const pitch = new THREE.Mesh(pitchGeo, pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    scene.add(pitch);

    // Goals (Home defends -Z, Away defends +Z)
    scene.add(createGoal(-HALF_L, -1));
    scene.add(createGoal(HALF_L, 1));

    // Pitch-side LED Perimeter Ad Boards
    const adBoardMat = new THREE.MeshStandardMaterial({ color: 0x0b1628, roughness: 0.4, metalness: 0.3 });
    const adGlowMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
    const adConfigs: [number, number, number, number, number][] = [
      [-HALF_W - 2.8, 0, 1.0, 0.5, PITCH_L + 4],
      [HALF_W + 2.8, 0, 1.0, 0.5, PITCH_L + 4],
      [0, -HALF_L - 2.8, PITCH_W + 6, 0.5, 1.0],
      [0, HALF_L + 2.8, PITCH_W + 6, 0.5, 1.0],
    ];
    adConfigs.forEach(([x, z, w, _h, d]) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.95, d), adBoardMat);
      board.position.set(x, 0.48, z);
      scene.add(board);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w > d ? w : 0.06, 0.14, d > w ? d : 0.06), adGlowMat);
      strip.position.set(x + (x < 0 ? 0.52 : x > 0 ? -0.52 : 0), 0.72, z + (z < 0 ? 0.52 : z > 0 ? -0.52 : 0));
      scene.add(strip);
    });

    // Real 3D Multi-Tiered Stadium Stands (No flat TV walls!)
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const stepRiserMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const numTiers = 8;
    const tierStepOut = 2.0;
    const tierRise = 1.05;

    interface SpectatorData {
      x: number;
      y: number;
      z: number;
      rotY: number;
      phase: number;
      team: 'home' | 'away';
    }
    const spectators: SpectatorData[] = [];

    for (let t = 0; t < numTiers; t++) {
      const tierY = 0.9 + t * tierRise;
      const offsetSide = HALF_W + 5.2 + t * tierStepOut;
      const offsetEnd = HALF_L + 5.2 + t * tierStepOut;
      const sideLen = PITCH_L + 6 + t * tierStepOut * 2;
      const endLen = PITCH_W + 6 + t * tierStepOut * 2;

      // Left (-X) & Right (+X) tiered concrete benches
      const leftTier = new THREE.Mesh(new THREE.BoxGeometry(tierStepOut, tierRise, sideLen), t % 2 === 0 ? concreteMat : stepRiserMat);
      leftTier.position.set(-offsetSide, tierY - tierRise / 2, 0);
      leftTier.receiveShadow = true;
      scene.add(leftTier);

      const rightTier = new THREE.Mesh(new THREE.BoxGeometry(tierStepOut, tierRise, sideLen), t % 2 === 0 ? concreteMat : stepRiserMat);
      rightTier.position.set(offsetSide, tierY - tierRise / 2, 0);
      rightTier.receiveShadow = true;
      scene.add(rightTier);

      // Far (-Z Home End) & Near (+Z Away End) tiered concrete benches
      const farTier = new THREE.Mesh(new THREE.BoxGeometry(endLen, tierRise, tierStepOut), t % 2 === 0 ? concreteMat : stepRiserMat);
      farTier.position.set(0, tierY - tierRise / 2, -offsetEnd);
      farTier.receiveShadow = true;
      scene.add(farTier);

      const nearTier = new THREE.Mesh(new THREE.BoxGeometry(endLen, tierRise, tierStepOut), t % 2 === 0 ? concreteMat : stepRiserMat);
      nearTier.position.set(0, tierY - tierRise / 2, offsetEnd);
      nearTier.receiveShadow = true;
      scene.add(nearTier);

      // Populate dense, real 3D human spectators along each tier (50% Home on z < 0, 50% Away on z >= 0)
      const seatSpacing = 1.05;
      for (let z = -sideLen / 2 + 1.5; z <= sideLen / 2 - 1.5; z += seatSpacing) {
        const halfTeam: 'home' | 'away' = z < 0 ? 'home' : 'away';
        spectators.push({
          x: -offsetSide + (Math.random() - 0.5) * 0.14,
          y: tierY,
          z: z + (Math.random() - 0.5) * 0.12,
          rotY: Math.PI / 2,
          phase: Math.random() * 6.28,
          team: halfTeam,
        });
        spectators.push({
          x: offsetSide + (Math.random() - 0.5) * 0.14,
          y: tierY,
          z: z + (Math.random() - 0.5) * 0.12,
          rotY: -Math.PI / 2,
          phase: Math.random() * 6.28,
          team: halfTeam,
        });
      }
      for (let x = -endLen / 2 + 2.0; x <= endLen / 2 - 2.0; x += seatSpacing) {
        spectators.push({
          x: x + (Math.random() - 0.5) * 0.12,
          y: tierY,
          z: -offsetEnd + (Math.random() - 0.5) * 0.14,
          rotY: 0,
          phase: Math.random() * 6.28,
          team: 'home',
        });
        spectators.push({
          x: x + (Math.random() - 0.5) * 0.12,
          y: tierY,
          z: offsetEnd + (Math.random() - 0.5) * 0.14,
          rotY: Math.PI,
          phase: Math.random() * 6.28,
          team: 'away',
        });
      }
    }

    // Outer Stadium Bowl Wall & Roof Canopy Trim
    const outerWallMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
    const outerOffsetX = HALF_W + 5.2 + numTiers * tierStepOut;
    const outerOffsetZ = HALF_L + 5.2 + numTiers * tierStepOut;
    const wallH = numTiers * tierRise + 3.2;
    [
      [-outerOffsetX, wallH / 2, 0, 1.5, wallH, outerOffsetZ * 2 + 2],
      [outerOffsetX, wallH / 2, 0, 1.5, wallH, outerOffsetZ * 2 + 2],
      [0, wallH / 2, -outerOffsetZ, outerOffsetX * 2 + 2, wallH, 1.5],
      [0, wallH / 2, outerOffsetZ, outerOffsetX * 2 + 2, wallH, 1.5],
    ].forEach(([wx, wy, wz, ww, wh, wd]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), outerWallMat);
      wall.position.set(wx, wy, wz);
      scene.add(wall);
    });

    // Contrasting Away Kit Color (so Home & Away teams + stadium halves never look identical)
    const homeColObj = new THREE.Color(clubState.club.primary_color);
    const isHomeReddish = homeColObj.r > 0.55 && homeColObj.g < 0.35;
    const awayPrimaryHex = isHomeReddish ? '#1d4ed8' : '#dc2626';

    // Bright stadium ambient fill so stands and real human fans are clearly visible
    const stadiumFill = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 0.85);
    scene.add(stadiumFill);

    // Load & Chroma-Key real photographic human fan cutouts (6 diverse cheering fans)
    const createFanCutoutTextures = (): THREE.CanvasTexture[] => {
      const textures: THREE.CanvasTexture[] = [];
      for (let f = 0; f < 6; f++) {
        const c = document.createElement('canvas');
        c.width = 160;
        c.height = 200;
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace;
        textures.push(t);
      }

      const img = new Image();
      img.src = '/assets/fans_cutout.jpg';
      img.onload = () => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const full = document.createElement('canvas');
        full.width = w;
        full.height = h;
        const fctx = full.getContext('2d')!;
        fctx.drawImage(img, 0, 0);
        const imgData = fctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // BFS flood-fill from outer borders to remove pure white background while keeping white shirts opaque
        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0;
        let tail = 0;
        const pushIfWhite = (x: number, y: number) => {
          const idx = y * w + x;
          if (visited[idx]) return;
          const p = idx * 4;
          if (d[p] > 232 && d[p + 1] > 232 && d[p + 2] > 232) {
            visited[idx] = 1;
            queue[tail++] = idx;
          }
        };
        for (let x = 0; x < w; x++) {
          pushIfWhite(x, 0);
          pushIfWhite(x, h - 1);
        }
        for (let y = 0; y < h; y++) {
          pushIfWhite(0, y);
          pushIfWhite(w - 1, y);
        }
        while (head < tail) {
          const idx = queue[head++];
          d[idx * 4 + 3] = 0;
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) pushIfWhite(x - 1, y);
          if (x < w - 1) pushIfWhite(x + 1, y);
          if (y > 0) pushIfWhite(x, y - 1);
          if (y < h - 1) pushIfWhite(x, y + 1);
        }
        fctx.putImageData(imgData, 0, 0);

        const sliceW = Math.floor(w / 6);
        for (let f = 0; f < 6; f++) {
          const tex = textures[f];
          const c = tex.image as HTMLCanvasElement;
          const ctx = c.getContext('2d')!;
          ctx.clearRect(0, 0, c.width, c.height);
          ctx.drawImage(full, f * sliceW, 0, sliceW, h, 0, 0, c.width, c.height);
          tex.needsUpdate = true;
        }
      };
      return textures;
    };

    const fanTextures = createFanCutoutTextures();
    const specCount = spectators.length;

    // Team-colored stadium seats on all tiers (Home half vs Away half)
    const specSeatMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.62, 0.44, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
      specCount
    );

    // 6 InstancedMeshes of real photographic human fans
    const fanGroups: number[][] = [[], [], [], [], [], []];
    spectators.forEach((_, idx) => {
      fanGroups[idx % 6].push(idx);
    });

    const fanPlaneGeo = new THREE.PlaneGeometry(1.18, 1.32);
    const fanMeshes: THREE.InstancedMesh[] = fanGroups.map((groupIndices, fIdx) => {
      const mat = new THREE.MeshBasicMaterial({
        map: fanTextures[fIdx],
        alphaTest: 0.35,
        transparent: true,
        side: THREE.DoubleSide,
      });
      const im = new THREE.InstancedMesh(fanPlaneGeo, mat, groupIndices.length);
      return im;
    });

    const homeSeatCol = new THREE.Color(clubState.club.primary_color);
    const awaySeatCol = new THREE.Color(awayPrimaryHex);
    const homeFanTints = [new THREE.Color('#ffffff'), new THREE.Color('#ffe4d6'), new THREE.Color('#ffd6d6')];
    const awayFanTints = [new THREE.Color('#ffffff'), new THREE.Color('#dbeafe'), new THREE.Color('#e0f2fe')];

    const dummy = new THREE.Object3D();
    const specLocalSlot = new Int32Array(specCount);
    const groupCounters = [0, 0, 0, 0, 0, 0];

    spectators.forEach((sp, idx) => {
      const fIdx = idx % 6;
      const localIdx = groupCounters[fIdx]++;
      specLocalSlot[idx] = localIdx;

      dummy.position.set(sp.x, sp.y + 0.18, sp.z);
      dummy.rotation.set(0, sp.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      specSeatMesh.setMatrixAt(idx, dummy.matrix);
      specSeatMesh.setColorAt(idx, sp.team === 'home' ? homeSeatCol : awaySeatCol);

      const tints = sp.team === 'home' ? homeFanTints : awayFanTints;
      fanMeshes[fIdx].setColorAt(localIdx, tints[idx % tints.length]);
    });
    specSeatMesh.instanceMatrix.needsUpdate = true;
    if (specSeatMesh.instanceColor) specSeatMesh.instanceColor.needsUpdate = true;
    scene.add(specSeatMesh);
    fanMeshes.forEach((im) => {
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      scene.add(im);
    });

    let crowdCheerBoost = 0;
    let cheeringTeam: 'home' | 'away' | null = null;
    let goalCelebrationTimer = 0;

    // 4 Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    [
      [-HALF_W - 12, -HALF_L - 12],
      [HALF_W + 12, -HALF_L - 12],
      [-HALF_W - 12, HALF_L + 12],
      [HALF_W + 12, HALF_L + 12],
    ].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 26, 8), towerMat);
      pole.position.set(tx, 13, tz);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1.5), lampMat);
      lamp.position.set(tx, 26, tz);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    });

    // Ball
    const ballGeo = new THREE.SphereGeometry(0.28, 18, 18);
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    ballMesh.position.set(0, 0.28, 0);
    scene.add(ballMesh);

    const ball = { x: 0, y: 0.28, z: 0, vx: 0, vy: 0, vz: 0, owner: null as SimPlayer | null };

    // Active Player Selection Ring
    const ringGeo = new THREE.RingGeometry(0.6, 0.85, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf26419,
      side: THREE.DoubleSide,
    });
    const activeRing = new THREE.Mesh(ringGeo, ringMat);
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.y = 0.04;
    scene.add(activeRing);

    // Spawn 22 Players (11 Home + 11 Away)
    const formationCoords = FORMATIONS[clubState.club.formation];
    const simPlayers: SimPlayer[] = [];

    const spawnTeam = (team: 'home' | 'away') => {
      const isHome = team === 'home';
      const primary = isHome ? clubState.club.primary_color : awayPrimaryHex;
      const secondary = isHome ? clubState.club.secondary_color : '#f8fafc';

      for (let i = 0; i < 11; i++) {
        const slot = formationCoords[i];
        const pData = isHome ? startersRef.current[i] : null;
        // Home defends -Z, attacks +Z. Away defends +Z, attacks -Z.
        const baseX = slot.x * (HALF_W - 4);
        const baseZ = isHome ? -HALF_L + slot.z * PITCH_L : HALF_L - slot.z * PITCH_L;

        const { group, leftLeg, rightLeg, leftArm, rightArm } = createPlayerMesh(primary, secondary, i);
        group.position.set(baseX, 0, baseZ);
        scene.add(group);

        simPlayers.push({
          id: pData?.id ?? 1000 + i,
          name: pData?.name ?? `Rival #${i + 1}`,
          ovr: pData?.ovr ?? 76,
          pac: pData?.pac ?? 75,
          sho: pData?.sho ?? 74,
          pas: pData?.pas ?? 75,
          dri: pData?.dri ?? 75,
          def: pData?.def ?? 74,
          specialAbility: pData?.special_ability ?? null,
          team,
          role: slot.label,
          baseX,
          baseZ,
          x: baseX,
          z: baseZ,
          vx: 0,
          vz: 0,
          facingX: 0,
          facingZ: isHome ? 1 : -1,
          stamina: 100,
          cooldown: 0,
          mesh: group,
          leftLeg,
          rightLeg,
          leftArm,
          rightArm,
        });
      }
    };

    spawnTeam('home');
    spawnTeam('away');

    let controlledPlayer = simPlayers[9]; // Striker
    setActivePlayerName(controlledPlayer.name);
    setActiveAbility(controlledPlayer.specialAbility);

    // Input state
    const keys: Record<string, boolean> = {};
    const onKeyDown = (e: KeyboardEvent) => {
      soundEngine.unlock();
      keys[e.code] = true;
      if (e.code === 'KeyP' || e.code === 'Escape') {
        setPaused((prev) => !prev);
      }
      if (e.code === 'KeyC') {
        setCameraMode((prev) => (prev === 'broadcast' ? 'pro' : 'broadcast'));
      }
      if (e.code === 'Space' || e.code === 'KeyJ') {
        e.preventDefault();
        handlePass();
      }
      if (e.code === 'KeyK' || e.code === 'KeyF') {
        handleShoot();
      }
      if (e.code === 'KeyL' || e.code === 'KeyE') {
        handleSwitchOrTackle();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys[e.code] = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    const onPointerUnlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', onPointerUnlock);

    const resetPositions = () => {
      ball.x = 0;
      ball.y = 0.28;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.owner = null;
      simPlayers.forEach((p) => {
        p.x = p.baseX * 0.75;
        p.z = p.baseZ * 0.75;
        p.vx = 0;
        p.vz = 0;
      });
      // Place controlled player (Striker) at kick-off spot ready for your first touch
      controlledPlayer = simPlayers[9];
      controlledPlayer.x = 0;
      controlledPlayer.z = -1.6;
      setActivePlayerName(controlledPlayer.name);
      setActiveAbility(controlledPlayer.specialAbility);
    };

    const showTempBanner = (text: string, ms = 1800) => {
      setBannerText(text);
      setTimeout(() => setBannerText((curr) => (curr === text ? null : curr)), ms);
    };

    setTimeout(() => setBannerText(null), 1600);
    soundEngine.startCrowdAmbience();
    soundEngine.playWhistle(true);

    function handlePass() {
      if (pausedRef.current) return;
      if (ball.owner !== controlledPlayer) return;

      // Find best open home teammate in facing direction
      let best: SimPlayer | null = null;
      let bestScore = -Infinity;
      for (const p of simPlayers) {
        if (p.team !== 'home' || p === controlledPlayer) continue;
        const dx = p.x - controlledPlayer.x;
        const dz = p.z - controlledPlayer.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 2 || dist > 48) continue;
        const dot = (dx / dist) * controlledPlayer.facingX + (dz / dist) * controlledPlayer.facingZ;
        const score = dot * 30 - dist * 0.35;
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      }

      const targetX = best ? best.x + best.vx * 0.25 : controlledPlayer.x + controlledPlayer.facingX * 16;
      const targetZ = best ? best.z + best.vz * 0.25 : controlledPlayer.z + controlledPlayer.facingZ * 16;
      const dx = targetX - ball.x;
      const dz = targetZ - ball.z;
      const dist = Math.max(Math.hypot(dx, dz), 0.1);
      const passPower = controlledPlayer.specialAbility === 'Precision Pass' ? 28 : 24;

      ball.owner = null;
      controlledPlayer.cooldown = 0.35;
      ball.vx = (dx / dist) * passPower;
      ball.vz = (dz / dist) * passPower;
      ball.vy = 1.6;
      statsRef.current.passes += 1;
      soundEngine.playKick(false);

      if (best && best.role !== 'GK') {
        controlledPlayer = best;
        setActivePlayerName(best.name);
        setActiveAbility(best.specialAbility);
      }
    }

    function handleShoot() {
      if (pausedRef.current) return;
      if (ball.owner !== controlledPlayer) return;

      const aimX = (Math.random() - 0.5) * 4.8;
      const dx = aimX - ball.x;
      const dz = HALF_L - ball.z;
      const dist = Math.max(Math.hypot(dx, dz), 0.1);
      const powerBoost = controlledPlayer.specialAbility === 'Power Shot' ? 1.22 : 1.0;
      const shotSpeed = (27 + (controlledPlayer.sho / 99) * 10) * powerBoost;

      ball.owner = null;
      controlledPlayer.cooldown = 0.4;
      ball.vx = (dx / dist) * shotSpeed;
      ball.vz = (dz / dist) * shotSpeed;
      ball.vy = 4.2 + Math.random() * 2.2;
      statsRef.current.shots += 1;
      soundEngine.playKick(true);
    }

    function handleSwitchOrTackle() {
      if (pausedRef.current) return;
      if (ball.owner === controlledPlayer) return;

      // If close to ball, attempt tackle
      const distToBall = Math.hypot(ball.x - controlledPlayer.x, ball.z - controlledPlayer.z);
      const tackleRadius = controlledPlayer.specialAbility === 'Defensive Wall' ? 3.2 : 2.3;
      if (distToBall < tackleRadius && controlledPlayer.cooldown <= 0) {
        controlledPlayer.x += ((ball.x - controlledPlayer.x) / Math.max(distToBall, 0.1)) * 1.4;
        controlledPlayer.z += ((ball.z - controlledPlayer.z) / Math.max(distToBall, 0.1)) * 1.4;
        ball.owner = controlledPlayer;
        controlledPlayer.cooldown = 0.45;
        statsRef.current.tackles += 1;
        return;
      }

      // Otherwise switch to closest outfield home player to ball
      let closest: SimPlayer | null = null;
      let minDist = Infinity;
      for (const p of simPlayers) {
        if (p.team !== 'home' || p.role === 'GK' || p === controlledPlayer) continue;
        const d = Math.hypot(p.x - ball.x, p.z - ball.z);
        if (d < minDist) {
          minDist = d;
          closest = p;
        }
      }
      if (closest) {
        controlledPlayer = closest;
        setActivePlayerName(closest.name);
        setActiveAbility(closest.specialAbility);
      }
    }

    // Main Animation Loop
    let lastTime = performance.now();
    let animId = 0;

    const finishMatch = async () => {
      if (statsRef.current.recorded) return;
      statsRef.current.recorded = true;
      soundEngine.playWhistle(true);
      soundEngine.stopCrowdAmbience();
      setPaused(true);
      setFullTime(true);

      const poss = Math.round(
        (statsRef.current.homePossTicks / Math.max(statsRef.current.totalPossTicks, 1)) * 100
      );
      try {
        const res = await api.recordMatch({
          mode,
          opponent_name: opponentName,
          goals_for: statsRef.current.homeGoals,
          goals_against: statsRef.current.awayGoals,
          possession: poss,
          shots: statsRef.current.shots,
          passes_completed: statsRef.current.passes,
          tackles_won: statsRef.current.tackles,
          scorer_ids: statsRef.current.scorerIds,
        });
        setRewardSummary({
          coins: res.coins_earned,
          gems: res.gems_earned,
          xp: res.xp_gained,
          ratingDelta: res.rating_delta,
        });
        await onMatchRecorded();
      } catch {
        // ignore if offline
      }
    };

    const drawRadar = () => {
      const canvas = radarRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = 'rgba(15, 68, 35, 0.88)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, 2);
      ctx.lineTo(canvas.width / 2, canvas.height - 2);
      ctx.stroke();

      simPlayers.forEach((p) => {
        const rx = ((p.z + HALF_L) / PITCH_L) * canvas.width;
        const ry = ((HALF_W - p.x) / PITCH_W) * canvas.height;
        ctx.beginPath();
        ctx.arc(rx, ry, p === controlledPlayer ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = p.team === 'home' ? '#f26419' : '#3b82f6';
        ctx.fill();
        if (p === controlledPlayer) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });

      const bx = ((ball.z + HALF_L) / PITCH_L) * canvas.width;
      const by = ((HALF_W - ball.x) / PITCH_W) * canvas.height;
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    };

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!pausedRef.current) {
        statsRef.current.elapsedSec += dt;
        const minute = Math.min(90, Math.floor((statsRef.current.elapsedSec / MATCH_DURATION_SEC) * 90));
        setMatchMinute(minute);

        if (statsRef.current.elapsedSec >= MATCH_DURATION_SEC) {
          finishMatch();
        }

        // 1. Camera-Relative Controlled Player Input (W/Up = Forward, S/Down = Back, D/Right = Right, A/Left = Left)
        let inputForward = 0;
        let inputRight = 0;
        if (keys['KeyW'] || keys['ArrowUp']) inputForward += 1;
        if (keys['KeyS'] || keys['ArrowDown']) inputForward -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) inputRight += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) inputRight -= 1;

        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const fLen = Math.hypot(camDir.x, camDir.z) || 1;
        const fx = camDir.x / fLen;
        const fz = camDir.z / fLen;
        // Screen Right = forward x up = (-fz, 0, fx)
        const rx = -fz;
        const rz = fx;

        const moveX = fx * inputForward + rx * inputRight;
        const moveZ = fz * inputForward + rz * inputRight;

        const sprinting = keys['ShiftLeft'] || keys['ShiftRight'];
        const speedBurst = controlledPlayer.specialAbility === 'Speed Burst' ? 1.15 : 1.0;
        const baseSpeed = 8.5 + (controlledPlayer.pac / 99) * 4.5;
        const speed = baseSpeed * (sprinting ? 1.32 * speedBurst : 1.0);

        const len = Math.hypot(moveX, moveZ);
        if (len > 0) {
          controlledPlayer.vx = (moveX / len) * speed;
          controlledPlayer.vz = (moveZ / len) * speed;
          controlledPlayer.facingX = moveX / len;
          controlledPlayer.facingZ = moveZ / len;
        } else {
          controlledPlayer.vx *= 0.8;
          controlledPlayer.vz *= 0.8;
        }

        // 2. AI Teammates & Opponents
        const tacticPress =
          clubState.club.tactic === 'High Press'
            ? 8
            : clubState.club.tactic === 'Park the Bus'
            ? -8
            : 0;

        for (const p of simPlayers) {
          if (p.cooldown > 0) p.cooldown -= dt;
          if (p === controlledPlayer) continue;

          if (p.role === 'GK') {
            // Goalkeeper tracks ball laterally along goal line & saves shots
            const targetX = THREE.MathUtils.clamp(ball.x * 0.75, -GOAL_HALF_W - 0.5, GOAL_HALF_W + 0.5);
            const targetZ = p.team === 'home' ? -HALF_L + 2.2 : HALF_L - 2.2;
            p.vx = (targetX - p.x) * 6.5;
            p.vz = (targetZ - p.z) * 6.5;

            if (!ball.owner && p.cooldown <= 0 && Math.hypot(ball.x - p.x, ball.z - p.z) < 2.2 && ball.y < GOAL_H + 0.5) {
              ball.owner = p;
            }
            if (ball.owner === p) {
              ball.owner = null;
              p.cooldown = 0.7;
              ball.vx = (Math.random() - 0.5) * 10;
              ball.vz = p.team === 'home' ? 22 : -22;
              ball.vy = 3.5;
            }
            continue;
          }

          const distBall = Math.hypot(ball.x - p.x, ball.z - p.z);
          // Only Away AI chases the ball; Home AI teammates hold formation so YOU stay in full control
          const isChaser = p.team === 'away' && distBall < 15 && ball.owner?.team !== 'away';

          if (ball.owner === p && p.team === 'away') {
            // Away AI dribbles toward Home goal (-Z) & shoots realistically
            const distToHomeGoal = p.z - -HALF_L;
            if (distToHomeGoal < 20 && Math.random() < 0.04) {
              ball.owner = null;
              p.cooldown = 0.8;
              ball.vx = ((Math.random() - 0.5) * 6.5 - ball.x) * 0.9;
              ball.vz = -21;
              ball.vy = 2.8;
            } else {
              p.vx = Math.sin(now * 0.002 + p.id) * 2.5;
              p.vz = -7.8;
            }
          } else if (isChaser) {
            const dx = ball.x - p.x;
            const dz = ball.z - p.z;
            const d = Math.max(Math.hypot(dx, dz), 0.1);
            p.vx = (dx / d) * 9.2;
            p.vz = (dz / d) * 9.2;
          } else {
            // Hold formation shape shifted toward ball
            const shiftZ = ball.z * 0.38 + (p.team === 'home' ? tacticPress : 0);
            const shiftX = ball.x * 0.28;
            const tx = THREE.MathUtils.clamp(p.baseX + shiftX, -HALF_W + 2, HALF_W - 2);
            const tz = THREE.MathUtils.clamp(p.baseZ + shiftZ, -HALF_L + 3, HALF_L - 3);
            p.vx = (tx - p.x) * 2.2;
            p.vz = (tz - p.z) * 2.2;
          }
        }

        // 3. Integrate Player Positions & Leg Swing Animation
        for (const p of simPlayers) {
          p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -HALF_W - 1, HALF_W + 1);
          p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -HALF_L - 1, HALF_L + 1);
          p.mesh.position.set(p.x, 0, p.z);

          const spd = Math.hypot(p.vx, p.vz);
          if (spd > 0.6) {
            p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
            const swing = Math.sin(now * 0.015 + p.id) * 0.62;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
            p.leftArm.rotation.x = -swing * 0.72;
            p.rightArm.rotation.x = swing * 0.72;
          } else {
            p.leftLeg.rotation.x = 0;
            p.rightLeg.rotation.x = 0;
            p.leftArm.rotation.x = 0;
            p.rightArm.rotation.x = 0;
          }

          // Pickup loose ball: only controlled player, GKs, or away team (prevents AI teammates hijacking control)
          if (!ball.owner && p.cooldown <= 0 && (p === controlledPlayer || p.role === 'GK' || p.team === 'away')) {
            const d = Math.hypot(ball.x - p.x, ball.z - p.z);
            if (d < 1.25 && ball.y < 1.8) {
              ball.owner = p;
              p.cooldown = 0.85;
            }
          } else if (ball.owner && ball.owner.team !== p.team && p.cooldown <= 0 && ball.owner.cooldown <= 0) {
            // Clean physical tackle only when defender is right on the ball carrier
            const d = Math.hypot(ball.x - p.x, ball.z - p.z);
            if (d < 0.85) {
              ball.owner.cooldown = 1.1;
              ball.owner = p;
              p.cooldown = 0.9;
              if (p.team === 'home' && p.role !== 'GK') {
                controlledPlayer = p;
                setActivePlayerName(p.name);
                setActiveAbility(p.specialAbility);
              }
            }
          }
        }

        // 4. Ball Physics
        if (ball.owner) {
          statsRef.current.totalPossTicks += 1;
          if (ball.owner.team === 'home') statsRef.current.homePossTicks += 1;
          const dirX = Math.sin(ball.owner.mesh.rotation.y);
          const dirZ = Math.cos(ball.owner.mesh.rotation.y);
          ball.x = ball.owner.x + dirX * 0.85;
          ball.z = ball.owner.z + dirZ * 0.85;
          ball.y = 0.28;
        } else {
          ball.vy -= 18 * dt;
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.z += ball.vz * dt;

          if (ball.y <= 0.28) {
            ball.y = 0.28;
            if (Math.abs(ball.vy) > 1.2) {
              ball.vy = -ball.vy * 0.52;
            } else {
              ball.vy = 0;
            }
            ball.vx *= 0.97;
            ball.vz *= 0.97;
          }

          // Goal Detection (3.2s live celebration before resetting to kick-off!)
          if (goalCelebrationTimer <= 0 && ball.z > HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            statsRef.current.homeGoals += 1;
            if (controlledPlayer.team === 'home') {
              statsRef.current.scorerIds.push(controlledPlayer.id);
            }
            setHomeScore(statsRef.current.homeGoals);
            cheeringTeam = 'home';
            crowdCheerBoost = 4.5;
            goalCelebrationTimer = 3.2;
            soundEngine.playGoalCheer();
            showTempBanner(`GOAL! ${clubState.club.short_code} SCORES!`, 3200);
          } else if (goalCelebrationTimer <= 0 && ball.z < -HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            statsRef.current.awayGoals += 1;
            setAwayScore(statsRef.current.awayGoals);
            cheeringTeam = 'away';
            crowdCheerBoost = 4.5;
            goalCelebrationTimer = 3.2;
            soundEngine.playGoalCheer();
            showTempBanner(`GOAL! ${opponentName} SCORES!`, 3200);
          } else if (goalCelebrationTimer <= 0 && (Math.abs(ball.x) > HALF_W || Math.abs(ball.z) > HALF_L)) {
            // Out of bounds reset
            ball.x = THREE.MathUtils.clamp(ball.x, -HALF_W + 2, HALF_W - 2);
            ball.z = THREE.MathUtils.clamp(ball.z, -HALF_L + 4, HALF_L - 4);
            ball.vx = 0;
            ball.vz = 0;
            ball.vy = 0;
            showTempBanner('THROW-IN / SET PIECE', 1000);
          }
        }

        ballMesh.position.set(ball.x, ball.y, ball.z);
        ballMesh.rotation.x += ball.vz * dt * 0.8;
        ballMesh.rotation.z -= ball.vx * dt * 0.8;
        activeRing.position.set(controlledPlayer.x, 0.04, controlledPlayer.z);

        // Handle Goal Celebration Timer & Scoring Players' Arms-Up Celebration
        if (goalCelebrationTimer > 0) {
          goalCelebrationTimer = Math.max(0, goalCelebrationTimer - dt);
          for (const p of simPlayers) {
            if (p.team === cheeringTeam) {
              p.mesh.position.y = Math.abs(Math.sin(now * 0.014 + p.id)) * 0.55;
              p.leftArm.rotation.z = -2.6 + Math.sin(now * 0.02 + p.id) * 0.25;
              p.rightArm.rotation.z = 2.6 - Math.sin(now * 0.02 + p.id) * 0.25;
            }
          }
          if (goalCelebrationTimer === 0) {
            simPlayers.forEach((p) => {
              p.mesh.position.y = 0;
              p.leftArm.rotation.z = 0;
              p.rightArm.rotation.z = 0;
            });
            resetPositions();
          }
        }

        // Animate Real Photographic Stadium Spectators (Half-Stadium stands up, jumps & rocks on Goal!)
        if (crowdCheerBoost > 0) {
          crowdCheerBoost = Math.max(0, crowdCheerBoost - dt);
          if (crowdCheerBoost === 0) cheeringTeam = null;
        }

        for (let i = 0; i < spectators.length; i++) {
          const sp = spectators[i];
          const fIdx = i % 6;
          const localIdx = specLocalSlot[i];
          const isCheering = crowdCheerBoost > 0 && cheeringTeam === sp.team;
          const standLift = isCheering ? 0.52 : 0;
          const jumpAmp = isCheering ? 0.42 : 0.04;
          const jumpSpeed = isCheering ? 0.016 : 0.003;
          const bounce = Math.abs(Math.sin(now * jumpSpeed + sp.phase)) * jumpAmp;
          const rockZ = isCheering ? Math.sin(now * 0.018 + sp.phase) * 0.14 : 0;

          dummy.position.set(sp.x, sp.y + 0.68 + standLift + bounce, sp.z);
          dummy.rotation.set(0, sp.rotY, rockZ);
          dummy.scale.set(1, isCheering ? 1.12 : 1, 1);
          dummy.updateMatrix();
          fanMeshes[fIdx].setMatrixAt(localIdx, dummy.matrix);
        }
        fanMeshes.forEach((im) => {
          im.instanceMatrix.needsUpdate = true;
        });
      }

      // 5. Smooth Dynamic Camera
      if (cameraModeRef.current === 'broadcast') {
        const targetCamX = -46;
        const targetCamY = 26;
        const targetCamZ = THREE.MathUtils.clamp(ball.z * 0.55, -24, 24);
        camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), 0.08);
        camera.lookAt(ball.x * 0.3, 0, ball.z * 0.72);
      } else if (cameraModeRef.current === 'pro') {
        camera.position.lerp(new THREE.Vector3(ball.x * 0.5, 16, ball.z - 22), 0.08);
        camera.lookAt(ball.x * 0.4, 0, ball.z + 12);
      } else {
        // Front-quarter close-up action camera to clearly see player faces & bodies
        camera.position.lerp(new THREE.Vector3(controlledPlayer.x + 1.6, 1.95, controlledPlayer.z + 2.8), 0.12);
        camera.lookAt(controlledPlayer.x, 1.55, controlledPlayer.z);
      }

      drawRadar();
      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    const handleResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      soundEngine.stopCrowdAmbience();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('pointerdown', onPointerUnlock);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [clubState, mode, opponentName, subTrigger]);

  const handleSubstitute = (starterIdx: number, subIdx: number) => {
    const nextStarters = [...startersRef.current];
    const nextSubs = [...subsRef.current];
    const temp = nextStarters[starterIdx];
    nextStarters[starterIdx] = nextSubs[subIdx];
    nextSubs[subIdx] = temp;
    startersRef.current = nextStarters;
    subsRef.current = nextSubs;
    setShowSubs(false);
    setPaused(false);
    setSubTrigger((v) => v + 1);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
      {/* Three.js Canvas Mount */}
      <div ref={mountRef} className="flex-1 relative overflow-hidden" />

      {/* Top Broadcast Scoreboard */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-[#04150D]/90 border border-emerald-500/30 rounded-2xl px-5 py-2.5 shadow-2xl backdrop-blur">
        <div className="flex items-center gap-2">
          <span
            className="w-3 h-6 rounded-sm"
            style={{ backgroundColor: clubState.club.primary_color }}
          />
          <span className="font-black text-sm text-white">{clubState.club.short_code}</span>
        </div>
        <div className="px-3 py-1 rounded-lg bg-[#072215] text-xl font-black text-amber-400 tracking-wider border border-emerald-500/20">
          {homeScore} - {awayScore}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-black text-sm text-slate-200">{opponentName.slice(0, 3).toUpperCase()}</span>
          <span className="w-3 h-6 rounded-sm bg-red-600" />
        </div>
        <div className="ml-2 pl-3 border-l border-emerald-500/25 text-xs font-bold text-emerald-400">
          {matchMinute}&apos;
        </div>
      </div>

      {/* Top-Left Exit & Mode */}
      <div className="absolute top-4 left-4 flex items-center gap-2">
        <button
          onClick={onExit}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#04150D]/85 hover:bg-[#072215] border border-emerald-500/30 text-xs font-bold text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Leave Pitch
        </button>
        <span className="px-3 py-2 rounded-xl bg-[#04150D]/85 border border-emerald-500/25 text-xs font-semibold text-emerald-300">
          {mode}
        </span>
      </div>

      {/* Top-Right Camera, Sound, Subs & Pause */}
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          onClick={() => {
            const next = !muted;
            setMuted(next);
            soundEngine.setMuted(next);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#04150D]/85 hover:bg-[#072215] border border-emerald-500/30 text-xs font-bold text-white cursor-pointer"
          title="Toggle Sound"
        >
          {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
        </button>
        <button
          onClick={() =>
            setCameraMode((c) => (c === 'broadcast' ? 'pro' : c === 'pro' ? 'close' : 'broadcast'))
          }
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#04150D]/85 hover:bg-[#072215] border border-emerald-500/30 text-xs font-bold text-white cursor-pointer"
        >
          <Camera className="w-4 h-4 text-emerald-400" />{' '}
          {cameraMode === 'broadcast' ? 'Broadcast' : cameraMode === 'pro' ? 'Pro Cam' : 'Close Cam'}
        </button>
        <button
          onClick={() => {
            setPaused(true);
            setShowSubs(true);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#04150D]/85 hover:bg-[#072215] border border-emerald-500/30 text-xs font-bold text-white cursor-pointer"
        >
          <Users className="w-4 h-4 text-emerald-400" /> Subs
        </button>
        <button
          onClick={() => setPaused((p) => !p)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-black cursor-pointer"
        >
          {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          {paused ? 'Resume' : 'Pause'}
        </button>
      </div>

      {/* Center Event Banner */}
      {bannerText && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 px-8 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-lime-400 to-amber-400 text-slate-950 font-black text-2xl tracking-wider shadow-2xl animate-bounce">
          {bannerText}
        </div>
      )}

      {/* Bottom HUD: Active Player with Real Face Portrait + 2D Radar + Controls */}
      <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4 pointer-events-none">
        <div className="bg-[#04150D]/85 border border-emerald-500/30 rounded-xl px-3.5 py-2.5 backdrop-blur flex items-center gap-3">
          <img
            src="/assets/player_face.jpg"
            alt={activePlayerName}
            className="w-11 h-11 rounded-full object-cover border-2 border-emerald-400"
          />
          <div>
            <div className="text-[10px] uppercase text-slate-400 font-bold">Controlled Player</div>
            <div className="text-sm font-black text-white">{activePlayerName}</div>
            {activeAbility && (
              <div className="text-[11px] font-semibold text-amber-400">{activeAbility} Active</div>
            )}
          </div>
        </div>

        <canvas
          ref={radarRef}
          width={210}
          height={130}
          className="rounded-xl border border-emerald-500/30 shadow-xl hidden sm:block"
        />

        <div className="bg-[#04150D]/85 border border-emerald-500/30 rounded-xl px-4 py-2.5 text-[11px] text-slate-300 space-y-0.5 backdrop-blur">
          <div><b className="text-emerald-400">WASD / Arrows</b> Move · <b className="text-emerald-400">Shift</b> Sprint</div>
          <div><b className="text-emerald-400">Space / J</b> Pass · <b className="text-emerald-400">K / F</b> Shoot</div>
          <div><b className="text-emerald-400">L / E</b> Tackle / Switch · <b className="text-emerald-400">C</b> Camera</div>
        </div>
      </div>

      {/* Tactical Substitutions Modal */}
      {showSubs && !fullTime && (
        <div className="absolute inset-0 bg-[#03120B]/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#061D13] border border-emerald-500/30 rounded-2xl p-6 max-w-xl w-full space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black text-white">Tactical Substitutions</h3>
              <button
                onClick={() => {
                  setShowSubs(false);
                  setPaused(false);
                }}
                className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                Close & Resume
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Click a bench substitute to bring them on for your 10th-slot outfielder or any starter:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {subsRef.current.map((sub, sIdx) => (
                <button
                  key={sub.id}
                  onClick={() => handleSubstitute(9, sIdx)}
                  className="p-3 rounded-xl bg-[#03120B] border border-emerald-500/20 hover:border-emerald-400 text-left cursor-pointer"
                >
                  <div className="flex justify-between text-xs font-bold text-white">
                    <span>{sub.name}</span>
                    <span className="text-amber-400">OVR {sub.ovr}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {sub.position} · Swap onto pitch
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Full-Time Result & Rewards Modal */}
      {fullTime && (
        <div className="absolute inset-0 bg-[#03120B]/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#061D13] border border-emerald-400/50 rounded-2xl p-7 max-w-md w-full text-center space-y-5 shadow-2xl">
            <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">Full Time</div>
              <h2 className="text-3xl font-black text-white mt-1">
                {clubState.club.short_code} {homeScore} - {awayScore} {opponentName.slice(0, 3).toUpperCase()}
              </h2>
            </div>

            {rewardSummary && (
              <div className="grid grid-cols-3 gap-2 bg-[#03120B]/85 border border-emerald-500/20 rounded-xl p-3 text-xs">
                <div>
                  <div className="text-slate-400">Coins</div>
                  <div className="font-black text-amber-400">+{rewardSummary.coins}</div>
                </div>
                <div>
                  <div className="text-slate-400">Gems</div>
                  <div className="font-black text-cyan-400">+{rewardSummary.gems}</div>
                </div>
                <div>
                  <div className="text-slate-400">Season XP</div>
                  <div className="font-black text-emerald-400">+{rewardSummary.xp}</div>
                </div>
              </div>
            )}

            <button
              onClick={onExit}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" /> Return to Club Hub
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
