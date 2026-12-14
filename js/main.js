/**
 * main.js
 * 역할: 3D 복셀 세계의 생성, 이동, 블록 상호작용, 좀비와 저장을 담당한다.
 * 사용처: index.html에서 Three.js와 함께 불러온다.
 * 의존: Three.js r128, Live Server의 일반 정적 파일 환경
 */

// ===== 1. 설정 =====
const CONFIG = {
  CHUNK_SIZE: 16,
  RENDER_DISTANCE: 2,
  MAX_TERRAIN_HEIGHT: 15,
  WATER_LEVEL: 5,
  WATER_GRAVITY_SCALE: 0.55,
  WATER_SWIM_ACCELERATION: 24,
  WATER_TERMINAL_SPEED: 3.2,
  WORLD_OBJECT_HEIGHT: 7,
  GRAVITY: 20,
  JUMP_POWER: 8,
  PLAYER_SPEED: 5,
  REACH_DISTANCE: 5,
  HOTBAR_SIZE: 9,
  ZOMBIE_COUNT: 5,
  ZOMBIE_SPEED: 1.25,
  ZOMBIE_HEIGHT: 1.8,
  ZOMBIE_HIT_DISTANCE: 1.1,
  ZOMBIE_VERTICAL_HIT_TOLERANCE: 0.1,
  ZOMBIE_DAMAGE: 10,
  INVINCIBLE_SECONDS: 1,
  PLAYER_MAX_HEALTH: 100,
  PLAYER_HEIGHT: 1.999,
  PLAYER_EYE_HEIGHT: 1.8,
  CROUCH_HEIGHT: 0.9,
  CROUCH_EYE_HEIGHT: 0.78,
  CROUCH_SPEED: 2.2,
  PLAYER_RADIUS: 0.49,
  COLLISION_EPSILON: 0.0001,
  SNEAK_SUPPORT_TOLERANCE: 0.08,
  MELEE_DISTANCE: 4.5,
  MELEE_DAMAGE: 34,
  MELEE_COOLDOWN_SECONDS: 0.35,
  MOUSE_ACTION_INTERVAL_SECONDS: 0.22,
  ZOMBIE_MAX_HEALTH: 68,
  QUEST_ZOMBIE_GOAL: 5,
  XP_PER_ZOMBIE: 30,
  GOLD_PER_ZOMBIE: 8,
};

const STORAGE_KEY = "voxelFrontier:changedBlocks:v1";
const RPG_STORAGE_KEY = "voxelFrontier:rpg:v1";
const INVENTORY_TYPES = ["grass", "wood", "stone", "brick", "sand"];
const SHOP_ITEMS = [
  { id: "ironSword", name: "철검", price: 40, damage: 18, kind: "weapon" },
  { id: "steelSword", name: "강철검", price: 90, damage: 32, kind: "weapon" },
  { id: "snowBlock", name: "눈 블록", price: 25, damage: 0, kind: "block" },
];
const ITEM_ICON_NAMES = {
  grass: "grass",
  wood: "wood",
  stone: "stone",
  brick: "brick",
  sand: "sand",
  snowBlock: "snow-block",
  ironSword: "iron-sword",
  steelSword: "steel-sword",
};
const DEFAULT_HOTBAR_ITEMS = [
  "grass",
  "wood",
  "stone",
  "brick",
  null,
  null,
  null,
  null,
  null,
];

// ===== 2. 화면과 상태 =====
const gameContainer = document.getElementById("game-container");
const startButton = document.getElementById("start-button");
const healthBarFill = document.getElementById("health-bar-fill");
const inventorySlots = document.querySelectorAll(".inventory-slot");
const gameOverScreen = document.getElementById("game-over");
const messageElement = document.getElementById("message");
const playerLevelElement = document.getElementById("player-level");
const playerGoldElement = document.getElementById("player-gold");
const xpBarFill = document.getElementById("xp-bar-fill");
const xpText = document.getElementById("xp-text");
const questProgressElement = document.getElementById("quest-progress");
const inventoryCountElements = document.querySelectorAll(".inventory-count");
const inventoryPanel = document.getElementById("inventory-panel");
const shopPanel = document.getElementById("shop-panel");
const shopList = document.getElementById("shop-list");
const blockStorage = document.getElementById("block-storage");
const itemStorage = document.getElementById("item-storage");
const damageOverlay = document.getElementById("damage-overlay");
const shopButton = document.getElementById("shop-button");
const inventoryButton = document.getElementById("inventory-button");
const closeInventoryButton = document.getElementById("close-inventory-button");
const closeShopButton = document.getElementById("close-shop-button");
const musicToggleButton = document.getElementById("music-toggle");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7894a8);
scene.fog = new THREE.Fog(0x7894a8, 24, 58);

const camera = new THREE.PerspectiveCamera(
  70,
  window.innerWidth / window.innerHeight,
  0.1,
  150,
);
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
gameContainer.appendChild(renderer.domElement);

const ambientLight = new THREE.HemisphereLight(0xbfd9ee, 0x405040, 1.05);
scene.add(ambientLight);

const sunLight = new THREE.DirectionalLight(0xffffff, 0.65);
sunLight.position.set(30, 50, 20);
scene.add(sunLight);

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
raycaster.far = CONFIG.REACH_DISTANCE;

const state = {
  isStarted: false,
  isPaused: false,
  isPointerLockUnavailable: false,
  hasPointerLockSession: false,
  pointerLockRequestInProgress: false,
  pointerLockRequestId: 0,
  isGameOver: false,
  selectedBlockType: "grass",
  selectedHotbarSlot: 1,
  health: CONFIG.PLAYER_MAX_HEALTH,
  invincibleSeconds: 0,
  verticalSpeed: 0,
  isOnGround: false,
  yaw: 0,
  pitch: 0,
  aimNdc: new THREE.Vector2(0, 0),
  lastMouseX: null,
  lastMouseY: null,
  isInWater: false,
  isUnderwater: false,
  keys: {},
  level: 1,
  experience: 0,
  gold: 0,
  questKillCount: 0,
  isQuestComplete: false,
  isCrouching: false,
  meleeCooldownSeconds: 0,
  mouseActionCooldownSeconds: 0,
  mouseButtons: { left: false, right: false },
  hotbarItems: [...DEFAULT_HOTBAR_ITEMS],
  musicEnabled: true,
  ownedItems: {
    ironSword: false,
    steelSword: false,
    snowBlock: false,
  },
  inventoryCounts: {
    grass: 20,
    wood: 8,
    stone: 12,
    brick: 8,
    sand: 0,
    snowBlock: 0,
  },
  zombieRespawnTimers: [],
};

let audioContext = null;
let backgroundMusicGain = null;
let backgroundMusicTimer = null;
let backgroundMusicStep = 0;

function getAudioContext() {
  if (!audioContext) {
    const AudioContextConstructor =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      throw new Error("이 브라우저는 Web Audio를 지원하지 않습니다.");
    }
    audioContext = new AudioContextConstructor();
  }
  return audioContext;
}

function playGameSound(frequency, durationSeconds, volume) {
  try {
    const context = getAudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "square";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + durationSeconds,
    );
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + durationSeconds);
  } catch (error) {
    console.warn("게임 사운드를 재생하지 못했습니다.", error);
  }
}

function playMusicNote(frequency, durationSeconds, volume, waveform) {
  const context = getAudioContext();
  const oscillator = context.createOscillator();
  const noteGain = context.createGain();
  const now = context.currentTime;

  oscillator.type = waveform;
  oscillator.frequency.value = frequency;
  noteGain.gain.setValueAtTime(0.0001, now);
  noteGain.gain.linearRampToValueAtTime(volume, now + 0.04);
  noteGain.gain.exponentialRampToValueAtTime(
    0.0001,
    now + durationSeconds,
  );
  oscillator.connect(noteGain);
  noteGain.connect(backgroundMusicGain);
  oscillator.start(now);
  oscillator.stop(now + durationSeconds);
}

function scheduleBackgroundMusic() {
  backgroundMusicTimer = null;
  if (!state.musicEnabled || !state.isStarted || state.isPaused || state.isGameOver) {
    pauseBackgroundMusic();
    return;
  }

  const melody = [
    261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23,
    261.63, 329.63, 392, 523.25, 440, 392, 329.63, 293.66,
  ];
  const step = backgroundMusicStep % melody.length;
  playMusicNote(melody[step], 0.42, 0.16, "sine");
  if (step % 4 === 0) {
    const bassNotes = [130.81, 146.83, 164.81, 146.83];
    playMusicNote(bassNotes[Math.floor(step / 4)], 0.9, 0.12, "triangle");
  }
  backgroundMusicStep += 1;
  backgroundMusicTimer = window.setTimeout(scheduleBackgroundMusic, 360);
}

async function startBackgroundMusic() {
  if (!state.musicEnabled || !state.isStarted || state.isPaused) {
    return;
  }

  try {
    const context = getAudioContext();
    if (context.state === "suspended") {
      await context.resume();
    }
  } catch (error) {
    console.warn("배경 음악을 시작하지 못했습니다.", error);
    return;
  }

  if (!state.musicEnabled || !state.isStarted || state.isPaused || state.isGameOver) {
    return;
  }
  if (backgroundMusicTimer !== null) {
    return;
  }
  backgroundMusicGain = audioContext.createGain();
  backgroundMusicGain.gain.setValueAtTime(0.32, audioContext.currentTime);
  backgroundMusicGain.connect(audioContext.destination);
  scheduleBackgroundMusic();
}

function pauseBackgroundMusic() {
  if (backgroundMusicTimer !== null) {
    window.clearTimeout(backgroundMusicTimer);
    backgroundMusicTimer = null;
  }
  if (backgroundMusicGain && audioContext) {
    const fadingGain = backgroundMusicGain;
    backgroundMusicGain.gain.setTargetAtTime(
      0.0001,
      audioContext.currentTime,
      0.06,
    );
    backgroundMusicGain = null;
    window.setTimeout(() => fadingGain.disconnect(), 500);
  }
}

function updateMusicToggle() {
  musicToggleButton.textContent = state.musicEnabled ? "BGM 끄기" : "BGM 켜기";
  musicToggleButton.setAttribute("aria-pressed", String(state.musicEnabled));
}

function showDamageEffect() {
  damageOverlay.style.background = "rgba(220, 30, 30, 0.28)";
  window.setTimeout(() => {
    damageOverlay.style.background = "rgba(220, 30, 30, 0)";
  }, 90);
}

const playerPosition = new THREE.Vector3(0, 10, 0);
const chunkMap = new Map();
const changedBlockMap = new Map();
const zombieList = [];
const particleList = [];

