/* =========================================================
   Hidden Things  -  script.js  (게임 동작 파일)
   ---------------------------------------------------------
   [목차]
   1. 스테이지 설정      ← 문구/이미지/제한 시간을 바꾸려면 여기만 수정
   2. 화면 요소 가져오기
   3. 게임 상태
   4. 게임 시작 / 스테이지 전환 / 종료
   5. 타이머
   6. 드래그로 박스 만들기
   7. 버튼 연결
   8. Game Over 스크롤 연출   ★이번에 새로 추가
   9. 말풍선 (◀ ▶ 로 문장 넘기기)   ★이번에 새로 추가
   ========================================================= */


/* =========================================================
   1. 스테이지 설정
   - label  : 박스 위에 표시되는 영어 이름
   - prompt : 좌측 상단 안내 문구
   - count  : 이미지 속 목표 개수
   - time   : 제한 시간(초)
   - answers: ★정답 박스 목록 (개체 하나당 박스 하나)
              { x, y, w, h } = 왼쪽 위 꼭짓점 X, Y 와 너비 Width, 높이 Height
              숫자는 "가로 1127px × 세로 630px 이미지" 기준 픽셀 좌표입니다.
              (이미지 원본 크기와 같은 기준이라 그림 편집 프로그램에서 잰 값을 그대로 넣으면 됩니다)
   ========================================================= */
const IMAGE_W = 1127;   // 정답 좌표의 기준 이미지 너비
const IMAGE_H = 630;    // 정답 좌표의 기준 이미지 높이
const HIT_IOU = 0.5;    // 이 값(50%) 이상 겹치면 정답으로 인정

const STAGES = [
  { label: "Dog",    prompt: "강아지를 찾아 드래그하세요.", image: "images/stage1.jpg", count: 1, time: 15,
    answers: [
      { x: 460, y: 452, w: 125, h: 155 }                        // 강아지
    ] },
  { label: "Light",  prompt: "신호등을 찾아 드래그하세요.", image: "images/stage2.jpg", count: 2, time: 12,   // ★count 1 → 2
  answers: [
    { x: 298, y: 98,  w: 67,  h: 117 },                       // 보행자 신호등 (왼쪽)
    { x: 703, y: 108, w: 50,  h: 95  }                        // ★차량 신호등 (오른쪽, 추가) ← 좌표는 아래 설명 참고
  ] },
  { label: "Person", prompt: "사람을 찾아 드래그하세요.",   image: "images/stage3.jpg", count: 2, time: 9,
    answers: [
      { x: 455, y: 195, w: 125, h: 370 },                       // 사람 1 (계단 중앙)
      { x: 935, y: 75,  w: 77,  h: 230 }                        // 사람 2 (오른쪽 위)
    ] },
  { label: "Car",    prompt: "자동차를 찾아 드래그하세요.", image: "images/stage4.jpg", count: 2, time: 6,
    answers: [
      { x: 0,   y: 283, w: 305, h: 119 },                       // 자동차 1 (왼쪽 흰색)
      { x: 658, y: 281, w: 270, h: 116 }                        // 자동차 2 (오른쪽 검정)
    ] },
  { label: "Bike",   prompt: "자전거를 찾아 드래그하세요.", image: "images/stage5.jpg", count: 3, time: 3,
    answers: [
      { x: 100, y: 383, w: 238, h: 149 },                       // 자전거 1 (왼쪽)
      { x: 470, y: 405, w: 133, h: 107 },                       // 자전거 2 (가운데)
      { x: 600, y: 365, w: 252, h: 177 }                        // 자전거 3 (가운데 오른쪽)
    ] }
];


/* =========================================================
   2. 화면 요소 가져오기
   ========================================================= */
const gameEl      = document.getElementById("game");
const canvasEl    = document.getElementById("canvas");
const startScreen = document.getElementById("startScreen");
const startBtn    = document.getElementById("startBtn");
const submitBtn   = document.getElementById("submitBtn");
const stageImage  = document.getElementById("stageImage");
const promptEl    = document.getElementById("prompt");
const boxLayer    = document.getElementById("boxLayer");
const timerFill   = document.getElementById("timerFill");
const stageBoxes  = document.querySelectorAll("#stageList .stage-box");

/* ★새로 추가: Game Over 패널 관련 요소들 */
const pageEl      = document.querySelector(".page");
const gameOverEl  = document.getElementById("gameOver");       // 화면 전체에 고정된 층
const panelEl     = document.getElementById("goPanel");        // 늘어나는 사각형
const contentEl   = document.getElementById("goContent");      // 패널 안의 긴 콘텐츠
const trackEl     = document.getElementById("scrollTrack");    // 스크롤 길이용 투명 박스
const sourcesEl   = document.getElementById("goSources");      // 자료 출처 (맨 마지막)
const restartBtn  = document.getElementById("restartBtn");     // ↺ 버튼
const totalTimeEl = document.getElementById("totalTime");      // Total Time 숫자
const creditSectionEl = document.getElementById("goCredit");   // ★"인정받았나요?" 영역 (제출 0개이거나 제출 수 = 인정 수이면 숨김)


/* =========================================================
   3. 게임 상태
   ========================================================= */
let stageIndex = -1;       // 현재 스테이지 (0 = Stage 1)
let isPlaying  = false;    // 게임 조작 가능 여부
let timerId    = null;     // 타이머 반복 ID
let stageStart = 0;        // 스테이지 시작 시각
let boxes      = [];       // 현재 스테이지에서 만든 박스들
let gameStartTime = 0;     // ★게임 시작 시각 (Stage 1 시작 순간)
let gameEndTime   = 0;     // ★게임 종료 시각 (Game Over 순간)

/* 사용자의 작업 기록 (정답 판정 없이 행동만 저장)
   브라우저 콘솔에서 gameRecords 를 입력하면 확인할 수 있어요. */
const gameRecords = [];
window.gameRecords = gameRecords;

// 이미지를 미리 불러와 화면 전환 때 깜빡임 방지
STAGES.forEach(function (s) { new Image().src = s.image; });


/* =========================================================
   4. 게임 시작 / 스테이지 전환 / 종료
   ========================================================= */

/* 4-1. 게임 시작 (Start 버튼) */
function startGame() {
  startScreen.hidden = true;
  stageImage.hidden  = false;
  promptEl.hidden    = false;
  submitBtn.hidden   = false;
  canvasEl.classList.add("is-playing");
  isPlaying = true;
  gameStartTime = performance.now();   // ★총 플레이 시간 측정 시작 (이후 스테이지가 바뀌어도 초기화하지 않음)
  loadStage(0);
}

/* 4-2. 스테이지 불러오기 (이미지, 문구, 타이머, 박스 초기화) */
function loadStage(index) {
  stageIndex = index;
  const stage = STAGES[index];

  // 이전 스테이지의 박스 초기화
  boxLayer.innerHTML = "";
  boxes = [];

  // 이미지와 안내 문구 교체
  stageImage.src = stage.image;
  promptEl.textContent = stage.prompt;

  // 상단 Stage 표시: 현재 단계까지 채우기
  stageBoxes.forEach(function (box, i) {
    box.classList.toggle("is-filled", i <= index);
  });

  startTimer(stage.time);
}

/* 4-3. 스테이지 끝내기 (Submit 클릭 또는 시간 종료) */
function endStage(reason) {
  if (!isPlaying) return;
  stopTimer();

  // 이번 스테이지의 행동 기록 저장
  const stage = STAGES[stageIndex];
  const solved = isStageSolved(stage, boxes);   // ★IoU 50% 판정 (정답 판정 함수는 4-5번)

  gameRecords.push({
    solved: solved,               // ★이 스테이지 완수 여부 (true / false)
    stage: stageIndex + 1,
    target: stage.label,
    targetCount: stage.count,
    timeLimit: stage.time,
    timeUsed: Math.min((performance.now() - stageStart) / 1000, stage.time),
    endedBy: reason,            // "submit" 또는 "timeout"
    boxes: boxes.slice()        // 만든 박스들의 위치/크기(%)
  });

  if (stageIndex < STAGES.length - 1) {
    loadStage(stageIndex + 1);  // 다음 스테이지로
  } else {
    gameOver();                 // 마지막 스테이지면 종료
  }
}

/* 4-4. 게임 종료 */
function gameOver() {
  isPlaying = false;
  gameEndTime = performance.now();   // ★총 플레이 시간 측정 종료 (이후 값은 더 이상 변하지 않음)
  canvasEl.classList.remove("is-playing");
  gameEl.classList.add("is-over");   // 게임 화면 블러 + 조작 비활성화
  startGameOverScroll();             // ★변경: Game Over 패널 + 스크롤 연출 시작 (8번 섹션)
}


