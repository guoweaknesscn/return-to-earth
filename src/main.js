const GAME_SECONDS = 60;
const MAP_MIN = 5;
const MAP_MAX = 95;
const PLAYER_SPEED = 30;
const INTERACT_RADIUS = 9.5;
const ATTACK_RADIUS = 13.5;
const PLAYER_DPS = 3.4;
const ACTIVATION_SECONDS = 8;
const TOTAL_REQUIRED = 6;

const requirements = {
  fuel: 2,
  parts: 3,
  key: 1,
};

const materialLabels = {
  fuel: "燃料",
  parts: "维修零件",
  key: "能量钥匙",
};

const nodeSlots = {
  drill: [
    { x: 20, y: 25 },
    { x: 82, y: 38 },
    { x: 30, y: 68 },
  ],
  base: [
    { x: 78, y: 22 },
    { x: 18, y: 56 },
    { x: 69, y: 72 },
  ],
  energy: [
    { x: 74, y: 61 },
    { x: 33, y: 20 },
    { x: 86, y: 78 },
  ],
};

const fallbackManifest = {
  assets: [
    { id: "bg-planet", file: "bg-planet.svg" },
    { id: "astronaut", file: "astronaut.svg" },
    { id: "ship-pad", file: "ship-pad.svg" },
    { id: "drill", file: "drill.svg" },
    { id: "alien-base", file: "alien-base.svg" },
    { id: "energy-altar", file: "energy-altar.svg" },
    { id: "fuel", file: "fuel.svg" },
    { id: "gear", file: "gear.svg" },
    { id: "energy-key", file: "energy-key.svg" },
    { id: "robot", file: "robot.svg" },
    { id: "elite-robot", file: "elite-robot.svg" },
    { id: "boss", file: "boss.svg" },
  ],
};

const els = {
  time: document.querySelector("#timeText"),
  shield: document.querySelector("#shieldText"),
  progress: document.querySelector("#progressText"),
  activation: document.querySelector("#activationText"),
  objective: document.querySelector("#objectiveText"),
  distance: document.querySelector("#distanceText"),
  actionLabel: document.querySelector("#actionLabel"),
  actionText: document.querySelector("#actionText"),
  actionFill: document.querySelector("#actionFill"),
  map: document.querySelector("#map"),
  entitiesLayer: document.querySelector("#entitiesLayer"),
  player: document.querySelector("#player"),
  playerIcon: document.querySelector("#playerIcon"),
  moveMarker: document.querySelector("#moveMarker"),
  startOverlay: document.querySelector("#startOverlay"),
  resultOverlay: document.querySelector("#resultOverlay"),
  resultTitle: document.querySelector("#resultTitle"),
  resultText: document.querySelector("#resultText"),
  startBtn: document.querySelector("#startBtn"),
  restartBtn: document.querySelector("#restartBtn"),
  toast: document.querySelector("#toast"),
  fuelIcon: document.querySelector("#fuelIcon"),
  partsIcon: document.querySelector("#partsIcon"),
  keyIcon: document.querySelector("#keyIcon"),
  fuelCount: document.querySelector("#fuelCount"),
  partsCount: document.querySelector("#partsCount"),
  keyCount: document.querySelector("#keyCount"),
  fuelRow: document.querySelector("#fuelRow"),
  partsRow: document.querySelector("#partsRow"),
  keyRow: document.querySelector("#keyRow"),
  missionFuel: document.querySelector("#missionFuel"),
  missionParts: document.querySelector("#missionParts"),
  missionKey: document.querySelector("#missionKey"),
  missionShip: document.querySelector("#missionShip"),
};

const state = {
  manifest: null,
  nodes: [],
  enemies: [],
  drops: [],
  inventory: { fuel: 0, parts: 0, key: 0 },
  submitted: false,
  phase: "idle",
  shield: 100,
  timeLeft: GAME_SECONDS,
  running: false,
  timerId: 0,
  rafId: 0,
  lastFrame: 0,
  toastTimer: 0,
  enemySeq: 0,
  dropSeq: 0,
  slotIndex: { drill: 0, base: 0, energy: 0 },
  activationLeft: 0,
  activationSpawnTimer: 0,
  activationWave: 0,
  player: { x: 50, y: 84 },
  moveTarget: null,
  pointerActive: false,
  keys: new Set(),
  padVector: { x: 0, y: 0 },
  action: {
    label: "矩阵扫描",
    text: "靠近目标后自动推进",
    progress: 0,
  },
};