// ===== 3. 텍스처 =====
function createPixelTexture(colors) {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const context = canvas.getContext("2d");
  context.fillStyle = colors.base;
  context.fillRect(0, 0, 16, 16);

  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const randomValue = (x * 13 + y * 17 + x * y * 3) % 10;
      if (randomValue < 4) {
        context.fillStyle = colors.dark;
        context.fillRect(x, y, 1, 1);
      } else if (randomValue === 9) {
        context.fillStyle = colors.light;
        context.fillRect(x, y, 1, 1);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const textureMap = {
  grassTop: createPixelTexture({ base: "#66a84d", dark: "#4b8738", light: "#82bc64" }),
  grassSide: createPixelTexture({ base: "#6f4f30", dark: "#573922", light: "#8a663e" }),
  dirt: createPixelTexture({ base: "#846044", dark: "#68472f", light: "#9b7959" }),
  stone: createPixelTexture({ base: "#85898a", dark: "#686b6c", light: "#a4a7a7" }),
  wood: createPixelTexture({ base: "#9a6a3a", dark: "#74502d", light: "#b78450" }),
  brick: createPixelTexture({ base: "#a95d45", dark: "#7d4033", light: "#c87a62" }),
  sand: createPixelTexture({ base: "#d8c17a", dark: "#b9a15d", light: "#eddb9b" }),
  leaves: createPixelTexture({ base: "#477f3d", dark: "#315c30", light: "#68a84e" }),
  snowLeaves: createPixelTexture({ base: "#b9d8db", dark: "#87b5bd", light: "#e5f4ef" }),
  cactus: createPixelTexture({ base: "#43834a", dark: "#2c603a", light: "#69a85b" }),
  water: createPixelTexture({ base: "#357fa6", dark: "#266589", light: "#63b0d1" }),
  snow: createPixelTexture({ base: "#edf5f4", dark: "#cbdada", light: "#ffffff" }),
};

function createBlockMaterials(blockType) {
  const dirt = new THREE.MeshLambertMaterial({ map: textureMap.dirt });
  const side = new THREE.MeshLambertMaterial({ map: textureMap.grassSide });
  const stone = new THREE.MeshLambertMaterial({ map: textureMap.stone });

  if (blockType === "grass") {
    const top = new THREE.MeshLambertMaterial({ map: textureMap.grassTop });
    return [side, side, top, dirt, side, side];
  }
  if (blockType === "wood") {
    const wood = new THREE.MeshLambertMaterial({ map: textureMap.wood });
    return [wood, wood, wood, wood, wood, wood];
  }
  if (blockType === "dirt") {
    return [dirt, dirt, dirt, dirt, dirt, dirt];
  }
  if (blockType === "sand") {
    const sand = new THREE.MeshLambertMaterial({ map: textureMap.sand });
    return [sand, sand, sand, sand, sand, sand];
  }
  if (blockType === "log") {
    const bark = new THREE.MeshLambertMaterial({ map: textureMap.wood });
    const end = new THREE.MeshLambertMaterial({ map: textureMap.dirt });
    return [bark, bark, end, end, bark, bark];
  }
  if (blockType === "leaves" || blockType === "snowLeaves") {
    const texture = blockType === "leaves" ? textureMap.leaves : textureMap.snowLeaves;
    const leaves = new THREE.MeshLambertMaterial({ map: texture });
    return [leaves, leaves, leaves, leaves, leaves, leaves];
  }
  if (blockType === "cactus") {
    const cactus = new THREE.MeshLambertMaterial({ map: textureMap.cactus });
    return [cactus, cactus, cactus, cactus, cactus, cactus];
  }
  if (blockType === "water") {
    const water = new THREE.MeshLambertMaterial({
      map: textureMap.water,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    return [water, water, water, water, water, water];
  }
  if (blockType === "brick") {
    const brick = new THREE.MeshLambertMaterial({ map: textureMap.brick });
    return [brick, brick, brick, brick, brick, brick];
  }
  if (blockType === "snow") {
    const snow = new THREE.MeshLambertMaterial({ map: textureMap.snow });
    return [snow, snow, snow, dirt, snow, snow];
  }
  return [stone, stone, stone, stone, stone, stone];
}

const blockMaterials = {
  grass: createBlockMaterials("grass"),
  dirt: createBlockMaterials("dirt"),
  stone: createBlockMaterials("stone"),
  wood: createBlockMaterials("wood"),
  log: createBlockMaterials("log"),
  leaves: createBlockMaterials("leaves"),
  snowLeaves: createBlockMaterials("snowLeaves"),
  cactus: createBlockMaterials("cactus"),
  sand: createBlockMaterials("sand"),
  water: createBlockMaterials("water"),
  brick: createBlockMaterials("brick"),
  snow: createBlockMaterials("snow"),
};

// ===== 4. 좌표와 지형 =====
function getChunkKey(chunkX, chunkZ) {
  return chunkX + "," + chunkZ;
}

function getBlockKey(x, y, z) {
  return x + "," + y + "," + z;
}

function getChunkCoordinates(x, z) {
  const chunkX = Math.floor(x / CONFIG.CHUNK_SIZE);
  const chunkZ = Math.floor(z / CONFIG.CHUNK_SIZE);
  return { chunkX: chunkX, chunkZ: chunkZ };
}

function getCoordinateNoise(x, z, seed) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453;
  return value - Math.floor(value);
}

function getBiome(x, z) {
  const climate = Math.sin((x + z) * 0.026) + Math.cos((z - x) * 0.023);
  const moisture = Math.sin(x * 0.05) * Math.cos(z * 0.05);
  if (climate < -0.25) {
    return "snow";
  }
  if (climate > 0.1 && moisture < -0.25) {
    return "desert";
  }
  if (climate > 0.65 && moisture > 0.18) {
    return "mountain";
  }
  if (moisture > 0.12) {
    return "forest";
  }
  return "plains";
}

function getTerrainHeight(x, z) {
  const largeWave = Math.sin(x * 0.09) * 3.2;
  const crossWave = Math.cos(z * 0.075) * 2.8;
  const detailWave = Math.sin((x + z) * 0.16) * 1.2;
  const biomeHeight = {
    snow: 2,
    mountain: 4,
    desert: -1,
    forest: 1,
    plains: 0,
  }[getBiome(x, z)];
  const height = Math.floor(5 + largeWave + crossWave + detailWave + biomeHeight);
  return Math.max(1, Math.min(CONFIG.MAX_TERRAIN_HEIGHT, height));
}

function getTreeAtCell(cellX, cellZ) {
  const cellSize = 6;
  const seed = cellX * 193 + cellZ * 389;
  const treeX = cellX * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 1) * cellSize);
  const treeZ = cellZ * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 2) * cellSize);
  const biome = getBiome(treeX, treeZ);
  const density = biome === "forest"
    ? 0.72
    : biome === "snow"
      ? 0.38
      : biome === "plains"
        ? 0.15
        : 0;
  if (
    getCoordinateNoise(seed, cellZ, 3) > density ||
    (Math.abs(treeX) <= 5 && Math.abs(treeZ) <= 5)
  ) {
    return null;
  }

  const groundHeight = getTerrainHeight(treeX, treeZ);
  if (groundHeight <= CONFIG.WATER_LEVEL - 1) {
    return null;
  }
  return {
    x: treeX,
    z: treeZ,
    base: groundHeight + 1,
    trunkHeight: 3 + Math.floor(getCoordinateNoise(cellX, cellZ, 4) * 2),
    leaves: biome === "snow" ? "snowLeaves" : "leaves",
  };
}

function getCactusAtCell(cellX, cellZ) {
  const cellSize = 7;
  const cactusX = cellX * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 5) * cellSize);
  const cactusZ = cellZ * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 6) * cellSize);
  if (
    getBiome(cactusX, cactusZ) !== "desert" ||
    getCoordinateNoise(cellX, cellZ, 7) > 0.3 ||
    (Math.abs(cactusX) <= 5 && Math.abs(cactusZ) <= 5)
  ) {
    return null;
  }
  return {
    x: cactusX,
    z: cactusZ,
    base: getTerrainHeight(cactusX, cactusZ) + 1,
    height: 2 + Math.floor(getCoordinateNoise(cellX, cellZ, 8) * 2),
  };
}

function getBoulderAtCell(cellX, cellZ) {
  const cellSize = 6;
  const rockX = cellX * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 9) * cellSize);
  const rockZ = cellZ * cellSize +
    Math.floor(getCoordinateNoise(cellX, cellZ, 10) * cellSize);
  const biome = getBiome(rockX, rockZ);
  const density = biome === "mountain" ? 0.42 : biome === "plains" ? 0.08 : 0;
  if (
    getCoordinateNoise(cellX, cellZ, 11) > density ||
    (Math.abs(rockX) <= 5 && Math.abs(rockZ) <= 5)
  ) {
    return null;
  }
  const groundHeight = getTerrainHeight(rockX, rockZ);
  if (groundHeight <= CONFIG.WATER_LEVEL - 1) {
    return null;
  }
  return {
    x: rockX,
    z: rockZ,
    base: groundHeight + 1,
  };
}

function getNaturalObjectBlockType(x, y, z) {
  const treeCellX = Math.floor(x / 6);
  const treeCellZ = Math.floor(z / 6);
  for (let cellX = treeCellX - 1; cellX <= treeCellX + 1; cellX += 1) {
    for (let cellZ = treeCellZ - 1; cellZ <= treeCellZ + 1; cellZ += 1) {
      const tree = getTreeAtCell(cellX, cellZ);
      if (!tree) {
        continue;
      }
      if (
        x === tree.x &&
        z === tree.z &&
        y >= tree.base &&
        y < tree.base + tree.trunkHeight
      ) {
        return "log";
      }
      const canopyLayer = y - (tree.base + tree.trunkHeight - 1);
      const canopyRadius = 2 - canopyLayer;
      if (
        canopyRadius >= 0 &&
        canopyRadius <= 2 &&
        Math.abs(x - tree.x) <= canopyRadius &&
        Math.abs(z - tree.z) <= canopyRadius
      ) {
        return tree.leaves;
      }
    }
  }

  const cactusCellX = Math.floor(x / 7);
  const cactusCellZ = Math.floor(z / 7);
  for (let cellX = cactusCellX - 1; cellX <= cactusCellX + 1; cellX += 1) {
    for (let cellZ = cactusCellZ - 1; cellZ <= cactusCellZ + 1; cellZ += 1) {
      const cactus = getCactusAtCell(cellX, cellZ);
      if (
        cactus &&
        x === cactus.x &&
        z === cactus.z &&
        y >= cactus.base &&
        y < cactus.base + cactus.height
      ) {
        return "cactus";
      }
    }
  }

  const rockCellX = Math.floor(x / 6);
  const rockCellZ = Math.floor(z / 6);
  for (let cellX = rockCellX - 1; cellX <= rockCellX + 1; cellX += 1) {
    for (let cellZ = rockCellZ - 1; cellZ <= rockCellZ + 1; cellZ += 1) {
      const boulder = getBoulderAtCell(cellX, cellZ);
      if (!boulder) {
        continue;
      }
      const offsetX = Math.abs(x - boulder.x);
      const offsetZ = Math.abs(z - boulder.z);
      if (
        y === boulder.base &&
        offsetX <= 1 &&
        offsetZ <= 1
      ) {
        return "stone";
      }
      if (
        y === boulder.base + 1 &&
        offsetX === 0 &&
        offsetZ === 0
      ) {
        return "stone";
      }
    }
  }
  return null;
}