/* 4-5. ★정답 판정 (IoU)
   IoU = (두 박스가 겹친 면적) ÷ (두 박스를 합친 전체 면적)
   - 정답 박스 하나하나를 따로 검사합니다. (개체마다 독립적으로 판정)
   - 내가 그린 박스 중 하나라도 IoU 50% 이상이면 그 개체는 정답입니다.
   - 스테이지의 모든 개체가 정답이어야 그 스테이지를 완수한 것으로 인정합니다. */
function calcIoU(a, b) {
  // a, b : { x, y, w, h } (같은 기준의 좌표여야 합니다)
  const interW = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const interH = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (interW <= 0 || interH <= 0) return 0;          // 안 겹침
  const inter = interW * interH;                      // 교집합 면적
  const union = a.w * a.h + b.w * b.h - inter;        // 합집합 면적
  return union > 0 ? inter / union : 0;
}

function isStageSolved(stage, userBoxes) {
  // 사용자가 그린 박스는 0~1 비율이므로 정답 좌표와 같은 기준(1127×630)으로 변환
  const mine = userBoxes.map(function (b) {
    return { x: b.x * IMAGE_W, y: b.y * IMAGE_H, w: b.w * IMAGE_W, h: b.h * IMAGE_H };
  });

  // 개체마다: 내 박스 중 IoU 50% 이상인 것이 있는가?
  const results = stage.answers.map(function (answer) {
    return mine.some(function (m) { return calcIoU(answer, m) >= HIT_IOU; });
  });

  // 모든 개체의 판정이 끝난 뒤, 전부 true 일 때만 완수
  return results.every(function (ok) { return ok; }) && mine.length <= stage.answers.length;
}


/* =========================================================
   5. 타이머 (타이머 바가 오른쪽 → 왼쪽으로 줄어듦)
   ========================================================= */
function startTimer(seconds) {
  stopTimer();
  const limit = seconds * 1000;
  stageStart = performance.now();
  timerFill.style.width = "100%";

  function tick(now) {
    const remain = Math.max(limit - (now - stageStart), 0);
    timerFill.style.width = (remain / limit * 100) + "%";

    if (remain <= 0) {
      endStage("timeout");          // 0초 → 자동으로 다음 스테이지
      return;
    }
    timerId = requestAnimationFrame(tick);
  }
  timerId = requestAnimationFrame(tick);
}

function stopTimer() {
  if (timerId !== null) {
    cancelAnimationFrame(timerId);
    timerId = null;
  }
}


/* =========================================================
   6. 드래그로 박스 만들기
   - 마우스를 누른 채 움직이면 박스가 생기고
   - 마우스를 놓으면 그 자리에 고정됩니다.
   - 박스는 개수 제한 없이 계속 만들 수 있고, 서로 독립적입니다.
   ========================================================= */
let dragging  = false;
let startX    = 0;       // 드래그 시작점 (영역 안의 px)
let startY    = 0;
let currentEl = null;    // 지금 그리고 있는 박스

/* 영역 안의 마우스 위치 계산 (영역 밖으로 나가도 가장자리에 고정) */
function getPoint(event) {
  const rect = canvasEl.getBoundingClientRect();
  const w = canvasEl.clientWidth;
  const h = canvasEl.clientHeight;
  const x = event.clientX - rect.left - canvasEl.clientLeft;
  const y = event.clientY - rect.top  - canvasEl.clientTop;
  return {
    x: Math.min(Math.max(x, 0), w),
    y: Math.min(Math.max(y, 0), h),
    w: w,
    h: h
  };
}

/* 박스 요소 만들기 (이름표 포함) */
function createBoxElement() {
  const box = document.createElement("div");
  box.className = "drag-box";

  const label = document.createElement("span");
  label.className = "drag-box__label";
  label.textContent = STAGES[stageIndex].label;

  box.appendChild(label);
  boxLayer.appendChild(box);
  return box;
}

/* 박스 위치/크기 적용 (% 단위라서 화면이 줄어들어도 같이 맞춰짐) */
function updateBox(el, p) {
  const left = Math.min(startX, p.x);
  const top  = Math.min(startY, p.y);
  const width  = Math.abs(p.x - startX);
  const height = Math.abs(p.y - startY);

  el.style.left   = (left   / p.w * 100) + "%";
  el.style.top    = (top    / p.h * 100) + "%";
  el.style.width  = (width  / p.w * 100) + "%";
  el.style.height = (height / p.h * 100) + "%";

  return { x: left / p.w, y: top / p.h, w: width / p.w, h: height / p.h };
}

canvasEl.addEventListener("pointerdown", function (e) {
  if (!isPlaying) return;
  if (e.target.closest("#submitBtn")) return;   // Submit 버튼은 드래그 제외
  if (e.button !== 0) return;                   // 왼쪽 버튼만

  const p = getPoint(e);
  dragging = true;
  startX = p.x;
  startY = p.y;
  currentEl = createBoxElement();
  updateBox(currentEl, p);
  canvasEl.setPointerCapture(e.pointerId);
});

canvasEl.addEventListener("pointermove", function (e) {
  if (!dragging) return;
  updateBox(currentEl, getPoint(e));
});

function finishDrag(e) {
  if (!dragging) return;
  dragging = false;

  const p = getPoint(e);
  const rect = updateBox(currentEl, p);

  // 너무 작은 박스(그냥 클릭)는 만들지 않음
  if (rect.w * p.w < 8 || rect.h * p.h < 8) {
    currentEl.remove();
  } else {
    boxes.push(rect);           // 박스 고정 + 기록
  }
  currentEl = null;
}

canvasEl.addEventListener("pointerup", finishDrag);
canvasEl.addEventListener("pointercancel", finishDrag);


/* =========================================================
   7. 버튼 연결
   ========================================================= */
startBtn.addEventListener("click", startGame);

submitBtn.addEventListener("click", function () {
  endStage("submit");           // 남은 시간과 관계없이 다음 스테이지로
});


/* =========================================================
   8. Game Over 스크롤 연출   ★이번에 새로 추가된 부분
   ---------------------------------------------------------
   [전체 동작 한 줄 요약]
   사용자가 마우스 휠로 내린 거리(scrollY)를 읽어서
   → Game Over 패널의 높이/위치와 안쪽 콘텐츠의 위치를 계산해 그려줍니다.

   [스크롤 거리에 따른 3단계]
   ① 확장 구간   : 패널이 작은 상태에서 화면 전체 높이까지 위아래로 늘어남
   ② 콘텐츠 구간 : 패널은 그대로, 안의 콘텐츠가 위로 올라가며 차례로 나타남
   ③ 마무리 구간 : 패널 아래쪽이 살짝 줄어들며 '자료 출처 + ↺' 에서 멈춤
   ※ 위로 스크롤하면 이 과정이 거꾸로 진행되어 처음 화면으로 돌아옵니다.
   ========================================================= */

/* ---------- 8-1. 숫자 설정 (느낌을 바꾸고 싶으면 여기만 수정하세요) ---------- */
const PANEL_WIDTH_RATIO  = 0.809;   // 패널 너비 = 게임 화면 너비의 80.9%
const INITIAL_RATIO      = 198 / 325; // 처음 패널의 (높이 ÷ 너비)
const EXPAND_DISTANCE    = 0.8;     // ① 확장에 필요한 스크롤 거리 (화면 높이의 0.8배)
const FINAL_HEIGHT       = 0.88;    // ③ 마지막 패널 높이 (화면 높이의 88%)
const FINAL_SOURCE_POS   = 0.30;    // ③ 마지막 화면에서 '자료 출처'가 시작하는 위치 (패널 높이의 38%)
const FINAL_ICON_POS     = 0.74;    // ③ 마지막 화면에서 ↺ 아이콘 중심 위치 (패널 높이의 82%)
const SHRINK_DISTANCE    = 0.4;     // ③ 패널이 줄어드는 스크롤 거리 (화면 높이의 0.4배)
const REVEAL_RANGE       = 0.12;    // 콘텐츠가 서서히 나타나는 범위 (화면 높이의 12%)
const CONTENT_SLOWDOWN  = 1.5;     // ★콘텐츠 이동 속도를 1.5배 느리게 (1 = 지금과 같음, 2 = 절반 속도)

/* ---------- 8-2. 계산 결과를 저장해 두는 곳 ---------- */
let geo = null;                      // 크기/위치 계산값 (measure 가 채움)
let overActive = false;              // Game Over 연출 중인지
let renderQueued = false;            // 화면 그리기 예약 여부

