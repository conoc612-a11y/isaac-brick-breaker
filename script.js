// ===== 게임 설정 =====
const COLS = 6;              // 벽돌 열 개수
const MIN_FILL = 4;          // 한 줄에 벽돌 최소 개수
const MAX_FILL = 5;          // 한 줄에 벽돌 최대 개수
const BALL_SPEED = 6;        // 공 속도
const MAX_ANGLE = 75;        // 조준 최대 각도(수직 기준, 도)
const ROTATE_STEP = 4;       // 버튼 한 번당 회전 각도
const MAX_SHOT_FRAMES = 1500; // 한 발이 최대로 날아가는 프레임(무한루프 방지)

// ===== 캔버스 =====
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const W = canvas.width;
const H = canvas.height;

const brickW = W / COLS;
const brickH = 26;
const TOP_MARGIN = 8;           // 맨 윗줄 벽돌 y 시작
const LAUNCH_Y = H - 30;        // 공 발사 위치 y
const DANGER_Y = LAUNCH_Y - 14; // 이 선까지 벽돌이 내려오면 게임 오버
const BALL_R = 7;

// ===== 화면 요소 =====
const scoreEl = document.getElementById("score");
const shotsEl = document.getElementById("shots");
const statusEl = document.getElementById("status");
const overlayEl = document.getElementById("overlay");
const resultCardEl = document.getElementById("result-card");
const resultEmojiEl = document.getElementById("result-emoji");
const resultTitleEl = document.getElementById("result-title");
const resultDetailEl = document.getElementById("result-detail");
const restartBtn = document.getElementById("restart-btn");
const leftBtn = document.getElementById("left-btn");
const rightBtn = document.getElementById("right-btn");
const fireBtn = document.getElementById("fire-btn");

// ===== 게임 상태 =====
let rows = [];          // [{offset, cells:[bool x6]}], offset 0 = 맨 위
let score = 0;
let shots = 0;
let angle = 0;          // 수직(위쪽) 기준 각도(도), 음수=왼쪽
let ball = null;        // 발사 중인 공 {x, y, vx, vy}
let state = "start";    // start | ready | firing | gameover
let rafId = null;
let shotFrames = 0;

// ===== 유틸 =====
function randomRow() {
  const count = MIN_FILL + Math.floor(Math.random() * (MAX_FILL - MIN_FILL + 1)); // 4~5
  const cells = new Array(COLS).fill(false);
  let placed = 0;
  while (placed < count) {
    const i = Math.floor(Math.random() * COLS);
    if (!cells[i]) {
      cells[i] = true;
      placed++;
    }
  }
  return { offset: 0, cells };
}

function rowY(offset) {
  return TOP_MARGIN + offset * brickH;
}

function setStatus(text, type) {
  statusEl.textContent = text;
  statusEl.className = "status " + type;
}

function setControlsEnabled(enabled) {
  leftBtn.disabled = !enabled;
  rightBtn.disabled = !enabled;
  fireBtn.disabled = !enabled;
}

// ===== 벽돌 내려오기 & 게임오버 판정 =====
function descendRows() {
  rows.forEach((r) => r.offset++);
  rows.push(randomRow());
}

function isGameOver() {
  return rows.some(
    (r) => r.cells.some((c) => c) && rowY(r.offset) + brickH >= DANGER_Y
  );
}

function nearDanger() {
  return rows.some(
    (r) => r.cells.some((c) => c) && rowY(r.offset) + brickH >= DANGER_Y - brickH * 2
  );
}

