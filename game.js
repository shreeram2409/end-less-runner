const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const scoreEl = document.getElementById('score');
const coinsEl = document.getElementById('coins');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlaySubtitle = document.getElementById('overlay-subtitle');
const startBtn = document.getElementById('start-btn');

// Lane configuration (Left = 0, Center = 1, Right = 2)
const LANES = [110, 240, 370];
const GROUND_Y = 580;

let gameState = 'MENU';
let score = 0;
let coins = 0;
let bestScore = Number(localStorage.getItem('metroDashBest')) || 0;
bestEl.textContent = bestScore;

let speed = 7;
let frameCount = 0;
let roadOffset = 0;
let obstacles = [];
let collectibles = [];

const player = {
  lane: 1,
  x: LANES[1],
  y: GROUND_Y,
  width: 44,
  height: 70,
  vy: 0,
  gravity: 0.9,
  jumpForce: -16.5,
  isJumping: false,
  isSliding: false,
  slideTimer: 0,

  reset() {
    this.lane = 1;
    this.x = LANES[1];
    this.y = GROUND_Y;
    this.vy = 0;
    this.isJumping = false;
    this.isSliding = false;
    this.slideTimer = 0;
  },

  moveLeft() {
    if (this.lane > 0) this.lane--;
  },

  moveRight() {
    if (this.lane < 2) this.lane++;
  },

  jump() {
    if (!this.isJumping) {
      this.isSliding = false;
      this.slideTimer = 0;
      this.isJumping = true;
      this.vy = this.jumpForce;
    }
  },

  slide() {
    if (this.isJumping) {
      // Fast-fall slam if airborne
      this.vy = 18;
    } else if (!this.isSliding) {
      this.isSliding = true;
      this.slideTimer = 38;
    }
  },

  update() {
    // Smooth horizontal lane interpolation
    const targetX = LANES[this.lane];
    this.x += (targetX - this.x) * 0.25;

    // Vertical jump physics
    if (this.isJumping) {
      this.y += this.vy;
      this.vy += this.gravity;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
        this.isJumping = false;
      }
    }

    // Slide timer
    if (this.isSliding) {
      this.slideTimer--;
      if (this.slideTimer <= 0) this.isSliding = false;
    }
  },

  getHitbox() {
    const activeHeight = this.isSliding ? 34 : this.height;
    return {
      x: this.x - this.width / 2 + 4,
      y: this.y - activeHeight,
      width: this.width - 8,
      height: activeHeight
    };
  },

  draw() {
    const box = this.getHitbox();
    // Runner body
    ctx.fillStyle = '#00d2d3';
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 8);
    ctx.fill();

    // Visor / Cap detail
    ctx.fillStyle = '#ff4757';
    ctx.fillRect(box.x + 4, box.y + 6, box.width - 8, 10);
  }
};

function spawnEntities() {
  const spawnRate = Math.max(38, Math.floor(85 - speed * 2.5));
  if (frameCount % spawnRate !== 0) return;

  const lane = Math.floor(Math.random() * 3);
  const roll = Math.random();

  // Types: 'TRAIN' (full block), 'BARRIER_LOW' (jump over), 'BARRIER_HIGH' (slide under)
  if (roll < 0.4) {
    obstacles.push({
      type: 'TRAIN',
      lane,
      x: LANES[lane],
      y: -140,
      width: 66,
      height: 140,
      color: '#ff4757'
    });
  } else if (roll < 0.72) {
    obstacles.push({
      type: 'BARRIER_LOW',
      lane,
      x: LANES[lane],
      y: -36,
      width: 68,
      height: 36,
      color: '#ffa502'
    });
  } else {
    // High barrier: elevated off the ground so sliding passes underneath
    obstacles.push({
      type: 'BARRIER_HIGH',
      lane,
      x: LANES[lane],
      y: -85,
      width: 72,
      height: 44,
      elevated: 38,
      color: '#a55eea'
    });
  }

  // Spawn a line of coins in a free lane
  const coinLane = (lane + 1 + Math.floor(Math.random() * 2)) % 3;
  for (let i = 0; i < 4; i++) {
    collectibles.push({
      x: LANES[coinLane],
      y: -40 - i * 48,
      radius: 12
    });
  }
}

