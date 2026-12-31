// docker 없이 실제 HTTP로, 결과 화면이 전체 기간을 세는 동안 다른 사람의 가벼운 요청이 제때 답을 받는지와 받을 사람이 떠난 계산이 멈추는지 본다(#1451).
// 서버는 운영처럼 Node 프로세스로 따로 띄우고 지어낸 100,000줄을 읽게 한다. SQL 시간은 `fixtures/load/measure-result-stalls.ts`가 잰다.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { myResultAuctionsV1Operations, myResultPeriodsV1Operations, myValueMethodWinsV1Operations, sessionV1Operations } from "@eatbid/contracts";

/** 전체 기간을 골라도 가벼운 요청이 지켜야 하는 답 시간이다(밀리초). */
const LIGHT_LIMIT = 200;
/** 가벼운 요청을 보내는 간격이다(밀리초). 앞 답을 기다리지 않고 보내므로, 늦은 답의 몫이 곧 서버가 붙들려 있던 시간의 몫이다. */
const LIGHT_EVERY = 25;
/** 답 시간을 지켜야 하는 가벼운 요청의 몫이다. 다른 프로세스가 CPU를 빼앗거나 메모리를 정리해 드물게 튀는 답은 넘긴다. */
const LIGHT_SHARE = 0.95;
/**
 * 가장 긴 멈춤이 서버가 일한 시간에서 차지해도 되는 몫이다. 답 시간의 95%만 보면 한 번의 긴 멈춤이 나머지 5%에 숨는다. 멈춤을 밀리초로 재면 느린
 * 기계에서 흔들리므로, 함께 느려지는 일한 시간에 견준다.
 */
const STALL_SHARE = 1 / 15;
/** 시험 기계가 바쁜 때를 만나면 다시 잰다. 계산이 붙드는 것이면 몇 번을 다시 해도 늦는다. */
const ATTEMPTS = 3;
/** Nest가 있으면 쓰는 패키지다. 우리는 깔지 않아 묶을 때 찾지 못한다. */
const NOT_INSTALLED = ["@nestjs/microservices", "@nestjs/websockets", "@fastify/static", "class-transformer", "class-validator"];

const none = { path: undefined } as const;
const periodsPath = myResultPeriodsV1Operations.getMyResultPeriods.buildPath({ ...none, query: { include: ["won-amount", "near-miss", "points", "point-methods"] } });
const heavyPaths = [
  periodsPath,
  myValueMethodWinsV1Operations.getMyValueMethodWins.buildPath({
    ...none, query: { fromMonth: "2017-12", missedMethod: "selected", include: ["businesses", "years", "title", "selected-source"] },
  }),
  myResultAuctionsV1Operations.listMyResultAuctions.buildPath({ ...none, query: { q: "합성", compare: "differs", method: "k2", include: ["counts", "title"] } }),
];
const sessionPath = sessionV1Operations.getCurrentSession.buildPath({ ...none, query: undefined } as never);

type Answer = { readonly port?: number; readonly errors?: readonly string[]; readonly longestStall?: number; readonly busy?: number };