async function loadManifest() {
  try {
    const response = await fetch("./public/assets/asset-manifest.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("资产清单加载失败");
    }
    state.manifest = await response.json();
  } catch {
    state.manifest = fallbackManifest;
  }

  applySprite(els.playerIcon, "astronaut");
  applySprite(els.fuelIcon, "fuel");
  applySprite(els.partsIcon, "gear");
  applySprite(els.keyIcon, "energy-key");
}

function asset(id) {
  const entry = state.manifest.assets.find((item) => item.id === id);
  if (!entry) {
    throw new Error(`缺少资产：${id}`);
  }
  return `./public/assets/${entry.file}`;
}

function applySprite(element, id) {
  element.style.backgroundImage = `url("${asset(id)}")`;
}

function resetGame() {
  window.clearInterval(state.timerId);
  window.cancelAnimationFrame(state.rafId);

  state.nodes = buildNodes();
  state.enemies = [];
  state.drops = [];
  state.inventory = { fuel: 0, parts: 0, key: 0 };
  state.submitted = false;
  state.phase = "collecting";
  state.shield = 100;
  state.timeLeft = GAME_SECONDS;
  state.running = false;
  state.enemySeq = 0;
  state.dropSeq = 0;
  state.slotIndex = { drill: 0, base: 0, energy: 0 };
  state.activationLeft = 0;
  state.activationSpawnTimer = 0;
  state.activationWave = 0;
  state.player = { x: 50, y: 84 };
  state.moveTarget = { x: 20, y: 25 };
  state.pointerActive = false;
  state.keys.clear();
  state.padVector = { x: 0, y: 0 };
  setAction("矩阵扫描", "靠近目标后自动推进", 0);
  hideResult();
  render();
}

function buildNodes() {
  return [
    {
      id: "ship",
      kind: "ship",
      name: "飞船矩阵",
      asset: "ship-pad",
      x: 50,
      y: 84,
      capture: 0,
      active: false,
      cooldown: 0,
    },
    {
      id: "drill",
      kind: "drill",
      name: "地心钻机",
      asset: "drill",
      x: nodeSlots.drill[0].x,
      y: nodeSlots.drill[0].y,
      capture: 0,
      active: false,
      cooldown: 0,
    },
    {
      id: "base",
      kind: "base",
      name: "外星基地",
      asset: "alien-base",
      x: nodeSlots.base[0].x,
      y: nodeSlots.base[0].y,
      capture: 0,
      active: false,
      cooldown: 0,
    },
    {
      id: "energy",
      kind: "energy",
      name: "能量之地",
      asset: "energy-altar",
      x: nodeSlots.energy[0].x,
      y: nodeSlots.energy[0].y,
      capture: 0,
      active: false,
      cooldown: 0,
    },
  ];
}

function startGame() {
  resetGame();
  state.running = true;
  els.startOverlay.classList.remove("is-visible");
  showToast("地心钻机坐标已标记");
  state.timerId = window.setInterval(() => {
    if (!state.running) return;
    state.timeLeft -= 1;
    updateHud();
    if (state.timeLeft <= 0) {
      finish(false, "时间耗尽，飞船未能完成返航激活。");
    }
  }, 1000);
  state.lastFrame = performance.now();
  state.rafId = window.requestAnimationFrame(gameLoop);
  els.map.focus({ preventScroll: true });
}

function gameLoop(now) {
  if (!state.running) return;
  const dt = Math.min((now - state.lastFrame) / 1000, 0.05);
  state.lastFrame = now;
  updateGame(dt);
  render();
  if (state.running) {
    state.rafId = window.requestAnimationFrame(gameLoop);
  }
}

function updateGame(dt) {
  setAction("矩阵扫描", "靠近目标后自动推进", 0);
  updatePlayer(dt);
  updateNodes(dt);
  updateEnemies(dt);
  updateDrops(dt);
  updateActivation(dt);
  updateHud();

  if (state.shield <= 0 && state.running) {
    finish(false, "护盾归零，飞船矩阵被敌人突破。");
  }
}