function getBlockTypeAt(x, y, z) {
  const blockKey = getBlockKey(x, y, z);
  const hasChangedBlock = changedBlockMap.has(blockKey);
  const changedBlockType = changedBlockMap.get(blockKey);
  if (hasChangedBlock && changedBlockType !== null) {
    return changedBlockType;
  }

  const biome = getBiome(x, z);
  const terrainHeight = getTerrainHeight(x, z);
  if (y <= terrainHeight) {
    if (hasChangedBlock) {
      if (
        y < CONFIG.WATER_LEVEL &&
        terrainHeight <= CONFIG.WATER_LEVEL - 1 &&
        getBlockTypeAt(x, y + 1, z) === "water"
      ) {
        // 위쪽 물과 연결된 채굴 칸은 다시 물로 채워 연속성을 유지한다.
        return "water";
      }
      return null;
    }
    if (y === terrainHeight) {
      if (biome === "desert") {
        return "sand";
      }
      if (biome === "snow" || (biome === "mountain" && terrainHeight >= 13)) {
        return "snow";
      }
      if (biome === "mountain") {
        return "stone";
      }
      return "grass";
    }
    if (biome === "desert") {
      return y >= terrainHeight - 4 ? "sand" : "stone";
    }
    if (biome === "mountain") {
      return "stone";
    }
    if (y >= terrainHeight - 3) {
      return "dirt";
    }
    return "stone";
  }

  // 생물군계 경계에서 저지대 물이 끊기지 않도록 전역 수위를 사용한다.
  if (terrainHeight <= CONFIG.WATER_LEVEL - 1 && y <= CONFIG.WATER_LEVEL) {
    return "water";
  }
  if (hasChangedBlock) {
    return null;
  }
  return getNaturalObjectBlockType(x, y, z);
}

// ===== 5. 청크와 조합 인스턴스 =====
const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
// 블록 좌표는 셀의 시작점이므로 충돌 격자에 맞춰 중앙 큐브를 이동한다.
blockGeometry.translate(0.5, 0.5, 0.5);
const waterSurfaceGeometry = new THREE.PlaneGeometry(1, 1);
// 기본 평면은 세워져 있으므로 수면을 표현하도록 눕힌다.
waterSurfaceGeometry.rotateX(-Math.PI / 2);
const waterSideGeometry = new THREE.PlaneGeometry(1, 1);
// 각 방향의 옆면 위치와 회전을 셀의 시작점 기준으로 정의한다.
const WATER_SIDE_FACES = [
  { dx: 1, dz: 0, cellX: 1, cellZ: 0.5, rotationY: Math.PI / 2 },
  { dx: -1, dz: 0, cellX: 0, cellZ: 0.5, rotationY: -Math.PI / 2 },
  { dx: 0, dz: 1, cellX: 0.5, cellZ: 1, rotationY: 0 },
  { dx: 0, dz: -1, cellX: 0.5, cellZ: 0, rotationY: Math.PI },
];

function addWaterMeshes(chunkGroup, chunkKey, waterBlockKeys) {
  const waterKeySet = new Set(waterBlockKeys);
  addWaterSurfaceMesh(chunkGroup, chunkKey, waterBlockKeys, waterKeySet);
  addWaterSideMesh(chunkGroup, chunkKey, waterBlockKeys, waterKeySet);
}

function addWaterSurfaceMesh(chunkGroup, chunkKey, waterBlockKeys, waterKeySet) {
  // 물기둥의 맨 위 칸에만 수평 수면을 그린다.
  const surfaceKeys = waterBlockKeys.filter((key) => {
    const [x, y, z] = key.split(",").map(Number);
    const aboveKey = getBlockKey(x, y + 1, z);
    return (
      !waterKeySet.has(aboveKey) &&
      getBlockTypeAt(x, y + 1, z) !== "water"
    );
  });
  if (surfaceKeys.length === 0) {
    return;
  }

  const surfaceMesh = new THREE.InstancedMesh(
    waterSurfaceGeometry,
    blockMaterials.water[0],
    surfaceKeys.length,
  );
  surfaceMesh.userData.blockKeys = surfaceKeys;
  surfaceMesh.userData.chunkKey = chunkKey;
  surfaceMesh.renderOrder = 1;
  const transform = new THREE.Object3D();

  surfaceKeys.forEach((key, index) => {
    const [x, y, z] = key.split(",").map(Number);
    // 물 셀의 위쪽 경계(y+1)에 수면을 맞춘다.
    transform.position.set(x + 0.5, y + 1, z + 0.5);
    transform.updateMatrix();
    surfaceMesh.setMatrixAt(index, transform.matrix);
  });

  surfaceMesh.instanceMatrix.needsUpdate = true;
  chunkGroup.add(surfaceMesh);
}

function addWaterSideMesh(chunkGroup, chunkKey, waterBlockKeys, waterKeySet) {
  const sideInstances = [];
  // 인접 칸이 물이 아닐 때만 해안 측면을 그린다.
  for (const key of waterBlockKeys) {
    const [x, y, z] = key.split(",").map(Number);
    for (const side of WATER_SIDE_FACES) {
      const neighborKey = getBlockKey(x + side.dx, y, z + side.dz);
      if (
        !waterKeySet.has(neighborKey) &&
        getBlockTypeAt(x + side.dx, y, z + side.dz) !== "water"
      ) {
        sideInstances.push({ key, x, y, z, side });
      }
    }
  }
  if (sideInstances.length === 0) {
    return;
  }

  const sideMesh = new THREE.InstancedMesh(
    waterSideGeometry,
    blockMaterials.water[0],
    sideInstances.length,
  );
  sideMesh.userData.blockKeys = sideInstances.map((instance) => instance.key);
  sideMesh.userData.chunkKey = chunkKey;
  sideMesh.userData.isWaterSideVisual = true;
  sideMesh.renderOrder = 1;
  const transform = new THREE.Object3D();
  // 투명한 측면을 물 안쪽으로 조금 옮겨 해안 블록과 겹쳐 보이는 현상을 막는다.
  const inset = 0.003;

  sideInstances.forEach((instance, index) => {
    const { x, y, z, side } = instance;
    const xInset = side.dx === 0 ? 0 : -side.dx * inset;
    const zInset = side.dz === 0 ? 0 : -side.dz * inset;
    transform.position.set(
      x + side.cellX + xInset,
      y + 0.5,
      z + side.cellZ + zInset,
    );
    transform.rotation.set(0, side.rotationY, 0);
    transform.updateMatrix();
    sideMesh.setMatrixAt(index, transform.matrix);
  });

  sideMesh.instanceMatrix.needsUpdate = true;
  chunkGroup.add(sideMesh);
}

