/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { Gamepad2, Trophy, RotateCcw, Play, Keyboard, ShieldAlert, Sparkles, Star, Volume2, VolumeX, Heart, Scissors, Trash2, Gauge, Coins, Shield } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// 게임 격자(Grid) 및 크기 정의
// 캔버스 크기가 400x400이므로, 20x20 크기의 셀(Cell)을 사용하면 가로/세로 각각 20개의 칸이 생성됩니다.
const CELL_SIZE = 20;
const GRID_SIZE = 20; // 20 * 20 = 400px

interface Position {
  x: number;
  y: number;
}

interface UpgradeCard {
  id: string;
  type: 'EXTRA_LIFE' | 'SHRINK_TAIL' | 'WIPE_OBSTACLES' | 'GOLDEN_BOOST' | 'SLOW_TIME' | 'COMBO_MASTER';
  title: string;
  description: string;
  iconName: 'Heart' | 'Scissors' | 'Trash2' | 'Gauge' | 'Coins' | 'Sparkles';
  color: string;
}

const ALL_UPGRADES: UpgradeCard[] = [
  {
    id: 'extra_life',
    type: 'EXTRA_LIFE',
    title: 'EXTRA SHIELD',
    description: '충돌 시 실드를 소모하여 전원 복구 및 위험 장벽 전체를 영구 제거합니다.',
    iconName: 'Heart',
    color: 'from-rose-500 to-pink-600 shadow-rose-500/20 text-rose-400'
  },
  {
    id: 'shrink_tail',
    type: 'SHRINK_TAIL',
    title: 'TAIL RETRACT',
    description: '조작 압력을 단축합니다. 전체 뱀의 꼬리 길이를 3칸 즉시 축소 제거합니다.',
    iconName: 'Scissors',
    color: 'from-cyan-500 to-blue-600 shadow-cyan-500/20 text-cyan-400'
  },
  {
    id: 'wipe_obstacles',
    type: 'WIPE_OBSTACLES',
    title: 'EMP DETONATOR',
    description: '맵 중심 펄스 격추! 기존에 누적 배치된 모든 충돌 장벽을 즉시 폭파 제거합니다.',
    iconName: 'Trash2',
    color: 'from-amber-400 to-orange-500 shadow-amber-500/25 text-amber-200'
  },
  {
    id: 'golden_boost',
    type: 'GOLDEN_BOOST',
    title: 'GOLD TRANSMUTER',
    description: '황금 동화 속도 상승. 전설의 사과 출현 빈도가 15% ➔ 40%로 고속 폭증합니다.',
    iconName: 'Coins',
    color: 'from-yellow-400 to-amber-500 shadow-yellow-500/20 text-yellow-300'
  },
  {
    id: 'slow_time',
    type: 'SLOW_TIME',
    title: 'TIME DILATION',
    description: '지렁이 기동 격자 Latency를 영구히 20ms 늘려, 정교하고 수려한 컨트롤을 누립니다.',
    iconName: 'Gauge',
    color: 'from-emerald-500 to-teal-600 shadow-emerald-500/20 text-emerald-400'
  },
  {
    id: 'combo_master',
    type: 'COMBO_MASTER',
    title: 'COMBO MATRIX',
    description: '연쇄 에너지 유지 효율화. 콤보 가용 만기 버퍼 타임 한격이 1.5배 연장 증가합니다.',
    iconName: 'Sparkles',
    color: 'from-purple-500 to-fuchsia-600 shadow-purple-500/20 text-purple-300'
  }
];

const get3RandomUpgrades = (): UpgradeCard[] => {
  const shuffled = [...ALL_UPGRADES].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, 3);
};