/* 숫자 도우미 함수들 */
function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }
function lerp(a, b, t)      { return a + (b - a) * t; }             // a→b 사이의 값 (t: 0~1)
function smooth(t)          { return t * t * (3 - 2 * t); }          // 부드러운 시작/끝

/* ---------- 8-3. Game Over 시작: 결과 채우기 + 화면 고정 + 스크롤 준비 ---------- */
function startGameOverScroll() {
  fillResult();                           // Total Time / 제출 수·인정 수 네모 채우기
  setupInteractions();                    // ★스크롤 인터랙션 준비 (하이라이트·동전·타이핑 등, 아래 섹션 10)

  window.scrollTo(0, 0);                  // 맨 위에서 시작
  pageEl.classList.add("is-fixed");       // 게임 화면을 고정 (스크롤해도 배경으로 남음)
  trackEl.hidden    = false;              // 스크롤 길이용 박스 켜기
  gameOverEl.hidden = false;              // Game Over 패널 보이기
  overActive = true;

  measure();
  render();
}

/* 결과 숫자 채우기 (Game Over 화면과 아래 본문이 같은 값을 씁니다)
   - Total Time        : 게임 시작 ~ Game Over 까지 실제 경과 시간
   - ★Tasks Submitted  : 제출 버튼(Submit)을 눌러 제출한 작업의 개수 (시간 초과로 끝난 스테이지는 제외)
   - ★Tasks Accepted   : 제출한 작업 중 정답(IoU 50% 이상)으로 인정된 작업의 개수
   (기존 "완수 개수 - 1" 점수 계산은 더 이상 쓰지 않습니다) */
function fillResult() {
  // ★두 값을 따로 셉니다. (변수 이름은 아래 코드를 그대로 쓰기 위해 completed / score 로 유지)
  let completed = 0;   // ★제출한 작업 수
  let score = 0;       // ★정답으로 인정된 작업 수
  gameRecords.forEach(function (r) {
    if (r.endedBy === "submit") {
      completed += 1;                 // 제출 버튼을 눌러 낸 작업
      if (r.solved) score += 1;       // 그중 정답 판정을 통과한 작업
    }
  });

  // 총 플레이 시간 (초)
  const seconds = (gameEndTime - gameStartTime) / 1000;
  totalTimeEl.textContent = String(Math.round(seconds)).padStart(2, "0") + " s";

  // 네모 5개: stages = 제출한 작업 수 / score = 정답으로 인정된 작업 수
  document.querySelectorAll(".go-boxes").forEach(function (group) {
    const count = group.dataset.type === "stages" ? completed : score;
    group.querySelectorAll("i").forEach(function (box, i) {
      box.classList.toggle("is-filled", i < count);
    });
  });

  // 본문 속 숫자 ("당신은 총 [ ]개의 작업을 제출했지만, 정답으로 인정된 작업은 [ ]개입니다")
  document.querySelectorAll("[data-result]").forEach(function (el) {
    el.textContent = el.dataset.result === "stages" ? completed : score;
  });

  // ★"당신의 작업은 모두 인정받았나요?" 영역 표시 조건 (게임 종료 시점의 최종 집계값 기준)
  //   - 제출한 작업이 0개이면 숨김
  //   - 제출한 작업 수 = 정답으로 인정된 작업 수 이면 숨김 (모두 인정받았으므로 보여줄 필요 없음)
  //   - 위 둘 중 하나라도 해당되면 숨기고, 둘 다 아닐 때만 표시
  creditSectionEl.hidden = (completed === 0 || completed === score);
}

/* ---------- 8-4. 크기/위치 계산 (처음 한 번 + 창 크기가 바뀔 때) ---------- */
function measure() {
  const vh = window.innerHeight;

  // 게임 화면의 현재 위치/크기 → 패널의 '처음 크기와 위치'를 정하는 기준
  const gameRect = gameEl.getBoundingClientRect();
  const compact  = gameRect.width * PANEL_WIDTH_RATIO < 700;   // 좁은 화면이면 true

  // 패널 너비 / 가로 위치 (스크롤해도 변하지 않음)
  const W    = gameRect.width * (compact ? 0.94 : PANEL_WIDTH_RATIO);
  const left = gameRect.left + (gameRect.width - W) / 2;

  // --u : 시안(너비 979px 기준)의 1px 이 실제로 몇 px 인지
  const u = W / (compact ? 600 : 979);

  panelEl.classList.toggle("is-compact", compact);
  panelEl.style.setProperty("--u", u + "px");
  panelEl.style.left  = left + "px";
  panelEl.style.width = W + "px";

  // 처음 패널의 높이(H0)와 위쪽 위치(T0): 게임 화면 중앙
  const H0 = compact ? W * 0.95 : W * INITIAL_RATIO;
  const T0 = Math.max(8, gameRect.top + (gameRect.height - H0) / 2 - gameRect.width * 0.015);

  // 마지막 패널 높이
  const finalH = vh * FINAL_HEIGHT;

  // 자료 출처와 ↺ 아이콘 사이 간격: 마지막 화면 비율(ICON_POS)에 맞게 계산
  contentEl.style.transform = "";
  contentEl.style.setProperty("--end-gap", "16px");
  const iconH = restartBtn.offsetHeight;
  const gap = Math.max(
    16,
    finalH * (FINAL_ICON_POS - FINAL_SOURCE_POS) - sourcesEl.offsetHeight - iconH / 2
  );
  contentEl.style.setProperty("--end-gap", gap + "px");

  // 각 .reveal 요소가 콘텐츠 맨 위에서 얼마나 떨어져 있는지 기록
  const contentTop = contentEl.getBoundingClientRect().top;
  const reveals = Array.prototype.map.call(
    contentEl.querySelectorAll(".reveal"),
    function (el) {
      el.style.transform = "";
      return { el: el, top: el.getBoundingClientRect().top - contentTop };
    }
  );
  const sourceTop = sourcesEl.getBoundingClientRect().top - contentTop;

  // ★인터랙션 감시 대상(WATCHES)의 위치도 같은 방식으로 기록 (reveal 의 움직임을 지운 뒤 측정)
  const watches = WATCHES.map(function (w) {
    return { w: w, top: w.el.getBoundingClientRect().top - contentTop };
  });

  // 콘텐츠가 올라가야 하는 총 거리(cMax):
  //  → 마지막에 '자료 출처'가 패널의 FINAL_SOURCE_POS 위치에 오도록 계산
  const cMax = Math.max(0, T0 + sourceTop - finalH * FINAL_SOURCE_POS);

  const A = vh * EXPAND_DISTANCE;                 // ① 확장 구간 길이
  const D = Math.min(vh * SHRINK_DISTANCE, cMax * 0.25);   // ③ 마무리 구간 길이
  const sMax = A + cMax * CONTENT_SLOWDOWN;       // ★느리게 만든 만큼 스크롤 길이도 길어짐
  
  // 스크롤 길이 만들기: 전체 스크롤 거리 + 화면 높이 한 번
  trackEl.style.height = (sMax + vh) + "px";

  // ★테두리 두께는 'CSS 에 적힌 원래 값'을 읽어야 합니다.
  //   render() 가 화면이 꽉 찼을 때 넣어 둔 0 을 먼저 지우고(= "") 측정합니다.
  panelEl.style.borderTopWidth = panelEl.style.borderBottomWidth = "";
  const borderW = parseFloat(getComputedStyle(panelEl).borderTopWidth) || 0;

  geo = {
    vh: vh, u: u, T0: T0, H0: H0, finalH: finalH,
    A: A, D: D, cMax: cMax, sMax: sMax,
    border: borderW,                              // ★위에서 읽어 둔 원래 테두리 두께
    reveals: reveals,
    watches: watches
  };
}