function createChunk(chunkX, chunkZ) {
  const chunkKey = getChunkKey(chunkX, chunkZ);
  if (chunkMap.has(chunkKey)) {
    return;
  }

  const chunkGroup = new THREE.Group();
  chunkGroup.name = "chunk-" + chunkKey;
  const minX = chunkX * CONFIG.CHUNK_SIZE;
  const minZ = chunkZ * CONFIG.CHUNK_SIZE;
  const groupedBlockKeys = new Map(
    Object.keys(blockMaterials).map((blockType) => [blockType, []]),
  );

  for (let x = minX; x < minX + CONFIG.CHUNK_SIZE; x += 1) {
    for (let z = minZ; z < minZ + CONFIG.CHUNK_SIZE; z += 1) {
      const terrainHeight = getTerrainHeight(x, z);
      const maxY = Math.max(
        terrainHeight + CONFIG.WORLD_OBJECT_HEIGHT,
        CONFIG.WATER_LEVEL,
      );
      for (let y = 0; y <= maxY; y += 1) {
        const blockType = getBlockTypeAt(x, y, z);
        const blockKeys = groupedBlockKeys.get(blockType);
        if (blockKeys) {
          blockKeys.push(getBlockKey(x, y, z));
        }
      }
    }
  }

  for (const [key, changedType] of changedBlockMap.entries()) {
    const blockKeys = groupedBlockKeys.get(changedType);
    if (!blockKeys) {
      continue;
    }
    const parts = key.split(",");
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    const z = Number(parts[2]);
    const isInChunk =
      x >= minX &&
      x < minX + CONFIG.CHUNK_SIZE &&
      z >= minZ &&
      z < minZ + CONFIG.CHUNK_SIZE;
    if (!isInChunk) {
      continue;
    }
    const scanHeight = Math.max(
      getTerrainHeight(x, z) + CONFIG.WORLD_OBJECT_HEIGHT,
      CONFIG.WATER_LEVEL,
    );
    if (y > scanHeight) {
      blockKeys.push(key);
    }
  }

  for (const [blockType, blockKeys] of groupedBlockKeys.entries()) {
    if (blockKeys.length === 0) {
      continue;
    }

    if (blockType === "water") {
      addWaterMeshes(chunkGroup, chunkKey, blockKeys);
      continue;
    }

    // PERF: 청크 안 블록은 하나의 InstancedMesh로 묶어 드로 콜을 줄인다.
    const mesh = new THREE.InstancedMesh(
      blockGeometry,
      blockMaterials[blockType],
      blockKeys.length,
    );
    mesh.userData.blockKeys = blockKeys;
    mesh.userData.chunkKey = chunkKey;
    const transform = new THREE.Object3D();

    blockKeys.forEach((key, index) => {
      const parts = key.split(",");
      transform.position.set(Number(parts[0]), Number(parts[1]), Number(parts[2]));
      transform.updateMatrix();
      mesh.setMatrixAt(index, transform.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    chunkGroup.add(mesh);
  }

  chunkMap.set(chunkKey, chunkGroup);
  scene.add(chunkGroup);
}

function rebuildChunkAt(x, z) {
  const chunkCoordinates = getChunkCoordinates(x, z);
  const chunkKey = getChunkKey(chunkCoordinates.chunkX, chunkCoordinates.chunkZ);
  const oldChunk = chunkMap.get(chunkKey);
  if (!oldChunk) {
    return;
  }
  scene.remove(oldChunk);
  oldChunk.traverse((child) => {
    if (child.isInstancedMesh) {
      child.instanceMatrix.needsUpdate = false;
    }
  });
  chunkMap.delete(chunkKey);
  createChunk(chunkCoordinates.chunkX, chunkCoordinates.chunkZ);
}

function rebuildNeighborChunks(x, z) {
  rebuildChunkAt(x - 1, z);
  rebuildChunkAt(x + 1, z);
  rebuildChunkAt(x, z - 1);
  rebuildChunkAt(x, z + 1);
  rebuildChunkAt(x, z);
}

function updateChunks() {
  const currentChunk = getChunkCoordinates(
    Math.floor(playerPosition.x),
    Math.floor(playerPosition.z),
  );

  for (let chunkX = currentChunk.chunkX - CONFIG.RENDER_DISTANCE;
    chunkX <= currentChunk.chunkX + CONFIG.RENDER_DISTANCE;
    chunkX += 1) {
    for (let chunkZ = currentChunk.chunkZ - CONFIG.RENDER_DISTANCE;
      chunkZ <= currentChunk.chunkZ + CONFIG.RENDER_DISTANCE;
      chunkZ += 1) {
      createChunk(chunkX, chunkZ);
    }
  }

  for (const [chunkKey, chunkGroup] of chunkMap.entries()) {
    const parts = chunkKey.split(",");
    const chunkX = Number(parts[0]);
    const chunkZ = Number(parts[1]);
    const distance =
      Math.max(
        Math.abs(chunkX - currentChunk.chunkX),
        Math.abs(chunkZ - currentChunk.chunkZ),
      );
    if (distance > CONFIG.RENDER_DISTANCE + 1) {
      scene.remove(chunkGroup);
      chunkGroup.traverse((child) => {
        if (child.isInstancedMesh) {
          child.instanceMatrix.needsUpdate = false;
        }
      });
      chunkMap.delete(chunkKey);
    }
  }
}

// ===== 6. 저장 =====
function loadChangedBlocks() {
  try {
    const savedText = localStorage.getItem(STORAGE_KEY);
    if (!savedText) {
      return;
    }
    const savedData = JSON.parse(savedText);
    if (!savedData || typeof savedData !== "object") {
      console.warn("저장 형식이 올바르지 않아 변경 블록을 불러오지 않았습니다.");
      return;
    }

    for (const [key, type] of Object.entries(savedData)) {
      if (typeof key === "string" && (type === null || typeof type === "string")) {
        changedBlockMap.set(key, type);
      }
    }
  } catch (error) {
    console.warn("저장 데이터를 읽지 못해 새 세계로 시작합니다.", error);
  }
}

function saveChangedBlocks() {
  try {
    const savedData = Object.fromEntries(changedBlockMap.entries());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedData));
  } catch (error) {
    console.warn("블록 변경 내용을 저장하지 못했습니다.", error);
  }
}

function loadRpgProgress() {
  try {
    const savedText = localStorage.getItem(RPG_STORAGE_KEY);
    if (!savedText) {
      return;
    }
    const savedData = JSON.parse(savedText);
    if (!savedData || typeof savedData !== "object") {
      console.warn("RPG 저장 형식이 올바르지 않아 새 모험을 시작합니다.");
      return;
    }
    state.level = Math.max(1, Number(savedData.level) || 1);
    state.experience = Math.max(0, Number(savedData.experience) || 0);
    state.gold = Math.max(0, Number(savedData.gold) || 0);
    state.questKillCount = Math.max(0, Number(savedData.questKillCount) || 0);
    state.isQuestComplete = Boolean(savedData.isQuestComplete);
    if (savedData.inventoryCounts && typeof savedData.inventoryCounts === "object") {
      for (const blockType of INVENTORY_TYPES) {
        const savedCount = Number(savedData.inventoryCounts[blockType]);
        if (Number.isFinite(savedCount) && savedCount >= 0) {
          state.inventoryCounts[blockType] = savedCount;
        }
      }
    }
    if (savedData.ownedItems && typeof savedData.ownedItems === "object") {
      for (const itemId of Object.keys(state.ownedItems)) {
        state.ownedItems[itemId] = Boolean(savedData.ownedItems[itemId]);
      }
    }
    if (Array.isArray(savedData.hotbarItems)) {
      state.hotbarItems = DEFAULT_HOTBAR_ITEMS.map((defaultItem, index) =>
        index < savedData.hotbarItems.length
          ? savedData.hotbarItems[index]
          : defaultItem,
      );
    }
  } catch (error) {
    console.warn("RPG 저장 데이터를 읽지 못해 새 모험을 시작합니다.", error);
  }
}

function saveRpgProgress() {
  try {
    const savedData = {
      level: state.level,
      experience: state.experience,
      gold: state.gold,
      questKillCount: state.questKillCount,
      isQuestComplete: state.isQuestComplete,
      inventoryCounts: state.inventoryCounts,
      ownedItems: state.ownedItems,
      hotbarItems: state.hotbarItems,
    };
    localStorage.setItem(RPG_STORAGE_KEY, JSON.stringify(savedData));
  } catch (error) {
    console.warn("RPG 진행 내용을 저장하지 못했습니다.", error);
  }
}

function resetWorld() {
  changedBlockMap.clear();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.warn("저장 데이터를 초기화하지 못했습니다.", error);
  }

  for (const chunkGroup of chunkMap.values()) {
    scene.remove(chunkGroup);
  }
  chunkMap.clear();
  updateChunks();
  resetPlayer();
  showMessage("세계가 초기화되었습니다.");
  saveChangedBlocks();
}

// ===== 7. 플레이어와 충돌 =====
function isBlockSolidAt(x, y, z) {
  const blockType = getBlockTypeAt(
    Math.floor(x),
    Math.floor(y),
    Math.floor(z),
  );
  return blockType !== null && blockType !== "water";
}

function getPlayerHeight() {
  return state.isCrouching ? CONFIG.CROUCH_HEIGHT : CONFIG.PLAYER_HEIGHT;
}

function getPlayerEyeHeight() {
  return state.isCrouching ? CONFIG.CROUCH_EYE_HEIGHT : CONFIG.PLAYER_EYE_HEIGHT;
}

function syncCameraToPlayer() {
  camera.position.set(
    playerPosition.x,
    playerPosition.y + getPlayerEyeHeight(),
    playerPosition.z,
  );
  camera.rotation.order = "YXZ";
  camera.rotation.set(state.pitch, state.yaw, state.isCrouching ? 0.025 : 0);
  camera.updateMatrixWorld(true);
}

function canPlayerOccupy(feetPosition) {
  const minX = feetPosition.x - CONFIG.PLAYER_RADIUS;
  const maxX = feetPosition.x + CONFIG.PLAYER_RADIUS;
  const minZ = feetPosition.z - CONFIG.PLAYER_RADIUS;
  const maxZ = feetPosition.z + CONFIG.PLAYER_RADIUS;
  const minY = feetPosition.y;
  const maxY = feetPosition.y + getPlayerHeight();

  for (
    let x = Math.floor(minX);
    x <= Math.floor(maxX - CONFIG.COLLISION_EPSILON);
    x += 1
  ) {
    for (
      let z = Math.floor(minZ);
      z <= Math.floor(maxZ - CONFIG.COLLISION_EPSILON);
      z += 1
    ) {
      for (
        let y = Math.floor(minY);
        y <= Math.floor(maxY - CONFIG.COLLISION_EPSILON);
        y += 1
      ) {
        if (isBlockSolidAt(x, y, z)) {
          return false;
        }
      }
    }
  }
  return true;
}

function getPlayerGroundHeight(feetPosition) {
  const minX = feetPosition.x - CONFIG.PLAYER_RADIUS;
  const maxX = feetPosition.x + CONFIG.PLAYER_RADIUS;
  const minZ = feetPosition.z - CONFIG.PLAYER_RADIUS;
  const maxZ = feetPosition.z + CONFIG.PLAYER_RADIUS;
  let highestGround = -Infinity;

  for (
    let x = Math.floor(minX);
    x <= Math.floor(maxX - CONFIG.COLLISION_EPSILON);
    x += 1
  ) {
    for (
      let z = Math.floor(minZ);
      z <= Math.floor(maxZ - CONFIG.COLLISION_EPSILON);
      z += 1
    ) {
      for (let y = Math.floor(feetPosition.y); y >= 0; y -= 1) {
        if (isBlockSolidAt(x, y, z)) {
          highestGround = Math.max(highestGround, y + 1);
          break;
        }
      }
    }
  }
  return highestGround;
}

// 플레이어와 실제로 겹치는 물기둥의 가장 높은 수면을 찾는다.
function getPlayerWaterSurface(feetPosition) {
  const minX = feetPosition.x - CONFIG.PLAYER_RADIUS;
  const maxX = feetPosition.x + CONFIG.PLAYER_RADIUS;
  const minZ = feetPosition.z - CONFIG.PLAYER_RADIUS;
  const maxZ = feetPosition.z + CONFIG.PLAYER_RADIUS;
  const playerTop = feetPosition.y + getPlayerHeight();
  const scanTop = Math.max(
    CONFIG.WATER_LEVEL,
    Math.floor(playerTop - CONFIG.COLLISION_EPSILON),
  );
  let waterSurface = -Infinity;

  for (
    let x = Math.floor(minX);
    x <= Math.floor(maxX - CONFIG.COLLISION_EPSILON);
    x += 1
  ) {
    for (
      let z = Math.floor(minZ);
      z <= Math.floor(maxZ - CONFIG.COLLISION_EPSILON);
      z += 1
    ) {
      for (let y = scanTop; y >= 0; y -= 1) {
        if (getBlockTypeAt(x, y, z) === "water") {
          let waterBottom = y;
          while (
            waterBottom > 0 &&
            getBlockTypeAt(x, waterBottom - 1, z) === "water"
          ) {
            waterBottom -= 1;
          }
          if (feetPosition.y < y + 1 && playerTop > waterBottom) {
            waterSurface = Math.max(waterSurface, y + 1);
          }
          break;
        }
      }
    }
  }
  return waterSurface;
}

function hasSneakSupport(feetPosition) {
  const groundHeight = getPlayerGroundHeight(feetPosition);
  return (
    Number.isFinite(groundHeight) &&
    Math.abs(groundHeight - feetPosition.y) <= CONFIG.SNEAK_SUPPORT_TOLERANCE
  );
}

function resetPlayer() {
  const spawnHeight = getTerrainHeight(0, 0);
  playerPosition.set(0.5, spawnHeight + 1.001, 0.5);
  state.verticalSpeed = 0;
  state.isOnGround = false;
  state.isCrouching = false;
  state.isInWater = false;
  state.isUnderwater = false;
  document.body.classList.remove("is-underwater");
  state.yaw = 0;
  state.pitch = 0;
  syncCameraToPlayer();
}

