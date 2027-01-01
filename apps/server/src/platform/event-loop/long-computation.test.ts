import { describe, expect, test } from "bun:test";

import { LongComputation } from "./long-computation";

/** 조각 하나가 끝날 때까지 이어서 돈다. */
function workUntilDue(work: LongComputation): void {
  while (!work.due());
}

describe("긴 계산을 나누는 차례", () => {
  test("조각이 끝나기 전에는 쉬지 않고, 끝나면 쉬었다가 새 조각을 시작한다", async () => {
    const work = new LongComputation();
    expect(work.due()).toBe(false);
    workUntilDue(work);
    await work.turn();
    expect(work.due()).toBe(false);
  });

  test("DB 답을 기다린 시간은 조각에 넣지 않아, 짧은 읽기는 긴 계산들 뒤에 줄을 서지 않는다", async () => {
    let counting = true;
    const long = Array.from({ length: 5 }, async () => {
      const work = new LongComputation();
      while (counting) {
        workUntilDue(work);
        await work.turn();
      }
    });
    const short = new LongComputation();
    await Bun.sleep(20);
    expect(short.due()).toBe(false);
    workUntilDue(short);
    expect(short.due()).toBe(true);
    counting = false;
    await Promise.all(long);
  });

  test("쉬는 사이에 밀린 다른 일이 먼저 돈다", async () => {
    const order: string[] = [];
    const work = new LongComputation();
    setImmediate(() => order.push("밀린 일"));
    await work.turn();
    order.push("계산");
    expect(order).toEqual(["밀린 일", "계산"]);
  });

  test("계산 여럿이 함께 쉬면 이벤트 루프 한 바퀴에 하나씩 온 순서대로 깨어난다", async () => {
    let lap = 0;
    let counting = true;
    const count = () => {
      lap += 1;
      if (counting) setImmediate(count);
    };
    setImmediate(count);
    const woken = await Promise.all(["가", "나", "다"].map(async (name) => {
      await new LongComputation().turn();
      return { name, lap };
    }));
    counting = false;
    expect(woken.map((each) => each.name)).toEqual(["가", "나", "다"]);
    expect(new Set(woken.map((each) => each.lap)).size).toBe(3);
  });

  test("신호가 끊기면 다음 차례에 그 이유를 던지고 남은 줄을 옮기지 않는다", async () => {
    const leaving = new AbortController();
    const work = new LongComputation(leaving.signal);
    const seen: number[] = [];
    const moved = work.map([1, 2, 3], (each) => {
      seen.push(each);
      leaving.abort();
      workUntilDue(work);
      return each;
    });
    await expect(moved).rejects.toThrow("aborted");
    expect(seen).toEqual([1]);
  });

  test("한 사람이 떠난 계산이 멈춰도 뒤에 선 다른 계산은 이어진다", async () => {
    const leaving = new AbortController();
    const left = new LongComputation(leaving.signal).turn();
    const staying = new LongComputation().turn();
    leaving.abort();
    await expect(left).rejects.toThrow("aborted");
    await staying;
  });

  test("옮기는 일이 기다리는 일이면 앞의 것이 끝난 뒤 다음을 시작하고 순서를 지킨다", async () => {
    let running = 0;
    const rows = await new LongComputation().map([3, 1, 2], async (each) => {
      running += 1;
      expect(running).toBe(1);
      await Bun.sleep(each);
      running -= 1;
      return each * 10;
    });
    expect(rows).toEqual([30, 10, 20]);
    expect(await new LongComputation().filter([3, 1, 2], (each) => each > 1)).toEqual([3, 2]);
  });
});