/* ---------- 8-5. 스크롤 위치에 맞춰 화면 그리기 ---------- */
function render() {
  renderQueued = false;
  if (!geo) return;

  const s = clamp(window.scrollY, 0, geo.sMax);   // 지금까지 내린 거리
  let top, height, c;                              // c = 콘텐츠가 올라간 거리

  if (s <= geo.A) {
    // ① 확장 구간: 위로 T0 → 0, 높이 H0 → 화면 전체
    const t = s / geo.A;
    top    = lerp(geo.T0, 0, t);
    height = lerp(geo.H0, geo.vh, t);
    c = 0;
  } else {
    // ② 콘텐츠 구간: 패널은 화면 전체 높이, 콘텐츠만 위로 올라감
    c = (s - geo.A) / CONTENT_SLOWDOWN;           // ★스크롤한 거리를 나눠서 콘텐츠가 천천히 움직임
    top    = 0;
    height = geo.vh;

    // ③ 마무리 구간: 끝나기 직전에 패널 아래쪽이 FINAL_HEIGHT 까지 줄어듦
    const d = clamp((c - (geo.cMax - geo.D)) / geo.D, 0, 1);
    height = lerp(geo.vh, geo.finalH, smooth(d));
  }

  // 패널 크기/위치 적용 (좌우 너비와 가로 위치는 그대로!)
  panelEl.style.top    = top + "px";
  panelEl.style.height = height + "px";

  // ★패널이 화면 세로 높이를 꽉 채웠을 때만 위/아래 흰 선(테두리)을 없앱니다.
  //   확장되는 중이거나 마지막에 줄어드는 중에는 선이 그대로 보입니다.
  const full = top <= 0 && height >= geo.vh - 0.5;
  panelEl.style.borderTopWidth = panelEl.style.borderBottomWidth = full ? "0" : "";
  const bw = full ? 0 : geo.border;      // 지금 실제 위쪽 테두리 두께

  // 콘텐츠 위치 적용
  //  처음에는 Game Over 제목이 원래 자리에 그대로 있고,
  //  ② 구간부터 스크롤한 만큼 위로 올라갑니다.
  const originY = geo.T0 - c;                                  // 콘텐츠 맨 위의 화면 위치
  contentEl.style.transform =
    "translate3d(0," + (originY - top - bw) + "px,0)";

  // 콘텐츠가 패널 아래쪽에 가까워지면 서서히 나타나게 하기
  const panelBottom = top + height;
  const range = geo.vh * REVEAL_RANGE;
  geo.reveals.forEach(function (r) {
    const y = originY + r.top;                                 // 요소 윗부분의 화면 위치
    const o = clamp((panelBottom - y) / range, 0, 1);          // 0(안 보임) ~ 1(완전히 보임)
    r.el.style.opacity   = o;
    r.el.style.transform = o < 1 ? "translateY(" + ((1 - o) * geo.u * 18) + "px)" : "";
  });

  // ★[N5] 스크롤 연동 크기 변화 (건물 ↑ / 캐릭터 ↓)
  updateScrub(originY, panelBottom);
  if (chaosCheck) chaosCheck();                              // ★[N6] 화면에 보일 때만 움직임

  // ★화면에 '진입'했는지 검사: 패널 아래쪽에서 REVEAL 구간의 60% 만큼 올라오면 진입으로 봅니다.
  //   (한 번 시작한 애니메이션은 다시 시작하지 않습니다)
  geo.watches.forEach(function (item) {
    const w = item.w;
    if (w.started) return;
    if (w.el.getClientRects().length === 0) return;           // 숨겨진 구역(E)은 건너뜀
    const y = originY + item.top;
    if (panelBottom - y >= range * ENTER_AT) {
      w.started = true;
      w.fn();
    }
  });
}

/* 스크롤/창 크기 이벤트가 연달아 와도 한 프레임에 한 번만 그리기 */
function queueRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(render);
}

window.addEventListener("scroll", function () {
  if (overActive) queueRender();
}, { passive: true });

window.addEventListener("resize", function () {
  if (!overActive) return;
  measure();
  render();
});

/* ↺ 버튼: 처음부터 다시 시작 (페이지를 새로 불러옵니다) */
restartBtn.addEventListener("click", function () {
  window.scrollTo(0, 0);
  window.location.reload();
});

/* 새로고침 후에도 맨 위에서 시작하도록 */
if ("scrollRestoration" in history) {
  history.scrollRestoration = "manual";
}


/* =========================================================
   10. 스크롤 인터랙션   ★이번에 새로 추가된 부분
   ---------------------------------------------------------
   각 효과는 "화면에 들어올 때" 한 번만 시작됩니다.
   ① 형광펜(하이라이트)  ② 동전 낙하(C-1)  ③ 타이핑 효과(D·E·G)
   ④ 캐릭터 아래→위 발색(F)  ⑤ 동전 픽셀 소멸(G)
   ※ 속도/크기는 바로 아래 숫자만 바꾸면 됩니다.
   ========================================================= */
const ENTER_AT        = 0.6;     // 화면 진입 판단 (0~1, 클수록 더 올라와야 시작)
const TYPE_MS         = 35;      // 타이핑: 글자 하나가 나타나는 간격 (밀리초, 일정한 속도)
const COIN_FALL_MS    = 300;     // 동전 한 개가 떨어지는 시간 (밀리초)
const COIN_BOUNCE_MS  = 200;     // 닿은 뒤 통통 튀는 시간 (밀리초)
const COIN_INTERVAL_MS = 110;    // ★다음 동전이 출발하기까지의 간격 (밀리초). 낙하 시간보다 짧으면 앞 동전이 닿기 전에 출발
const CHAR_FILL_MS    = 1500;    // 캐릭터 발색: 아래에서 맨 위까지 차오르는 시간 (밀리초)
const CHAR_FILL_DELAY_MS = 500;  // ★캐릭터 발색: 화면에 들어온 뒤 시작까지 기다리는 시간 (밀리초, 500 = 0.5초)
const FLIP_DELAY_MS   = 800;     // [C-2] 동전 뒤집기: 격자가 보인 뒤 시작까지 기다리는 시간 (밀리초)
const FLIP_MS         = 1200;    // [C-2] 동전 뒤집기: 한 개가 180도 도는 데 걸리는 시간 (밀리초)
const FLIP_STAGGER_MS = 170;     // [C-2] 대각선 그룹 사이의 시간차 (밀리초)
const PIXEL_BLOCK     = 14;      // 픽셀 소멸: 조각 하나의 크기 (동전 그림 기준 px, 작을수록 곱고 무거움)
const PIXEL_TIME_MS   = 2200;    // 픽셀 소멸: 전체 시간 (밀리초)
// 운영체제에서 "동작 줄이기"를 켠 사람은 애니메이션 없이 완성된 모습만 보여 줍니다.
const REDUCED = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const WATCHES = [];              // 화면 진입을 감시할 요소 목록 { el, fn, started }
let interactionsReady = false;

/* el 이 화면에 들어오면 fn 을 한 번 실행 */
function watchEnter(el, fn) {
  WATCHES.push({ el: el, fn: fn, started: false });
}

