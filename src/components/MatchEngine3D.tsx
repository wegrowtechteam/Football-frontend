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
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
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

function createPlayerMesh(
  primaryHex: string,
  secondaryHex: string,
  index: number,
  faceTex?: THREE.Texture
): {
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const group = new THREE.Group();

  // Shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  group.add(shadow);

  // Legs + Boots
  const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.2);
  const legMat = new THREE.MeshStandardMaterial({ color: secondaryHex });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827 });

  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.14, 0.36, 0);
  leftLeg.castShadow = true;
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), bootMat);
  leftBoot.position.set(0, -0.3, 0.05);
  leftLeg.add(leftBoot);
  group.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.14, 0.36, 0);
  rightLeg.castShadow = true;
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.3), bootMat);
  rightBoot.position.set(0, -0.3, 0.05);
  rightLeg.add(rightBoot);
  group.add(rightLeg);

  // T-Shirt / Jersey with Number
  const jerseyTex = createJerseyTexture(primaryHex, secondaryHex, index + 1);
  const torsoMat = new THREE.MeshStandardMaterial({ map: jerseyTex });
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.34), torsoMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  group.add(torso);

  // Sleeves & Arms
  const skinColor = SKIN_TONES[index % SKIN_TONES.length];
  const sleeveMat = new THREE.MeshStandardMaterial({ color: primaryHex });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor });
  [-0.36, 0.36].forEach((ax) => {
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.2), sleeveMat);
    sleeve.position.set(ax, 1.3, 0);
    group.add(sleeve);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.38, 0.14), skinMat);
    arm.position.set(ax, 1.0, 0);
    group.add(arm);
  });

  // Head + Real Face Texture
  const headMat = faceTex
    ? new THREE.MeshStandardMaterial({ map: faceTex })
    : skinMat;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 18), headMat);
  head.position.y = 1.68;
  head.rotation.y = -Math.PI / 2;
  head.castShadow = true;
  group.add(head);

  // Hair cap
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.245, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.48),
    new THREE.MeshStandardMaterial({ color: HAIR_COLORS[index % HAIR_COLORS.length] })
  );
  hair.position.y = 1.72;
  group.add(hair);

  return { group, leftLeg, rightLeg };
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

    // Load real stadium crowd & player face textures
    const texLoader = new THREE.TextureLoader();
    const crowdTexSide = texLoader.load('/assets/stadium_crowd.jpg');
    crowdTexSide.wrapS = THREE.RepeatWrapping;
    crowdTexSide.wrapT = THREE.ClampToEdgeWrapping;
    crowdTexSide.repeat.set(5, 1);

    const crowdTexEnd = texLoader.load('/assets/stadium_crowd.jpg');
    crowdTexEnd.wrapS = THREE.RepeatWrapping;
    crowdTexEnd.wrapT = THREE.ClampToEdgeWrapping;
    crowdTexEnd.repeat.set(3, 1);

    const playerFaceTex = texLoader.load('/assets/player_face.jpg');

    // Stadium Stands & Real Photo-Realistic Crowd Walls
    const standMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
    const standsConfig: [number, number, number, number, number, number][] = [
      [-HALF_W - 10, 4, 0, 10, 8, PITCH_L + 10],
      [HALF_W + 10, 4, 0, 10, 8, PITCH_L + 10],
      [0, 4, -HALF_L - 10, PITCH_W + 20, 8, 10],
      [0, 4, HALF_L + 10, PITCH_W + 20, 8, 10],
    ];
    standsConfig.forEach(([x, y, z, w, h, d]) => {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), standMat);
      stand.position.set(x, y, z);
      scene.add(stand);
    });

    // Real photo crowd banners facing the pitch on all 4 sides
    const crowdWallMatSide = new THREE.MeshBasicMaterial({ map: crowdTexSide, side: THREE.DoubleSide });
    const crowdWallMatEnd = new THREE.MeshBasicMaterial({ map: crowdTexEnd, side: THREE.DoubleSide });

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_L + 8, 14), crowdWallMatSide);
    leftWall.position.set(-HALF_W - 4.8, 7.2, 0);
    leftWall.rotation.y = Math.PI / 2;
    scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_L + 8, 14), crowdWallMatSide);
    rightWall.position.set(HALF_W + 4.8, 7.2, 0);
    rightWall.rotation.y = -Math.PI / 2;
    scene.add(rightWall);

    const farEndWall = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W + 12, 14), crowdWallMatEnd);
    farEndWall.position.set(0, 7.2, -HALF_L - 4.8);
    scene.add(farEndWall);

    const nearEndWall = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W + 12, 14), crowdWallMatEnd);
    nearEndWall.position.set(0, 7.2, HALF_L + 4.8);
    nearEndWall.rotation.y = Math.PI;
    scene.add(nearEndWall);

    // Instanced 3D Crowd (360 cheering spectators)
    const crowdPositions: { x: number; y: number; z: number; phase: number }[] = [];
    for (let z = -HALF_L; z <= HALF_L; z += 2.2) {
      crowdPositions.push({ x: -HALF_W - 7.5, y: 8.6, z, phase: Math.random() * 6.28 });
      crowdPositions.push({ x: -HALF_W - 10.5, y: 9.4, z, phase: Math.random() * 6.28 });
      crowdPositions.push({ x: HALF_W + 7.5, y: 8.6, z, phase: Math.random() * 6.28 });
      crowdPositions.push({ x: HALF_W + 10.5, y: 9.4, z, phase: Math.random() * 6.28 });
    }
    for (let x = -HALF_W; x <= HALF_W; x += 2.4) {
      crowdPositions.push({ x, y: 8.6, z: -HALF_L - 7.5, phase: Math.random() * 6.28 });
      crowdPositions.push({ x, y: 8.6, z: HALF_L + 7.5, phase: Math.random() * 6.28 });
    }
    const crowdMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.65, 1.15, 0.65),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
      crowdPositions.length
    );
    const crowdPalette = [
      new THREE.Color(clubState.club.primary_color),
      new THREE.Color(clubState.club.secondary_color),
      new THREE.Color('#f26419'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#dc2626'),
    ];
    const dummy = new THREE.Object3D();
    crowdPositions.forEach((pos, idx) => {
      dummy.position.set(pos.x, pos.y, pos.z);
      dummy.updateMatrix();
      crowdMesh.setMatrixAt(idx, dummy.matrix);
      crowdMesh.setColorAt(idx, crowdPalette[idx % crowdPalette.length]);
    });
    crowdMesh.instanceMatrix.needsUpdate = true;
    if (crowdMesh.instanceColor) crowdMesh.instanceColor.needsUpdate = true;
    scene.add(crowdMesh);

    let crowdCheerBoost = 0;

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
      const primary = isHome ? clubState.club.primary_color : '#dc2626';
      const secondary = isHome ? clubState.club.secondary_color : '#f8fafc';

      for (let i = 0; i < 11; i++) {
        const slot = formationCoords[i];
        const pData = isHome ? startersRef.current[i] : null;
        // Home defends -Z, attacks +Z. Away defends +Z, attacks -Z.
        const baseX = slot.x * (HALF_W - 4);
        const baseZ = isHome ? -HALF_L + slot.z * PITCH_L : HALF_L - slot.z * PITCH_L;

        const { group, leftLeg, rightLeg } = createPlayerMesh(primary, secondary, i, playerFaceTex);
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
        const ry = ((p.x + HALF_W) / PITCH_W) * canvas.height;
        ctx.beginPath();
        ctx.arc(rx, ry, p === controlledPlayer ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = p.team === 'home' ? '#f26419' : '#ef4444';
        ctx.fill();
        if (p === controlledPlayer) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });

      const bx = ((ball.z + HALF_L) / PITCH_L) * canvas.width;
      const by = ((ball.x + HALF_W) / PITCH_W) * canvas.height;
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

        // 1. Controlled Player Input
        let moveZ = 0;
        let moveX = 0;
        if (keys['KeyD'] || keys['ArrowRight']) moveZ += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) moveZ -= 1;
        if (keys['KeyW'] || keys['ArrowUp']) moveX -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) moveX += 1;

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
            const swing = Math.sin(now * 0.015 + p.id) * 0.55;
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = -swing;
          } else {
            p.leftLeg.rotation.x = 0;
            p.rightLeg.rotation.x = 0;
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

          // Goal Detection
          if (ball.z > HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            statsRef.current.homeGoals += 1;
            if (controlledPlayer.team === 'home') {
              statsRef.current.scorerIds.push(controlledPlayer.id);
            }
            setHomeScore(statsRef.current.homeGoals);
            crowdCheerBoost = 2.5;
            soundEngine.playGoalCheer();
            showTempBanner(`GOAL! ${clubState.club.short_code} SCORES!`, 2200);
            resetPositions();
          } else if (ball.z < -HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            statsRef.current.awayGoals += 1;
            setAwayScore(statsRef.current.awayGoals);
            crowdCheerBoost = 1.8;
            soundEngine.playGoalCheer();
            showTempBanner(`GOAL! ${opponentName} SCORES!`, 2200);
            resetPositions();
          } else if (Math.abs(ball.x) > HALF_W || Math.abs(ball.z) > HALF_L) {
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

        // Animate 3D Stadium Audience cheering
        if (crowdCheerBoost > 0) crowdCheerBoost = Math.max(0, crowdCheerBoost - dt);
        const cheerAmp = crowdCheerBoost > 0 ? 0.45 : 0.12;
        const cheerSpeed = crowdCheerBoost > 0 ? 0.014 : 0.004;
        for (let i = 0; i < crowdPositions.length; i++) {
          const cp = crowdPositions[i];
          const bounce = Math.abs(Math.sin(now * cheerSpeed + cp.phase)) * cheerAmp;
          dummy.position.set(cp.x, cp.y + bounce, cp.z);
          dummy.updateMatrix();
          crowdMesh.setMatrixAt(i, dummy.matrix);
        }
        crowdMesh.instanceMatrix.needsUpdate = true;
      }

      // 5. Smooth Dynamic Camera
      if (cameraModeRef.current === 'broadcast') {
        const targetCamX = 46;
        const targetCamY = 26;
        const targetCamZ = THREE.MathUtils.clamp(ball.z * 0.55, -24, 24);
        camera.position.lerp(new THREE.Vector3(targetCamX, targetCamY, targetCamZ), 0.08);
        camera.lookAt(ball.x * 0.3, 0, ball.z * 0.72);
      } else if (cameraModeRef.current === 'pro') {
        camera.position.lerp(new THREE.Vector3(ball.x * 0.5, 16, ball.z - 22), 0.08);
        camera.lookAt(ball.x * 0.4, 0, ball.z + 12);
      } else {
        // Close-up action camera to clearly see player faces & jerseys
        camera.position.lerp(new THREE.Vector3(controlledPlayer.x + 3.5, 3.2, controlledPlayer.z - 6.5), 0.1);
        camera.lookAt(controlledPlayer.x, 1.4, controlledPlayer.z + 2);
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
