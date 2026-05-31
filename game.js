// Happy Birthday Platformer for Ly Gia Han
// Plain JS + Canvas. No external assets.

(function () {
  "use strict";

  // DOM references
  const canvas = document.getElementById("game");
  if (!canvas) return; // Exit if canvas is not present

  const ctx = canvas.getContext("2d");
  if (!ctx) return; // Exit if context is not available
  const startCard = document.getElementById("startCard");
  const startBtn = document.getElementById("startBtn");
  const startLevel2Btn = document.getElementById("startLevel2Btn");
  const winCard = document.getElementById("winCard");
  const playAgainBtn = document.getElementById("playAgainBtn");
  const startLevel2FromWinBtn = document.getElementById("startLevel2FromWinBtn");
  const heartsHud = document.getElementById("heartsHud");
  const joystick = document.getElementById("joystick");
  const joyStick = document.getElementById("joyStick");
  const jumpBtn = document.getElementById("jumpBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  const bgmEl = document.getElementById("bgm");

  // World constants
  const WORLD_WIDTH = canvas.width;   // 960
  const WORLD_HEIGHT = canvas.height; // 720 (taller)
  const GRAVITY = 0.8;
  const MOVE_SPEED = 3.2;
  const JUMP_VELOCITY = -12.5;
  const AIR_DRAG = 0.92;
  const GROUND_FRICTION = 0.8;

  // Game state
  let started = false;
  let paused = false;
  let hasWon = false;
  let usingTouch = false;

  const keys = {
    left: false,
    right: false,
    up: false,
  };

  const player = {
    x: 60,
    y: 120,
    width: 28,
    height: 36,
    velocityX: 0,
    velocityY: 0,
    onGround: false,
    color: "#0d6efd",
  };

  // WebAudio: very small procedural sounds
  let audioCtx = null;
  function ensureAudio() {
    if (audioCtx) return audioCtx;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
    return audioCtx;
  }
  function beep(type, freq, durationMs, gain = 0.05) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g).connect(ctx.destination);
    const now = ctx.currentTime;
    o.start(now);
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
    o.stop(now + durationMs / 1000);
  }
  const sfx = {
    jump: () => beep("sine", 540, 160, 0.06),
    land: () => beep("triangle", 180, 90, 0.04),
    heart: () => beep("square", 880, 120, 0.05),
    win: () => { beep("sine", 600, 160, 0.06); setTimeout(() => beep("sine", 760, 180, 0.06), 160); },
    stomp: () => { beep("square", 300, 90, 0.06); setTimeout(() => beep("square", 220, 70, 0.05), 60); },
    hurt: () => { beep("sawtooth", 160, 160, 0.06); },
    death: () => { beep("sawtooth", 300, 140, 0.07); setTimeout(() => beep("sawtooth", 180, 200, 0.06), 140); },
  };

  // Level layout: platforms, hearts, cake
  /** @type {{x:number,y:number,w:number,h:number}[]} */
  let platforms = [];
  /** @type {{x:number,y:number,collected:boolean,t:number}[]} */
  let hearts = [];
  let cake = { x: 860, y: 420, w: 46, h: 40 };
  /** @type {{x:number,y:number,w:number,h:number,vx:number,vy:number,onGround:boolean,alive:boolean,dir:number,t:number}[]} */
  let enemies = [];

  // Confetti effect for win
  /** @type {{x:number,y:number,vx:number,vy:number,color:string,life:number}[]} */
  let confetti = [];

  function resetLevel() {
    started = false;
    paused = false;
    hasWon = false;
    confetti = [];

    // Player spawn (place comfortably above ground)
    player.x = 60;
    player.y = Math.max(120, (WORLD_HEIGHT - 40) - 220);
    player.velocityX = 0;
    player.velocityY = 0;
    player.onGround = false;

    // Platforms (x, y, w, h) relative to ground
    const groundY = WORLD_HEIGHT - 40;
    platforms = [
      { x: 0, y: groundY, w: WORLD_WIDTH, h: 40 }, // ground
      { x: 120, y: groundY - 80, w: 120, h: 16 },
      { x: 280, y: groundY - 140, w: 90, h: 16 },
      { x: 400, y: groundY - 180, w: 110, h: 16 },
      { x: 560, y: groundY - 140, w: 90, h: 16 },
      { x: 700, y: groundY - 80, w: 120, h: 16 },
      { x: 820, y: groundY - 40, w: 90, h: 16 },
      { x: 500, y: groundY - 30, w: 60, h: 12 }, // tiny footer steps
      { x: 620, y: groundY - 30, w: 60, h: 12 },
    ];

    // Hearts placement
    hearts = [
      { x: 160, y: groundY - 110, collected: false, t: Math.random() * Math.PI * 2 },
      { x: 305, y: groundY - 170, collected: false, t: Math.random() * Math.PI * 2 },
      { x: 450, y: groundY - 210, collected: false, t: Math.random() * Math.PI * 2 },
      { x: 585, y: groundY - 170, collected: false, t: Math.random() * Math.PI * 2 },
      { x: 745, y: groundY - 110, collected: false, t: Math.random() * Math.PI * 2 },
      { x: 845, y: groundY - 70, collected: false, t: Math.random() * Math.PI * 2 },
    ];

    cake = { x: 880, y: groundY - 80, w: 46, h: 40 };

    // Enemies placement (goomba-like)
    const EH = 22; // enemy height
    enemies = [
      { x: 210, y: (groundY - 80) - EH, w: 26, h: EH, vx: -1.0, vy: 0, onGround: false, alive: true, dir: -1, t: Math.random() * 10 },
      { x: 420, y: (groundY - 180) - EH, w: 26, h: EH, vx: 1.1, vy: 0, onGround: false, alive: true, dir: 1, t: Math.random() * 10 },
      { x: 735, y: (groundY - 80) - EH, w: 26, h: EH, vx: -1.2, vy: 0, onGround: false, alive: true, dir: -1, t: Math.random() * 10 },
      { x: 860, y: (groundY - 40) - EH, w: 26, h: EH, vx: -1.0, vy: 0, onGround: false, alive: true, dir: -1, t: Math.random() * 10 },
    ];

    updateHud();
    showStartCard();
  }

  function updateHud() {
    const got = hearts.filter((h) => h.collected).length;
    heartsHud.textContent = `${got}/${hearts.length}`;
  }

  // Input handling
  function setKey(e, isDown) {
    const key = e.key;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "Spacebar"].includes(key)) {
      e.preventDefault();
    }
    switch (key) {
      case "ArrowLeft":
      case "a":
      case "A":
        keys.left = isDown;
        break;
      case "ArrowRight":
      case "d":
      case "D":
        keys.right = isDown;
        break;
      case "ArrowUp":
      case "w":
      case "W":
      case " ": // Space
        keys.up = isDown;
        break;
      case "p":
      case "P":
        if (isDown && started && !hasWon) paused = !paused;
        break;
      case "r":
      case "R":
        if (isDown) {
          hideWinCard();
          resetLevel();
        }
        break;
      case "Enter":
        if (isDown && !started) beginGame();
        break;
      default:
        break;
    }
  }

  document.addEventListener("keydown", (e) => setKey(e, true));
  document.addEventListener("keyup", (e) => setKey(e, false));

  // Touch / mobile controls
  function pointerPos(e) {
    const t = (e.touches && e.touches[0]) || e.changedTouches && e.changedTouches[0] || e;
    return { x: t.clientX, y: t.clientY };
  }
  function setupJoystick() {
    if (!joystick || !joyStick) return;
    const rect = () => joystick.getBoundingClientRect();
    let active = false;
    let activePointerId = null;
    let activeTouchId = null;
    let center = { x: 0, y: 0 };

    const maxRadius = 56;

    function start(e) {
      usingTouch = true;
      active = true;
      if (e.pointerId != null) {
        activePointerId = e.pointerId;
        try { joystick.setPointerCapture && joystick.setPointerCapture(activePointerId); } catch {}
      } else if (e.touches && e.touches[0]) {
        activeTouchId = e.touches[0].identifier;
      }
      const r = rect();
      center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      move(e);
    }
    function move(e) {
      if (!active) return;
      if (e.pointerId != null && activePointerId !== e.pointerId) return;
      let p = null;
      if (e.changedTouches) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === activeTouchId) { p = { x: t.clientX, y: t.clientY }; break; }
        }
        if (!p) return;
      } else {
        p = pointerPos(e);
      }
      const dx = p.x - center.x;
      const dy = p.y - center.y;
      const len = Math.hypot(dx, dy) || 1;
      const clamped = Math.min(maxRadius, len);
      const nx = (dx / len) * clamped;
      const ny = (dy / len) * clamped;
      joyStick.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`;
      const horiz = dx / maxRadius;
      keys.left = horiz < -0.2;
      keys.right = horiz > 0.2;
    }
    function end(e) {
      if (!active) return;
      if (e && e.pointerId != null && activePointerId !== e.pointerId) return;
      if (e && e.changedTouches && activeTouchId != null) {
        let relevant = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === activeTouchId) { relevant = true; break; }
        }
        if (!relevant) return;
      }
      active = false;
      activePointerId = null;
      activeTouchId = null;
      joyStick.style.transform = "translate(-50%, -50%)";
      keys.left = false;
      keys.right = false;
    }

    joystick.addEventListener("pointerdown", start);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    joystick.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", end);
  }

  function setupButtons() {
    if (jumpBtn) {
      const press = () => { usingTouch = true; keys.up = true; };
      const release = () => { keys.up = false; };
      jumpBtn.addEventListener("pointerdown", press);
      jumpBtn.addEventListener("pointerup", release);
      jumpBtn.addEventListener("pointerleave", release);
      jumpBtn.addEventListener("touchstart", press, { passive: true });
      jumpBtn.addEventListener("touchend", release);
    }
    if (pauseBtn) {
      const toggle = () => { usingTouch = true; if (started && !hasWon) paused = !paused; };
      pauseBtn.addEventListener("click", toggle);
      pauseBtn.addEventListener("touchend", toggle);
    }
    if (restartBtn) {
      const doRestart = () => { usingTouch = true; hideWinCard(); resetLevel(); };
      restartBtn.addEventListener("click", doRestart);
      restartBtn.addEventListener("touchend", doRestart);
    }
  }

  startBtn.addEventListener("click", beginGame);
  if (startLevel2Btn) startLevel2Btn.addEventListener("click", () => {
    if (typeof window.startLevel2 === "function") {
      paused = true; // stop physics in level 1
      started = false;
      hideStartCard();
      window.startLevel2();
    }
  });
  playAgainBtn.addEventListener("click", () => {
    hideWinCard();
    resetLevel();
  });
  if (startLevel2FromWinBtn) startLevel2FromWinBtn.addEventListener("click", () => {
    if (typeof window.startLevel2 === "function") {
      hideWinCard();
      paused = true;
      started = false;
      window.startLevel2();
    }
  });

  function showStartCard() {
    startCard.hidden = false;
  }
  function hideStartCard() {
    startCard.hidden = true;
  }
  function showWinCard() {
    winCard.hidden = false;
  }
  function hideWinCard() {
    winCard.hidden = true;
  }

  function beginGame() {
    started = true;
    paused = false;
    hideStartCard();
    // Start bgm after first user interaction
    startBgm();
  }

  // Physics helpers
  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function applyPhysics() {
    const prevY = player.y;
    // Horizontal movement intent
    if (keys.left && !keys.right) {
      player.velocityX -= 0.6;
    } else if (keys.right && !keys.left) {
      player.velocityX += 0.6;
    } else {
      // No input — friction or air drag
      player.velocityX *= player.onGround ? GROUND_FRICTION : AIR_DRAG;
      if (Math.abs(player.velocityX) < 0.05) player.velocityX = 0;
    }

    // Clamp top speed
    if (player.velocityX > MOVE_SPEED) player.velocityX = MOVE_SPEED;
    if (player.velocityX < -MOVE_SPEED) player.velocityX = -MOVE_SPEED;

    // Jump
    if (keys.up && player.onGround) {
      player.velocityY = JUMP_VELOCITY;
      player.onGround = false;
      sfx.jump();
    }

    // Gravity
    player.velocityY += GRAVITY;

    // Integrate X with collision
    player.x += player.velocityX;
    for (const p of platforms) {
      if (
        rectsOverlap(
          player.x,
          player.y,
          player.width,
          player.height,
          p.x,
          p.y,
          p.w,
          p.h
        )
      ) {
        if (player.velocityX > 0) {
          player.x = p.x - player.width;
        } else if (player.velocityX < 0) {
          player.x = p.x + p.w;
        }
        player.velocityX = 0;
      }
    }

    // Integrate Y with collision
    player.y += player.velocityY;
    player.onGround = false;
    for (const p of platforms) {
      if (
        rectsOverlap(
          player.x,
          player.y,
          player.width,
          player.height,
          p.x,
          p.y,
          p.w,
          p.h
        )
      ) {
        if (player.velocityY > 0) {
          player.y = p.y - player.height;
          player.velocityY = 0;
          player.onGround = true;
          if (Math.abs(player.velocityY) < 0.01) sfx.land();
        } else if (player.velocityY < 0) {
          player.y = p.y + p.h;
          player.velocityY = 0;
        }
      }
    }

    // Keep within world bounds; if falling below, respawn
    if (player.y > WORLD_HEIGHT + 200) {
      // Respawn with no penalty besides resetting position
      sfx.death && sfx.death();
      player.x = 60;
      player.y = 120;
      player.velocityX = 0;
      player.velocityY = 0;
    }
    if (player.x < -40) player.x = -40;
    if (player.x + player.width > WORLD_WIDTH + 40) player.x = WORLD_WIDTH + 40 - player.width;

    // Heart collection
    for (const h of hearts) {
      if (!h.collected) {
        const size = 18;
        if (rectsOverlap(player.x, player.y, player.width, player.height, h.x - size / 2, h.y - size / 2, size, size)) {
          h.collected = true;
          updateHud();
          sfx.heart();
        }
      }
    }

    // Enemies step and collisions
    for (const e of enemies) {
      if (!e.alive) continue;
      // Horizontal intent from vx
      e.x += e.vx;
      for (const p of platforms) {
        if (rectsOverlap(e.x, e.y, e.w, e.h, p.x, p.y, p.w, p.h)) {
          if (e.vx > 0) e.x = p.x - e.w; else if (e.vx < 0) e.x = p.x + p.w;
          e.vx *= -1; // bounce back
          e.dir = Math.sign(e.vx) || e.dir;
        }
      }
      // Gravity
      e.vy += GRAVITY * 0.9;
      e.y += e.vy;
      e.onGround = false;
      for (const p of platforms) {
        if (rectsOverlap(e.x, e.y, e.w, e.h, p.x, p.y, p.w, p.h)) {
          if (e.vy > 0) {
            e.y = p.y - e.h;
            e.vy = 0;
            e.onGround = true;
          } else if (e.vy < 0) {
            e.y = p.y + p.h;
            e.vy = 0;
          }
        }
      }
      // Keep within world
      if (e.x < -60) { e.x = -60; e.vx *= -1; }
      if (e.x + e.w > WORLD_WIDTH + 60) { e.x = WORLD_WIDTH + 60 - e.w; e.vx *= -1; }
      e.t += 0.1;
    }

    // Player vs enemies
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      if (rectsOverlap(player.x, player.y, player.width, player.height, e.x, e.y, e.w, e.h)) {
        const stomping = player.velocityY > 0 && prevY + player.height <= e.y + 2;
        if (stomping) {
          // Stomp enemy
          e.alive = false;
          sfx.stomp && sfx.stomp();
          player.velocityY = JUMP_VELOCITY * 0.6;
        } else {
          // Hurt player -> respawn
          sfx.death && sfx.death();
          player.x = 60;
          player.y = 120;
          player.velocityX = 0;
          player.velocityY = 0;
        }
      }
    }

    // Win condition
    const allCollected = hearts.every((h) => h.collected);
    if (
      allCollected &&
      rectsOverlap(player.x, player.y, player.width, player.height, cake.x, cake.y, cake.w, cake.h)
    ) {
      triggerWin();
    }
  }

  function triggerWin() {
    if (hasWon) return;
    hasWon = true;
    paused = false;
    spawnConfetti(180);
    sfx.win();
    setTimeout(showWinCard, 600);
  }

  function spawnConfetti(n) {
    for (let i = 0; i < n; i++) {
      confetti.push({
        x: WORLD_WIDTH / 2 + (Math.random() - 0.5) * 200,
        y: 80 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 6,
        vy: -Math.random() * 4 - 2,
        color: randomCandyColor(),
        life: 90 + Math.random() * 60,
      });
    }
  }

  function randomCandyColor() {
    const palette = ["#ff4fa3", "#ffb703", "#06d6a0", "#5d5fef", "#ef476f", "#ffd166"];
    return palette[(Math.random() * palette.length) | 0];
  }

  // Drawing helpers
  function clear() {
    // Sky gradient
    const g = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    g.addColorStop(0, "#cfe9ff");
    g.addColorStop(1, "#fdf4ff");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Decorative clouds
    drawCloud(110, 90, 1.0);
    drawCloud(380, 70, 0.8);
    drawCloud(720, 120, 1.2);
  }

  function drawCloud(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    roundedCircle(0, 0, 22);
    roundedCircle(18, 4, 18);
    roundedCircle(-18, 6, 16);
    ctx.restore();
  }

  function roundedCircle(x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlatform(p) {
    ctx.fillStyle = "#7cc36f";
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.fillStyle = "#6a994e";
    ctx.fillRect(p.x, p.y + p.h - 5, p.w, 5);
  }

  function drawPlayer() {
    // Body
    ctx.fillStyle = player.color;
    ctx.fillRect(player.x, player.y, player.width, player.height);
    // Face
    ctx.fillStyle = "#fff";
    ctx.fillRect(player.x + 6, player.y + 8, player.width - 12, 10);
    // Eyes
    ctx.fillStyle = "#222";
    ctx.fillRect(player.x + 10, player.y + 10, 3, 3);
    ctx.fillRect(player.x + player.width - 13, player.y + 10, 3, 3);
    // Feet
    ctx.fillStyle = "#093a9c";
    ctx.fillRect(player.x + 2, player.y + player.height - 5, 8, 5);
    ctx.fillRect(player.x + player.width - 10, player.y + player.height - 5, 8, 5);
  }

  function drawHeart(x, y, t, dim = 1.0) {
    const pulse = 1 + Math.sin(t) * 0.08;
    const size = 10 * pulse * dim;
    ctx.save();
    ctx.translate(x, y - Math.sin(t * 2) * 2);
    ctx.fillStyle = "#ff4fa3";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-size, -size, -size * 1.6, size * 0.2, 0, size);
    ctx.bezierCurveTo(size * 1.6, size * 0.2, size, -size, 0, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawCake() {
    const { x, y, w, h } = cake;
    // Plate
    ctx.fillStyle = "#e0e7ff";
    ctx.fillRect(x - 6, y + h - 6, w + 12, 6);
    // Cake base
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(x, y + 10, w, h - 10);
    // Frosting
    ctx.fillStyle = "#ff8fab";
    ctx.fillRect(x, y, w, 16);
    // Candle
    ctx.fillStyle = "#5d5fef";
    ctx.fillRect(x + w / 2 - 3, y - 16, 6, 16);
    // Flame
    ctx.fillStyle = "#ffb703";
    ctx.beginPath();
    ctx.arc(x + w / 2, y - 18, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemy(e) {
    // Simple goomba-like: body + feet + eyes
    const { x, y, w, h, t } = e;
    // Feet
    ctx.fillStyle = "#7f4f24";
    ctx.fillRect(x + 3, y + h - 4, 8, 4);
    ctx.fillRect(x + w - 11, y + h - 4, 8, 4);
    // Body
    ctx.fillStyle = "#a47148";
    ctx.fillRect(x, y + 4, w, h - 8);
    // Cap (rounded)
    ctx.fillStyle = "#9c6644";
    ctx.beginPath();
    ctx.arc(x + w / 2, y + 8, w / 2, Math.PI, 0);
    ctx.fill();
    // Eyes
    ctx.fillStyle = "#000";
    const blink = (Math.sin(t) > 0.95) ? 0 : 3;
    ctx.fillRect(x + 7, y + 10, 3, blink);
    ctx.fillRect(x + w - 10, y + 10, 3, blink);
  }

  function drawConfetti() {
    for (const c of confetti) {
      ctx.fillStyle = c.color;
      ctx.fillRect(c.x, c.y, 3, 6);
    }
  }

  function updateConfetti() {
    for (const c of confetti) {
      c.x += c.vx;
      c.y += c.vy;
      c.vy += 0.2;
      c.life -= 1;
    }
    confetti = confetti.filter((c) => c.life > 0 && c.y < WORLD_HEIGHT + 20);
  }

  function drawHudHearts() {
    // Also reflect in DOM HUD text already updated
    const got = hearts.filter((h) => h.collected).length;
    const total = hearts.length;
    const baseX = 18;
    const baseY = 22;
    for (let i = 0; i < total; i++) {
      const t = performance.now() / 400 + i * 0.6;
      drawHeart(baseX + i * 18, baseY, t, i < got ? 1.05 : 0.8);
      if (i >= got) {
        // Stroke outline for remaining hearts
        ctx.strokeStyle = "rgba(0,0,0,0.15)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(baseX + i * 18, baseY, 8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function render() {
    clear();

    // Platforms
    for (const p of platforms) drawPlatform(p);

    // Enemies
    for (const e of enemies) if (e.alive) drawEnemy(e);

    // Hearts
    for (const h of hearts) {
      h.t += 0.08;
      if (!h.collected) drawHeart(h.x, h.y, h.t);
    }

    // Cake
    drawCake();

    // Player
    drawPlayer();

    // HUD hearts row
    drawHudHearts();

    // Confetti on win
    if (hasWon) drawConfetti();
  }

  function tick() {
    if (!paused && started && !hasWon) {
      applyPhysics();
    }
    if (hasWon) updateConfetti();
    render();
    requestAnimationFrame(tick);
  }

  // Background music management
  function startBgm() {
    if (!bgmEl) return;
    try {
      bgmEl.loop = true;
      bgmEl.volume = 0.25;
      const playPromise = bgmEl.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise.catch(() => {/* ignored until subsequent user interaction */});
      }
    } catch {}
  }
  function pauseBgm() {
    if (!bgmEl) return;
    try { bgmEl.pause(); } catch {}
  }
  function resumeBgm() {
    if (!bgmEl) return;
    try { if (paused === false) startBgm(); } catch {}
  }

  // Sync BGM with pause/unpause and UI buttons
  document.addEventListener("keydown", (e) => {
    if ((e.key === "p" || e.key === "P") && started && !hasWon) {
      setTimeout(() => { if (paused) pauseBgm(); else startBgm(); }, 0);
    }
  });
  if (pauseBtn) pauseBtn.addEventListener("click", () => { setTimeout(() => { if (paused) pauseBgm(); else startBgm(); }, 0); });
  // Listen for Level 2 pause state to sync music
  document.addEventListener("level2PauseChanged", (ev) => {
    try {
      const paused2 = ev && ev.detail && ev.detail.paused;
      if (paused2) pauseBgm(); else startBgm();
    } catch {}
  });
  // Also ensure bgm kicks in on first touch/click anywhere
  window.addEventListener("pointerdown", () => startBgm(), { once: true });
  window.addEventListener("touchstart", () => startBgm(), { once: true, passive: true });

  // Initialize
  resetLevel();
  setupJoystick();
  setupButtons();
  tick();
})();


