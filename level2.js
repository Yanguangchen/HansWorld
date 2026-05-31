(function(){
  "use strict";

  // Level 2: Dino-Run style endless runner
  const canvas = document.getElementById("game");
  if (!canvas) {
    // Define empty public API if canvas is missing to avoid errors elsewhere
    window.startLevel2 = () => { console.warn("Level 2 canvas not found"); };
    window.stopLevel2 = () => {};
    return;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const WORLD_WIDTH = canvas.width;
  const WORLD_HEIGHT = canvas.height;

  let active = false;
  let paused = false;
  let started = false;

  const player = {
    x: 100,
    y: 0,
    w: 36,
    h: 44,
    vx: 0,
    vy: 0,
    onGround: false,
    step: 0,
  };

  const GRAVITY = 0.9;
  const JUMP_V = -14;
  const GROUND_Y = WORLD_HEIGHT - 60;

  /** @type {{x:number,y:number,w:number,h:number,speed:number,passed:boolean,type:'cactus'|'bird'}[]} */
  let obstacles = [];
  let spawnTimer = 0;
  let score = 0;
  let hiScore = 0;

  // Controls integration (reuse existing listeners through global state)
  const keys = { up: false };
  // Hook existing UI controls
  const joystick = document.getElementById("joystick");
  const joyStick = document.getElementById("joyStick");
  const jumpBtn = document.getElementById("jumpBtn");
  const pauseBtn = document.getElementById("pauseBtn");
  const restartBtn = document.getElementById("restartBtn");
  function onKey(e, down) {
    if (["ArrowUp", "w", "W", " "].includes(e.key)) {
      e.preventDefault();
      keys.up = down;
    }
    if ((e.key === "p" || e.key === "P") && started) { paused = !paused; emitPause(); }
    if ((e.key === "r" || e.key === "R")) reset();
  }

  function bind() {
    document.addEventListener("keydown", kd);
    document.addEventListener("keyup", ku);
    // Jump button
    if (jumpBtn) {
      const press = () => { keys.up = true; };
      const release = () => { keys.up = false; };
      jumpBtn.addEventListener("pointerdown", press);
      jumpBtn.addEventListener("pointerup", release);
      jumpBtn.addEventListener("pointerleave", release);
      jumpBtn.addEventListener("touchstart", press, { passive: true });
      jumpBtn.addEventListener("touchend", release);
    }
    // Pause / Restart buttons
    if (pauseBtn) pauseBtn.addEventListener("click", () => { if (active) { paused = !paused; emitPause(); } });
    if (restartBtn) restartBtn.addEventListener("click", () => { if (active) reset(); });
    // Joystick: treat press/move upward as jump; simple tap jumps
    if (joystick && joyStick) {
      const rect = () => joystick.getBoundingClientRect();
      let activePtr = false;
      let center = { x: 0, y: 0 };
      const maxRadius = 56;
      function start(e){ activePtr = true; const r = rect(); center = { x: r.left + r.width/2, y: r.top + r.height/2 }; keys.up = true; move(e); }
      function move(e){ if (!activePtr) return; const t = (e.touches && e.touches[0]) || e.changedTouches && e.changedTouches[0] || e; const dx = t.clientX - center.x; const dy = t.clientY - center.y; const len = Math.hypot(dx, dy) || 1; const clamped = Math.min(len, maxRadius); const nx = (dx/len) * clamped; const ny = (dy/len) * clamped; joyStick.style.transform = `translate(calc(-50% + ${nx}px), calc(-50% + ${ny}px))`; if (ny < -14) keys.up = true; }
      function end(){ activePtr = false; joyStick.style.transform = "translate(-50%, -50%)"; keys.up = false; }
      joystick.addEventListener("pointerdown", start);
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      joystick.addEventListener("touchstart", start, { passive: true });
      window.addEventListener("touchmove", move, { passive: true });
      window.addEventListener("touchend", end);
    }
  }
  function unbind() {
    document.removeEventListener("keydown", kd);
    document.removeEventListener("keyup", ku);
    // Note: we intentionally do not remove UI listeners here to keep global buttons working across levels.
  }
  function kd(e){ onKey(e, true); }
  function ku(e){ onKey(e, false); }

  // Simple sfx using existing AudioContext if present
  function sfxJump(){ try{ window.__sfx_beep && window.__sfx_beep("sine", 720, 120, 0.05);}catch{}}
  function sfxHit(){ try{ window.__sfx_beep && window.__sfx_beep("sawtooth", 180, 220, 0.08);}catch{}}
  function exposeBeep(){
    // Bridge to level1's beep if available
    if (!window.__sfx_beep) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      try {
        const ctx = new Ctx();
        window.__sfx_beep = (type,freq,dur,gain)=>{
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = type; o.frequency.value = freq; g.gain.value = gain || 0.05;
          o.connect(g).connect(ctx.destination);
          const now = ctx.currentTime; o.start(now);
          g.gain.setValueAtTime(g.gain.value, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + dur/1000);
          o.stop(now + dur/1000);
        };
      } catch {}
    }
  }

  function reset(){
    started = true;
    paused = false;
    player.x = 100; player.y = GROUND_Y - player.h; player.vx = 0; player.vy = 0; player.onGround = true;
    player.step = 0;
    obstacles = [];
    spawnTimer = 0;
    score = 0;
  }

  function update(){
    if (!active || paused || !started) return;
    // Jump (edge-trigger)
    if (keys.up && player.onGround){ player.vy = JUMP_V; player.onGround = false; sfxJump(); }
    // Gravity
    player.vy += GRAVITY;
    player.y += player.vy;
    if (player.y + player.h >= GROUND_Y){ player.y = GROUND_Y - player.h; player.vy = 0; if (!player.onGround) player.step = 0; player.onGround = true; }

    // Spawn obstacles
    spawnTimer -= 1;
    if (spawnTimer <= 0){
      const speed = 6 + Math.random()*3 + Math.min(6, score/300);
      const type = Math.random() < 0.75 ? 'cactus' : 'bird';
      if (type === 'cactus') {
        const size = 26 + Math.random()*30;
        obstacles.push({ x: WORLD_WIDTH + 30, y: GROUND_Y - size, w: size*0.7, h: size, speed, passed: false, type });
      } else {
        const size = 24 + Math.random()*18;
        const y = GROUND_Y - (size + 60 + Math.random()*40);
        obstacles.push({ x: WORLD_WIDTH + 30, y, w: size*1.2, h: size*0.8, speed: speed+1.5, passed: false, type });
      }
      spawnTimer = 48 + Math.random()*72;
    }

    // Move obstacles
    for (const o of obstacles){ o.x -= o.speed; }
    obstacles = obstacles.filter(o => o.x + o.w > -40);

    // Score and collisions
    for (const o of obstacles){
      if (!o.passed && o.x + o.w < player.x){ o.passed = true; score += 10; hiScore = Math.max(hiScore, score); }
      if (rectsOverlap(player.x, player.y, player.w, player.h, o.x, o.y, o.w, o.h)) {
        sfxHit();
        reset();
        return;
      }
    }
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh){
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function render(){
    if (!active) return;
    // background
    const g = ctx.createLinearGradient(0,0,0,WORLD_HEIGHT);
    g.addColorStop(0, "#f6fff8"); g.addColorStop(1, "#eaf4f4");
    ctx.fillStyle = g; ctx.fillRect(0,0,WORLD_WIDTH,WORLD_HEIGHT);
    // ground line
    ctx.fillStyle = "#95d5b2"; ctx.fillRect(0, GROUND_Y, WORLD_WIDTH, 6);
    // player (more detailed)
    drawRunner(player);
    // obstacles (varied)
    for (const o of obstacles){ drawObstacle(o); }
    // HUD
    ctx.fillStyle = "#222";
    ctx.font = "20px Quicksand, sans-serif";
    ctx.fillText(`Score: ${score}  Best: ${hiScore}`, 14, 28);
    if (!started) { ctx.fillText("Tap or press Enter to start", 14, 56); }
    if (paused) { ctx.fillText("Paused", 14, 84); }
  }

  function tick(){
    if (!active) return; // do not animate when not active
    if (!paused && started) update();
    render();
    requestAnimationFrame(tick);
  }

  function start(){
    if (active) return;
    active = true; exposeBeep(); bind(); reset(); tick();
  }
  function stop(){ active = false; unbind(); }

  function emitPause(){
    const ev = new CustomEvent("level2PauseChanged", { detail: { paused } });
    document.dispatchEvent(ev);
  }

  // Public API
  window.startLevel2 = () => { start(); };
  window.stopLevel2 = () => { stop(); };

  // Drawing helpers for more complex visuals
  function drawRunner(p){
    // Step animation
    if (p.onGround) p.step = (p.step + 0.25) % (Math.PI*2);
    const legOffset = Math.sin(p.step) * 3;
    // Shadow
    ctx.fillStyle = "rgba(0,0,0,0.1)";
    ctx.beginPath(); ctx.ellipse(p.x + p.w/2, GROUND_Y + 3, p.w*0.5, 4, 0, 0, Math.PI*2); ctx.fill();
    // Body
    ctx.fillStyle = "#0d6efd";
    ctx.fillRect(p.x+6, p.y+8, p.w-12, p.h-12);
    // Head
    ctx.fillStyle = "#5d5fef";
    ctx.fillRect(p.x+4, p.y, p.w-8, 18);
    // Face stripe
    ctx.fillStyle = "#fff";
    ctx.fillRect(p.x+8, p.y+4, p.w-16, 6);
    // Eyes
    ctx.fillStyle = "#222";
    ctx.fillRect(p.x+10, p.y+5, 3, 3);
    ctx.fillRect(p.x+p.w-13, p.y+5, 3, 3);
    // Legs
    ctx.fillStyle = "#0b4ed8";
    ctx.fillRect(p.x+6, p.y+p.h-8, 8, 8 + legOffset);
    ctx.fillRect(p.x+p.w-14, p.y+p.h-8, 8, 8 - legOffset);
    // Arms
    ctx.fillStyle = "#3b82f6";
    ctx.fillRect(p.x-2, p.y+18, 6, 10);
    ctx.fillRect(p.x+p.w-4, p.y+18, 6, 10);
  }

  function drawObstacle(o){
    if (o.type === 'cactus') {
      // Base
      ctx.fillStyle = "#2a9d8f";
      ctx.fillRect(o.x, o.y, o.w, o.h);
      // Arms
      ctx.fillRect(o.x - o.w*0.4, o.y + o.h*0.3, o.w*0.3, o.h*0.18);
      ctx.fillRect(o.x + o.w, o.y + o.h*0.5, o.w*0.3, o.h*0.18);
      // Needles (dots)
      ctx.fillStyle = "#1f776e";
      for (let i=0;i<5;i++){ ctx.fillRect(o.x + (i%3)*(o.w/3), o.y + (i*o.h/6), 2, 2); }
    } else {
      // Bird: body + wings flapping
      const flap = Math.sin(Date.now()/120) * 6;
      ctx.fillStyle = "#8d99ae";
      ctx.fillRect(o.x, o.y + 6, o.w, o.h - 12);
      // head
      ctx.fillRect(o.x + o.w - 8, o.y, 10, 10);
      // beak
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(o.x + o.w + 2, o.y + 4, 8, 4);
      // wings
      ctx.fillStyle = "#6c757d";
      ctx.fillRect(o.x + 4, o.y - flap, 10, 6);
      ctx.fillRect(o.x + 14, o.y + flap, 10, 6);
    }
  }
})();


