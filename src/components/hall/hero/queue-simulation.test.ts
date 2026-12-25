import { describe, expect, it } from "vitest";
import { QUEUE_CAPACITY, QueueSimulation } from "./queue-simulation";

function run(simulation: QueueSimulation, seconds: number) {
  for (let frame = 0; frame < seconds * 60; frame++) simulation.step(1 / 60);
}

describe("밀린 요청 계산", () => {
  it("DB 가 제 속도면 1분이 지나도 거절이 없다", () => {
    const simulation = new QueueSimulation(20);
    run(simulation, 60);
    expect(simulation.rejected).toBe(0);
    expect(simulation.averageSeconds).toBeGreaterThan(0);
  });

  it("DB 가 느려지면 대기열이 차고, 넘친 요청만큼 거절이 계속 늘어난다", () => {
    const simulation = new QueueSimulation(20);
    run(simulation, 5);
    const usual = simulation.averageSeconds;
    simulation.setDatabaseSlow(true);
    run(simulation, 10);
    expect(simulation.waiting.length).toBeGreaterThanOrEqual(QUEUE_CAPACITY - 1);
    expect(simulation.averageSeconds).toBeGreaterThan(usual);
    const rejected = simulation.rejected;
    expect(rejected).toBeGreaterThan(0);
    run(simulation, 5);
    expect(simulation.rejected).toBeGreaterThan(rejected);
  });

  it("DB 를 되돌리면 거절 수를 처음부터 세고 밀린 요청이 풀린다", () => {
    const simulation = new QueueSimulation(20);
    simulation.setDatabaseSlow(true);
    run(simulation, 15);
    simulation.setDatabaseSlow(false);
    expect(simulation.rejected).toBe(0);
    run(simulation, 20);
    expect(simulation.waiting.length).toBeLessThan(QUEUE_CAPACITY / 2);
  });

  it("같은 시간을 흘리면 언제나 같은 결과가 나온다", () => {
    const [first, second] = [new QueueSimulation(20), new QueueSimulation(20)];
    run(first, 12);
    run(second, 12);
    const stateOf = ({ waiting, workers, falling, rejected, averageSeconds }: QueueSimulation) => ({
      waiting,
      workers,
      falling,
      rejected,
      averageSeconds,
    });
    expect(stateOf(second)).toEqual(stateOf(first));
  });
});