function updatePlayer(dt) {
  const vector = getMoveVector();
  if (vector) {
    state.moveTarget = null;
    state.player.x = clamp(state.player.x + vector.x * PLAYER_SPEED * dt, MAP_MIN, MAP_MAX);
    state.player.y = clamp(state.player.y + vector.y * PLAYER_SPEED * dt, MAP_MIN, MAP_MAX);
    return;
  }

  if (!state.moveTarget) return;
  const dx = state.moveTarget.x - state.player.x;
  const dy = state.moveTarget.y - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.8) {
    state.moveTarget = null;
    return;
  }

  const step = Math.min(PLAYER_SPEED * dt, dist);
  state.player.x = clamp(state.player.x + (dx / dist) * step, MAP_MIN, MAP_MAX);
  state.player.y = clamp(state.player.y + (dy / dist) * step, MAP_MIN, MAP_MAX);
}

function getMoveVector() {
  let x = state.padVector.x;
  let y = state.padVector.y;

  if (state.keys.has("ArrowLeft") || state.keys.has("a") || state.keys.has("A")) x -= 1;
  if (state.keys.has("ArrowRight") || state.keys.has("d") || state.keys.has("D")) x += 1;
  if (state.keys.has("ArrowUp") || state.keys.has("w") || state.keys.has("W")) y -= 1;
  if (state.keys.has("ArrowDown") || state.keys.has("s") || state.keys.has("S")) y += 1;

  const length = Math.hypot(x, y);
  if (!length) return null;
  return { x: x / length, y: y / length };
}

function updateNodes(dt) {
  state.nodes.forEach((node) => {
    node.capture = Math.max(0, node.capture - dt * 0.28);

    if (node.active) {
      updateActiveNode(node, dt);
    }

    if (distance(state.player, node) > INTERACT_RADIUS) return;

    if (node.kind === "drill") {
      captureNode(node, dt, 1.7, "地心钻探", "汲取燃料", () => collectFuel(node));
      return;
    }

    if (node.kind === "base" && !node.active) {
      captureNode(node, dt, 1.15, "基地入侵", "召出机器人", () => activateBase(node));
      return;
    }

    if (node.kind === "energy" && !node.active) {
      captureNode(node, dt, 1.15, "能量共振", "召唤首领", () => activateEnergy(node));
      return;
    }

    if (node.kind === "ship") {
      if (state.phase === "activating") {
        setAction("飞船激活", `守住 ${Math.ceil(state.activationLeft)} 秒`, activationProgress());
        return;
      }

      if (!allMaterialsReady()) {
        node.capture = 0;
        setAction("材料检测", missingMaterialText(), 0);
        return;
      }

      captureNode(node, dt, 1.6, "材料提交", "启动返航倒计时", submitMaterials);
    }
  });
}

function updateActiveNode(node, dt) {
  if (node.kind === "base") {
    const baseEnemies = state.enemies.filter((enemy) => enemy.source === node.id);
    if (baseEnemies.length === 0) {
      node.cooldown -= dt;
      if (node.cooldown <= 0) {
        respawnNode(node);
      }
    }
  }

  if (node.kind === "energy") {
    const bossAlive = state.enemies.some((enemy) => enemy.source === node.id);
    if (!bossAlive) {
      node.cooldown -= dt;
      if (node.cooldown <= 0) {
        respawnNode(node);
      }
    }
  }
}

function captureNode(node, dt, duration, label, text, onComplete) {
  node.capture += dt;
  const progress = Math.min(100, (node.capture / duration) * 100);
  setAction(label, text, progress);
  if (node.capture >= duration) {
    node.capture = 0;
    onComplete();
  }
}

function collectFuel(node) {
  spawnDrop("fuel", 1, node.x, node.y);
  showToast("燃料采集完成");
  respawnNode(node);
}

function activateBase(node) {
  node.active = true;
  node.cooldown = 1.0;
  spawnEnemy("robot", node.x - 7, node.y + 5, { source: node.id });
  spawnEnemy("robot", node.x + 7, node.y + 4, { source: node.id });
  spawnEnemy("robot", node.x + 2, node.y - 7, { source: node.id });
  spawnEnemy("elite", node.x - 3, node.y - 9, { source: node.id });
  showToast("外星基地警戒，清理机器人");
}