function updatePlayer(dt) {
  if (!state.isStarted || state.isPaused || state.isGameOver) {
    return;
  }

  if (
    state.isCrouching &&
    !state.keys.ShiftLeft &&
    !state.keys.ShiftRight
  ) {
    state.isCrouching = false;
    if (!canPlayerOccupy(playerPosition)) {
      state.isCrouching = true;
    }
  }

  const forwardDirection = new THREE.Vector3(
    -Math.sin(state.yaw),
    0,
    -Math.cos(state.yaw),
  );
  const rightDirection = new THREE.Vector3(
    Math.cos(state.yaw),
    0,
    -Math.sin(state.yaw),
  );
  const movement = new THREE.Vector3();
  state.isInWater = Number.isFinite(getPlayerWaterSurface(playerPosition));

  if (state.keys.KeyW) {
    movement.add(forwardDirection);
  }
  if (state.keys.KeyS) {
    movement.sub(forwardDirection);
  }
  if (state.keys.KeyD) {
    movement.add(rightDirection);
  }
  if (state.keys.KeyA) {
    movement.sub(rightDirection);
  }
  if (movement.lengthSq() > 0) {
    const moveSpeed = state.isCrouching
      ? CONFIG.CROUCH_SPEED
      : CONFIG.PLAYER_SPEED;
    movement.normalize().multiplyScalar(
      moveSpeed * (state.isInWater ? 0.65 : 1) * dt,
    );
  }

  const nextXPosition = playerPosition.clone();
  nextXPosition.x += movement.x;
  const canMoveX = canPlayerOccupy(nextXPosition);
  const hasSneakSupportX =
    !state.isCrouching || hasSneakSupport(nextXPosition);
  if (canMoveX && hasSneakSupportX) {
    playerPosition.x = nextXPosition.x;
  }

  const nextZPosition = playerPosition.clone();
  nextZPosition.z += movement.z;
  const canMoveZ = canPlayerOccupy(nextZPosition);
  const hasSneakSupportZ =
    !state.isCrouching || hasSneakSupport(nextZPosition);
  if (canMoveZ && hasSneakSupportZ) {
    playerPosition.z = nextZPosition.z;
  }

  const waterSurface = getPlayerWaterSurface(playerPosition);
  state.isInWater = Number.isFinite(waterSurface);
  if (state.isInWater) {
    // 부력은 주지 않는다. 중력으로 가라앉고 Space를 누를 때만 위로 헤엄친다.
    state.verticalSpeed -=
      CONFIG.GRAVITY * CONFIG.WATER_GRAVITY_SCALE * dt;
    if (state.keys.Space) {
      state.verticalSpeed += CONFIG.WATER_SWIM_ACCELERATION * dt;
    }
    state.verticalSpeed = Math.max(
      -CONFIG.WATER_TERMINAL_SPEED,
      Math.min(CONFIG.WATER_TERMINAL_SPEED, state.verticalSpeed),
    );
  } else {
    state.verticalSpeed -= CONFIG.GRAVITY * dt;
  }
  const verticalMove = state.verticalSpeed * dt;
  const verticalStepCount = Math.max(1, Math.ceil(Math.abs(verticalMove) / 0.08));
  const verticalStep = verticalMove / verticalStepCount;

  for (let step = 0; step < verticalStepCount; step += 1) {
    const nextYPosition = playerPosition.clone();
    nextYPosition.y += verticalStep;
    if (verticalStep < 0) {
      const groundHeight = getPlayerGroundHeight(playerPosition);
      if (
        Number.isFinite(groundHeight) &&
        groundHeight <= playerPosition.y + CONFIG.COLLISION_EPSILON &&
        nextYPosition.y <= groundHeight + 0.001
      ) {
        playerPosition.y = groundHeight + 0.001;
        state.isOnGround = true;
        state.verticalSpeed = 0;
        break;
      }
    }
    if (canPlayerOccupy(nextYPosition)) {
      playerPosition.y = nextYPosition.y;
      state.isOnGround = false;
    } else {
      if (state.verticalSpeed < 0) {
        state.isOnGround = true;
        const groundHeight = getPlayerGroundHeight(playerPosition);
        if (groundHeight !== -Infinity) {
          playerPosition.y = groundHeight + 0.001;
        }
      }
      state.verticalSpeed = 0;
      break;
    }
  }

  if (playerPosition.y < -8) {
    resetPlayer();
    showMessage("낙하에서 안전한 위치로 돌아왔습니다.");
    return;
  }

  const finalWaterSurface = getPlayerWaterSurface(playerPosition);
  state.isInWater = Number.isFinite(finalWaterSurface);
  state.isUnderwater =
    state.isInWater &&
    playerPosition.y + getPlayerEyeHeight() < finalWaterSurface;
  // 카메라 눈높이가 수면 아래일 때만 화면에 수중 색감을 적용한다.
  document.body.classList.toggle("is-underwater", state.isUnderwater);
  syncCameraToPlayer();
}

function tryJump() {
  if (
    state.isInWater &&
    state.isStarted &&
    !state.isPaused &&
    !state.isGameOver
  ) {
    // 호수 바닥에 닿아 있어도 Space 한 번으로 헤엄칠 수 있게 한다.
    state.verticalSpeed = Math.max(state.verticalSpeed, CONFIG.JUMP_POWER);
    state.isOnGround = false;
    return;
  }

  if (
    state.isOnGround &&
    !state.isCrouching &&
    !state.isPaused &&
    !state.isGameOver
  ) {
    state.verticalSpeed = CONFIG.JUMP_POWER;
    state.isOnGround = false;
  }
}

// ===== 8. 블록 상호작용과 파티클 =====
function getAimNdc(event) {
  if (
    document.pointerLockElement === renderer.domElement ||
    (state.isStarted && !state.isPaused && !state.isGameOver)
  ) {
    return new THREE.Vector2(0, 0);
  }

  if (event) {
    const canvasBounds = renderer.domElement.getBoundingClientRect();
    state.aimNdc.set(
      ((event.clientX - canvasBounds.left) / canvasBounds.width) * 2 - 1,
      -(((event.clientY - canvasBounds.top) / canvasBounds.height) * 2 - 1),
    );
  }
  return state.aimNdc.clone();
}

function getTargetBlock(event) {
  camera.updateMatrixWorld(true);
  raycaster.setFromCamera(getAimNdc(event), camera);
  const targets = [];
  for (const chunkGroup of chunkMap.values()) {
    chunkGroup.traverse((child) => {
      if (child.isInstancedMesh && !child.userData.isWaterSideVisual) {
        targets.push(child);
      }
    });
  }

  const intersections = raycaster.intersectObjects(targets, false);
  if (intersections.length === 0) {
    return null;
  }
  const intersection = intersections[0];
  const blockKey = intersection.object.userData.blockKeys[intersection.instanceId];
  const parts = blockKey.split(",");
  return {
    blockKey: blockKey,
    position: new THREE.Vector3(
      Number(parts[0]),
      Number(parts[1]),
      Number(parts[2]),
    ),
    normal: intersection.face.normal.clone(),
  };
}

function getInventoryTypeFromBlock(blockType) {
  if (
    blockType === "grass" ||
    blockType === "dirt" ||
    blockType === "snow"
  ) {
    return "grass";
  }
  if (
    blockType === "leaves" ||
    blockType === "snowLeaves" ||
    blockType === "log" ||
    blockType === "cactus"
  ) {
    return "wood";
  }
  if (blockType === "sand") {
    return "sand";
  }
  if (blockType === "wood") {
    return "wood";
  }
  if (blockType === "brick") {
    return "brick";
  }
  return "stone";
}

function getItemIconPath(itemId) {
  const iconName = ITEM_ICON_NAMES[itemId] || "stone";
  return "../assets/icons/" + iconName + ".svg";
}

function updateInventoryDisplay() {
  inventoryCountElements.forEach((countElement) => {
    const slotIndex = Number(countElement.dataset.countSlot);
    const itemId = state.hotbarItems[slotIndex - 1];
    if (INVENTORY_TYPES.includes(itemId)) {
      countElement.textContent = state.inventoryCounts[itemId];
    } else if (itemId === "snowBlock") {
      countElement.textContent = state.inventoryCounts.snowBlock;
    } else {
      countElement.textContent = "";
    }
  });

  inventorySlots.forEach((slot, index) => {
    const itemId = state.hotbarItems[index];
    const nameElement = slot.querySelector(".inventory-name");
    const colorElement = slot.querySelector(".inventory-color");
    const item = SHOP_ITEMS.find((candidate) => candidate.id === itemId);
    const blockNames = {
      grass: "잔디",
      wood: "나무",
      stone: "돌",
      brick: "벽돌",
      sand: "모래",
      snowBlock: "눈",
    };
    const itemName = item ? item.name : blockNames[itemId] || "빈 칸";
    const isEmpty = !itemId;
    slot.classList.toggle("is-empty", isEmpty);
    nameElement.textContent = itemName;
    colorElement.src = isEmpty
      ? "../assets/icons/empty-slot.svg"
      : getItemIconPath(itemId);
    colorElement.alt = isEmpty ? "" : itemName;
  });
}

function addInventoryBlock(blockType) {
  const inventoryType = getInventoryTypeFromBlock(blockType);
  state.inventoryCounts[inventoryType] += 1;
  updateInventoryDisplay();
  saveRpgProgress();
}

function breakTargetBlock(event) {
  const target = getTargetBlock(event);
  if (!target) {
    return;
  }
  const blockType = getBlockTypeAt(
    target.position.x,
    target.position.y,
    target.position.z,
  );
  if (!blockType || blockType === "water") {
    return;
  }

  changedBlockMap.set(target.blockKey, null);
  rebuildChunkAt(target.position.x, target.position.z);
  rebuildNeighborChunks(target.position.x, target.position.z);
  createParticles(target.position, blockType);
  if (blockType !== "water") {
    addInventoryBlock(blockType);
  }
  saveChangedBlocks();
}