export default function App() {
  // 1. React 상태 관리 선언
  const [score, setScore] = useState<number>(0); // 현재 게임 점수
  const [highScore, setHighScore] = useState<number>(0); // 최고 점수
  const [gameState, setGameState] = useState<'READY' | 'PLAYING' | 'GAME_OVER'>('READY'); // 게임 상태
  const [isHighScoreUpdated, setIsHighScoreUpdated] = useState<boolean>(false); // 최고 기록 신기록 여부
  const [isMuted, setIsMuted] = useState<boolean>(false); // 사운드 효과음 음소거 옵션
  const [combo, setCombo] = useState<number>(0); // 실시간 콤보 수치
  const [comboExpiry, setComboExpiry] = useState<number>(0); // 콤보 가용 시간 가이드 바 (%)
  const [level, setLevel] = useState<number>(1); // 전술 레벨
  const [nextLevelThreshold, setNextLevelThreshold] = useState<number>(8); // 다음 전술 레벨을 위한 목표 격자 점수
  const [lives, setLives] = useState<number>(0); // 가동 실드 (추가 생명 디플렉터)
  const [isSelectingUpgrade, setIsSelectingUpgrade] = useState<boolean>(false); // 레벨업 카드 업그레이드 선택창 활성화 여부
  const [upgradeSelectionCards, setUpgradeSelectionCards] = useState<UpgradeCard[]>([]); // 무작위 등재된 스킬 카드 3매
  const [logs, setLogs] = useState<string[]>([
    'SYSTEM LOGS:',
    '> Snake Engine Initialized...',
    '> Collision Matrix Ready',
    '> Grid Density: 20x20',
    '> Level Matrix: Active'
  ]);

  // 로그 추가 유틸리티 함수
  const addLog = (message: string) => {
    setLogs((prev) => [...prev.slice(-6), `> ${message}`]);
  };

  // 2. 캔버스 및 물리 게임 데이터 참조 관리
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snakeRef = useRef<Position[]>([
    { x: 10, y: 10 }, // 머리
    { x: 10, y: 11 }, // 몸통 1
    { x: 10, y: 12 }  // 몸통 2
  ]);
  const directionRef = useRef<Position>({ x: 0, y: -1 }); // 가고자 하는 방향 (최초 위쪽)
  const inputQueueRef = useRef<Position[]>([]); // 유저 요청: 방향 키 입력을 최대 2개까지 연속 버퍼징하는 인풋 큐
  const appleRef = useRef<Position>({ x: 10, y: 5 }); // 사과 좌표
  const appleTypeRef = useRef<'NORMAL' | 'GOLDEN'>('NORMAL'); // 사과 타입 (NORMAL 또는 GOLDEN)
  const obstaclesRef = useRef<Position[]>([]); // 유저 요청: 사과를 먹을 때마다 1개씩 누적 생성되는 장애물 벽 좌표 리스트
  const gameIntervalRef = useRef<NodeJS.Timeout | null>(null); // 게임 틱 루프 타이머
  const highScoreRef = useRef<number>(0);
  const scoreRef = useRef<number>(0); // 실시간 점수 추적 Ref (stale closure 완벽 방지)
  
  // Tactical Level & Buff references (Stale Closure 방지)
  const levelRef = useRef<number>(1);
  const nextLevelThresholdRef = useRef<number>(8);
  const livesRef = useRef<number>(0);
  const goldenChanceRef = useRef<number>(0.15); // 골든 애플 기본 출현율 (15%)
  const gameIntervalMsRef = useRef<number>(130); // 기본 전송 루프 Latency (130ms)
  const comboExpiryWindowRef = useRef<number>(30); // 콤보 지속 유효 시간 (프레임 30)
  
  // 콤보 & 파티클 시각 효과 물리 상수 관리
  const comboRef = useRef<number>(0);
  const comboDurationRef = useRef<number>(0); // 콤보 지속 프레임수 (최대 30)
  const isMutedRef = useRef<boolean>(false);
  const particlesRef = useRef<Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    color: string;
    alpha: number;
    life: number;
  }>>([]);

  // 복고풍 아케이드 사운드 합성기 (Web Audio API 기반)
  const playSound = (type: 'eat' | 'special' | 'clear' | 'gameover') => {
    if (isMutedRef.current) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'eat') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(350, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(750, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.1);
        osc.start();
        osc.stop(ctx.currentTime + 0.11);
      } else if (type === 'special') {
        // 전설의 코어 획득 아르페지오 신호음
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(440, ctx.currentTime);
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.08);
        osc.frequency.setValueAtTime(990, ctx.currentTime + 0.16);
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      } else if (type === 'clear') {
        // 장애물 소멸 디버스터 신호음
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(600, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(300, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.16);
      } else if (type === 'gameover') {
        // 주파수 하강 윙 버즈
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(50, ctx.currentTime + 0.4);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.start();
        osc.stop(ctx.currentTime + 0.41);
      }
    } catch (e) {
      console.warn("Audio failed: ", e);
    }
  };

  // 파티클 스폰 이펙터
  const spawnParticles = (gridX: number, gridY: number, color: string) => {
    const startX = gridX * CELL_SIZE + CELL_SIZE / 2;
    const startY = gridY * CELL_SIZE + CELL_SIZE / 2;
    for (let i = 0; i < 15; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3.5;
      particlesRef.current.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        color: color,
        alpha: 1.0,
        life: 15 + Math.floor(Math.random() * 15)
      });
    }
  };

  const toggleMute = () => {
    const nextVal = !isMuted;
    setIsMuted(nextVal);
    isMutedRef.current = nextVal;
    addLog(`Sound System: ${nextVal ? 'MUTED' : 'UNMUTED'}`);
  };

  // 점수 업데이트 통합 헬퍼 함수
  const updateScoreState = (newScore: number) => {
    scoreRef.current = newScore;
    setScore(newScore);
  };

  // 전술 레벨 상태 동기화 헬퍼 함수
  const updateLevelState = (newLevel: number) => {
    levelRef.current = newLevel;
    setLevel(newLevel);
  };

  const updateNextLevelThresholdState = (newThreshold: number) => {
    nextLevelThresholdRef.current = newThreshold;
    setNextLevelThreshold(newThreshold);
  };

  // Level Up 업그레이드 선택권 발현/반영 처리 함수
  const applyUpgrade = (card: UpgradeCard) => {
    addLog(`SKILL UNLOCKED: [${card.title}]`);
    playSound('special');

    switch (card.type) {
      case 'EXTRA_LIFE':
        livesRef.current += 1;
        setLives(livesRef.current);
        addLog(`Shield Deflector: Capacity increased (Current: ${livesRef.current} Shields)`);
        break;
      case 'SHRINK_TAIL': {
        const currentSnake = [...snakeRef.current];
        if (currentSnake.length > 3) {
          currentSnake.splice(-3); // 뒷꼬리 3개 절삭
          snakeRef.current = currentSnake;
          addLog(`Tail discharged. Length optimized to ${currentSnake.length}`);
        } else if (currentSnake.length > 2) {
          currentSnake.pop();
          snakeRef.current = currentSnake;
          addLog(`Tail discharged. Length optimized to ${currentSnake.length}`);
        } else {
          addLog(`No tail length to discharge (Minimum size intact)`);
        }
        break;
      }
      case 'WIPE_OBSTACLES': {
        const removed = obstaclesRef.current.length;
        obstaclesRef.current = [];
        playSound('clear');
        addLog(`EMP Purged: Cleared all ${removed} barrier coordinates!`);
        break;
      }
      case 'GOLDEN_BOOST':
        goldenChanceRef.current = 0.40; // 40% chance
        addLog(`Transmuter calibrated: Golden Core probability boosted to 40%!`);
        break;
      case 'SLOW_TIME':
        gameIntervalMsRef.current = gameIntervalMsRef.current + 20; // 20ms slower (easier control)
        addLog(`Time Dilation matrix active: game tick speed increased to ${gameIntervalMsRef.current}ms`);
        break;
      case 'COMBO_MASTER':
        comboExpiryWindowRef.current = Math.floor(comboExpiryWindowRef.current * 1.5);
        addLog(`Combo matrices merged: combo sustain is now 1.5x longer.`);
        break;
    }

    // 모달을 닫고 레벨을 증진하고 루프 타이머 속도를 정상 기동
    setIsSelectingUpgrade(false);
    updateLevelState(levelRef.current + 1);

    if (gameIntervalRef.current) {
      clearInterval(gameIntervalRef.current);
    }
    gameIntervalRef.current = setInterval(updateGameTick, gameIntervalMsRef.current);
  };

  // 전술 레벨 진행 게이지 백분율 계산 게이저
  const getLevelProgressPercent = () => {
    const currentThreshold = nextLevelThreshold;
    const currentLevel = level;
    const step = 8 + (currentLevel * 2);
    const prevThreshold = currentThreshold - step;
    
    const totalGap = currentThreshold - prevThreshold;
    const currentProgress = score - prevThreshold;
    const rawPct = (currentProgress / totalGap) * 100;
    return Math.min(100, Math.max(0, rawPct));
  };

  // 3. 무작위 사과 배치 함수 (스네이크 몸체 및 장애물 벽 좌표 모두 피함)
  const getRandomApplePosition = (currentSnake: Position[], currentObstacles: Position[]): Position => {
    while (true) {
      const randomX = Math.floor(Math.random() * GRID_SIZE);
      const randomY = Math.floor(Math.random() * GRID_SIZE);
      
      const isOnSnake = currentSnake.some(
        (segment) => segment.x === randomX && segment.y === randomY
      );
      
      const isOnObstacle = currentObstacles.some(
        (obs) => obs.x === randomX && obs.y === randomY
      );
      
      if (!isOnSnake && !isOnObstacle) {
        return { x: randomX, y: randomY };
      }
    }
  };

  // 3.5. 무작위 장애물 배치 함수 (신규 스폰 시 장벽이 몸 위에 즉시 생겨서 죽는 현상 및 즉각 자멸을 야기하지 않도록 보호구역 적용)
  const getRandomObstaclePosition = (
    currentSnake: Position[],
    currentApple: Position,
    currentObstacles: Position[]
  ): Position => {
    const head = currentSnake[0];
    while (true) {
      const randomX = Math.floor(Math.random() * GRID_SIZE);
      const randomY = Math.floor(Math.random() * GRID_SIZE);

      // 머리 부위 근방 2칸 범주에는 장애물을 소환하지 않아 즉시 자멸하는 불합리를 완전 방지합니다.
      const isTooCloseToHead = Math.abs(head.x - randomX) <= 1 && Math.abs(head.y - randomY) <= 1;
      
      const isOnSnake = currentSnake.some(
        (segment) => segment.x === randomX && segment.y === randomY
      );

      const isOnApple = currentApple.x === randomX && currentApple.y === randomY;

      const isOnObstacle = currentObstacles.some(
        (obs) => obs.x === randomX && obs.y === randomY
      );

      if (!isOnSnake && !isOnApple && !isOnObstacle && !isTooCloseToHead) {
        return { x: randomX, y: randomY };
      }
    }
  };

  // 3.6. 방향 지시 큐 처리 유틸리티 (두 번 연속 퀵 턴 입력 시 키 씹힘 및 비정상 충돌 자살 원천 해결)
  const queueDirection = (targetDir: Position) => {
    const queue = inputQueueRef.current;
    
    // 무엇과 비교해야 하는지 결정 (큐에 대기 중인 마지막 방향, 없으면 현재 실제 방향)
    const lastPendingDir = queue.length > 0 ? queue[queue.length - 1] : directionRef.current;

    // 반대 방향 입력 제한 (진행 방향의 180도 역행 자살 방지)
    const isOpposite = (targetDir.x !== 0 && lastPendingDir.x !== 0 && targetDir.x === -lastPendingDir.x) ||
                       (targetDir.y !== 0 && lastPendingDir.y !== 0 && targetDir.y === -lastPendingDir.y);
    const isSame = (targetDir.x === lastPendingDir.x && targetDir.y === lastPendingDir.y);

    if (!isOpposite && !isSame) {
      if (queue.length < 2) { // 최대 2개까지 동시에(연이어) 누를 수 있도록 완전 지원
        queue.push(targetDir);
        const dirName = targetDir.y === -1 ? 'NORTH' : targetDir.y === 1 ? 'SOUTH' : targetDir.x === -1 ? 'WEST' : 'EAST';
        addLog(`Buffer Queued: ${dirName} (${queue.length}/2)`);
      }
    }
  };

  // 4. Immersive Cyber 테마 캔버스 드로잉 로직
  const drawCanvas = (ctx: CanvasRenderingContext2D) => {
    // 캔버스 배경 클리어 (순수 블랙)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 400, 400);

    // 격자 보조선 그리기 (아주 어둡고 부드러운 그리드)
    ctx.strokeStyle = '#121620';
    ctx.lineWidth = 1;
    for (let i = 0; i < GRID_SIZE; i++) {
      ctx.beginPath();
      ctx.moveTo(i * CELL_SIZE, 0);
      ctx.lineTo(i * CELL_SIZE, 400);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i * CELL_SIZE);
      ctx.lineTo(400, i * CELL_SIZE);
      ctx.stroke();
    }

    // [사과 및 원형 코어 그리기]
    const appleX = appleRef.current.x * CELL_SIZE;
    const appleY = appleRef.current.y * CELL_SIZE;
    
    if (appleTypeRef.current === 'GOLDEN') {
      // Golden core (전설의 사과) - 눈부신 골드 글로우 (#f1c40f)와 테두리 링
      ctx.save();
      ctx.shadowBlur = 25;
      ctx.shadowColor = '#f1c40f';
      ctx.fillStyle = '#f1c40f';
      ctx.beginPath();
      ctx.arc(appleX + CELL_SIZE / 2, appleY + CELL_SIZE / 2, CELL_SIZE / 2 - 1, 0, Math.PI * 2);
      ctx.fill();

      // 디테일한 골드 코어 링 추가
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(appleX + CELL_SIZE / 2, appleY + CELL_SIZE / 2, CELL_SIZE / 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else {
      // Normal red core
      ctx.save();
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#e74c3c';
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(appleX + 2, appleY + 2, CELL_SIZE - 4, CELL_SIZE - 4);
      ctx.restore();
    }

    // [장애물 벽 그리기] - 누적 소환된 위험 벽들 (#ff9f43 주황색 네온)
    ctx.save();
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#ff9f43';
    ctx.fillStyle = '#ff9f43';
    obstaclesRef.current.forEach((obs) => {
      ctx.fillRect(obs.x * CELL_SIZE + 2, obs.y * CELL_SIZE + 2, CELL_SIZE - 4, CELL_SIZE - 4);
      // 내부 테마 무늬 그리기
      ctx.fillStyle = '#2a2e3a';
      ctx.fillRect(obs.x * CELL_SIZE + 6, obs.y * CELL_SIZE + 6, CELL_SIZE - 12, CELL_SIZE - 12);
      ctx.fillStyle = '#ff9f43';
    });
    ctx.restore();

    // [지렁이 그리기] - 선명한 그린 네온 글로우 스타일링 (#2ecc71)
    ctx.save();
    ctx.shadowColor = '#2ecc71';
    
    snakeRef.current.forEach((segment, index) => {
      // 진행 머리는 선명도 100%, 꼬리로 갈수록 투명해지는 페이드 효과 지원
      ctx.globalAlpha = index === 0 ? 1.0 : 0.65;
      
      if (index === 0) {
        // 머리 부분은 특수 네온 서클 형태와 눈빛 묘사로 프리미엄감 상향
        ctx.fillStyle = '#2ecc71';
        ctx.shadowBlur = 20;
        ctx.fillRect(segment.x * CELL_SIZE + 1, segment.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);

        // 눈 그리기
        ctx.fillStyle = '#000000';
        ctx.fillRect(segment.x * CELL_SIZE + 5, segment.y * CELL_SIZE + 5, 3, 3);
        ctx.fillRect(segment.x * CELL_SIZE + 12, segment.y * CELL_SIZE + 5, 3, 3);
      } else {
        ctx.fillStyle = '#2ecc71';
        ctx.shadowBlur = 10;
        ctx.fillRect(segment.x * CELL_SIZE + 2, segment.y * CELL_SIZE + 2, CELL_SIZE - 4, CELL_SIZE - 4);
      }
    });
    ctx.restore();

    // [파티클 시스템 그리기]
    ctx.save();
    particlesRef.current.forEach((p) => {
      ctx.globalAlpha = p.alpha;
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  };

  // 충돌 감지 시 실드 방전 및 극복 지원 함수
  const checkCollisionSurvival = (): boolean => {
    if (livesRef.current > 0) {
      livesRef.current -= 1;
      setLives(livesRef.current);
      
      const head = snakeRef.current[0];
      spawnParticles(head.x, head.y, '#3498db');
      playSound('clear');
      
      const removedCount = obstaclesRef.current.length;
      obstaclesRef.current = [];
      addLog(`SHIELD DISCHARGE: Consumed 1 force field! Cleared ${removedCount} barrier grids.`);
      
      if (snakeRef.current.length > 3) {
        const bodyCopy = [...snakeRef.current];
        bodyCopy.pop();
        snakeRef.current = bodyCopy;
        addLog(`Emergency discharge: Tail retracted slightly.`);
      }
      return true;
    }
    return false;
  };

  // 5. 게임 주기에 맞춘 데이터 업데이트
  const updateGameTick = () => {
    // 버퍼로 대기시킨 큐가 존재할 때만 순차적으로 전입 실행 (키 누락 전면 해결!)
    if (inputQueueRef.current.length > 0) {
      const nextDir = inputQueueRef.current.shift();
      if (nextDir) {
        directionRef.current = nextDir;
      }
    }

    const currentSnake = [...snakeRef.current];
    const head = currentSnake[0];

    // 지렁이 머리의 예상 타겟 좌표
    const nextHead: Position = {
      x: head.x + directionRef.current.x,
      y: head.y + directionRef.current.y
    };

    // 파티클 물리엔진 업데이트 (매 게임 틱마다 구동)
    particlesRef.current = particlesRef.current
      .map((p) => ({
        ...p,
        x: p.x + p.vx,
        y: p.y + p.vy,
        alpha: Math.max(0, p.alpha - 0.05),
        life: p.life - 1
      }))
      .filter((p) => p.life > 0 && p.alpha > 0);

    // 콤보 만료 타이밍 다운
    if (comboDurationRef.current > 0) {
      comboDurationRef.current -= 1;
      setComboExpiry(Math.round((comboDurationRef.current / comboExpiryWindowRef.current) * 100));
      if (comboDurationRef.current === 0) {
        comboRef.current = 0;
        setCombo(0);
        addLog("Combo streak expired");
      }
    }

    // [충돌 판정 1]: 벽면 아웃백
    if (
      nextHead.x < 0 ||
      nextHead.x >= GRID_SIZE ||
      nextHead.y < 0 ||
      nextHead.y >= GRID_SIZE
    ) {
      if (checkCollisionSurvival()) {
        if (nextHead.x < 0) nextHead.x = 0;
        if (nextHead.x >= GRID_SIZE) nextHead.x = GRID_SIZE - 1;
        if (nextHead.y < 0) nextHead.y = 0;
        if (nextHead.y >= GRID_SIZE) nextHead.y = GRID_SIZE - 1;
        directionRef.current = { x: -directionRef.current.x, y: -directionRef.current.y };
        inputQueueRef.current = [];
      } else {
        triggerGameOver();
        return;
      }
    }

    // [충돌 판정 2]: 자기 신체 충돌
    const hitSelf = currentSnake.some(
      (segment) => segment.x === nextHead.x && segment.y === nextHead.y
    );
    if (hitSelf) {
      if (checkCollisionSurvival()) {
        const bodyCopy = [...snakeRef.current];
        bodyCopy.splice(Math.max(3, Math.floor(bodyCopy.length / 2)));
        snakeRef.current = bodyCopy;
        addLog("SHIELD PENALTY: Tail severed by 50% under overload strain.");
      } else {
        triggerGameOver();
        return;
      }
    }

    // [충돌 판정 3]: 추가된 장애물 벽 충돌 검출
    const hitObstacle = obstaclesRef.current.some(
      (obs) => obs.x === nextHead.x && obs.y === nextHead.y
    );
    if (hitObstacle) {
      if (checkCollisionSurvival()) {
        // Safe (Wiped inside checkCollisionSurvival)
      } else {
        triggerGameOver();
        return;
      }
    }

    const updatedSnake = [nextHead, ...currentSnake];

    // [사과 획득 판정]
    if (nextHead.x === appleRef.current.x && nextHead.y === appleRef.current.y) {
      // 콤보 계산 가속
      comboRef.current = Math.min(5, comboRef.current + 1);
      comboDurationRef.current = comboExpiryWindowRef.current; // ticks window
      setCombo(comboRef.current);
      setComboExpiry(100);

      const comboBonus = Math.floor(comboRef.current / 2);
      const isGolden = appleTypeRef.current === 'GOLDEN';
      const baseEarn = isGolden ? 3 : 1;
      const totalEarn = baseEarn + comboBonus;

      const nextScore = scoreRef.current + totalEarn;
      updateScoreState(nextScore);

      if (isGolden) {
        // 골든 파티클 폭탄 방출
        spawnParticles(nextHead.x, nextHead.y, '#f1c40f');
        playSound('special');
        addLog(`GOLDEN CORE CONSUMED! Score +${totalEarn} (Combo x${comboRef.current})`);

        // 몸통 수축 혜택: 골든 코어 획득 시 신체 길이 1칸 축소 디스차지!
        if (updatedSnake.length > 3) {
          updatedSnake.pop();
          updatedSnake.pop();
          addLog("LEGENDARY EFFECT: Tail contracted by 1 level!");
        }

        // 장애물 소멸 혜택: 누적된 장애물 벽 1개를 소멸 소거합니다!
        if (obstaclesRef.current.length > 0) {
          const removed = obstaclesRef.current.pop();
          if (removed) {
            playSound('clear');
            addLog(`STABILIZED: Destroyed harmful wall at [X:${removed.x}, Y:${removed.y}]`);
          }
        }
      } else {
        // 일반 레드 파티클 방출
        spawnParticles(nextHead.x, nextHead.y, '#e74c3c');
        playSound('eat');
        addLog(`Core consumed! Score +${totalEarn} (Combo x${comboRef.current})`);
      }

      // 레벨업 트리거 점검 (경험치 임계 도달)
      if (nextScore >= nextLevelThresholdRef.current) {
        if (gameIntervalRef.current) {
          clearInterval(gameIntervalRef.current);
          gameIntervalRef.current = null;
        }

        setTimeout(() => {
          const currentOptions = get3RandomUpgrades();
          setUpgradeSelectionCards(currentOptions);
          setIsSelectingUpgrade(true);

          const step = 8 + (levelRef.current * 2);
          const nextTarget = nextLevelThresholdRef.current + step;
          updateNextLevelThresholdState(nextTarget);
          addLog(`LEVEL UP AUTHORIZED! Choice selection matrix initialized.`);
        }, 120);
      }

      // 먹을 때마다 사전에 충돌 장애물 벽 1개씩 추가 생성
      const newObs = getRandomObstaclePosition(updatedSnake, appleRef.current, obstaclesRef.current);
      obstaclesRef.current.push(newObs);
      addLog(`Dynamic wall spawned at [X:${newObs.x}, Y:${newObs.y}]`);

      // 다음 사과의 타입과 세부 위치를 지정 (골든 스폰 확률 연동 개혁)
      appleTypeRef.current = Math.random() < goldenChanceRef.current ? 'GOLDEN' : 'NORMAL';
      appleRef.current = getRandomApplePosition(updatedSnake, obstaclesRef.current);

      if (nextScore > highScoreRef.current) {
        highScoreRef.current = nextScore;
        setHighScore(nextScore);
        setIsHighScoreUpdated(true);
        localStorage.setItem('snake_high_score', nextScore.toString());
        addLog(`Breaking high record: ${nextScore}!`);
      }
    } else {
      updatedSnake.pop();
    }

    snakeRef.current = updatedSnake;

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawCanvas(ctx);
      }
    }
  };

  // 6. 게임 오버 상태 전환 처리
  const triggerGameOver = () => {
    setGameState('GAME_OVER');
    playSound('gameover');
    addLog(`CRITICAL IMPACT! Total score: ${scoreRef.current}`);
    
    // 실행중인 모든 주기적 업데이트 인터벌 완벽 제거
    if (gameIntervalRef.current) {
      clearInterval(gameIntervalRef.current);
      gameIntervalRef.current = null;
    }
  };

  // 7. 게임 정보 완전 초기화 및 리셋 (처음 시작 구조 반환)
  const resetAndStartGame = () => {
    // 내부 연산 전용 파라미터 세팅
    snakeRef.current = [
      { x: 10, y: 10 },
      { x: 10, y: 11 },
      { x: 10, y: 12 }
    ];
    directionRef.current = { x: 0, y: -1 };
    inputQueueRef.current = []; // 인풋 조작 버퍼 큐 완전 초기화
    appleRef.current = { x: 10, y: 5 };
    appleTypeRef.current = 'NORMAL';
    obstaclesRef.current = []; // 장애물 목록 완전 초기화
    
    // 콤보 & 파티클 완전 세팅 초기화
    comboRef.current = 0;
    comboDurationRef.current = 0;
    setCombo(0);
    setComboExpiry(0);
    particlesRef.current = [];

    // 레벨업, 실드, 확률, 시간 감속 전술 파라미터 리셋
    levelRef.current = 1;
    setLevel(1);
    nextLevelThresholdRef.current = 8;
    setNextLevelThreshold(8);
    livesRef.current = 0;
    setLives(0);
    goldenChanceRef.current = 0.15;
    gameIntervalMsRef.current = 130;
    comboExpiryWindowRef.current = 30;
    setIsSelectingUpgrade(false);
    setUpgradeSelectionCards([]);

    updateScoreState(0);
    setIsHighScoreUpdated(false);

    setGameState('PLAYING');
    setLogs([
      'SYSTEM LOGS:',
      '> Snake Engine Initialized...',
      '> Match started. Speed stabilized',
      '> Ready for user input'
    ]);

    // 남아 있는 타이머 제거 후 깔끔한 새 타이머 기동
    if (gameIntervalRef.current) {
      clearInterval(gameIntervalRef.current);
    }

    // 설정된 (초기 130ms) 주기로 지렁이의 격자 이동 갱신 실행
    gameIntervalRef.current = setInterval(updateGameTick, gameIntervalMsRef.current);
  };

  // 8. 조작 패널 전용 수동 방향 조작 연결 함수 (터치스크린 완벽 완충 기능)
  const handleDirectionPress = (targetDir: Position) => {
    if (gameState !== 'PLAYING') return;
    queueDirection(targetDir);
  };

  // 9. 마운트 시 저장소에서 고득점 정보를 읽어들이고, 컴포넌트 소멸 시 누수 차단
  useEffect(() => {
    const cachedScore = localStorage.getItem('snake_high_score');
    if (cachedScore) {
      const parsed = parseInt(cachedScore, 10);
      if (!isNaN(parsed)) {
        highScoreRef.current = parsed;
        setHighScore(parsed);
      }
    }

    // 기본 플레이 화면을 프리뷰 형식으로 미리 도시
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawCanvas(ctx);
      }
    }

    return () => {
      if (gameIntervalRef.current) {
        clearInterval(gameIntervalRef.current);
      }
    };
  }, []);

  // 10. 스코어 증가 시 실시간으로 화면 단계를 한 번씩 보충 렌더링 해주는 감시 효과
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawCanvas(ctx);
      }
    }
  }, [score, gameState]);

  // 11. 키보드 눌림 처리 이벤트 리스너 통합 관리
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      // 브라우저의 방향키/스페이스키 기본 화면 스크롤 하강 동작 억제
      if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'spacebar'].includes(
          key
        )
      ) {
        e.preventDefault();
      }

      // [게임 오버] -> 스페이스바 입력 시 즉시 재시작
      if (gameState === 'GAME_OVER') {
        if (e.key === ' ' || e.key === 'Spacebar') {
          resetAndStartGame();
        }
        return;
      }

      // [대기 화면] -> 방향키나 스페이스를 누르면 곧바로 첫 게임 구동
      if (gameState === 'READY') {
        if (
          e.key === ' ' ||
          e.key === 'Spacebar' ||
          ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(
            key
          )
        ) {
          resetAndStartGame();
        }
        return;
      }

      // [플레이 진행] -> 지렁이의 방향 전환 분기 (연속 2건 버퍼링 지원형 정교화 큐 호출)
      if (key === 'arrowup' || key === 'w') {
        queueDirection({ x: 0, y: -1 });
      } else if (key === 'arrowdown' || key === 's') {
        queueDirection({ x: 0, y: 1 });
      } else if (key === 'arrowleft' || key === 'a') {
        queueDirection({ x: -1, y: 0 });
      } else if (key === 'arrowright' || key === 'd') {
        queueDirection({ x: 1, y: 0 });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [gameState, score]);

  return (
    <div className="min-h-screen w-full bg-[#050608] bg-[radial-gradient(circle_at_center,_#1a1d26_0%,_#050608_100%)] text-[#e0e0e0] flex items-center justify-center p-4 lg:p-8 font-sans overflow-y-auto selection:bg-[#2ecc71]/20">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-[250px_1fr_250px] gap-6 items-stretch">
        
        {/* LEFT SIDEBAR PANEL: Score Metrics & Manual */}
        <div className="bg-[#12141a] border border-white/5 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          {/* Sound Controller Button */}
          <button
            onClick={toggleMute}
            className="flex items-center justify-center gap-2 w-full py-2 bg-white/[0.03] border border-white/5 rounded-xl hover:bg-white/[0.08] transition-all text-xs font-semibold uppercase tracking-wider text-white/70 cursor-pointer"
          >
            {isMuted ? (
              <>
                <VolumeX className="w-4 h-4 text-rose-500 animate-pulse" />
                Muted
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-[#2ecc71]" />
                Sound ON
              </>
            )}
          </button>

          {/* Stat Card: Current Score */}
          <div className="bg-white/[0.03] p-4 rounded-xl border-l-4 border-[#2ecc71] shadow-sm relative">
            <div className="text-[10px] text-white/50 uppercase tracking-widest font-semibold mb-1">Current Score</div>
            <div className="text-3xl font-bold font-mono tracking-wider text-[#2ecc71]">
              {score.toString().padStart(3, '0')}
            </div>

            {/* COMBO METER */}
            {combo > 0 && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mt-3 bg-black/40 border border-[#2ecc71]/20 p-2 rounded-lg"
              >
                <div className="flex justify-between items-center text-[10px] mb-1">
                  <span className="text-[#2ecc71] font-bold flex items-center gap-1">
                    <Sparkles className="w-3 h-3 animate-spin" /> COMBO x{combo}
                  </span>
                  <span className="text-white/40 font-mono">+{Math.floor(combo / 2)} BONUS</span>
                </div>
                <div className="w-full h-1 bg-white/5 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#2ecc71] to-[#3498db] transition-all duration-100"
                    style={{ width: `${comboExpiry}%` }}
                  />
                </div>
              </motion.div>
            )}
          </div>

          {/* Stat Card: High Score */}
          <div className="bg-white/[0.03] p-4 rounded-xl border-l-4 border-[#3498db] shadow-sm relative overflow-hidden">
            <div className="text-[10px] text-white/50 uppercase tracking-widest font-semibold mb-1 flex items-center gap-1">
              <Trophy className="w-3 h-3 text-amber-400" /> High Score
            </div>
            <div className="text-3xl font-bold font-mono tracking-wider text-[#3498db]">
              {highScore.toString().padStart(3, '0')}
            </div>
            {isHighScoreUpdated && (
              <span className="absolute top-2 right-2 text-[9px] bg-amber-500/25 text-amber-400 px-1 rounded font-sans uppercase animate-bounce">
                NEW BEST!
              </span>
            )}
          </div>

          {/* Stat Card: Tactical Level & Deflector Shield */}
          <div className="bg-white/[0.03] p-4 rounded-xl border-l-4 border-fuchsia-500 shadow-sm relative overflow-hidden">
            <div className="flex justify-between items-center mb-1">
              <div className="text-[10px] text-white/50 uppercase tracking-widest font-semibold flex items-center gap-1">
                <Star className="w-3 h-3 text-fuchsia-400 fill-fuchsia-400" /> Tactical Level
              </div>
              <span className="text-xs font-black text-fuchsia-400 font-mono bg-fuchsia-500/10 px-1.5 py-0.5 rounded border border-fuchsia-500/20">
                LV.{level}
              </span>
            </div>

            {/* Level Progress Gauge Bar */}
            <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden mt-2 mb-1">
              <div
                className="h-full bg-gradient-to-r from-fuchsia-500 to-pink-500 transition-all duration-300 shadow-[0_0_8px_rgba(235,104,242,0.6)]"
                style={{ width: `${getLevelProgressPercent()}%` }}
              />
            </div>
            
            <div className="flex justify-between text-[8px] font-mono text-white/40 mb-3">
              <span>{level === 1 ? '0' : 'PREV'} EXP</span>
              <span>NEXT CAP: {nextLevelThreshold} PTS</span>
            </div>

            {/* Deflector Shield Health bar */}
            <div className="border-t border-white/5 pt-2 flex items-center justify-between">
              <span className="text-[9px] text-white/50 uppercase tracking-widest font-semibold flex items-center gap-1">
                <Shield className="w-3 h-3 text-cyan-400" /> DEFLECTOR
              </span>
              <div className="flex gap-1">
                {lives > 0 ? (
                  Array.from({ length: lives }).map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ scale: 0.5, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      className="text-cyan-400 fill-cyan-400 drop-shadow-[0_0_5px_rgba(34,198,244,0.5)]"
                    >
                      <Heart className="w-3.5 h-3.5" />
                    </motion.div>
                  ))
                ) : (
                  <span className="text-[8px] text-white/30 font-mono uppercase bg-white/[0.02] px-1 rounded">
                    SHIELDS OFFLINE
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Guidelines info */}
          <div className="mt-auto bg-white/[0.01] border border-white/5 p-4 rounded-xl">
            <div className="text-[10px] text-white/50 uppercase tracking-widest font-semibold mb-2">Controls</div>
            <div className="text-xs text-white/70 space-y-2 leading-relaxed font-sans">
              <div>
                사용 <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">W</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">A</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">S</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">D</span>
                {' '}또는{' '}
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">↑</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">←</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">↓</span>
                <span className="inline-block px-1 bg-[#2a2e3a] border-b border-black rounded text-[10px] font-mono">→</span>
                키로 지렁이를 제어합니다.
              </div>
              <div className="space-y-2 mt-2 pt-2 border-t border-white/5 text-[11px]">
                <div>
                  🔴 <span className="text-[#e74c3c] font-bold">일반 코어 (Red)</span>: 기본 스포너. +1점과 기체 길이 증가.
                </div>
                <div>
                  🟡 <span className="text-[#f1c40f] font-bold">골든 코어 (Golden)</span>: 15% 확률 등장! **+3점 보너스**, **기밀 수축 (몸체 길이 -1)** 및 **위험 장애물 1칸 소멸 제거**.
                </div>
                <div>
                  ⚡ <span className="text-[#2ecc71] font-bold">콤보 인덱스</span>: 4초 이내 연속 포획 시 **추가 가중 배율 요강** 부여!
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: Main Game Console Panel */}
        <div className="flex flex-col items-center justify-center gap-6 min-h-[460px]">
          {/* Canvas frame container with immersive borders and glowing shadows */}
          <div className="relative rounded-lg overflow-hidden border-4 border-[#1f232d] shadow-[0_0_40px_rgba(0,0,0,0.5),_0_0_20px_rgba(46,204,113,0.05)] bg-[#000000] w-[400px] h-[400px] [image-rendering:pixelated]">
            <canvas
              id="game-canvas"
              ref={canvasRef}
              width={400}
              height={400}
              className="block"
            />

            {/* Modals on top of Canvas */}
            <AnimatePresence mode="wait">
              {gameState === 'READY' && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center text-center p-6"
                >
                  <motion.div
                    initial={{ scale: 0.8 }}
                    animate={{ scale: 1 }}
                    className="w-16 h-16 bg-[#2ecc71]/10 text-[#2ecc71] rounded-2xl flex items-center justify-center border border-[#2ecc71]/20 mb-4 animate-pulse"
                  >
                    <Play className="w-8 h-8 fill-current" />
                  </motion.div>
                  <h3 className="text-xl font-bold tracking-tight mb-2 text-white">시작 대기 중</h3>
                  <p className="text-xs text-white/50 max-w-xs mb-6 leading-relaxed">
                    키보드 <span className="text-white font-bold bg-[#2a2e3a] px-1.5 py-0.5 rounded font-mono">방향키</span>나 <span className="text-white font-bold bg-[#2a2e3a] px-1.5 py-0.5 rounded font-mono">Space키</span>를 입력해 출발하세요.
                  </p>
                  <button
                    id="start-button"
                    onClick={resetAndStartGame}
                    className="px-6 py-2.5 bg-[#2ecc71] hover:bg-[#2ecc71]/90 active:transform active:scale-95 text-[#050608] font-bold rounded-lg shadow-lg shadow-[#2ecc71]/10 transition-all flex items-center gap-2 cursor-pointer text-xs uppercase tracking-wider"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    GAME START
                  </button>
                </motion.div>
              )}

              {gameState === 'GAME_OVER' && (
                <motion.div
                  id="overlay"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 bg-[#050608]/90 backdrop-blur-xs flex flex-col items-center justify-center text-center p-6 border border-[#e74c3c]/30"
                >
                  <motion.div
                    initial={{ scale: 0.8, rotate: -10 }}
                    animate={{ scale: 1, rotate: 0 }}
                    className="w-16 h-16 bg-[#e74c3c]/10 text-[#e74c3c] rounded-2xl flex items-center justify-center border border-[#e74c3c]/20 mb-4"
                  >
                    <ShieldAlert className="w-8 h-8" />
                  </motion.div>
                  <h2 className="text-3xl font-black tracking-widest text-[#e74c3c] mb-1">GAME OVER</h2>
                  <p className="text-xs text-white/50 mb-5 max-w-[280px]">
                    장벽 충돌 또는 신체 충격 감지.
                  </p>
                  
                  <div className="bg-white/[0.02] border border-white/5 px-5 py-2.5 rounded-xl mb-6 max-w-xs w-full flex flex-col items-center">
                    <span className="text-[10px] text-white/40 uppercase tracking-widest">수확한 사과 개수</span>
                    <span className="text-xl font-bold font-mono text-white mt-0.5 flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      {score} Point
                    </span>
                  </div>

                  <div className="flex flex-col items-center gap-3 w-full">
                    <p className="text-[10px] text-white/55 animate-pulse font-mono tracking-wider uppercase">
                      Press <span className="px-1.5 py-0.5 bg-[#2a2e3a] border-b-2 border-black rounded text-[11px] text-white">SPACE</span> to Restart
                    </p>
                    <button
                      id="restart-button"
                      onClick={resetAndStartGame}
                      className="px-6 py-2 bg-white hover:bg-white/95 text-black font-extrabold rounded-lg shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer w-full max-w-[180px] text-xs uppercase"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      다시 하기
                    </button>
                  </div>
                </motion.div>
              )}

              {isSelectingUpgrade && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="absolute inset-0 bg-[#050608]/92 backdrop-blur-md flex flex-col justify-center p-5 z-20 border-2 border-fuchsia-500/20 rounded-lg text-center select-none"
                >
                  <div className="mb-3">
                    <div className="flex justify-center items-center gap-1 text-fuchsia-400 mb-0.5">
                      <Sparkles className="w-4 h-4 animate-spin text-fuchsia-400" />
                      <span className="text-[9px] uppercase tracking-widest font-semibold font-mono">TACTICAL SYNCHRONIZER</span>
                    </div>
                    <h3 className="text-lg font-black text-white tracking-wider leading-none uppercase">
                      LEVEL {level} UPGRADE
                    </h3>
                  </div>

                  <div className="flex flex-col gap-2 my-2">
                    {upgradeSelectionCards.map((card) => {
                      const getIcon = () => {
                        switch (card.iconName) {
                          case 'Heart': return <Heart className="w-5 h-5" />;
                          case 'Scissors': return <Scissors className="w-5 h-5" />;
                          case 'Trash2': return <Trash2 className="w-5 h-5" />;
                          case 'Gauge': return <Gauge className="w-5 h-5" />;
                          case 'Coins': return <Coins className="w-5 h-5" />;
                          case 'Sparkles': return <Sparkles className="w-5 h-5" />;
                          default: return <Sparkles className="w-5 h-5" />;
                        }
                      };

                      return (
                        <button
                          key={card.id}
                          onClick={() => applyUpgrade(card)}
                          className="flex items-center gap-3 p-2.5 bg-white/[0.02] border border-white/5 rounded-xl hover:bg-white/[0.08] hover:border-fuchsia-500/40 hover:shadow-[0_0_15px_rgba(235,104,242,0.1)] transition-all text-left cursor-pointer active:scale-98 relative group"
                        >
                          <div className={`p-2 rounded-lg bg-gradient-to-br ${card.color} text-black flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                            {getIcon()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-bold text-white uppercase text-[10px] tracking-wide mb-0.5">
                              {card.title}
                            </div>
                            <p className="text-[9px] text-white/50 leading-relaxed font-sans line-clamp-2">
                              {card.description}
                            </p>
                          </div>
                          <div className="text-[10px] text-fuchsia-400 font-bold opacity-0 group-hover:opacity-100 transition-all pr-2 shrink-0">
                            설치 &gt;
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[8px] text-white/30 font-mono uppercase mt-2 select-none animate-pulse">
                    authorized modification sequence active
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Cyber brand label */}
          <div className="text-center">
            <h1 className="m-0 tracking-[4px] text-lg font-bold text-white/90">CYBER SNAKE v1.0</h1>
            <div className="width-[100px] h-[2px] bg-[#2ecc71] mx-auto mt-2.5 w-24"></div>
          </div>
        </div>

        {/* RIGHT SIDEBAR PANEL: Statuses & System Command Stream */}
        <div className="bg-[#12141a] border border-white/5 rounded-2xl p-5 flex flex-col gap-4 shadow-xl">
          {/* Stat Card: Difficulty */}
          <div className="bg-white/[0.03] p-4 rounded-xl border-l-4 border-[#f1c40f]">
            <div className="text-[10px] text-white/50 uppercase tracking-widest font-semibold mb-1">Difficulty</div>
            <div className="text-lg font-bold font-mono text-[#f1c40f] tracking-wide">STABILIZED</div>
          </div>

          <div className="flex-1 flex flex-col justify-between gap-4">
            {/* Live System Logs Feed */}
            <div className="space-y-1 bg-black/40 border border-white/5 p-3 rounded-lg font-mono text-[9px] leading-relaxed text-white/60 min-h-[95px] flex-1">
              <p className="text-white/40 uppercase tracking-wider font-bold border-b border-white/5 pb-1 mb-1.5">System Feed:</p>
              {logs.map((log, i) => (
                <div key={i} className="truncate">
                  {log}
                </div>
              ))}
            </div>

            {/* Mobile / Joystick Pad for tactile layout support */}
            <div className="flex flex-col items-center gap-1 bg-black/20 p-2.5 rounded-xl border border-white/[0.02]">
              {/* Up */}
              <button
                id="pad-up"
                onClick={() => handleDirectionPress({ x: 0, y: -1 })}
                className="w-10 h-8.5 bg-[#1f232d] hover:bg-[#2a2e3a] active:bg-[#2ecc71]/40 active:text-black rounded border border-white/5 flex items-center justify-center transition-all cursor-pointer shadow-sm"
                aria-label="위로 전진"
              >
                <svg className="w-3.5 h-3.5 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 15l7-7 7 7" />
                </svg>
              </button>
              
              <div className="flex gap-2">
                {/* Left */}
                <button
                  id="pad-left"
                  onClick={() => handleDirectionPress({ x: -1, y: 0 })}
                  className="w-10 h-8.5 bg-[#1f232d] hover:bg-[#2a2e3a] active:bg-[#2ecc71]/40 active:text-black rounded border border-white/5 flex items-center justify-center transition-all cursor-pointer shadow-sm"
                  aria-label="왼쪽 전진"
                >
                  <svg className="w-3.5 h-3.5 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                
                {/* Core status indicator */}
                <div className="w-10 h-8.5 rounded bg-[#12141a] border border-white/5 flex items-center justify-center">
                  <div className="w-2 h-2 rounded-full bg-[#2ecc71]/20 border border-[#2ecc71]/40 animate-pulse"></div>
                </div>

                {/* Right */}
                <button
                  id="pad-right"
                  onClick={() => handleDirectionPress({ x: 1, y: 0 })}
                  className="w-10 h-8.5 bg-[#1f232d] hover:bg-[#2a2e3a] active:bg-[#2ecc71]/40 active:text-black rounded border border-white/5 flex items-center justify-center transition-all cursor-pointer shadow-sm"
                  aria-label="오른쪽 전진"
                >
                  <svg className="w-3.5 h-3.5 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>

              {/* Down */}
              <button
                id="pad-down"
                onClick={() => handleDirectionPress({ x: 0, y: 1 })}
                className="w-10 h-8.5 bg-[#1f232d] hover:bg-[#2a2e3a] active:bg-[#2ecc71]/40 active:text-black rounded border border-white/5 flex items-center justify-center transition-all cursor-pointer shadow-sm"
                aria-label="아래로 전진"
              >
                <svg className="w-3.5 h-3.5 text-neutral-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