function activateEnergy(node) {
  node.active = true;
  node.cooldown = 1.0;
  spawnEnemy("boss", node.x, node.y - 8, { source: node.id });
  showToast("能量首领出现");
}

function submitMaterials() {
  if (state.submitted) return;
  state.submitted = true;
  state.phase = "activating";
  state.inventory.fuel = Math.max(0, state.inventory.fuel - requirements.fuel);
  state.inventory.parts = Math.max(0, state.inventory.parts - requirements.parts);
  state.inventory.key = Math.max(0, state.inventory.key - requirements.key);
  state.activationLeft = ACTIVATION_SECONDS;
  state.activationSpawnTimer = 0.2;
  state.activationWave = 0;
  getNode("ship").active = true;
  showToast("飞船正在激活，守住倒计时");
}

function updateActivation(dt) {
  if (state.phase !== "activating") return;
  state.activationLeft -= dt;
  state.activationSpawnTimer -= dt;

  if (state.activationSpawnTimer <= 0) {
    spawnActivationWave();
    state.activationSpawnTimer = 1.6;
  }

  if (state.activationLeft <= 0 && state.running) {
    finish(true, "飞船激活完成，队伍成功返回地球。");
  }
}

function spawnActivationWave() {
  const ship = getNode("ship");
  const edges = [
    { x: 10, y: 14 },
    { x: 90, y: 18 },
    { x: 12, y: 88 },
    { x: 88, y: 86 },
  ];
  const slot = edges[state.activationWave % edges.length];
  state.activationWave += 1;
  spawnEnemy("attacker", slot.x, slot.y, { target: "ship", source: "activation" });
  if (state.activationWave % 3 === 0) {
    spawnEnemy("attacker", 100 - slot.x, Math.max(10, ship.y - 28), {
      target: "ship",
      source: "activation",
    });
  }
}

function updateEnemies(dt) {
  state.enemies.forEach((enemy) => {
    const target = enemy.target === "ship" ? getNode("ship") : state.player;
    moveEnemy(enemy, target, dt);
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);

    if (distance(enemy, state.player) <= ATTACK_RADIUS) {
      enemy.hp -= PLAYER_DPS * dt * (enemy.type === "boss" ? 0.82 : 1);
      enemy.hitFlash = 0.08;
      setAction("战斗锁定", enemy.type === "boss" ? "压制能量首领" : "压制机器人", enemyHpProgress(enemy));
    }

    const strikeRange = enemy.target === "ship" ? 7.2 : 5.4;
    if (distance(enemy, target) <= strikeRange) {
      enemy.attackTimer -= dt;
      if (enemy.attackTimer <= 0) {
        state.shield = Math.max(0, state.shield - enemy.power);
        enemy.attackTimer = enemy.attackRate;
        showToast(enemy.target === "ship" ? "飞船护盾受击" : "护盾受击");
      }
    }
  });

  const defeated = state.enemies.filter((enemy) => enemy.hp <= 0);
  defeated.forEach(defeatEnemy);
  state.enemies = state.enemies.filter((enemy) => enemy.hp > 0);
}

function moveEnemy(enemy, target, dt) {
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.1) return;
  const step = Math.min(enemy.speed * dt, dist);
  enemy.x = clamp(enemy.x + (dx / dist) * step, MAP_MIN, MAP_MAX);
  enemy.y = clamp(enemy.y + (dy / dist) * step, MAP_MIN, MAP_MAX);
}

function defeatEnemy(enemy) {
  if (enemy.type === "robot") {
    spawnDrop("parts", 1, enemy.x, enemy.y);
    showToast("获得维修零件");
  }

  if (enemy.type === "elite") {
    spawnDrop("parts", 2, enemy.x, enemy.y);
    showToast("精英掉落多个零件");
  }

  if (enemy.type === "boss") {
    spawnDrop("key", 1, enemy.x, enemy.y);
    showToast("能量钥匙已掉落");
  }
}