function wait(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function setupInteractions() {
  if (interactionsReady) return;
  interactionsReady = true;

  /* ---- ① 형광펜: 칠해진 폭이 0% 에서 시작 → 진입하면 100% ---- */
  document.querySelectorAll(".go-mark").forEach(function (mark) {
    if (REDUCED) return;
    mark.classList.add("hl");
    watchEnter(mark, function () { mark.classList.add("is-on"); });
  });

  /* ---- ② [C-1] 동전 낙하: 금색 10개 → 다 쌓이면 → 주황색 6개 ---- */
  const firstBars = document.querySelector(".go-wage .bars--coins");
  if (firstBars && !REDUCED) {
    const stacks = firstBars.querySelectorAll(".coins");           // [금색, 주황색]
    stacks.forEach(function (st) {
      st.querySelectorAll(".coin").forEach(function (c) { c.classList.add("is-waiting"); });
    });
    watchEnter(firstBars, function () {
      // 금색이 완전히 끝난 뒤에 주황색이 시작됩니다.
      dropStack(stacks[0]).then(function () { return dropStack(stacks[1]); });
    });
  }

  /* ---- ⑥ [C-2] 동전 25개: 왼쪽 아래 → 오른쪽 위 대각선으로 차례로 뒤집힘 ----
     같은 대각선의 동전은 같은 그룹(같은 시각)에 뒤집힙니다. 오른쪽 위 1개는 뒤집지 않습니다. */
  const flipGrid = document.querySelector(".coin-grid");
  if (flipGrid) {
    const flips = Array.prototype.slice.call(flipGrid.querySelectorAll(".coin-flip"));
    const targets = [];                                   // { el, group }
    flips.forEach(function (el, i) {
      const row = Math.floor(i / 5), col = i % 5;         // row 0 = 맨 위 줄
      if (row === 0 && col === 4) return;                 // 오른쪽 위 동전: 그대로 (금색)
      targets.push({ el: el, group: col + (4 - row) });   // 왼쪽 아래 = 0, 오른쪽 위 쪽으로 갈수록 커짐
    });
    if (REDUCED) {
      targets.forEach(function (t) { t.el.querySelector(".coin-flip__body").style.transform = "rotateY(180deg)"; });
    } else {
      watchEnter(flipGrid, function () {
        targets.forEach(function (t) { buildCoinRim(t.el); });
        wait(FLIP_DELAY_MS).then(function () {
          targets.forEach(function (t) {
            setTimeout(function () { flipCoin(t.el); }, t.group * FLIP_STAGGER_MS);   // 그룹마다 시간차
          });
        });
      });
    }
  }

  /* ---- ⑤ [G] 주황색 동전 5개 위에 6번째 동전을 올려 두고, 그 동전을 픽셀로 소멸 ---- */
  const secondBars = document.querySelector(".go-wage2 .bars--coins");
  if (secondBars && !REDUCED) {
    const tower = secondBars.querySelector(".coins--orange5");
    // 6번째 동전: 5번째 동전 위(디자인상 112px 위)에 놓습니다. (주황 더미의 한 칸 높이 = 112/756)
    const top = document.createElement("img");
    top.className = "coin coin--vanish";
    top.src = "images/coin-side-orange.png";
    top.alt = "";
    top.style.left = (51 / 624 * 100) + "%";
    top.style.top  = (-108 / 756 * 100) + "%";
    tower.appendChild(top);
    watchEnter(secondBars, function () {
      wait(900).then(function () { disintegrate(top, tower); });   // 탑이 보인 뒤 0.9초 있다가 시작
    });
  }

  /* ---- ③ 타이핑 효과: [E] .go-body--left / [G] .go-body--wide / [D] 말풍선 ---- */
  document.querySelectorAll(".go-body.go-body--left, .go-body.go-body--wide, .go-body.go-body--type").forEach(function (p) {
    prepareTyping(p);
    watchEnter(p, function () { runTyping(p); });
  });
  [bubble1, bubble2].forEach(function (b) {      // ★말풍선 2개 (첫 번째 [D], 두 번째 [N6])
    if (b) watchEnter(b.el, function () { b.enter(); });
  });

  /* ---- ④ [F] 캐릭터 발색: 흰색 → 주황색 (아래→위). 마지막 흰색 캐릭터는 제외 ---- */
  if (!REDUCED) {
    document.querySelectorAll(".crowd .char:not(.char--white), .trio .char:not(.char--white)").forEach(function (ch) {   // ★[N1] 캐릭터 3명 중 주황 1명도 같은 효과
      ch.classList.add("char--fill");
      ch.style.setProperty("--char-fill", "0");
      watchEnter(ch, function () {
  setTimeout(function () { fillCharacter(ch); }, CHAR_FILL_DELAY_MS);   // ★0.5초 뒤에 색이 차오르기 시작
});
    });
  }

  /* ---- ⑦ ★새 구간 순차 등장: class="seq" 상자의 자식들이 화면에 들어오면 차례로 나타납니다 ----
     (점 100개 / 지역 이름표 / Work 박스 / 이유 이름표 / 건물 창문)
     간격과 시간은 CSS 의 --seq-step (다음 것이 나타나기까지의 간격), --seq-dur (나타나는 데 걸리는 시간) 입니다. */
  document.querySelectorAll(".seq").forEach(function (box) {
    Array.prototype.forEach.call(box.children, function (c, i) { c.style.setProperty("--i", i); });
    if (REDUCED) return;                       // 동작 줄이기: 처음부터 다 보임
    box.classList.add("seq-ready");
    watchEnter(box, function () { box.classList.add("is-on"); });
  });

  /* ---- ⑨ ★[N4] 걱정하는 캐릭터 위 이름표 4개: 동전처럼 위에서 떨어져 머리 위에 쌓임 ----
     (맨 아래 이름표가 먼저 닿고, 그 위로 하나씩 차례로 떨어집니다) */
  const reasonsBox = document.querySelector(".reasons__tags");
  if (reasonsBox && !REDUCED) {
    const tags = Array.prototype.slice.call(reasonsBox.children).reverse();   // 아래 → 위
    tags.forEach(function (t) { t.classList.add("is-waiting"); });
    watchEnter(reasonsBox, function () { dropItems(tags); });
  }

  /* ---- ⑩ ★[N5] 건물은 커지고 캐릭터는 작아지는 스크롤 연동 효과 ---- */
  setupScrub();

  /* ---- ⑪ ★[N2] 세계지도: 지역에 마우스를 올리면(터치하면) 정보 상자 표시 ---- */
  setupRegionHover();

  /* ---- ⑫ ★[N6] 검열 문자: 혼란스럽게 바뀌며 움직임 ---- */
  setupChaos();

  /* ---- ⑬ ★[N1] 통계 화면 스크롤 스냅 + 수치 하이라이트 ---- */
  setupStats();
}


/* ---------- ⑥ [C-2] 동전 뒤집기 ---------- */
/* 동전 두께(측면): 둘레에 얇은 띠 32개를 빙 둘러 세웁니다. */
function buildCoinRim(flipEl) {
  const body = flipEl.querySelector(".coin-flip__body");
  const N = 32;
  for (let i = 0; i < N; i++) {
    const rim = document.createElement("span");
    rim.className = "coin-flip__rim";
    rim.style.setProperty("--a", (360 / N * i) + "deg");
    body.insertBefore(rim, body.firstChild);
  }
}

/* 중심축(Y축) 기준 0 → 180도, 시작/끝은 천천히(ease-in-out). 360도 돌지 않음. */
function flipCoin(flipEl) {
  const body = flipEl.querySelector(".coin-flip__body");
  const anim = body.animate(
    [{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }],
    { duration: FLIP_MS, easing: "ease-in-out", fill: "forwards" }
  );
  anim.finished.then(function () {
    body.style.transform = "rotateY(180deg)";       // 끝난 모습(뒷면)을 고정
    anim.cancel();
  });
}


/* ---------- ② 동전 낙하 ---------- */
/* 한 더미의 동전을 아래쪽부터 한 개씩 떨어뜨림. 모두 끝나면 resolve 되는 Promise 를 돌려줍니다. */
function dropStack(stack) {
  return dropItems(Array.prototype.slice.call(stack.querySelectorAll(".coin")));   // 아래 → 위 순서
}

/* ★동전뿐 아니라 [N4] 이유 이름표도 같은 방식으로 떨어뜨리기 위해 분리한 함수
   items : 떨어질 요소들 (먼저 바닥에 닿는 것부터 순서대로) */
function dropItems(coins) {
  const anims = [];
  let chain = Promise.resolve();
  coins.forEach(function (coin) {
    chain = chain.then(function () {
      const r = coin.getBoundingClientRect();
      const dist = r.bottom + 30;                                  // 화면 맨 위 바깥에서 시작
      const bounce = Math.max(6, (geo ? geo.u : 1) * 9);           // 튀어 오르는 높이(px)
      const total = COIN_FALL_MS + COIN_BOUNCE_MS;
      const f = COIN_FALL_MS / total;                              // 떨어지는 구간 비율
      const anim = coin.animate([
        { transform: "translateY(" + (-dist) + "px)", offset: 0,            easing: "cubic-bezier(.5,0,.9,.6)" },  // 점점 빨라짐(중력)
        { transform: "translateY(0)",                  offset: f,            easing: "ease-out" },                   // 닿음
        { transform: "translateY(" + (-bounce) + "px)", offset: f + (1 - f) * 0.35, easing: "ease-in" },             // 통! (반동)
        { transform: "translateY(0)",                  offset: f + (1 - f) * 0.7, easing: "ease-out" },
        { transform: "translateY(" + (-bounce * 0.3) + "px)", offset: f + (1 - f) * 0.85, easing: "ease-in" },       // 작은 반동
        { transform: "translateY(0)",                  offset: 1 }
      ], { duration: total, fill: "backwards" });
      coin.classList.remove("is-waiting");                         // 보이게 (애니메이션 첫 프레임은 화면 위)
      anims.push(anim.finished);
      return wait(COIN_INTERVAL_MS);                                   // 바닥에 닿으면 다음 동전 출발
    });
  });
  return chain.then(function () { return Promise.all(anims); });
}


/* ---------- ③ 타이핑 효과 ---------- */
/* 글자를 한 글자씩 <span class="tw-ch"> 로 감싸고 모두 숨김 (자리는 그대로 차지) */
function prepareTyping(el) {
  if (REDUCED) return;
  const nodes = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const chars = [];
  nodes.forEach(function (node) {
    let t = node.nodeValue.replace(/\s+/g, " ");
    const prev = node.previousSibling, next = node.nextSibling;
    if (!prev || prev.nodeName === "BR") t = t.replace(/^ +/, "");   // 줄 맨 앞 공백 제거
    if (!next || next.nodeName === "BR") t = t.replace(/ +$/, "");   // 줄 맨 끝 공백 제거
    if (t === "") { node.parentNode.removeChild(node); return; }
    const frag = document.createDocumentFragment();
    Array.from(t).forEach(function (ch) {
      const sp = document.createElement("span");
      sp.className = "tw-ch";
      sp.textContent = ch;
      frag.appendChild(sp);
      chars.push(sp);
    });
    node.parentNode.replaceChild(frag, node);
  });
  el._tw = chars;
  if (el._twRaf) cancelAnimationFrame(el._twRaf);
}

/* 준비된 글자를 일정한 속도로 하나씩 보이게 함 (+ 깜빡이는 | 커서) */
function runTyping(el) {
  const chars = el._tw;
  if (!chars || REDUCED) return;
  if (el._twRaf) cancelAnimationFrame(el._twRaf);
  const t0 = performance.now();
  let shown = 0;
  function step(now) {
    const target = Math.min(chars.length, Math.floor((now - t0) / TYPE_MS) + 1);
    while (shown < target) {
      if (shown > 0) chars[shown - 1].classList.remove("cur");
      chars[shown].classList.add("on", "cur");
      shown++;
    }
    if (shown < chars.length) {
      el._twRaf = requestAnimationFrame(step);
    } else {
      chars[chars.length - 1].classList.remove("cur");            // 다 쓰면 커서 사라짐
    }
  }
  el._twRaf = requestAnimationFrame(step);
}


/* ---------- ④ 캐릭터 하단 발색 ---------- */
function fillCharacter(ch) {
  const t0 = performance.now();
  function step(now) {
    const p = Math.min(1, (now - t0) / CHAR_FILL_MS);            // 0 → 1 (일정한 속도)
    ch.style.setProperty("--char-fill", p);
    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      // 끝: 원래의 주황색 캐릭터로 되돌림 (가장자리에 흰 테두리가 남지 않게)
      ch.classList.remove("char--fill");
      ch.style.removeProperty("--char-fill");
    }
  }
  requestAnimationFrame(step);
}


