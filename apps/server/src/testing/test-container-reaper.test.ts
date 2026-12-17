import { describe, expect, test } from "bun:test";
import {
  isProcessAlive,
  parseOwnedContainerName,
  processStartTimes,
  selectOrphans,
  testContainerName,
  type OrphanProbe,
} from "../../fixtures/test-container-reaper.fixture";

const CREATED_AT = 1_765_000_000_000;

function probe(alive: readonly number[], startTimes: Record<number, number> = {}): OrphanProbe {
  return {
    selfPid: 100,
    isAlive: (pid) => alive.includes(pid),
    startTimes: async (pids) => new Map(pids.filter((pid) => pid in startTimes).map((pid) => [pid, startTimes[pid] as number])),
  };
}

describe("시험 DB container 회수", () => {
  test("이름에서 주인 pid와 생성 시각을 읽고, 꼴이 다른 이름은 주인 없는 것으로 보지 않는다", () => {
    expect(parseOwnedContainerName(`eatbid-read-plan-375-4242-${CREATED_AT}`)).toEqual({
      name: `eatbid-read-plan-375-4242-${CREATED_AT}`,
      ownerPid: 4242,
      createdAtMs: CREATED_AT,
    });
    expect(parseOwnedContainerName("eatbid-dev-712")).toBeUndefined();
    expect(parseOwnedContainerName("eatbid-dev")).toBeUndefined();
    expect(parseOwnedContainerName("template-pilot-postgres-1")).toBeUndefined();
  });

  test("이 프로세스가 만드는 이름은 자기 pid와 지금 시각을 담는다", () => {
    expect(testContainerName("eat37", () => CREATED_AT)).toBe(`eatbid-eat37-${process.pid}-${CREATED_AT}`);
  });

  test("주인이 끝난 container만 지우고 자기 것·산 주인의 것·다른 꼴은 남긴다", async () => {
    const names = [
      `eatbid-eat37-100-${CREATED_AT}`,
      `eatbid-eat37-200-${CREATED_AT}`,
      `eatbid-eat57-300-${CREATED_AT}`,
      "eatbid-dev-712",
    ];
    const verdicts = await selectOrphans(names, probe([100, 300], { 300: CREATED_AT - 60_000 }));
    expect(verdicts).toEqual([
      { container: { name: `eatbid-eat37-200-${CREATED_AT}`, ownerPid: 200, createdAtMs: CREATED_AT }, reason: "owner-exited" },
    ]);
  });

  test("산 pid가 container보다 나중에 시작했으면 재사용된 번호로 보고 지운다", async () => {
    const name = `eatbid-eat37-300-${CREATED_AT}`;
    const verdicts = await selectOrphans([name], probe([300], { 300: CREATED_AT + 3_600_000 }));
    expect(verdicts.map((verdict) => verdict.reason)).toEqual(["owner-pid-reused"]);
  });

  test("산 pid의 시작 시각을 모르면 지우지 않는다", async () => {
    expect(await selectOrphans([`eatbid-eat37-300-${CREATED_AT}`], probe([300]))).toEqual([]);
  });

  test("실제 프로세스로 생존과 시작 시각을 판정한다(Windows의 Bun 포함)", async () => {
    const child = Bun.spawn([process.execPath, "-e", "setTimeout(() => {}, 5000)"], { stdout: "ignore", stderr: "ignore" });
    try {
      expect(isProcessAlive(child.pid)).toBe(true);
      const startedAt = (await processStartTimes([child.pid])).get(child.pid);
      expect(startedAt).toBeDefined();
      expect(Math.abs((startedAt as number) - Date.now())).toBeLessThan(60_000);
    } finally {
      child.kill();
      await child.exited;
    }
    expect(isProcessAlive(child.pid)).toBe(false);
  }, 30_000);
});