function spawnEnemy(type, x, y, options = {}) {
  const stats = {
    robot: { hp: 2.2, speed: 12, power: 5, attackRate: 1.15, asset: "robot" },
    elite: { hp: 4.4, speed: 9.5, power: 8, attackRate: 1.25, asset: "elite-robot" },
    boss: { hp: 9.5, speed: 7.8, power: 10, attackRate: 1.1, asset: "boss" },
    attacker: { hp: 2.0, speed: 13.5, power: 7, attackRate: 1.0, asset: "robot" },
  }[type];

  state.enemies.push({
    id: `enemy-${state.enemySeq++}`,
    type,
    x: clamp(x, MAP_MIN, MAP_MAX),
    y: clamp(y, MAP_MIN, MAP_MAX),
    hp: stats.hp,
    maxHp: stats.hp,
    speed: stats.speed,
    power: stats.power,
    attackRate: stats.attackRate,
    attackTimer: 0.15,
    hitFlash: 0,
    asset: stats.asset,
    source: options.source || "wild",
    target: options.target || "player",
  });
}

function spawnDrop(kind, count, x, y) {
  for (let index = 0; index < count; index += 1) {
    state.drops.push({
      id: `drop-${state.dropSeq++}`,
      kind,
      x: clamp(x + (index - count / 2) * 2.4, MAP_MIN, MAP_MAX),
      y: clamp(y + index * 1.6, MAP_MIN, MAP_MAX),
      value: 1,
    });
  }
}

function updateDrops(dt) {
  const nextDrops = [];
  state.drops.forEach((drop) => {
    const dx = state.player.x - drop.x;
    const dy = state.player.y - drop.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2.4) {
      state.inventory[drop.kind] = Math.min(99, state.inventory[drop.kind] + drop.value);
      return;
    }

    const step = Math.min(42 * dt, dist);
    drop.x += (dx / dist) * step;
    drop.y += (dy / dist) * step;
    nextDrops.push(drop);
  });
  state.drops = nextDrops;
}

function respawnNode(node) {
  if (node.kind === "ship") return;
  const slots = nodeSlots[node.kind];
  state.slotIndex[node.kind] = (state.slotIndex[node.kind] + 1) % slots.length;
  const next = slots[state.slotIndex[node.kind]];
  node.x = next.x;
  node.y = next.y;
  node.active = false;
  node.cooldown = 0;
  node.capture = 0;
}

function render() {
  renderEntities();
  renderPlayer();
  updateHud();
}

function renderEntities() {
  const target = getObjectiveTarget();
  els.entitiesLayer.innerHTML = "";

  state.nodes.forEach((node) => {
    const el = createEntity(`node node-${node.kind}`, node.x, node.y);
    if (target?.id === node.id) el.classList.add("is-target");
    if (node.active) el.classList.add("is-active");
    if (node.capture > 0.02) el.classList.add("is-capturing");
    if (state.submitted && node.kind !== "ship") el.classList.add("is-complete");
    el.style.setProperty("--progress", `${getNodeCaptureProgress(node)}%`);

    const progress = document.createElement("div");
    progress.className = "node-progress";
    const icon = document.createElement("div");
    icon.className = "entity-icon";
    applySprite(icon, node.asset);
    const label = document.createElement("div");
    label.className = "node-label";
    label.textContent = node.name;
    el.append(progress, icon, label);
    els.entitiesLayer.append(el);
  });

  state.enemies.forEach((enemy) => {
    const el = createEntity(`enemy enemy-${enemy.type}`, enemy.x, enemy.y);
    if (enemy.type === "elite") el.classList.add("is-elite");
    if (enemy.type === "boss") el.classList.add("is-boss");
    if (enemy.hitFlash > 0) el.classList.add("is-hit");
    const icon = document.createElement("div");
    icon.className = "entity-icon";
    applySprite(icon, enemy.asset);
    const hp = document.createElement("div");
    hp.className = "hp-bar";
    hp.innerHTML = `<i style="--hp: ${enemyHpProgress(enemy)}%"></i>`;
    el.append(icon, hp);
    els.entitiesLayer.append(el);
  });

  state.drops.forEach((drop) => {
    const el = createEntity(`drop drop-${drop.kind}`, drop.x, drop.y);
    const icon = document.createElement("div");
    icon.className = "entity-icon";
    applySprite(icon, drop.kind === "key" ? "energy-key" : drop.kind === "parts" ? "gear" : "fuel");
    el.append(icon);
    els.entitiesLayer.append(el);
  });
}