/* ---------- ⑤ 동전 픽셀 소멸 ---------- */
/* coin(img) 을 작은 정사각형 조각으로 나눠 위쪽/주변으로 흩날리며 투명해지게 합니다. */
function disintegrate(coin, stack) {
  const finish = function () { if (coin.parentNode) coin.parentNode.removeChild(coin); };
  const draw = function () {
    const nw = coin.naturalWidth, nh = coin.naturalHeight;
    if (!nw) { finish(); return; }

    // 1) 동전 모양(타원 + 옆면)을 따라 정사각형 조각(블록) 목록 만들기
    //    ※ 그림의 픽셀 색을 읽는 방식(getImageData)은 index.html 을 더블클릭으로 열었을 때
    //      브라우저가 막기 때문에, 모양을 계산으로 구해서 조각을 나눕니다.
    const B = PIXEL_BLOCK;
    const RX = nw / 2, RY = 113.5, SIDE = nh - 2 * RY;        // 위쪽 타원 반지름, 옆면 높이
    const cells = [];
    for (let by = 0; by < nh; by += B) {
      for (let bx = 0; bx < nw; bx += B) {
        const cx = bx + B / 2 - RX, cy = by + B / 2;
        const inTop = (cx / RX) * (cx / RX) + ((cy - RY) / RY) * ((cy - RY) / RY) <= 1.12;
        const inBot = (cx / RX) * (cx / RX) + ((cy - RY - SIDE) / RY) * ((cy - RY - SIDE) / RY) <= 1.12;
        const inMid = Math.abs(cx) <= RX && cy >= RY && cy <= RY + SIDE;
        if (inTop || inBot || inMid) cells.push({ bx: bx, by: by });
      }
    }

    // 2) 화면 위의 동전 크기에 맞는 캔버스 만들기 (사방으로 흩어질 여백 포함)
    const cr = coin.getBoundingClientRect();
    const sr = stack.getBoundingClientRect();
    const sc = cr.width / nw;                                       // 그림 1px = 화면 몇 px
    const marginX = cr.width * 0.9, marginTop = cr.width * 1.3, marginBottom = cr.width * 0.5;
    const cw = cr.width + marginX * 2, ch = cr.height + marginTop + marginBottom;
    const dpr = window.devicePixelRatio || 1;
    const cv = document.createElement("canvas");
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    cv.style.cssText = "position:absolute;pointer-events:none;z-index:3;" +
      "left:" + (cr.left - sr.left - marginX) + "px;top:" + (cr.top - sr.top - marginTop) + "px;" +
      "width:" + cw + "px;height:" + ch + "px;";
    stack.appendChild(cv);
    const ctx = cv.getContext("2d");
    ctx.scale(dpr, dpr);

    // 3) 조각마다 크기/방향/속도/시작 시점을 조금씩 다르게
    const cellPx = B * sc;
    const spread = PIXEL_TIME_MS * 0.45;                            // 시작 시점이 퍼지는 폭
    const life0 = PIXEL_TIME_MS * 0.55;                             // 한 조각이 날아가는 시간
    cells.forEach(function (c) {
      c.x = marginX + c.bx * sc;
      c.y = marginTop + c.by * sc;
      c.size = cellPx * (0.65 + Math.random() * 0.7);               // 크기 차이
      c.alpha = 1;
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;   // 위쪽 중심, 좌우로 퍼짐
      const sp = cr.width * (0.25 + Math.random() * 0.75) / (life0 / 1000); // px/초
      c.vx = Math.cos(ang) * sp;
      c.vy = Math.sin(ang) * sp;
      c.delay = ((c.bx / nw) * 0.45 + Math.random() * 0.55) * spread;       // 왼쪽부터 + 무작위
      c.life = life0 * (0.7 + Math.random() * 0.5);
    });

    // 4) 매 프레임: 남은 동전 그림을 그리고, 떨어져 나간 조각 자리는 지우고, 날아가는 조각을 그림
    coin.style.visibility = "hidden";                               // 원래 그림은 숨기고 캔버스가 대신 보여 줌
    const t0 = performance.now();
    function frame(now) {
      const t = now - t0;
      ctx.clearRect(0, 0, cw, ch);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.drawImage(coin, marginX, marginTop, cr.width, cr.height);
      let alive = false;
      // 떨어져 나간 조각 자리를 지움 (동전 모양이 점점 해체됨)
      ctx.globalCompositeOperation = "destination-out";
      cells.forEach(function (c) {
        if (t >= c.delay) ctx.fillRect(c.x - 0.5, c.y - 0.5, cellPx + 1, cellPx + 1);
      });
      ctx.globalCompositeOperation = "source-over";
      cells.forEach(function (c) {
        const k = (t - c.delay) / c.life;                           // 0 → 1
        if (k < 1) alive = true;
        if (k < 0 || k >= 1) return;
        const sec = (t - c.delay) / 1000;
        ctx.globalAlpha = c.alpha * (1 - k);                        // 점점 투명
        // 동전 그림의 해당 조각을 그대로 오려서 그림 (색이 원본과 같음)
        ctx.drawImage(coin, c.bx, c.by, B, B, c.x + c.vx * sec, c.y + c.vy * sec, c.size, c.size);
      });
      if (alive) {
        requestAnimationFrame(frame);
      } else {
        if (cv.parentNode) cv.parentNode.removeChild(cv);           // 끝: 맨 위 동전은 완전히 사라지고 정지
        finish();
      }
    }
    requestAnimationFrame(frame);
  };
  if (coin.complete) draw(); else coin.addEventListener("load", draw);
}


/* =========================================================
   9. 말풍선 (◀ ▶ 로 문장 넘기기)   ★이번에 새로 추가된 부분
   ---------------------------------------------------------
   ◀ ▶ 를 누를 때마다 BUBBLE_TEXTS 의 문단이 차례대로 나타납니다.
   (처음 문단에서는 ◀, 마지막 문단에서는 ▶ 가 비활성화됩니다. 순환하지 않습니다)
   - 가장 바깥 [ ] 안의 [ ] 하나가 "문단 하나" 입니다.
   - 문단 안의 "글자" 하나가 "한 줄" 입니다.
   - 문장을 바꾸고 싶으면 따옴표 안의 글만 고치세요.
   ========================================================= */