describe("결과 화면이 전체 기간을 세는 동안의 서버", () => {
  const root = resolve(import.meta.dir, "../..");
  const answers: ((answer: Answer) => void)[] = [];
  let folder = "";
  let child: Bun.Subprocess;
  let origin = "";

  /** 서버가 답하기 전에 죽으면 바로 실패한다. 기다리기만 하면 시험이 끝나지 않는다. */
  const answerTo = (ask: () => void) => {
    const answer = new Promise<Answer>((done) => { answers.push(done); });
    ask();
    return Promise.race([answer, child.exited.then((code) => { throw new Error(`시험용 서버가 답하기 전에 끝났다: ${code}`); })]);
  };
  const tell = (message: unknown) => answerTo(() => { child.send(message); });

  beforeAll(async () => {
    // 패키지까지 한 파일로 묶는다. 따로 두면 Node가 파일 수천 개를 하나씩 열어 바쁜 기계에서는 뜨는 데만 1분이 넘는다.
    const built = await Bun.build({ entrypoints: [join(root, "fixtures/result-load-server.ts")], target: "node", external: NOT_INSTALLED });
    if (!built.success) throw new AggregateError(built.logs, "시험용 서버를 묶지 못했다");
    // 깔지 않은 패키지를 물어도 서버의 `node_modules`에서 찾게 서버 폴더 안에 둔다. `dist`는 git이 무시한다.
    await mkdir(join(root, "dist"), { recursive: true });
    folder = await mkdtemp(join(root, "dist/result-load-"));
    await Bun.write(join(folder, "server.mjs"), built.outputs[0]!);
    const started = answerTo(() => {
      child = Bun.spawn(["node", "--import", new URL("../../fixtures/load/event-loop-probe.mjs", import.meta.url).href, join(folder, "server.mjs")], {
        cwd: root, stdout: "ignore", stderr: "inherit", serialization: "json", ipc: (message) => { answers.shift()?.(message as Answer); },
      });
    });
    origin = `http://127.0.0.1:${(await started).port}`;
  });

  afterAll(async () => {
    child?.kill();
    await child?.exited;
    await rm(folder, { recursive: true, force: true });
  });

  const ask = async (path: string, signal?: AbortSignal) => {
    const response = await fetch(`${origin}${path}`, { signal });
    await response.arrayBuffer();
    return response.status;
  };
  /** 답이 오기까지의 시간이다. 서버가 오래 붙들리면 연결도 받지 못해 거절한다. 답을 못 받은 것으로 센다. */
  const askLight = async () => {
    const started = performance.now();
    const status = await ask(sessionPath).catch(() => null);
    return status === 200 ? performance.now() - started : Infinity;
  };

  /**
   * 무거운 요청들이 도는 동안의 서버다. `wait`는 그동안 보낸 가벼운 요청 가운데 `LIGHT_SHARE`가 답을 받기까지 걸린 시간이고, `stall`은 가장 긴 멈춤이
   * 서버가 일한 시간에서 차지한 몫이다.
   */
  async function whileCounting(): Promise<{ readonly wait: number; readonly stall: number }> {
    await tell({ probe: "reset" });
    let done = false;
    const heavy = Promise.all(heavyPaths.map((path) => ask(path))).finally(() => { done = true; });
    const light: Promise<number>[] = [];
    while (!done) {
      light.push(askLight());
      await Bun.sleep(LIGHT_EVERY);
    }
    expect(await heavy).toEqual([200, 200, 200]);
    const waits = (await Promise.all(light)).sort((left, right) => left - right);
    const { longestStall, busy } = await tell({ probe: "read" });
    return { wait: waits[Math.floor(waits.length * LIGHT_SHARE)]!, stall: longestStall! / busy! };
  }

  test("무거운 요청 셋이 함께 전체 기간을 세어도 서버는 한 번에 오래 멈추지 않고 로그인 확인은 200ms 안에 답한다", async () => {
    expect(await ask(sessionPath)).toBe(200);
    const best = { wait: Infinity, stall: Infinity };
    for (let attempt = 0; attempt < ATTEMPTS && (best.wait >= LIGHT_LIMIT || best.stall >= STALL_SHARE); attempt += 1) {
      const { wait, stall } = await whileCounting();
      best.wait = Math.min(best.wait, wait);
      best.stall = Math.min(best.stall, stall);
    }
    expect(best.wait).toBeLessThan(LIGHT_LIMIT);
    expect(best.stall).toBeLessThan(STALL_SHARE);
  }, 120_000);

  test("답을 받기 전에 떠난 요청의 계산은 멈추고 결함으로 남지 않는다", async () => {
    await tell({ probe: "reset" });
    expect(await ask(periodsPath)).toBe(200);
    const whole = (await tell({ probe: "read" })).busy!;

    await tell({ probe: "reset" });
    const leaving = new AbortController();
    const left = ask(periodsPath, leaving.signal).catch((error: unknown) => (error as Error).name);
    // 계산이 시작된 뒤에 떠난다. 멈추지 않으면 서버가 일한 시간이 끝까지 센 때와 같아진다.
    while ((await tell({ probe: "read" })).busy! < whole / 20) await Bun.sleep(5);
    leaving.abort();
    expect(await left).toBe("AbortError");
    await Bun.sleep(whole * 1.5);
    expect((await tell({ probe: "read" })).busy!).toBeLessThan(whole / 2);

    expect((await tell("errors")).errors).toEqual([]);
  }, 90_000);
});