function renderPlayer() {
  els.player.style.setProperty("--x", state.player.x);
  els.player.style.setProperty("--y", state.player.y);
  if (state.moveTarget) {
    els.moveMarker.style.setProperty("--x", state.moveTarget.x);
    els.moveMarker.style.setProperty("--y", state.moveTarget.y);
    els.moveMarker.style.setProperty("--visible", "1");
  } else {
    els.moveMarker.style.setProperty("--visible", "0");
  }
}

function createEntity(className, x, y) {
  const element = document.createElement("div");
  element.className = `entity ${className}`;
  element.style.setProperty("--x", x);
  element.style.setProperty("--y", y);
  return element;
}

function updateHud() {
  const target = getObjectiveTarget();
  const dist = target ? Math.round(distance(state.player, target) * 9) : 0;
  const materialProgress = state.submitted
    ? TOTAL_REQUIRED
    : Math.min(state.inventory.fuel, requirements.fuel) +
      Math.min(state.inventory.parts, requirements.parts) +
      Math.min(state.inventory.key, requirements.key);

  els.time.textContent = String(Math.max(0, state.timeLeft));
  els.shield.textContent = `${Math.ceil(Math.max(0, state.shield))}%`;
  els.progress.textContent = `${materialProgress}/${TOTAL_REQUIRED}`;
  els.activation.textContent =
    state.phase === "activating" ? `${Math.max(0, Math.ceil(state.activationLeft))}s` : "待命";
  els.objective.textContent = objectiveText();
  els.distance.textContent = target ? `${dist}m` : "0m";
  els.actionLabel.textContent = state.action.label;
  els.actionText.textContent = state.action.text;
  els.actionFill.style.setProperty("--progress", `${state.action.progress}%`);

  setInventoryText("fuel", els.fuelCount, els.fuelRow);
  setInventoryText("parts", els.partsCount, els.partsRow);
  setInventoryText("key", els.keyCount, els.keyRow);
  updateMissionStates();
}

function setInventoryText(kind, countEl, rowEl) {
  const done = state.submitted || state.inventory[kind] >= requirements[kind];
  countEl.textContent = state.submitted ? "已交付" : `${Math.min(state.inventory[kind], 99)}/${requirements[kind]}`;
  rowEl.classList.toggle("is-done", done);
}

function updateMissionStates() {
  const current = currentMission();
  [
    [els.missionFuel, "fuel", state.submitted || state.inventory.fuel >= requirements.fuel],
    [els.missionParts, "parts", state.submitted || state.inventory.parts >= requirements.parts],
    [els.missionKey, "key", state.submitted || state.inventory.key >= requirements.key],
    [els.missionShip, "ship", state.submitted],
  ].forEach(([element, key, done]) => {
    element.classList.toggle("is-done", done);
    element.classList.toggle("is-current", current === key);
  });
}

function objectiveText() {
  if (state.phase === "activating") {
    return `守住飞船激活倒计时 ${Math.max(0, Math.ceil(state.activationLeft))} 秒`;
  }

  if (state.inventory.fuel < requirements.fuel) {
    return "前往地心钻机，占领获取燃料";
  }

  if (state.inventory.parts < requirements.parts) {
    return state.enemies.some((enemy) => enemy.source === "base")
      ? "击破机器人，回收维修零件"
      : "前往外星基地，触发机器人波次";
  }

  if (state.inventory.key < requirements.key) {
    return state.enemies.some((enemy) => enemy.source === "energy")
      ? "击败能量首领，夺取钥匙"
      : "前往能量之地，召唤首领";
  }

  return "返回飞船矩阵，提交材料";
}

function currentMission() {
  if (state.phase === "activating" || allMaterialsReady()) return "ship";
  if (state.inventory.fuel < requirements.fuel) return "fuel";
  if (state.inventory.parts < requirements.parts) return "parts";
  if (state.inventory.key < requirements.key) return "key";
  return "ship";
}

function getObjectiveTarget() {
  if (state.phase === "activating" || allMaterialsReady()) return getNode("ship");
  if (state.inventory.fuel < requirements.fuel) return getNode("drill");
  if (state.inventory.parts < requirements.parts) {
    return state.enemies.find((enemy) => enemy.source === "base") || getNode("base");
  }
  if (state.inventory.key < requirements.key) {
    return state.enemies.find((enemy) => enemy.source === "energy") || getNode("energy");
  }
  return getNode("ship");
}