function checkAABB(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function update() {
  if (gameState !== 'PLAYING') return;

  frameCount++;
  score += Math.floor(speed * 0.25);
  speed = Math.min(18, 7 + frameCount * 0.0018);
  roadOffset = (roadOffset + speed) % 60;

  player.update();
  spawnEntities();

  const pBox = player.getHitbox();

  // Update obstacles
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];
    obs.y += speed;

    const obsBox = {
      x: obs.x - obs.width / 2,
      y: obs.y - obs.height - (obs.elevated || 0),
      width: obs.width,
      height: obs.height
    };

    if (checkAABB(pBox, obsBox)) {
      triggerGameOver();
      return;
    }

    if (obs.y - obs.height > canvas.height + 50) {
      obstacles.splice(i, 1);
    }
  }

  // Update coins
  for (let i = collectibles.length - 1; i >= 0; i--) {
    const c = collectibles[i];
    c.y += speed;

    const coinBox = {
      x: c.x - c.radius,
      y: c.y - c.radius,
      width: c.radius * 2,
      height: c.radius * 2
    };

    if (checkAABB(pBox, coinBox)) {
      coins++;
      score += 50;
      collectibles.splice(i, 1);
      continue;
    }

    if (c.y > canvas.height + 30) {
      collectibles.splice(i, 1);
    }
  }

  scoreEl.textContent = score;
  coinsEl.textContent = coins;
}

function drawTracks() {
  ctx.fillStyle = '#262b3d';
  ctx.fillRect(40, 0, canvas.width - 80, canvas.height);

  // Draw 3 railway tracks + sleepers
  LANES.forEach((laneX) => {
    // Wooden sleepers
    ctx.fillStyle = '#3b332b';
    for (let y = roadOffset - 60; y < canvas.height; y += 60) {
      ctx.fillRect(laneX - 36, y, 72, 12);
    }

    // Steel rails
    ctx.fillStyle = '#7f8fa6';
    ctx.fillRect(laneX - 26, 0, 5, canvas.height);
    ctx.fillRect(laneX + 21, 0, 5, canvas.height);
  });
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawTracks();

  // Draw coins
  collectibles.forEach((c) => {
    ctx.fillStyle = '#ffd32a';
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffa801';
    ctx.lineWidth = 3;
    ctx.stroke();
  });

  // Draw obstacles
  obstacles.forEach((obs) => {
    const drawY = obs.y - obs.height - (obs.elevated || 0);
    ctx.fillStyle = obs.color;
    ctx.beginPath();
    ctx.roundRect(obs.x - obs.width / 2, drawY, obs.width, obs.height, 6);
    ctx.fill();

    // Visual indicator for high barriers (support legs)
    if (obs.elevated) {
      ctx.fillStyle = '#57606f';
      ctx.fillRect(obs.x - obs.width / 2 + 4, drawY + obs.height, 6, obs.elevated);
      ctx.fillRect(obs.x + obs.width / 2 - 10, drawY + obs.height, 6, obs.elevated);
    }
  });

  player.draw();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

function startGame() {
  score = 0;
  coins = 0;
  speed = 7;
  frameCount = 0;
  obstacles = [];
  collectibles = [];
  player.reset();
  gameState = 'PLAYING';
  overlay.classList.add('hidden');
}

function triggerGameOver() {
  gameState = 'GAMEOVER';
  if (score > bestScore) {
    bestScore = score;
    localStorage.setItem('metroDashBest', bestScore);
    bestEl.textContent = bestScore;
  }
  overlayTitle.textContent = 'CRASHED!';
  overlaySubtitle.textContent = `Final Score: ${score} | Coins: ${coins}`;
  startBtn.textContent = 'PLAY AGAIN';
  overlay.classList.remove('hidden');
}

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (gameState !== 'PLAYING') return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') player.moveLeft();
  if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') player.moveRight();
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') player.jump();
  if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') player.slide();
});

// Touch / Swipe Controls for Mobile
let touchStartX = 0;
let touchStartY = 0;

canvas.addEventListener('touchstart', (e) => {
  touchStartX = e.changedTouches[0].screenX;
  touchStartY = e.changedTouches[0].screenY;
});

canvas.addEventListener('touchend', (e) => {
  if (gameState !== 'PLAYING') return;
  const dx = e.changedTouches[0].screenX - touchStartX;
  const dy = e.changedTouches[0].screenY - touchStartY;

  if (Math.abs(dx) > Math.abs(dy)) {
    if (dx > 30) player.moveRight();
    else if (dx < -30) player.moveLeft();
  } else {
    if (dy < -30) player.jump();
    else if (dy > 30) player.slide();
  }
});

startBtn.addEventListener('click', startGame);
loop();