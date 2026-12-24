import { createRandom, type Random } from "../drawing/random";

export const WORKER_COUNT = 6;
export const QUEUE_CAPACITY = 12;
export const ENTRY_X = -2.6;
/** 거절된 요청이 떨어져 사라질 때까지의 시간(초) */
export const FALL_SECONDS = 0.9;

const SLOT_GAP = 0.78;
const FRONT_X = 6.9;
const WALK_SPEED = 9.5;
/** 맨 앞 요청이 이 자리를 지나야 스레드가 집어 간다. */
const PICKUP_X = 6.2;
const LATENCY_WINDOW = 14;
const RESPONSE_SECONDS = { normal: 0.85, slow: 3.4 };

export const slotX = (slot: number) => FRONT_X - slot * SLOT_GAP;

export interface WaitingRequest {
  x: number;
  arrivedAt: number;
}

export interface Work {
  arrivedAt: number;
  elapsed: number;
  duration: number;
}

/**
 * 스레드 여섯 개와 대기열 열두 칸을 실제로 계산한다.
 * 요청 간격과 응답 시간은 정해진 씨앗에서 나오므로 같은 시간을 흘리면 언제나 같은 결과다.
 */
export class QueueSimulation {
  databaseSlow = false;
  waiting: WaitingRequest[] = [];
  workers: (Work | null)[] = [];
  /** 거절된 요청이 떨어지기 시작한 뒤 흐른 시간 */
  falling: number[] = [];
  rejected = 0;

  private random: Random = createRandom(0);
  private now = 0;
  private untilNext = 0;
  private latencies: number[] = [];

  constructor(private readonly seed: number) {
    this.reset();
  }

  reset() {
    this.random = createRandom(this.seed);
    this.waiting = [];
    this.workers = Array<Work | null>(WORKER_COUNT).fill(null);
    this.falling = [];
    this.rejected = 0;
    this.now = 0;
    this.untilNext = 0;
    this.latencies = [];
  }

  setDatabaseSlow(slow: boolean) {
    if (slow === this.databaseSlow) return;
    this.databaseSlow = slow;
    this.rejected = 0;
  }

  get working() {
    return this.workers.filter(Boolean).length;
  }

  get averageSeconds() {
    if (this.latencies.length === 0) return 0;
    return this.latencies.reduce((sum, latency) => sum + latency, 0) / this.latencies.length;
  }

  step(seconds: number) {
    this.now += seconds;
    this.untilNext -= seconds;
    if (this.untilNext <= 0) this.receive();
    this.work(seconds);
    this.waiting.forEach((request, slot) => {
      request.x = Math.min(slotX(slot), request.x + seconds * WALK_SPEED);
    });
    this.falling = this.falling.map((elapsed) => elapsed + seconds).filter((elapsed) => elapsed < FALL_SECONDS);
  }

  private receive() {
    this.untilNext = 0.12 + this.random() * 0.2;
    if (this.waiting.length < QUEUE_CAPACITY) {
      this.waiting.push({ x: ENTRY_X, arrivedAt: this.now });
      return;
    }
    this.rejected++;
    this.falling.push(0);
  }

  private work(seconds: number) {
    const response = this.databaseSlow ? RESPONSE_SECONDS.slow : RESPONSE_SECONDS.normal;
    this.workers.forEach((work, index) => {
      if (work) {
        work.elapsed += seconds;
        if (work.elapsed > work.duration) {
          this.latencies = [...this.latencies, this.now - work.arrivedAt].slice(-LATENCY_WINDOW);
          this.workers[index] = null;
        }
      }
      if (this.workers[index] || !this.waiting[0] || this.waiting[0].x <= PICKUP_X) return;
      const [{ arrivedAt }] = this.waiting.splice(0, 1);
      this.workers[index] = { arrivedAt, elapsed: 0, duration: response * (0.75 + this.random() * 0.5) };
    });
  }
}
