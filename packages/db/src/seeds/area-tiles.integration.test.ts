import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

import { migrate } from "../migrate";

// 시도 도형 seed 통합 검사와 같은 고정 이미지·같은 경로다. seed는 배포의 migrate Job 그대로(`migrate()`) 부른다.
const postgresImage = "postgres:16-alpine@sha256:20edbde7749f822887a1a022ad526fde0a47d6b2be9a8364433605cf65099416";
const containerName = `eatbid-area-tiles-${process.pid}`;
let databaseUrl = "";
let owner: ReturnType<typeof postgres>;

async function docker(...args: string[]): Promise<string> {
  const child = Bun.spawn(["docker", ...args], { stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exitCode !== 0) throw new Error(`docker ${args[0]} failed: ${stderr.trim()}`);
  return stdout.trim();
}

async function runMigrateJob(): Promise<void> {
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = databaseUrl;
  try {
    await migrate();
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
}

type TileRow = { layout: string; code: string; namespace: string; tile_row: number; tile_column: number };

async function tiles(): Promise<TileRow[]> {
  return owner<TileRow[]>`
    select tile.layout, code.code, scheme.namespace, tile.tile_row, tile.tile_column
      from core.code_value_tile tile
      join core.code_value code on code.code_value_id = tile.code_value_id
      join core.code_scheme scheme on scheme.code_scheme_id = code.code_scheme_id
     order by tile.layout, code.code
  `;
}

beforeAll(async () => {
  await docker(
    "run", "-d", "--rm", "--name", containerName,
    "-e", "POSTGRES_USER=eatbid", "-e", "POSTGRES_PASSWORD=eatbid", "-e", "POSTGRES_DB=eatbid",
    "-p", "127.0.0.1::5432", postgresImage,
  );
  const port = (await docker("port", containerName, "5432/tcp")).split("\n")[0]!.split(":").at(-1);
  databaseUrl = `postgres://eatbid:eatbid@127.0.0.1:${port}/eatbid`;
  for (let attempt = 0; ; attempt += 1) {
    try {
      owner = postgres(databaseUrl, { max: 1, onnotice: () => {} });
      await owner`select 1`;
      break;
    } catch (error) {
      await owner?.end().catch(() => undefined);
      if (attempt >= 60) throw error;
      await Bun.sleep(500);
    }
  }
}, 120_000);

afterAll(async () => {
  await owner?.end().catch(() => undefined);
  await docker("rm", "-f", containerName).catch(() => undefined);
});

describe("공고 지도 칸 배치 seed (PostgreSQL)", () => {
  test("빈 DB에서는 참가제한지역 코드가 없으니 칸을 하나도 만들지 않고 실패하지도 않는다", async () => {
    await runMigrateJob();
    expect(await tiles()).toEqual([]);
  }, 180_000);

  test("core에 있는 참가제한지역 코드의 칸만 만들고 다시 돌려도 같으며 바뀐 칸·선언 밖 줄은 선언대로 되돌린다", async () => {
    await owner.unsafe(`
      insert into core.code_value (code_scheme_id, code)
      select code_scheme_id, code from core.code_scheme
        cross join unnest(array['15000', '15653', '15714', '05000', '01001']) as area(code)
       where namespace = 'eat:eligibility-area';
      -- 다른 체계의 같은 글자 코드는 칸이 되지 않는다(AGENTS 6).
      insert into core.code_value (code_scheme_id, code)
      select code_scheme_id, '15653' from core.code_scheme where namespace = 'eat:auction-location-sido';
    `);

    await runMigrateJob();
    const first = await tiles();
    // 05000(옛 광주 전체)은 선언에 칸이 없어 빠진다. 서울 시도 칸 01000은 코드가 아직 없어 빠지고 강남 01001만 자기 시군구 칸에 앉는다.
    expect(first).toEqual([
      { layout: "eligibility-sido", code: "15000", namespace: "eat:eligibility-area", tile_row: 3, tile_column: 3 },
      { layout: "eligibility-sigungu:01000", code: "01001", namespace: "eat:eligibility-area", tile_row: 4, tile_column: 3 },
      { layout: "eligibility-sigungu:15000", code: "15653", namespace: "eat:eligibility-area", tile_row: 1, tile_column: 5 },
      { layout: "eligibility-sigungu:15000", code: "15714", namespace: "eat:eligibility-area", tile_row: 1, tile_column: 4 },
    ]);
    await runMigrateJob();
    expect(await tiles()).toEqual(first);

    // 누가 칸을 맞바꾸고(김해↔창원) 선언에 없는 배치 줄을 넣어도 다음 배포가 선언대로 되돌린다. 맞바꾼 칸은 (배치, 행, 열) 유일 키에
    // 걸리지 않고 고쳐져야 한다.
    await owner.unsafe(`
      update core.code_value_tile set tile_row = 9 where layout = 'eligibility-sigungu:15000';
      update core.code_value_tile tile set tile_row = 1, tile_column = case code.code when '15653' then 4 else 5 end
        from core.code_value code where code.code_value_id = tile.code_value_id and tile.layout = 'eligibility-sigungu:15000';
      insert into core.code_value_tile (layout, code_value_id, tile_row, tile_column)
      select 'eligibility-sigungu:05000', code_value_id, 0, 0 from core.code_value code
        join core.code_scheme scheme using (code_scheme_id)
       where scheme.namespace = 'eat:eligibility-area' and code.code = '05000';
    `);
    await runMigrateJob();
    expect(await tiles()).toEqual(first);
  }, 180_000);
});
