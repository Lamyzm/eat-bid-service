import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { directSnapshot } from "../../../../../fixtures/past-splits.fixture";
import { WarmPastSplits } from "./warm-past-splits";

const clock = fixedClock(Temporal.Instant.from("2026-12-25T01:00:00Z"));
type Tallies = ConstructorParameters<typeof WarmPastSplits>[2];
type ReadInput = Parameters<Tallies["read"]>[1];

function talliesThat(read: (input: ReadInput) => void | Promise<void>) {
  const asked: ReadInput[] = [];
  const tallies: Tallies = {
    read: async (_snapshot, input) => {
      asked.push(input);
      await read(input);
      return {} as never;
    },
  };
  return { asked, tallies };
}

describe("서버가 뜰 때 지난 값 미리 읽기", () => {
  test("값을 나누는 계정을 받은 순서대로 하나씩, 사업장 전부와 기록 전부로 읽는다", async () => {
    let running = 0;
    const { asked, tallies } = talliesThat(async () => {
      running += 1;
      expect(running).toBe(1);
      await Promise.resolve();
      running -= 1;
    });
    await new WarmPastSplits(directSnapshot, { list: async () => [7n, 3n] }, tallies, clock, () => undefined).warm();
    expect(asked.map((input) => input.workspaceId)).toEqual([7n, 3n]);
    expect(asked.every((input) => input.businessIds === null)).toBe(true);
    expect(asked[0]!.span.throughMonth as string).toBe("2026-12");
  });

  test("한 계정을 읽지 못해도 알리고 다음 계정을 읽는다", async () => {
    const failures: unknown[] = [];
    const { asked, tallies } = talliesThat((input) => { if (input.workspaceId === 7n) throw new Error("core down"); });
    await new WarmPastSplits(directSnapshot, { list: async () => [7n, 3n] }, tallies, clock, (error) => failures.push(error)).warm();
    expect(asked).toHaveLength(2);
    expect(failures).toHaveLength(1);
  });

  test("나누기가 꺼진 서버는 아무것도 읽지 않는다", async () => {
    const { asked, tallies } = talliesThat(() => undefined);
    await new WarmPastSplits(directSnapshot, null, tallies, clock, () => undefined).warm();
    expect(asked).toEqual([]);
  });

  test("서버가 내려가면 다음 계정을 읽지 않고, 끊긴 읽기를 실패로 알리지 않는다", async () => {
    const failures: unknown[] = [];
    const { asked, tallies } = talliesThat(() => {
      warm.onApplicationShutdown();
      throw new Error("connection closed");
    });
    const warm = new WarmPastSplits(directSnapshot, { list: async () => [7n, 3n] }, tallies, clock, (error) => failures.push(error));
    await warm.warm();
    expect(asked).toHaveLength(1);
    expect(failures).toEqual([]);
  });
});