function placeTargetBlock(event) {
  const selectedHotbarItem = state.hotbarItems[state.selectedHotbarSlot - 1];
  if (!INVENTORY_TYPES.includes(selectedHotbarItem) && selectedHotbarItem !== "snowBlock") {
    showMessage("이 칸에는 무기가 장착되어 블록을 설치할 수 없습니다.");
    return;
  }
  const target = getTargetBlock(event);
  if (!target) {
    return;
  }
  const inventoryKey = state.selectedBlockType === "snow"
    ? "snowBlock"
    : state.selectedBlockType;
  if ((state.inventoryCounts[inventoryKey] ?? 0) <= 0) {
    showMessage("선택한 블록이 없습니다.");
    return;
  }

  const placeX = target.position.x + Math.round(target.normal.x);
  const placeY = target.position.y + Math.round(target.normal.y);
  const placeZ = target.position.z + Math.round(target.normal.z);
  if (getBlockTypeAt(placeX, placeY, placeZ) !== null) {
    return;
  }

  const placePosition = new THREE.Vector3(placeX, placeY, placeZ);
  const playerFeet = playerPosition.clone();
  const playerTop = playerPosition.y + getPlayerHeight();
  const isInsidePlayer =
    placePosition.x + 1 > playerFeet.x - CONFIG.PLAYER_RADIUS &&
    placePosition.x < playerFeet.x + CONFIG.PLAYER_RADIUS &&
    placePosition.z + 1 > playerFeet.z - CONFIG.PLAYER_RADIUS &&
    placePosition.z < playerFeet.z + CONFIG.PLAYER_RADIUS &&
    placePosition.y + 1 > playerFeet.y &&
    placePosition.y < playerTop;
  if (isInsidePlayer) {
    return;
  }

  const blockKey = getBlockKey(placeX, placeY, placeZ);
  changedBlockMap.set(blockKey, state.selectedBlockType);
  state.inventoryCounts[inventoryKey] -= 1;
  updateInventoryDisplay();
  saveRpgProgress();
  rebuildChunkAt(placeX, placeZ);
  rebuildNeighborChunks(placeX, placeZ);
  saveChangedBlocks();
}

function createHitParticles(position) {
  for (let index = 0; index < 7; index += 1) {
    const particle = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff3333 }),
    );
    particle.position.copy(position);
    particle.position.y += 1;
    particle.userData.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 2.4,
      1 + Math.random() * 1.8,
      (Math.random() - 0.5) * 2.4,
    );
    particle.userData.lifeSeconds = 0.55;
    scene.add(particle);
    particleList.push(particle);
  }
}

function createParticles(position, blockType) {
  const particleTexture = {
    stone: textureMap.stone,
    wood: textureMap.wood,
    log: textureMap.wood,
    leaves: textureMap.leaves,
    snowLeaves: textureMap.snowLeaves,
    cactus: textureMap.cactus,
    sand: textureMap.sand,
    water: textureMap.water,
    brick: textureMap.brick,
    snow: textureMap.snow,
  }[blockType] || textureMap.dirt;
  const material = new THREE.MeshLambertMaterial({ map: particleTexture });

  for (let index = 0; index < 10; index += 1) {
    const particle = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.12),
      material,
    );
    particle.position.set(
      position.x + 0.5,
      position.y + 0.5,
      position.z + 0.5,
    );
    particle.userData.velocity = new THREE.Vector3(
      (Math.random() - 0.5) * 3,
      2 + Math.random() * 2,
      (Math.random() - 0.5) * 3,
    );
    particle.userData.lifeSeconds = 1;
    scene.add(particle);
    particleList.push(particle);
  }
}

function updateParticles(dt) {
  for (let index = particleList.length - 1; index >= 0; index -= 1) {
    const particle = particleList[index];
    particle.userData.lifeSeconds -= dt;
    particle.userData.velocity.y -= CONFIG.GRAVITY * 0.35 * dt;
    particle.position.addScaledVector(particle.userData.velocity, dt);
    if (particle.userData.lifeSeconds <= 0) {
      scene.remove(particle);
      particle.geometry.dispose();
      particleList.splice(index, 1);
    }
  }
}

// ===== 9. 좀비 =====
function createZombieHealthBar() {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 16;
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(1.25, 0.21, 1);
  sprite.position.y = 2.05;
  sprite.userData.canvas = canvas;
  sprite.userData.texture = texture;
  return sprite;
}

function updateZombieHealthBar(zombie) {
  const healthBar = zombie.userData.healthBar;
  if (!healthBar) {
    return;
  }
  const canvas = healthBar.userData.canvas;
  const context = canvas.getContext("2d");
  const healthPercentage =
    zombie.userData.health / CONFIG.ZOMBIE_MAX_HEALTH;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "rgba(20, 20, 20, 0.9)";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#d83b3b";
  context.fillRect(3, 3, Math.max(0, 90 * healthPercentage), 10);
  context.strokeStyle = "#ffffff";
  context.strokeRect(1.5, 1.5, 93, 13);
  healthBar.userData.texture.needsUpdate = true;
}

function createZombie(x, z) {
  const group = new THREE.Group();
  const green = new THREE.MeshLambertMaterial({ color: 0x668b53 });
  const darkGreen = new THREE.MeshLambertMaterial({ color: 0x4d6b40 });
  const shirt = new THREE.MeshLambertMaterial({ color: 0x4b715e });
  const pants = new THREE.MeshLambertMaterial({ color: 0x3d4f65 });

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), green);
  head.position.y = 1.55;
  group.add(head);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 0.35), shirt);
  body.position.y = 0.9;
  group.add(body);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.8, 0.18), green);
  leftArm.position.set(-0.48, 0.95, 0);
  leftArm.rotation.x = -0.8;
  group.add(leftArm);

  const rightArm = leftArm.clone();
  rightArm.material = darkGreen;
  rightArm.position.x = 0.48;
  group.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.24), pants);
  leftLeg.position.set(-0.18, 0.24, 0);
  group.add(leftLeg);

  const rightLeg = leftLeg.clone();
  rightLeg.position.x = 0.18;
  group.add(rightLeg);

  group.position.set(x + 0.5, getTerrainHeight(x, z) + 1, z + 0.5);
  group.userData.verticalSpeed = 0;
  group.userData.isOnGround = false;
  group.userData.health = CONFIG.ZOMBIE_MAX_HEALTH;
  group.userData.isDead = false;
  group.userData.healthBar = createZombieHealthBar();
  group.add(group.userData.healthBar);
  updateZombieHealthBar(group);
  scene.add(group);
  zombieList.push(group);
}

function canZombieOccupy(position) {
  const radius = 0.28;
  const minX = position.x - radius;
  const maxX = position.x + radius;
  const minZ = position.z - radius;
  const maxZ = position.z + radius;
  const minY = position.y;
  const maxY = position.y + CONFIG.ZOMBIE_HEIGHT;

  for (let x = Math.floor(minX); x <= Math.floor(maxX); x += 1) {
    for (let z = Math.floor(minZ); z <= Math.floor(maxZ); z += 1) {
      for (let y = Math.floor(minY); y <= Math.floor(maxY); y += 1) {
        if (isBlockSolidAt(x, y, z)) {
          return false;
        }
      }
    }
  }
  return true;
}

function isPlayerTouchingZombie(zombie) {
  const horizontalDistance = Math.hypot(
    playerPosition.x - zombie.position.x,
    playerPosition.z - zombie.position.z,
  );
  const playerBottom = playerPosition.y;
  const playerTop = playerBottom + getPlayerHeight();
  const zombieBottom = zombie.position.y;
  const zombieTop = zombieBottom + CONFIG.ZOMBIE_HEIGHT;
  const verticalGap = Math.max(
    zombieBottom - playerTop,
    playerBottom - zombieTop,
    0,
  );

  return (
    horizontalDistance < CONFIG.ZOMBIE_HIT_DISTANCE &&
    verticalGap <= CONFIG.ZOMBIE_VERTICAL_HIT_TOLERANCE
  );
}

function spawnZombies() {
  for (let index = 0; index < CONFIG.ZOMBIE_COUNT; index += 1) {
    const angle = (index / CONFIG.ZOMBIE_COUNT) * Math.PI * 2;
    const distance = 8 + Math.random() * 8;
    const x = Math.floor(playerPosition.x + Math.cos(angle) * distance);
    const z = Math.floor(playerPosition.z + Math.sin(angle) * distance);
    createZombie(x, z);
  }
}

function updateZombies(dt) {
  if (state.isPaused || state.isGameOver) {
    return;
  }

  for (const zombie of zombieList) {
    if (zombie.userData.isDead) {
      continue;
    }
    const toPlayer = new THREE.Vector3(
      playerPosition.x - zombie.position.x,
      0,
      playerPosition.z - zombie.position.z,
    );
    const distance = toPlayer.length();
    if (distance > 0.01) {
      toPlayer.normalize();
      const nextPosition = zombie.position.clone();
      nextPosition.x += toPlayer.x * CONFIG.ZOMBIE_SPEED * dt;
      if (canZombieOccupy(nextPosition)) {
        zombie.position.x = nextPosition.x;
      }
      nextPosition.copy(zombie.position);
      nextPosition.z += toPlayer.z * CONFIG.ZOMBIE_SPEED * dt;
      if (canZombieOccupy(nextPosition)) {
        zombie.position.z = nextPosition.z;
      }
      zombie.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);
    }

    zombie.userData.verticalSpeed -= CONFIG.GRAVITY * dt;
    const nextY = zombie.position.clone();
    nextY.y += zombie.userData.verticalSpeed * dt;
    if (canZombieOccupy(nextY)) {
      zombie.position.y = nextY.y;
      zombie.userData.isOnGround = false;
    } else {
      if (zombie.userData.verticalSpeed < 0) {
        zombie.userData.isOnGround = true;
      }
      zombie.userData.verticalSpeed = 0;
    }

    if (isPlayerTouchingZombie(zombie) && state.invincibleSeconds <= 0) {
      applyZombieDamage(zombie);
    }
  }
}

function getExperienceForNextLevel() {
  return 100 + (state.level - 1) * 50;
}

function gainExperience(amount) {
  state.experience += amount;

  let experienceNeeded = getExperienceForNextLevel();
  while (state.experience >= experienceNeeded) {
    state.experience -= experienceNeeded;
    state.level += 1;
    state.health = CONFIG.PLAYER_MAX_HEALTH;
    updateHealthBar();
    showMessage("레벨 업! Lv. " + state.level);
    experienceNeeded = getExperienceForNextLevel();
  }
  updateRpgStatus();
  saveRpgProgress();
}

function updateRpgStatus() {
  const experienceNeeded = getExperienceForNextLevel();
  const percentage = (state.experience / experienceNeeded) * 100;
  playerLevelElement.textContent = "Lv. " + state.level;
  playerGoldElement.textContent = "골드 " + state.gold;
  xpBarFill.style.width = percentage + "%";
  xpText.textContent = "EXP " + state.experience + " / " + experienceNeeded;
  questProgressElement.textContent =
    state.isQuestComplete
      ? "완료 - 성채의 그림자"
      : "좀비 처치 " + state.questKillCount + " / " + CONFIG.QUEST_ZOMBIE_GOAL;
}