function setAction(label, text, progress) {
  state.action = {
    label,
    text,
    progress: clamp(progress, 0, 100),
  };
}

function allMaterialsReady() {
  return (
    state.inventory.fuel >= requirements.fuel &&
    state.inventory.parts >= requirements.parts &&
    state.inventory.key >= requirements.key
  );
}

function missingMaterialText() {
  return Object.keys(requirements)
    .filter((kind) => state.inventory[kind] < requirements[kind])
    .map((kind) => `${materialLabels[kind]} ${state.inventory[kind]}/${requirements[kind]}`)
    .join("，");
}

function getNodeCaptureProgress(node) {
  const durations = {
    ship: 1.6,
    drill: 1.7,
    base: 1.15,
    energy: 1.15,
  };
  return Math.min(100, (node.capture / durations[node.kind]) * 100);
}

function activationProgress() {
  return ((ACTIVATION_SECONDS - state.activationLeft) / ACTIVATION_SECONDS) * 100;
}

function enemyHpProgress(enemy) {
  return Math.max(0, Math.min(100, (enemy.hp / enemy.maxHp) * 100));
}

function getNode(kind) {
  return state.nodes.find((node) => node.kind === kind);
}

function finish(won, detail) {
  if (!state.running) return;
  state.running = false;
  window.clearInterval(state.timerId);
  window.cancelAnimationFrame(state.rafId);
  els.resultTitle.textContent = won ? "成功返航" : "返航失败";
  els.resultText.textContent = detail;
  els.resultOverlay.classList.add("is-visible");
  render();
}

function hideResult() {
  els.resultOverlay.classList.remove("is-visible");
}

function showToast(text) {
  window.clearTimeout(state.toastTimer);
  els.toast.textContent = text;
  els.toast.classList.add("is-visible");
  state.toastTimer = window.setTimeout(() => {
    els.toast.classList.remove("is-visible");
  }, 1200);
}

function setTargetFromEvent(event) {
  if (!state.running) return;
  const rect = els.map.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  state.moveTarget = {
    x: clamp(x, MAP_MIN, MAP_MAX),
    y: clamp(y, MAP_MIN, MAP_MAX),
  };
  els.map.focus();
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

const movementKeys = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "w", "a", "s", "d", "W", "A", "S", "D"]);

document.addEventListener("keydown", (event) => {
  if (!movementKeys.has(event.key)) return;
  state.keys.add(event.key);
  event.preventDefault();
});

document.addEventListener("keyup", (event) => {
  if (!movementKeys.has(event.key)) return;
  state.keys.delete(event.key);
  event.preventDefault();
});

els.map.addEventListener("pointerdown", (event) => {
  state.pointerActive = true;
  setTargetFromEvent(event);
  if (els.map.setPointerCapture) {
    try {
      els.map.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can be unavailable in a few embedded browsers.
    }
  }
});

els.map.addEventListener("pointermove", (event) => {
  if (!state.pointerActive) return;
  setTargetFromEvent(event);
});

["pointerup", "pointercancel", "pointerleave"].forEach((type) => {
  els.map.addEventListener(type, () => {
    state.pointerActive = false;
  });
});

const padVectors = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

document.querySelectorAll(".pad-btn").forEach((button) => {
  button.addEventListener("pointerdown", (event) => {
    state.padVector = padVectors[event.currentTarget.dataset.dir] || { x: 0, y: 0 };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  });

  ["pointerup", "pointercancel", "pointerleave"].forEach((type) => {
    button.addEventListener(type, () => {
      state.padVector = { x: 0, y: 0 };
    });
  });
});

els.startBtn.addEventListener("click", startGame);
els.restartBtn.addEventListener("click", startGame);

loadManifest()
  .then(() => {
    resetGame();
    const demo = new URLSearchParams(window.location.search).get("demo");
    if (demo === "1") {
      window.setTimeout(startGame, 250);
    }
  })
  .catch((error) => {
    els.startOverlay.classList.add("is-visible");
    els.startOverlay.querySelector("p").textContent = error.message;
  });
