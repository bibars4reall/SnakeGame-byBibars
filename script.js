(() => {
  "use strict";

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const skyCanvas = document.getElementById("particleField");
  const skyContext = skyCanvas.getContext("2d");
  const frame = document.getElementById("boardFrame");
  const scoreValue = document.getElementById("scoreValue");
  const bestValue = document.getElementById("bestValue");
  const levelValue = document.getElementById("levelValue");
  const speedLabel = document.getElementById("speedLabel");
  const finalScore = document.getElementById("finalScore");
  const soundButton = document.getElementById("soundButton");
  const soundState = document.getElementById("soundState");
  const screens = {
    start: document.getElementById("startScreen"),
    countdown: document.getElementById("countdownScreen"),
    pause: document.getElementById("pauseScreen"),
    over: document.getElementById("gameOverScreen")
  };
  const GRID = 24;
  const CELL = 600 / GRID;
  const STEP_MS = 138;
  const DIRECTIONS = {
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 }
  };

  let snake;
  let previousSnake;
  let direction;
  let nextDirection;
  let apple;
  let score = 0;
  let best = readBest();
  let status = "ready";
  let soundOn = true;
  let lastTime = 0;
  let accumulator = 0;
  let applePhase = 0;
  let audioContext;
  let musicBus;
  let musicTimer = null;
  let musicStep = 0;
  let particles = [];
  let confetti = [];
  let stars = [];
  let countdownTimer;
  let shakeTimer;

  bestValue.textContent = pad(best);
  resetSnake();
  fitCanvas();
  fitSky();
  window.addEventListener("resize", () => {
    fitCanvas();
    fitSky();
  });
  window.addEventListener("keydown", handleKey);
  document.getElementById("startButton").addEventListener("click", beginCountdown);
  document.getElementById("resumeButton").addEventListener("click", resumeGame);
  document.getElementById("restartButton").addEventListener("click", beginCountdown);
  soundButton.addEventListener("click", toggleSound);
  document.querySelectorAll(".direction-button").forEach(button => {
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      steer(button.dataset.direction);
    });
  });
  requestAnimationFrame(loop);

  function readBest() {
    try {
      return Number(localStorage.getItem("bibars-snake-best")) || 0;
    } catch (error) {
      console.warn("High scores are unavailable in this browser.", error);
      return 0;
    }
  }

  function saveBest() {
    try {
      localStorage.setItem("bibars-snake-best", String(best));
    } catch (error) {
      console.warn("Could not save the high score.", error);
    }
  }

  function pad(value) {
    return String(value).padStart(3, "0");
  }

  function resetSnake() {
    snake = [{ x: 8, y: 12 }, { x: 7, y: 12 }, { x: 6, y: 12 }];
    previousSnake = snake.map(segment => ({ ...segment }));
    direction = { ...DIRECTIONS.right };
    nextDirection = { ...DIRECTIONS.right };
    score = 0;
    updateHud();
    placeApple();
  }

  function fitCanvas() {
    const rect = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * pixelRatio);
    canvas.height = Math.round(rect.height * pixelRatio);
    ctx.setTransform(canvas.width / 600, 0, 0, canvas.height / 600, 0, 0);
    draw();
  }

  function fitSky() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    skyCanvas.width = Math.round(window.innerWidth * pixelRatio);
    skyCanvas.height = Math.round(window.innerHeight * pixelRatio);
    skyContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    stars = Array.from({ length: Math.min(150, Math.round(window.innerWidth * window.innerHeight / 9500)) }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      radius: .35 + Math.random() * 1.05,
      alpha: .2 + Math.random() * .55,
      phase: Math.random() * Math.PI * 2,
      drift: 2 + Math.random() * 7
    }));
  }

  function updateHud() {
    scoreValue.textContent = pad(score);
    bestValue.textContent = pad(best);
    const level = Math.floor(score / 5) + 1;
    levelValue.textContent = `LVL ${String(level).padStart(2, "0")}`;
    speedLabel.innerHTML = `SPEED <b>${String(level).padStart(2, "0")}</b>`;
  }

  function showScreen(name) {
    Object.entries(screens).forEach(([key, element]) => element.classList.toggle("hidden", key !== name));
  }

  function beginCountdown() {
    clearInterval(countdownTimer);
    resetSnake();
    status = "countdown";
    if (soundOn) startMusic();
    showScreen("countdown");
    let count = 3;
    const countElement = document.getElementById("countdownValue");
    countElement.textContent = count;
    countdownTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        countElement.textContent = count;
        countElement.style.animation = "none";
        void countElement.offsetWidth;
        countElement.style.animation = "";
      } else if (count === 0) {
        countElement.textContent = "GO";
        countElement.style.animation = "none";
        void countElement.offsetWidth;
        countElement.style.animation = "";
      } else {
        clearInterval(countdownTimer);
        status = "playing";
        accumulator = 0;
        showScreen(null);
      }
    }, 750);
  }

  function pauseGame() {
    if (status !== "playing") return;
    status = "paused";
    stopMusic();
    showScreen("pause");
  }

  function resumeGame() {
    if (status !== "paused") return;
    status = "playing";
    accumulator = 0;
    if (soundOn) startMusic();
    showScreen(null);
  }

  function handleKey(event) {
    const key = event.key.toLowerCase();
    const controls = {
      arrowup: "up", w: "up",
      arrowdown: "down", s: "down",
      arrowleft: "left", a: "left",
      arrowright: "right", d: "right"
    };

    if (controls[key]) {
      event.preventDefault();
      steer(controls[key]);
    } else if (key === "p" || key === "escape") {
      if (status === "playing") pauseGame();
      else if (status === "paused") resumeGame();
    } else if (key === "r") {
      beginCountdown();
    } else if (key === "enter" && (status === "ready" || status === "over")) {
      beginCountdown();
    } else if (key === "enter" && status === "paused") {
      resumeGame();
    }
  }

  function steer(name) {
    const requested = DIRECTIONS[name];
    if (!requested || status === "over" || status === "ready") return;
    if (requested.x === -direction.x && requested.y === -direction.y) return;
    nextDirection = { ...requested };
  }

  function placeApple() {
    const available = [];
    for (let y = 1; y < GRID - 1; y += 1) {
      for (let x = 1; x < GRID - 1; x += 1) {
        if (!snake.some(segment => segment.x === x && segment.y === y)) available.push({ x, y });
      }
    }
    if (available.length) apple = available[Math.floor(Math.random() * available.length)];
  }

  function step() {
    previousSnake = snake.map(segment => ({ ...segment }));
    direction = { ...nextDirection };
    const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
    const willEat = head.x === apple.x && head.y === apple.y;
    const body = willEat ? snake : snake.slice(0, -1);

    if (head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID ||
        body.some(segment => segment.x === head.x && segment.y === head.y)) {
      endGame();
      return;
    }

    snake.unshift(head);
    if (willEat) {
      score += 1;
      playCollectSound();
      burstAt(apple.x * CELL + CELL / 2, apple.y * CELL + CELL / 2, 22);
      if (score > best) {
        best = score;
        saveBest();
      }
      updateHud();
      placeApple();
      if (score % 5 === 0) makeConfetti();
    } else {
      snake.pop();
    }
  }

  function endGame() {
    status = "over";
    stopMusic();
    finalScore.textContent = score;
    showScreen("over");
    frame.classList.remove("shake");
    void frame.offsetWidth;
    frame.classList.add("shake");
    clearTimeout(shakeTimer);
    shakeTimer = setTimeout(() => frame.classList.remove("shake"), 400);
    burstAt(snake[0].x * CELL + CELL / 2, snake[0].y * CELL + CELL / 2, 30, "#ff5abf");
  }

  function loop(now) {
    const delta = Math.min(now - (lastTime || now), 80);
    lastTime = now;
    applePhase += delta / 1000;
    if (status === "playing") {
      accumulator += delta;
      const interval = Math.max(62, STEP_MS - (Math.floor(score / 5) * 12));
      while (accumulator >= interval && status === "playing") {
        accumulator -= interval;
        step();
      }
    }
    updateParticles(delta);
    draw();
    drawSky(delta);
    requestAnimationFrame(loop);
  }

  function drawSky(delta) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    skyContext.clearRect(0, 0, width, height);
    const seconds = delta / 1000;
    stars.forEach(star => {
      star.x += star.drift * seconds;
      if (star.x > width + 2) {
        star.x = -2;
        star.y = Math.random() * height;
      }
      star.phase += seconds * (1.2 + star.radius);
      const opacity = star.alpha * (.68 + Math.sin(star.phase) * .32);
      skyContext.fillStyle = `rgba(184, 231, 255, ${opacity})`;
      skyContext.beginPath();
      skyContext.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      skyContext.fill();
    });
  }

  function draw() {
    ctx.clearRect(0, 0, 600, 600);
    drawBoard();
    drawApple();
    drawSnake();
    drawParticles();
  }

  function drawBoard() {
    const gradient = ctx.createLinearGradient(0, 0, 600, 600);
    gradient.addColorStop(0, "#0b1119");
    gradient.addColorStop(1, "#0a0a13");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 600, 600);
    ctx.strokeStyle = "rgba(110, 211, 217, .075)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID; i += 1) {
      const point = i * CELL + .5;
      ctx.beginPath();
      ctx.moveTo(point, 0);
      ctx.lineTo(point, 600);
      ctx.moveTo(0, point);
      ctx.lineTo(600, point);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(102,245,225,.18)";
    ctx.strokeRect(.5, .5, 599, 599);
  }

  function drawApple() {
    if (!apple) return;
    const x = apple.x * CELL + CELL / 2;
    const y = apple.y * CELL + CELL / 2 + Math.sin(applePhase * 3) * 2.4;
    const radius = 7.6 + Math.sin(applePhase * 4) * .55;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 25);
    glow.addColorStop(0, "rgba(255,72,151,.36)");
    glow.addColorStop(1, "rgba(255,72,151,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = "#ff4f9b";
    ctx.shadowBlur = 18;
    const appleGradient = ctx.createRadialGradient(x - 3, y - 4, 1, x, y, radius + 1);
    appleGradient.addColorStop(0, "#ffc5dc");
    appleGradient.addColorStop(.28, "#ff70ac");
    appleGradient.addColorStop(1, "#fa347a");
    ctx.fillStyle = appleGradient;
    ctx.beginPath();
    ctx.arc(x, y + 1, radius, .12, Math.PI * 2 - .12);
    ctx.quadraticCurveTo(x + 1, y - 2, x, y - 1);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#b5ffbd";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.quadraticCurveTo(x + 1, y - 11, x + 5, y - 10);
    ctx.stroke();
    ctx.restore();
  }

  function drawSnake() {
    if (!snake) return;
    const progress = status === "playing" ? Math.min(accumulator / Math.max(62, STEP_MS - (Math.floor(score / 5) * 12)), 1) : 1;
    const hue = 165 + Math.min(score, 35) * 3.2;
    snake.forEach((segment, index) => {
      const previous = previousSnake[index] || segment;
      const x = (previous.x + (segment.x - previous.x) * progress) * CELL + CELL / 2;
      const y = (previous.y + (segment.y - previous.y) * progress) * CELL + CELL / 2;
      const inset = index === 0 ? 2.5 : 3.1;
      const size = CELL - inset * 2;
      const colorHue = (hue - index * 1.4 + 360) % 360;
      const color = `hsl(${colorHue}, 92%, ${index === 0 ? 69 : Math.max(48, 65 - index * .42)}%)`;
      ctx.save();
      ctx.shadowColor = `hsla(${colorHue}, 100%, 62%, ${index === 0 ? .9 : .53})`;
      ctx.shadowBlur = index === 0 ? 17 : 10;
      ctx.fillStyle = color;
      roundedRect(ctx, x - CELL / 2 + inset, y - CELL / 2 + inset, size, size, index === 0 ? 6 : 5);
      ctx.fill();
      ctx.restore();

      if (index === 0) drawEyes(x, y, size);
    });
  }

  function drawEyes(x, y, size) {
    const perpendicular = { x: -direction.y, y: direction.x };
    const forward = { x: direction.x, y: direction.y };
    const eyeOffset = size * .22;
    const eyeRadius = 1.75;
    for (const side of [-1, 1]) {
      const eyeX = x + forward.x * eyeOffset + perpendicular.x * eyeOffset * side;
      const eyeY = y + forward.y * eyeOffset + perpendicular.y * eyeOffset * side;
      ctx.fillStyle = "#071119";
      ctx.beginPath();
      ctx.arc(eyeX, eyeY, eyeRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.9)";
      ctx.beginPath();
      ctx.arc(eyeX - .45, eyeY - .55, .55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function roundedRect(context, x, y, width, height, radius) {
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
  }

  function burstAt(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 35 + Math.random() * 135;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .45 + Math.random() * .65,
        maxLife: .45 + Math.random() * .65,
        size: 1.2 + Math.random() * 2.6,
        color: color || `hsl(${150 + Math.random() * 55}, 100%, ${66 + Math.random() * 20}%)`
      });
    }
  }

  function makeConfetti() {
    for (let i = 0; i < 72; i += 1) {
      confetti.push({
        x: Math.random() * 600,
        y: -Math.random() * 260,
        vx: (Math.random() - .5) * 40,
        vy: 90 + Math.random() * 140,
        rotation: Math.random() * Math.PI,
        spin: (Math.random() - .5) * 5,
        life: 3 + Math.random() * 1.5,
        color: ["#66f5e1", "#ff50c8", "#a777ff", "#ffcc78"][Math.floor(Math.random() * 4)]
      });
    }
  }

  function updateParticles(delta) {
    const seconds = delta / 1000;
    particles = particles.filter(particle => {
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      particle.vy += 55 * seconds;
      particle.life -= seconds;
      return particle.life > 0;
    });
    confetti = confetti.filter(piece => {
      piece.x += piece.vx * seconds;
      piece.y += piece.vy * seconds;
      piece.rotation += piece.spin * seconds;
      piece.life -= seconds;
      return piece.life > 0 && piece.y < 630;
    });
  }

  function drawParticles() {
    particles.forEach(particle => {
      ctx.globalAlpha = Math.min(1, particle.life * 2);
      ctx.fillStyle = particle.color;
      ctx.shadowColor = particle.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
    confetti.forEach(piece => {
      ctx.save();
      ctx.globalAlpha = Math.min(1, piece.life);
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.rotation);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-2, -4, 4, 8);
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  function playCollectSound() {
    if (!soundOn) return;
    try {
      ensureAudioContext();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(540, audioContext.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(980, audioContext.currentTime + .09);
      gain.gain.setValueAtTime(.0001, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(.12, audioContext.currentTime + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, audioContext.currentTime + .18);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + .19);
    } catch (error) {
      console.warn("The collection sound could not be played.", error);
    }
  }

  function ensureAudioContext() {
    audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    if (!musicBus) {
      musicBus = audioContext.createGain();
      musicBus.gain.value = .0001;
      musicBus.connect(audioContext.destination);
    }
    if (audioContext.state === "suspended") audioContext.resume();
  }

  function startMusic() {
    if (!soundOn) return;
    try {
      ensureAudioContext();
      const now = audioContext.currentTime;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setTargetAtTime(.48, now, .7);
      if (musicTimer !== null) return;

      musicStep = 0;
      musicTimer = setInterval(playAmbientChord, 4800);
      playAmbientChord();
    } catch (error) {
      console.warn("Ambient music could not be started.", error);
    }
  }

  function stopMusic() {
    if (musicTimer !== null) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (musicBus && audioContext && audioContext.state !== "closed") {
      const now = audioContext.currentTime;
      musicBus.gain.cancelScheduledValues(now);
      musicBus.gain.setTargetAtTime(.0001, now, .18);
    }
  }

  function playAmbientChord() {
    const progression = [
      [146.83, 220, 277.18, 369.99],
      [123.47, 185, 220, 293.66],
      [98, 146.83, 185, 246.94],
      [110, 164.81, 220, 277.18]
    ];
    const chord = progression[musicStep % progression.length];
    musicStep += 1;
    const now = audioContext.currentTime;

    chord.forEach((frequency, index) => {
      const startAt = now + index * .12;
      const oscillator = audioContext.createOscillator();
      const voiceGain = audioContext.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, startAt);
      voiceGain.gain.setValueAtTime(.0001, startAt);
      voiceGain.gain.linearRampToValueAtTime(.016, startAt + 1.35);
      voiceGain.gain.setTargetAtTime(.0001, startAt + 3.6, .65);
      oscillator.connect(voiceGain);
      voiceGain.connect(musicBus);
      oscillator.start(startAt);
      oscillator.stop(startAt + 5.1);
    });
  }

  function toggleSound() {
    soundOn = !soundOn;
    soundButton.setAttribute("aria-pressed", String(soundOn));
    soundState.textContent = soundOn ? "ON" : "OFF";
    if (soundOn && (status === "playing" || status === "countdown")) startMusic();
    else if (!soundOn) stopMusic();
  }
})();