function defeatZombie(zombie) {
  if (zombie.userData.isDead) {
    return;
  }
  zombie.userData.isDead = true;
  scene.remove(zombie);

  const zombieIndex = zombieList.indexOf(zombie);
  if (zombieIndex !== -1) {
    zombieList.splice(zombieIndex, 1);
  }

  state.gold += CONFIG.GOLD_PER_ZOMBIE;
  if (!state.isQuestComplete) {
    state.questKillCount += 1;
    if (state.questKillCount >= CONFIG.QUEST_ZOMBIE_GOAL) {
      state.isQuestComplete = true;
      state.gold += 40;
      showMessage("퀘스트 완료! 골드 보상 40");
    } else {
      showMessage("좀비 처치! +" + CONFIG.GOLD_PER_ZOMBIE + " 골드");
    }
  }

  gainExperience(CONFIG.XP_PER_ZOMBIE);

  state.zombieRespawnTimers.push(4);
}

function updateZombieRespawns(dt) {
  for (let index = state.zombieRespawnTimers.length - 1; index >= 0; index -= 1) {
    state.zombieRespawnTimers[index] -= dt;
    if (state.zombieRespawnTimers[index] > 0) {
      continue;
    }

    state.zombieRespawnTimers.splice(index, 1);
    const angle = Math.random() * Math.PI * 2;
    const distance = 10 + Math.random() * 8;
    const x = Math.floor(playerPosition.x + Math.cos(angle) * distance);
    const z = Math.floor(playerPosition.z + Math.sin(angle) * distance);
    createZombie(x, z);
  }
}

function getTargetZombie(event) {
  camera.updateMatrixWorld(true);
  raycaster.setFromCamera(getAimNdc(event), camera);
  for (const zombie of zombieList) {
    zombie.updateMatrixWorld(true);
  }

  const intersections = raycaster.intersectObjects(zombieList, true);
  for (const intersection of intersections) {
    if (intersection.distance > CONFIG.MELEE_DISTANCE) {
      continue;
    }

    let targetZombie = intersection.object;
    while (targetZombie && !zombieList.includes(targetZombie)) {
      targetZombie = targetZombie.parent;
    }
    if (targetZombie && !targetZombie.userData.isDead) {
      return targetZombie;
    }
  }
  return null;
}

function attackTargetZombie(targetZombie) {
  if (!targetZombie || state.meleeCooldownSeconds > 0) {
    return;
  }
  state.meleeCooldownSeconds = CONFIG.MELEE_COOLDOWN_SECONDS;
  const selectedItem = state.hotbarItems[state.selectedHotbarSlot - 1];
  let bonusDamage = 0;
  if (selectedItem === "ironSword") {
    bonusDamage = 18;
  } else if (selectedItem === "steelSword") {
    bonusDamage = 32;
  }
  targetZombie.userData.health -= CONFIG.MELEE_DAMAGE + bonusDamage;
  updateZombieHealthBar(targetZombie);
  createHitParticles(targetZombie.position);
  playGameSound(120, 0.08, 0.08);

  const knockbackDirection = targetZombie.position.clone().sub(playerPosition);
  knockbackDirection.y = 0;
  if (knockbackDirection.lengthSq() > 0) {
    knockbackDirection.normalize();
    const knockbackPosition = targetZombie.position.clone()
      .addScaledVector(knockbackDirection, 0.55);
    if (canZombieOccupy(knockbackPosition)) {
      targetZombie.position.copy(knockbackPosition);
    }
  }

  if (targetZombie.userData.health <= 0) {
    defeatZombie(targetZombie);
  } else {
    showMessage("좀비 체력 " + targetZombie.userData.health);
  }
}

function applyZombieDamage(zombie) {
  state.health = Math.max(0, state.health - CONFIG.ZOMBIE_DAMAGE);
  state.invincibleSeconds = CONFIG.INVINCIBLE_SECONDS;
  updateHealthBar();
  showDamageEffect();
  playGameSound(55, 0.16, 0.12);

  const knockbackDirection = playerPosition.clone().sub(zombie.position);
  knockbackDirection.y = 0;
  if (knockbackDirection.lengthSq() > 0) {
    knockbackDirection.normalize();
    const knockbackPosition = playerPosition.clone()
      .addScaledVector(knockbackDirection, 0.4);
    if (canPlayerOccupy(knockbackPosition)) {
      playerPosition.copy(knockbackPosition);
    }
  }
  syncCameraToPlayer();
  if (state.health <= 0) {
    endGame();
  }
}

function updateHealthBar() {
  const percentage = (state.health / CONFIG.PLAYER_MAX_HEALTH) * 100;
  healthBarFill.style.width = percentage + "%";
}

function endGame() {
  state.isGameOver = true;
  syncGameCursor();
  pauseBackgroundMusic();
  document.exitPointerLock();
  gameOverScreen.classList.remove("is-hidden");
}

function syncGameCursor() {
  document.body.classList.toggle(
    "game-active",
    state.isStarted && !state.isPaused && !state.isGameOver,
  );
}

function requestGamePointerLock() {
  if (document.pointerLockElement === renderer.domElement) {
    return;
  }

  const requestId = ++state.pointerLockRequestId;
  state.pointerLockRequestInProgress = true;
  const useMouseLookFallback = (error) => {
    if (state.pointerLockRequestId !== requestId) {
      return;
    }
    state.pointerLockRequestInProgress = false;
    state.isPointerLockUnavailable = true;
    state.lastMouseX = null;
    state.lastMouseY = null;
    syncGameCursor();
    console.warn("마우스 시야 고정을 사용할 수 없습니다.", error);
    showMessage("마우스 잠금 없이도 십자선 조작과 시야 회전이 가능합니다.");
  };

  try {
    const requestResult = renderer.domElement.requestPointerLock();
    if (requestResult && typeof requestResult.catch === "function") {
      requestResult.catch(useMouseLookFallback);
    }
    window.setTimeout(() => {
      if (
        state.pointerLockRequestId === requestId &&
        state.pointerLockRequestInProgress &&
        document.pointerLockElement !== renderer.domElement
      ) {
        useMouseLookFallback(new Error("Pointer lock request timed out."));
      }
    }, 500);
  } catch (error) {
    useMouseLookFallback(error);
  }
}

function restartGame() {
  state.health = CONFIG.PLAYER_MAX_HEALTH;
  state.isGameOver = false;
  state.invincibleSeconds = 0;
  updateHealthBar();
  gameOverScreen.classList.add("is-hidden");

  for (const zombie of zombieList) {
    scene.remove(zombie);
  }
  zombieList.length = 0;
  state.zombieRespawnTimers.length = 0;
  resetPlayer();
  spawnZombies();
  requestGamePointerLock();
}

// ===== 10. 입력과 화면 =====
function selectInventorySlot(slotIndex) {
  if (slotIndex < 1 || slotIndex > CONFIG.HOTBAR_SIZE) {
    return;
  }
  state.selectedHotbarSlot = slotIndex;
  const selectedItem = state.hotbarItems[slotIndex - 1];
  if (INVENTORY_TYPES.includes(selectedItem)) {
    state.selectedBlockType = selectedItem;
  } else if (selectedItem === "snowBlock") {
    state.selectedBlockType = "snow";
  }
  inventorySlots.forEach((slot, index) => {
    slot.classList.toggle("is-selected", index === slotIndex - 1);
  });
}

function renderInventoryPanel() {
  blockStorage.innerHTML = "";
  INVENTORY_TYPES.forEach((blockType) => {
    const blockNames = {
      grass: "잔디",
      wood: "나무",
      stone: "돌",
      brick: "벽돌",
      sand: "모래",
    };
    const itemElement = document.createElement("div");
    itemElement.className = "storage-item";
    const iconElement = document.createElement("img");
    iconElement.className = "storage-icon";
    iconElement.src = getItemIconPath(blockType);
    iconElement.alt = "";
    const nameElement = document.createElement("span");
    nameElement.textContent =
      blockNames[blockType] + " × " + state.inventoryCounts[blockType];
    const equipButton = document.createElement("button");
    equipButton.type = "button";
    equipButton.textContent = "장착";
    equipButton.addEventListener("click", () => equipHotbarItem(blockType));
    itemElement.appendChild(iconElement);
    itemElement.appendChild(nameElement);
    itemElement.appendChild(equipButton);
    blockStorage.appendChild(itemElement);
  });

  itemStorage.innerHTML = "";
  SHOP_ITEMS.forEach((shopItem) => {
    if (!state.ownedItems[shopItem.id]) {
      return;
    }
    const itemElement = document.createElement("div");
    itemElement.className = "storage-item";
    const iconElement = document.createElement("img");
    iconElement.className = "storage-icon";
    iconElement.src = getItemIconPath(shopItem.id);
    iconElement.alt = "";
    const nameElement = document.createElement("span");
    nameElement.textContent = shopItem.name +
      (shopItem.damage ? " (데미지 +" + shopItem.damage + ")" : "");
    const equipButton = document.createElement("button");
    equipButton.type = "button";
    equipButton.textContent = "장착";
    equipButton.addEventListener("click", () => equipHotbarItem(shopItem.id));
    itemElement.appendChild(iconElement);
    itemElement.appendChild(nameElement);
    itemElement.appendChild(equipButton);
    itemStorage.appendChild(itemElement);
  });
}

function equipHotbarItem(itemId) {
  state.hotbarItems[state.selectedHotbarSlot - 1] = itemId;
  if (itemId === "snowBlock") {
    state.inventoryCounts.snowBlock =
      Math.max(state.inventoryCounts.snowBlock, 10);
  }
  selectInventorySlot(state.selectedHotbarSlot);
  updateInventoryDisplay();
  renderInventoryPanel();
  saveRpgProgress();
  showMessage("선택한 칸에 장착했습니다.");
}

function renderShopPanel() {
  shopList.innerHTML = "";
  SHOP_ITEMS.forEach((shopItem) => {
    const itemElement = document.createElement("div");
    itemElement.className = "shop-item";
    const description = shopItem.kind === "weapon"
      ? shopItem.name + " · 데미지 +" + shopItem.damage
      : shopItem.name + " · 설치 가능";
    const iconElement = document.createElement("img");
    iconElement.className = "storage-icon";
    iconElement.src = getItemIconPath(shopItem.id);
    iconElement.alt = "";
    const descriptionElement = document.createElement("span");
    descriptionElement.innerHTML = description + "<br><strong>" +
      shopItem.price + " 골드</strong>";
    const buyButton = document.createElement("button");
    buyButton.type = "button";
    buyButton.textContent = state.ownedItems[shopItem.id] ? "보유 중" : "구매";
    buyButton.disabled = state.ownedItems[shopItem.id];
    buyButton.addEventListener("click", () => buyShopItem(shopItem.id));
    itemElement.appendChild(iconElement);
    itemElement.appendChild(descriptionElement);
    itemElement.appendChild(buyButton);
    shopList.appendChild(itemElement);
  });
}