const BUBBLE_TEXTS = [
  // 1번째 (맨 처음 보이는 문단)
  [
    "AET(할당된 예상 시간, Allocated Expected Time)는",
    "모든 것을 좌우하는 절대적인 기준입니다.",
    "특히 대규모 해고가 잇따르는 상황에서는 더욱 그렇습니다."
  ],
  // 2번째
  [
    "특정 작업에 대해 정해진 시간을 초과해서는 안되며,",
    "만약 초과할 경우 그에 대한 보상을 받을 수 없습니다."
  ],
  // 3번째
  [
    "예를 들어 유튜브 영상이 규정을 위반하지 않았는지",
    "검토해야 하는 상황에서, 영상 길이가 3시간에 달할 수도 있지만",
    "검토 작업에 할당된 시간은 고작 5분뿐입니다."
  ],
  // 4번째
  [
    "결국 영상을 매우 서둘러서 확인해야 하는 상황이 벌어집니다.",
    "만약 제가 10분을 들여 영상을 검토하더라도,",
    "보상은 5분치에 대해서만 지급됩니다.",
    "회사가 책정한 보상 기준 시간이 5분이기 때문입니다."
  ],
  // 5번째
  [
    "게다가 어떤 프로젝트는 작업에 소요되는 시간이",
    "우리 마음대로 결정되는 게 아니라,",
    "AI의 상태에 따라 좌우되기도 합니다."
  ],
  // 6번째 (마지막)
  [
    "한 사례로, AI의 취약점을 찾는",
    "2시간짜리 작업을 한 적이 있었습니다.",
    "이때 만약 2시간 안에 AI가 오류를 일으키지 않으면,",
    "2시간을 허비하고도 아무런 보상을 받지 못하는 것입니다."
  ]
];

/* ★두 번째 말풍선 (N6 구간, 70% / 62% 이야기)의 문단입니다. 첫 번째와 같은 방식으로 문단을 더 넣을 수 있습니다. */
const BUBBLE_TEXTS_2 = [
  [
    "미국 연구에서 데이터 라벨링 작업자의 70%는",
    "민감한 콘텐츠를 다루기 위한 동의서에 서명하라는 요구를 받았습니다.",
    "62%는 회사에서 정신건강 지원을 전혀 받지 못한다고 답했습니다."
  ],
  [                                                     // ★▶ 를 누르면 나오는 두 번째 문단
    "게다가 일부 데이터 노동 계약에는 비밀유지계약(NDA)이 포함됩니다.",
    "이는 영업비밀을 보호한다는 목적을 넘어, 작업자가 자신의 업무 경험을",
    "가족이나 치료사에게 이야기하지 못하게 만들기도 합니다."
  ]
];

/* ★말풍선 하나를 만드는 함수 (첫 번째와 두 번째가 같은 코드를 씁니다)
   rootId / textId / prevId / nextId : index.html 에 적힌 id,  texts : 위의 문단 목록 */
function createBubble(rootId, textId, prevId, nextId, texts) {
  const rootEl = document.getElementById(rootId);
  if (!rootEl) return null;
  const textEl = document.getElementById(textId);
  const prevEl = document.getElementById(prevId);
  const nextEl = document.getElementById(nextId);
  let entered = false;               // ★말풍선이 화면에 들어온 뒤에만 타이핑을 시작
  let index = 0;                     // 지금 보이는 문단 번호 (0 = 첫 번째)
  let timer = null;

  /* 현재 번호의 문단을 말풍선에 그리기 */
  function render() {
    textEl.textContent = "";
    texts[index].forEach(function (line, i) {
      if (i > 0) textEl.appendChild(document.createElement("br"));
      textEl.appendChild(document.createTextNode(line));
    });
    // ★[D] 타이핑 효과: 글자를 숨겨 두었다가, 말풍선이 화면에 있으면 바로 한 글자씩 써 줍니다.
    prepareTyping(textEl);
    if (entered) runTyping(textEl);
    // 처음에서는 ◀, 마지막에서는 ▶ 를 비활성화
    prevEl.disabled = index === 0;
    nextEl.disabled = index === texts.length - 1;
  }

  /* step: -1 (이전) 또는 +1 (다음) */
  function move(step) {
    const next = clamp(index + step, 0, texts.length - 1);
    if (next === index) return;       // 처음/끝에서는 아무 일도 일어나지 않음
    index = next;
    // 살짝 사라졌다가(0.18초) 새 문단이 나타남
    textEl.classList.add("is-changing");
    clearTimeout(timer);
    timer = setTimeout(function () {
      render();
      textEl.classList.remove("is-changing");
    }, 180);
  }

  prevEl.addEventListener("click", function () { move(-1); });
  nextEl.addEventListener("click", function () { move(1); });
  render();                           // 처음 문단 표시

  return {
    el: rootEl,
    enter: function () { entered = true; runTyping(textEl); }   // 화면에 들어오면 첫 문단 타이핑 시작
  };
}

const bubble1 = createBubble("bubble",  "bubbleText",  "bubblePrev",  "bubbleNext",  BUBBLE_TEXTS);
const bubble2 = createBubble("bubble2", "bubbleText2", "bubblePrev2", "bubbleNext2", BUBBLE_TEXTS_2);


/* =========================================================
   11. ★새로 추가된 인터랙션 [N1]~[N6]
   ========================================================= */

/* ---------- [N5] 스크롤 연동 크기 변화 ----------
   장면의 중심이 화면 가운데에 가까울수록 p 가 1 에 가까워집니다. (영역을 벗어나면 0 → 원래 크기)
   건물: 1 → 1 + SCRUB_BUILDING_GROW   캐릭터: 1 → 1 - SCRUB_CHAR_SHRINK
   같은 p 값으로 동시에 계산하므로 스크롤을 멈추면 그 크기로 멈추고, 올리면 거꾸로 돌아갑니다. */
const SCRUB_BUILDING_GROW = 0.35;   // 건물이 최대 얼마나 커질지 (0.35 = 35% 커짐)
const SCRUB_CHAR_SHRINK   = 0.45;   // 캐릭터가 최대 얼마나 작아질지 (0.45 = 45% 작아짐)
const SCRUB_ZONE          = 0.38;   // 효과가 일어나는 구간 (화면 높이의 비율. 클수록 넓은 구간에 걸쳐 변함)
let scrubItems = [];

function setupScrub() {
  scrubItems = Array.prototype.map.call(document.querySelectorAll(".scene[data-scrub]"), function (scene) {
    return { el: scene, b: scene.querySelector(".building"), c: scene.querySelector(".char") };
  });
}

function updateScrub(originY, panelBottom) {
  if (!scrubItems.length || REDUCED) return;
  scrubItems.forEach(function (it) {
    if (!it.reveal) it.reveal = geo.reveals.filter(function (r) { return r.el === it.el; })[0];
    if (!it.reveal) return;
    const center = originY + it.reveal.top + it.el.offsetHeight / 2;   // 장면 중심의 화면 위치
    // ★장면이 화면 아래(0.85)에서 가운데(0.5 - ZONE)로 올라오는 동안 0 → 1.  한 번 커지면 그 크기를 계속 유지합니다.
    const from = geo.vh * 1.05, to = 0;   // ★변화 구간을 약 3배로 늘림 → 크기 변화 속도 약 0.33배
    const p = clamp((from - center) / (from - to), 0, 1);
    it.p = Math.max(it.p || 0, p);                                    // 줄어들지 않게 (최대값 유지)
    const e = it.p * it.p * (3 - 2 * it.p);
    if (it.b) it.b.style.transform = "scale(" + (1 + SCRUB_BUILDING_GROW * (panelEl.classList.contains("is-compact") ? 0.5 : 1) * e).toFixed(4) + ")";
    if (it.c) it.c.style.transform = "scale(" + (1 - SCRUB_CHAR_SHRINK * e).toFixed(4) + ")";
  });
}

/* ---------- [N2] 세계지도 지역 호버 / 터치 ----------
   지도 위의 투명한 영역(.region__hot 의 data-region)에 마우스를 올리면 같은 data-region 의 이름표가 나타납니다.
   - 마우스: 올리면 표시, 벗어나면 숨김, 다른 지역으로 옮기면 바로 교체
   - 터치: 누르면 표시, 같은 지역 다시 누르거나 지도 바깥을 누르면 숨김 */
function setupRegionHover() {
  const map = document.querySelector(".region");
  if (!map) return;
  const tags = {};
  map.querySelectorAll(".region__tag").forEach(function (t) { tags[t.dataset.region] = t; });
  let current = null;
  function show(id) {
    if (current === id) return;
    if (current && tags[current]) tags[current].classList.remove("is-on");
    current = id;
    if (id && tags[id]) tags[id].classList.add("is-on");
  }
  map.querySelectorAll(".region__hot g").forEach(function (g) {
    const id = g.dataset.region;
    g.addEventListener("pointerenter", function (e) { if (e.pointerType === "mouse") show(id); });
    g.addEventListener("pointerleave", function (e) { if (e.pointerType === "mouse") show(null); });
    g.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      show(current === id ? null : id);
      e.stopPropagation();
    });
  });
  document.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" && current && !e.target.closest(".region__hot")) show(null);
  });
}

