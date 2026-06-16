'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#64b5f6', // J - blue
  '#ffb74d', // L - orange
];

// ---- Skin definitions ----
const SKINS = {
  retro: {
    colors: [
      null,
      '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784',
      '#e57373', '#64b5f6', '#ffb74d',
    ],
    drawBlock(context, x, y, colorIdx, size) {
      const color = this.colors[colorIdx];
      const px = x * size + 1;
      const py = y * size + 1;
      const sz = size - 2;
      context.fillStyle = color;
      context.fillRect(px, py, sz, sz);
      // top + left 2px white highlight strip
      context.fillStyle = 'rgba(255,255,255,0.30)';
      context.fillRect(px, py, sz, 2);
      context.fillRect(px, py, 2, sz);
    },
  },
  neon: {
    colors: [
      null,
      '#00f0ff', // I - electric cyan
      '#fff200', // O - electric yellow
      '#ff00ff', // T - magenta
      '#00ff66', // S - electric green
      '#ff1744', // Z - hot red
      '#2979ff', // J - electric blue
      '#ff9100', // L - electric orange
    ],
    drawBlock(context, x, y, colorIdx, size) {
      const color = this.colors[colorIdx];
      const px = x * size + 2;
      const py = y * size + 2;
      const sz = size - 4;
      context.save();
      context.shadowBlur = 12;
      context.shadowColor = color;
      context.fillStyle = color;
      context.fillRect(px, py, sz, sz);
      context.restore();
      // reset to prevent any bleed in subsequent draws
      context.shadowBlur = 0;
    },
  },
  pastel: {
    colors: [
      null,
      '#a7d8de', // I
      '#f6e3a1', // O
      '#c9b1d3', // T
      '#b5d8b2', // S
      '#e6a8a8', // Z
      '#aac6e6', // J
      '#f0c89a', // L
    ],
    drawBlock(context, x, y, colorIdx, size) {
      const color = this.colors[colorIdx];
      const px = x * size + 1;
      const py = y * size + 1;
      const sz = size - 2;
      const r = 4;
      context.fillStyle = color;
      context.beginPath();
      if (typeof context.roundRect === 'function') {
        context.roundRect(px, py, sz, sz, r);
      } else {
        // manual rounded rect
        context.moveTo(px + r, py);
        context.lineTo(px + sz - r, py);
        context.quadraticCurveTo(px + sz, py, px + sz, py + r);
        context.lineTo(px + sz, py + sz - r);
        context.quadraticCurveTo(px + sz, py + sz, px + sz - r, py + sz);
        context.lineTo(px + r, py + sz);
        context.quadraticCurveTo(px, py + sz, px, py + sz - r);
        context.lineTo(px, py + r);
        context.quadraticCurveTo(px, py, px + r, py);
        context.closePath();
      }
      context.fill();
    },
  },
  pixel: {
    colors: [
      null,
      '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784',
      '#e57373', '#64b5f6', '#ffb74d',
    ],
    drawBlock(context, x, y, colorIdx, size) {
      const color = this.colors[colorIdx];
      const px = x * size;
      const py = y * size;
      // base color fills the entire cell
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      // 4x4 inner texture grid — paint a few lighter "pixels"
      const cell = size / 4;
      context.fillStyle = 'rgba(255,255,255,0.35)';
      // top-left
      context.fillRect(px, py, cell, cell);
      // scattered pixel (row 1 col 2)
      context.fillRect(px + cell * 2, py + cell, cell, cell);
      // darker shade on bottom-right pixel for depth
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.fillRect(px + cell * 3, py + cell * 3, cell, cell);
      context.fillRect(px + cell, py + cell * 3, cell, cell);
    },
  },
};

const SKIN_NAMES = ['retro', 'neon', 'pastel', 'pixel'];
let currentSkin = 'retro';

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-btn');
const skinSelect = document.getElementById('skin-select');

function getGridColor() {
  return getComputedStyle(document.documentElement).getPropertyValue('--grid-stroke').trim();
}

function applyTheme(isLight) {
  if (isLight) {
    document.body.classList.add('light');
    themeBtn.textContent = '🌙 Dark';
  } else {
    document.body.classList.remove('light');
    themeBtn.textContent = '☀️ Light';
  }
  localStorage.setItem('tetris-theme', isLight ? 'light' : 'dark');
}

themeBtn.addEventListener('click', () => {
  applyTheme(!document.body.classList.contains('light'));
});

applyTheme(localStorage.getItem('tetris-theme') === 'light');

let boardReady = false;

function applySkin(name) {
  if (!SKIN_NAMES.includes(name)) name = 'retro';
  currentSkin = name;
  for (const s of SKIN_NAMES) document.body.classList.remove('skin-' + s);
  document.body.classList.add('skin-' + name);
  if (skinSelect) skinSelect.value = name;
  localStorage.setItem('tetris-skin', name);
  // re-render if board is ready
  if (boardReady) {
    draw();
    drawNext();
  }
}

if (skinSelect) {
  skinSelect.addEventListener('change', e => applySkin(e.target.value));
}

applySkin(localStorage.getItem('tetris-skin') || 'retro');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const skin = SKINS[currentSkin] || SKINS.retro;
  context.globalAlpha = alpha ?? 1;
  skin.drawBlock(context, x, y, colorIndex, size);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getGridColor();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  if (gameOver || paused) return;
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
      if (gameOver) { draw(); return; }
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  boardReady = true;
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

init();