// ===== 그리기 =====
function draw() {
  ctx.clearRect(0, 0, W, H);

  // 위험선
  ctx.strokeStyle = "rgba(255, 82, 82, 0.6)";
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, DANGER_Y);
  ctx.lineTo(W, DANGER_Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 벽돌
  for (const r of rows) {
    const y = rowY(r.offset);
    for (let c = 0; c < COLS; c++) {
      if (!r.cells[c]) continue;
      const x = c * brickW;
      ctx.fillStyle = "#e74c3c";
      roundRect(x + 2, y + 2, brickW - 4, brickH - 4, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.25)";
      roundRect(x + 2, y + 2, brickW - 4, 6, 6);
      ctx.fill();
    }
  }

  // 발사 위치(발사대)
  const launchX = W / 2;
  ctx.fillStyle = "#90caf9";
  ctx.beginPath();
  ctx.arc(launchX, LAUNCH_Y, BALL_R + 2, 0, Math.PI * 2);
  ctx.fill();

  // 조준 화살표 (대기 중일 때)
  if (state === "ready") {
    const rad = (angle - 90) * (Math.PI / 180); // 위쪽 기준
    const len = 70;
    const ex = launchX + Math.cos(rad) * len;
    const ey = LAUNCH_Y + Math.sin(rad) * len;
    ctx.strokeStyle = "#ffd54f";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(launchX, LAUNCH_Y);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    // 화살촉
    const head = 10;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(
      ex - head * Math.cos(rad - 0.4),
      ey - head * Math.sin(rad - 0.4)
    );
    ctx.moveTo(ex, ey);
    ctx.lineTo(
      ex - head * Math.cos(rad + 0.4),
      ey - head * Math.sin(rad + 0.4)
    );
    ctx.stroke();
  }

  // 날아가는 공
  if (state === "firing" && ball) {
    ctx.fillStyle = "#3498db";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, BALL_R / 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ===== 발사 & 물리 =====
function fire() {
  if (state !== "ready") return;
  const rad = (angle - 90) * (Math.PI / 180);
  ball = {
    x: W / 2,
    y: LAUNCH_Y,
    vx: Math.cos(rad) * BALL_SPEED,
    vy: Math.sin(rad) * BALL_SPEED,
  };
  state = "firing";
  shotFrames = 0;
  shots++;
  shotsEl.textContent = shots;
  setStatus("🚀 공이 날아가는 중...", "firing");
  setControlsEnabled(false);
}

function updateBall() {
  ball.x += ball.vx;
  ball.y += ball.vy;

  // 좌우 벽
  if (ball.x - BALL_R < 0) {
    ball.x = BALL_R;
    ball.vx = -ball.vx;
  } else if (ball.x + BALL_R > W) {
    ball.x = W - BALL_R;
    ball.vx = -ball.vx;
  }
  // 위쪽 벽
  if (ball.y - BALL_R < 0) {
    ball.y = BALL_R;
    ball.vy = -ball.vy;
  }

  // 벽돌 충돌
  for (const r of rows) {
    const by = rowY(r.offset);
    for (let c = 0; c < COLS; c++) {
      if (!r.cells[c]) continue;
      const bx = c * brickW + 2;
      const bw = brickW - 4;
      const bh = brickH - 4;
      const rx = bx;
      const ry = by + 2;
      // 원-사각형 충돌
      const nearestX = Math.max(rx, Math.min(ball.x, rx + bw));
      const nearestY = Math.max(ry, Math.min(ball.y, ry + bh));
      const dx = ball.x - nearestX;
      const dy = ball.y - nearestY;
      if (dx * dx + dy * dy <= BALL_R * BALL_R) {
        // 깨기
        r.cells[c] = false;
        score++;
        scoreEl.textContent = score;
        // 어느 면에 부딪혔는지로 반사
        const overlapX = BALL_R - Math.abs(dx);
        const overlapY = BALL_R - Math.abs(dy);
        if (overlapX < overlapY) {
          ball.vx = -ball.vx;
        } else {
          ball.vy = -ball.vy;
        }
        return; // 프레임당 한 번만 처리
      }
    }
  }
}

function endShot() {
  ball = null;
  descendRows();

  if (isGameOver()) {
    gameOver();
    return;
  }

  state = "ready";
  setControlsEnabled(true);
  if (nearDanger()) {
    setStatus("⚠️ 벽돌이 가까워요! 서둘러 조준하세요!", "danger");
  } else {
    setStatus("조준하고 🚀 발사하세요!", "ready");
  }
}

// ===== 메인 루프 =====
function loop() {
  if (state === "firing" && ball) {
    updateBall();
    shotFrames++;
    // 공이 바닥 아래로 떨어지거나 시간이 다 되면 발사 종료
    if (ball.y - BALL_R > H || shotFrames > MAX_SHOT_FRAMES) {
      endShot();
    }
  }
  draw();
  rafId = requestAnimationFrame(loop);
}

// ===== 게임 종료 =====
function gameOver() {
  state = "gameover";
  setControlsEnabled(false);
  setStatus("💥 벽돌이 바닥에 닿았어요! 게임 끝!", "gameover");
  resultCardEl.className = "result-card lose";
  resultEmojiEl.textContent = "💥";
  resultTitleEl.textContent = "게임 오버!";
  resultDetailEl.textContent = `깬 벽돌: ${score}개\n발사 횟수: ${shots}번\n다시 도전해 볼까요?`;
  restartBtn.textContent = "🔄 다시하기";
  overlayEl.classList.remove("hidden");
}

// ===== 시작 / 재시작 =====
function startGame() {
  rows = [randomRow()];
  rows[0].offset = 0;
  // 시작 시 두 줄 정도 깔아둔다
  descendRows();
  score = 0;
  shots = 0;
  angle = 0;
  ball = null;
  scoreEl.textContent = 0;
  shotsEl.textContent = 0;
  state = "ready";
  overlayEl.classList.add("hidden");
  setControlsEnabled(true);
  setStatus("조준하고 🚀 발사하세요!", "ready");
}

function rotate(dir) {
  if (state !== "ready") return;
  angle += dir * ROTATE_STEP;
  if (angle > MAX_ANGLE) angle = MAX_ANGLE;
  if (angle < -MAX_ANGLE) angle = -MAX_ANGLE;
}

// ===== 버튼: 누르고 있으면 계속 회전 =====
function holdRepeat(btn, fn) {
  let timer = null;
  const start = (e) => {
    e.preventDefault();
    fn();
    timer = setInterval(fn, 90);
  };
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  btn.addEventListener("pointerdown", start);
  btn.addEventListener("pointerup", stop);
  btn.addEventListener("pointerleave", stop);
  btn.addEventListener("pointercancel", stop);
}

holdRepeat(leftBtn, () => rotate(-1));
holdRepeat(rightBtn, () => rotate(1));
fireBtn.addEventListener("click", fire);
restartBtn.addEventListener("click", startGame);

// 키보드 (PC)
document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowLeft") rotate(-1);
  else if (e.key === "ArrowRight") rotate(1);
  else if (e.key === " " || e.key === "Spacebar") {
    e.preventDefault();
    if (state === "ready") fire();
    else if (state === "gameover" || state === "start") startGame();
  }
});

// ===== 첫 화면 =====
overlayEl.classList.remove("hidden");
setControlsEnabled(false);
draw();
loop();