function buyShopItem(itemId) {
  const shopItem = SHOP_ITEMS.find((item) => item.id === itemId);
  if (!shopItem || state.ownedItems[itemId]) {
    return;
  }
  if (state.gold < shopItem.price) {
    showMessage("골드가 부족합니다.");
    return;
  }
  state.gold -= shopItem.price;
  state.ownedItems[itemId] = true;
  if (itemId === "snowBlock") {
    state.inventoryCounts.snowBlock = 20;
  }
  updateRpgStatus();
  updateInventoryDisplay();
  renderShopPanel();
  renderInventoryPanel();
  saveRpgProgress();
  playGameSound(660, 0.12, 0.07);
  showMessage(shopItem.name + "을 구매했습니다.");
}

function setOverlayPanel(panel, shouldOpen) {
  panel.classList.toggle("is-hidden", !shouldOpen);
  if (shouldOpen) {
    state.isPaused = true;
    syncGameCursor();
    document.exitPointerLock();
  }
}

function resumeGame() {
  if (state.isStarted && !state.isGameOver) {
    state.isPaused = false;
    startButton.style.display = "none";
    syncGameCursor();
    requestGamePointerLock();
    startBackgroundMusic();
  }
}

function pauseGame() {
  if (!state.isStarted || state.isGameOver) {
    return;
  }
  state.isPaused = true;
  syncGameCursor();
  pauseBackgroundMusic();
  state.keys = {};
  state.isCrouching = false;
  state.lastMouseX = null;
  state.lastMouseY = null;
  state.mouseButtons.left = false;
  state.mouseButtons.right = false;
  inventoryPanel.classList.add("is-hidden");
  shopPanel.classList.add("is-hidden");
  document.exitPointerLock();
  startButton.textContent = "계속 플레이";
  startButton.style.display = "block";
}

function toggleOverlayPanel(panel, otherPanel) {
  const shouldOpen = panel.classList.contains("is-hidden");
  if (shouldOpen) {
    otherPanel.classList.add("is-hidden");
  }
  setOverlayPanel(panel, shouldOpen);
  if (!shouldOpen) {
    resumeGame();
  }
}

function showMessage(text) {
  messageElement.textContent = text;
  messageElement.classList.add("is-visible");
  window.setTimeout(() => {
    messageElement.classList.remove("is-visible");
  }, 1600);
}

startButton.addEventListener("click", () => {
  state.isStarted = true;
  state.isPaused = false;
  startButton.style.display = "none";
  syncGameCursor();
  startBackgroundMusic();
  requestGamePointerLock();
});

musicToggleButton.addEventListener("click", () => {
  state.musicEnabled = !state.musicEnabled;
  updateMusicToggle();
  if (state.musicEnabled) {
    startBackgroundMusic();
  } else {
    pauseBackgroundMusic();
  }
});

shopButton.addEventListener("click", () => {
  renderShopPanel();
  setOverlayPanel(shopPanel, true);
  setOverlayPanel(inventoryPanel, false);
});

inventoryButton.addEventListener("click", () => {
  renderInventoryPanel();
  setOverlayPanel(inventoryPanel, true);
  setOverlayPanel(shopPanel, false);
});

closeShopButton.addEventListener("click", () => {
  setOverlayPanel(shopPanel, false);
  resumeGame();
});

closeInventoryButton.addEventListener("click", () => {
  setOverlayPanel(inventoryPanel, false);
  resumeGame();
});

document.addEventListener("pointerlockchange", () => {
  const hasPointerLock = document.pointerLockElement === renderer.domElement;
  const hasOpenPanel =
    !inventoryPanel.classList.contains("is-hidden") ||
    !shopPanel.classList.contains("is-hidden");

  if (hasPointerLock) {
    state.pointerLockRequestInProgress = false;
    state.isPointerLockUnavailable = false;
    state.lastMouseX = null;
    state.lastMouseY = null;
    state.hasPointerLockSession = true;
    state.isPaused = false;
    startButton.style.display = "none";
    clock.getDelta();
  } else if (
    state.isStarted &&
    !state.isGameOver &&
    !hasOpenPanel &&
    state.hasPointerLockSession &&
    !state.pointerLockRequestInProgress &&
    !state.isPointerLockUnavailable
  ) {
    state.isPaused = true;
    syncGameCursor();
    pauseBackgroundMusic();
    state.keys = {};
    state.isCrouching = false;
    state.lastMouseX = null;
    state.lastMouseY = null;
    state.mouseButtons.left = false;
    state.mouseButtons.right = false;
    startButton.textContent = "계속 플레이";
    startButton.style.display = "block";
  } else if (hasOpenPanel) {
    state.isPaused = true;
    syncGameCursor();
    startButton.style.display = "none";
  } else {
    syncGameCursor();
  }
});

renderer.domElement.addEventListener("contextmenu", (event) => {
  event.preventDefault();
});

renderer.domElement.addEventListener("mousedown", (event) => {
  if (!state.isStarted || state.isPaused || state.isGameOver) {
    return;
  }
  if (event.button === 0) {
    state.mouseButtons.left = true;
    const targetZombie = getTargetZombie(event);
    if (targetZombie) {
      attackTargetZombie(targetZombie);
    } else {
      const selectedItem = state.hotbarItems[state.selectedHotbarSlot - 1];
      if (INVENTORY_TYPES.includes(selectedItem) || selectedItem === "snowBlock") {
        breakTargetBlock(event);
      }
    }
    state.mouseActionCooldownSeconds = CONFIG.MOUSE_ACTION_INTERVAL_SECONDS;
  }
  if (event.button === 2) {
    state.mouseButtons.right = true;
    placeTargetBlock(event);
    state.mouseActionCooldownSeconds = CONFIG.MOUSE_ACTION_INTERVAL_SECONDS;
  }
});

document.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    state.mouseButtons.left = false;
  }
  if (event.button === 2) {
    state.mouseButtons.right = false;
  }
});

document.addEventListener("mousemove", (event) => {
  if (
    !state.isStarted ||
    state.isPaused ||
    state.isGameOver
  ) {
    return;
  }
  const hasPointerLock = document.pointerLockElement === renderer.domElement;
  if (!hasPointerLock && !renderer.domElement.contains(event.target)) {
    state.lastMouseX = event.clientX;
    state.lastMouseY = event.clientY;
    return;
  }

  const lookSensitivity = 0.0022;
  const deltaX = hasPointerLock
    ? event.movementX
    : state.lastMouseX === null
      ? 0
      : event.clientX - state.lastMouseX;
  const deltaY = hasPointerLock
    ? event.movementY
    : state.lastMouseY === null
      ? 0
      : event.clientY - state.lastMouseY;
  state.lastMouseX = hasPointerLock ? null : event.clientX;
  state.lastMouseY = hasPointerLock ? null : event.clientY;
  state.yaw -= deltaX * lookSensitivity;
  state.pitch -= deltaY * lookSensitivity;
  state.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, state.pitch));
  syncCameraToPlayer();
});

window.installGameKeyboardControls({
  onKeyDown(code) {
    state.keys[code] = true;
    if (code === "ShiftLeft" || code === "ShiftRight") {
      state.isCrouching = true;
    }
  },
  onKeyUp(code) {
    state.keys[code] = false;
  },
  onJump: tryJump,
  onEscape: pauseGame,
  onSelectSlot(slotIndex) {
    selectInventorySlot(slotIndex);
  },
  onToggleInventory() {
    if (!state.isStarted || state.isGameOver) {
      return;
    }
    renderInventoryPanel();
    toggleOverlayPanel(inventoryPanel, shopPanel);
  },
  onToggleShop() {
    if (!state.isStarted || state.isGameOver) {
      return;
    }
    renderShopPanel();
    toggleOverlayPanel(shopPanel, inventoryPanel);
  },
  onResetWorld() {
    if (state.isStarted && !state.isPaused && !state.isGameOver) {
      resetWorld();
    }
  },
  onRestart() {
    if (state.isGameOver) {
      restartGame();
    }
  },
  onBlur() {
    state.keys = {};
    state.isCrouching = false;
    state.mouseButtons.left = false;
    state.mouseButtons.right = false;
  },
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseBackgroundMusic();
    state.keys = {};
    state.mouseButtons.left = false;
    state.mouseButtons.right = false;
    state.isCrouching = false;
  } else if (state.isStarted && !state.isPaused) {
    startBackgroundMusic();
  }
});

window.addEventListener("beforeunload", pauseBackgroundMusic);
window.addEventListener("beforeunload", saveChangedBlocks);
window.addEventListener("beforeunload", saveRpgProgress);

// ===== 11. 메인 루프 =====
function updateGame(dt) {
  if (!state.isStarted || state.isPaused || state.isGameOver || document.hidden) {
    return;
  }

  updatePlayer(dt);
  updateZombies(dt);
  updateZombieRespawns(dt);
  updateParticles(dt);
  updateChunks();

  if (state.mouseActionCooldownSeconds > 0) {
    state.mouseActionCooldownSeconds -= dt;
  } else if (state.isStarted && !state.isPaused) {
    if (state.mouseButtons.left) {
      const targetZombie = getTargetZombie();
      if (targetZombie) {
        attackTargetZombie(targetZombie);
        state.mouseActionCooldownSeconds = CONFIG.MOUSE_ACTION_INTERVAL_SECONDS;
      } else {
        const selectedItem = state.hotbarItems[state.selectedHotbarSlot - 1];
        if (INVENTORY_TYPES.includes(selectedItem) || selectedItem === "snowBlock") {
          breakTargetBlock();
          state.mouseActionCooldownSeconds = CONFIG.MOUSE_ACTION_INTERVAL_SECONDS;
        }
      }
    } else if (state.mouseButtons.right) {
      placeTargetBlock();
      state.mouseActionCooldownSeconds = CONFIG.MOUSE_ACTION_INTERVAL_SECONDS;
    }
  }

  if (state.invincibleSeconds > 0) {
    state.invincibleSeconds -= dt;
  }
  if (state.meleeCooldownSeconds > 0) {
    state.meleeCooldownSeconds -= dt;
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  updateGame(dt);
  renderer.render(scene, camera);
}

function initGame() {
  loadChangedBlocks();
  loadRpgProgress();
  resetPlayer();
  updateChunks();
  spawnZombies();
  updateHealthBar();
  updateRpgStatus();
  updateInventoryDisplay();
  updateMusicToggle();
  renderInventoryPanel();
  renderShopPanel();
  animate();
}

initGame();