/* ---------- [N6] 검열 문자: 슬롯머신 숫자처럼 제자리에서 문자 모양만 바뀝니다 ----------
   가운데에 고정된 칸(글자 하나 = 칸 하나)들이 각자 불규칙한 간격으로 다른 기호로 바뀌고,
   바뀔 때 아래→위로 굴러 올라오는 느낌을 줍니다. 가끔 칸 수(글자 길이)도 바뀝니다.
   화면에 보일 때만 움직이고, 벗어나면 멈췄다가 돌아오면 이어집니다. */
const CHAOS_SYMBOLS = "@#$%&!*^?~+=";
const CHAOS_MIN = 5, CHAOS_MAX = 10;       // 글자(칸) 수의 범위
let chaosCheck = null;
function setupChaos() {
  const box = document.getElementById("chaos");
  if (!box) return;
  const rnd = function (a, b) { return a + Math.random() * (b - a); };
  const sym = function () { return CHAOS_SYMBOLS.charAt(Math.floor(Math.random() * CHAOS_SYMBOLS.length)); };
  const row = document.createElement("div");
  row.className = "chaos__row";
  box.appendChild(row);
  const cells = [];
  let running = false;

  function addCell() {
    const c = document.createElement("span");
    c.className = "chaos__cell";
    c.textContent = sym();
    row.appendChild(c);
    const it = { el: c, timer: null };
    cells.push(it);
    if (running) tick(it);
  }
  function removeCell() {
    const it = cells.pop();
    if (!it) return;
    clearTimeout(it.timer);
    row.removeChild(it.el);
  }
  for (let i = 0; i < 8; i++) addCell();
  if (REDUCED) { clearTimers(); return; }

  function tick(it) {
    if (!running) return;
    it.el.textContent = sym();
    if (!REDUCED) {                                           // 굴러 올라오는 모션 다시 시작
      it.el.classList.remove("is-roll"); void it.el.offsetWidth; it.el.classList.add("is-roll");
    }
    it.timer = setTimeout(function () { tick(it); }, rnd(50, 380));   // 칸마다 불규칙한 간격
  }
  function clearTimers() { cells.forEach(function (it) { clearTimeout(it.timer); }); }
  let lenTimer = null;
  function changeLen() {                                      // 가끔 글자 수 바꾸기
    if (!running) return;
    const target = CHAOS_MIN + Math.floor(Math.random() * (CHAOS_MAX - CHAOS_MIN + 1));
    while (cells.length < target) addCell();
    while (cells.length > target) removeCell();
    lenTimer = setTimeout(changeLen, rnd(300, 1100));
  }
  function start() {
    if (running) return;
    running = true;
    cells.forEach(function (it) { tick(it); });
    lenTimer = setTimeout(changeLen, rnd(300, 900));
  }
  function stop() { running = false; clearTimers(); clearTimeout(lenTimer); }
  function check() {
    const r = box.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight) start(); else stop();
  }
  chaosCheck = check;                                         // render() 가 화면을 그린 직후마다 호출
  check();
}

/* ---------- [N1] 통계 화면: 스크롤 스냅 + 수치 하이라이트 (86% → 25% → 22% → 77%) ----------
   1) 점 격자가 화면 중앙에 오면 스크롤이 그 자리에 '잡힙니다'. (이 화면에서만)
   2) 잡힌 동안 휠/트랙패드/스와이프/방향키로 '아래로' 한 번 움직일 때마다 다음 수치가 강조됩니다.
      수치(주황 형광펜) + 점(왼쪽 위부터 순서대로 주황색)이 같은 시간에 진행되고, 끝나면 둘 다 흰색으로 돌아갑니다.
      앞의 것이 완전히 끝나야 다음 입력을 받습니다.
   3) 4개가 모두 끝나면 스냅이 풀리고 평소처럼 스크롤됩니다. 위로 스크롤하면 스냅 없이 올라갑니다. */
const STAT_COUNTS    = [86, 25, 22, 77];
const STAT_FILL_MS   = 1000;    // 점이 n개 채워지는 전체 시간 (수치 하이라이트도 같은 시간)
const STAT_HOLD_MS   = 700;     // 다 채운 뒤 유지하는 시간
const STAT_RESET_MS  = 450;     // 흰색으로 돌아가는 시간
const SNAP_BAND      = 0.22;    // 스냅이 걸리는 범위 (화면 높이의 비율)
const SNAP_MOVE_MS   = 400;     // 중앙으로 맞추는 시간
function setupStats() {
  const dotsEl = document.querySelector(".dots");
  const marks = Array.prototype.slice.call(document.querySelectorAll(".stat-mark"));
  if (!dotsEl || marks.length !== 4 || REDUCED) return;
  const dots = Array.prototype.slice.call(dotsEl.children);
  let stepIdx = 0, busy = false, locked = false, armed = true, done = false, moving = false, lockY = 0;
  let touchY = null;

  function target() {                                           // 점 격자가 화면 가운데에 오는 scrollY
    if (!geo) return null;
    if (!dotsEl._r) dotsEl._r = geo.reveals.filter(function (r) { return r.el === dotsEl; })[0];
    const r = dotsEl._r;
    if (!r) return null;
    const mid = r.top + dotsEl.offsetHeight / 2;
    return geo.A + (geo.T0 + mid - geo.vh / 2) * CONTENT_SLOWDOWN;
  }
  function runStep() {
    busy = true;
    const n = STAT_COUNTS[stepIdx], mark = marks[stepIdx];
    mark.classList.add("is-hot");
    mark.style.transitionDuration = STAT_FILL_MS + "ms";
    const per = STAT_FILL_MS / n;
    for (let i = 0; i < n; i++) {
      (function (i) { setTimeout(function () { dots[i].classList.add("is-hot"); }, i * per); })(i);
    }
    return wait(STAT_FILL_MS + STAT_HOLD_MS).then(function () {
      mark.classList.remove("is-hot");
      dots.forEach(function (d) { d.classList.remove("is-hot"); });
      return wait(STAT_RESET_MS + 100);
    }).then(function () {
      mark.style.transitionDuration = "";
      stepIdx++;
      busy = false;
      if (stepIdx >= STAT_COUNTS.length) { locked = false; done = true; }
    });
  }
  function advance() { if (locked && !busy && !moving) runStep(); }

  function snapTo(y) {                                           // 부드럽게 중앙으로
    moving = true;
    const y0 = window.scrollY, t0 = performance.now();
    (function f(now) {
      const t = Math.min(1, (now - t0) / SNAP_MOVE_MS);
      const e = t * t * (3 - 2 * t);
      window.scrollTo(0, y0 + (y - y0) * e);
      if (t < 1) requestAnimationFrame(f); else { moving = false; lockY = y; locked = true; }
    })(t0);
  }

  window.addEventListener("scroll", function () {
    if (!overActive || done || moving) return;
    const y = window.scrollY;
    if (locked) { if (Math.abs(y - lockY) > 1) window.scrollTo(0, lockY); return; }
    const t = target();
    if (t === null) return;
    const band = geo.vh * SNAP_BAND;
    if (y < t - band * 1.6) armed = true;                       // 충분히 위로 올라가면 다시 스냅 가능
    if (armed && y > t - band && y < t + band * 0.5 && y >= (window._lastY || 0)) {
      snapTo(t);                                                // 아래로 스크롤하며 구간에 들어옴 → 잡기
    }
    window._lastY = y;
  }, { passive: true });

  window.addEventListener("wheel", function (e) {
    if (!locked) return;
    e.preventDefault();                                          // 잡힌 동안은 화면이 움직이지 않음
    if (e.deltaY > 4) advance();
    else if (e.deltaY < -4 && !busy) { locked = false; armed = false; }   // 위로 → 스냅 해제하고 위로 이동
  }, { passive: false });

  window.addEventListener("touchstart", function (e) { touchY = e.touches[0].clientY; }, { passive: true });
  window.addEventListener("touchmove", function (e) {
    if (!locked) return;
    e.preventDefault();
    if (touchY === null) return;
    const dy = touchY - e.touches[0].clientY;
    if (dy > 40) { touchY = null; advance(); }
    else if (dy < -40 && !busy) { touchY = null; locked = false; armed = false; }
  }, { passive: false });

  window.addEventListener("keydown", function (e) {
    if (!locked) return;
    if (e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); advance(); }
    else if (e.key === "ArrowUp" || e.key === "PageUp") { locked = false; armed = false; }
  });
}
