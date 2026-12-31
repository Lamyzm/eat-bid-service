import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

import { migrate } from "../migrate";
import { sidoShapeCodes } from "./sido-shapes";

// 서버 통합 검사와 같은 고정 이미지다. 시드는 배포의 migrate Job 경로 그대로(`migrate()`) 부른다.
const postgresImage = "postgres:16-alpine@sha256:20edbde7749f822887a1a022ad526fde0a47d6b2be9a8364433605cf65099416";
const containerName = `eatbid-sido-shapes-${process.pid}`;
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

type MappingRow = { area: string; shape: string; relation: string; status: string; valid_from: string; observation_id: string };

async function mappings(): Promise<MappingRow[]> {
  return owner<MappingRow[]>`
    select area.code as area, shape.code as shape, m.relation, m.status,
           to_char(m.valid_from at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') as valid_from,
           m.evidence_observation_id::text as observation_id
      from core.code_mapping m
      join core.code_value area on area.code_value_id = m.from_code_value_id
      join core.code_value shape on shape.code_value_id = m.to_code_value_id
     order by area.code, shape.code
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
  await docker("rm", "--force", "--volumes", containerName).catch(() => undefined);
});

describe("시도 지도 도형 시드 (PostgreSQL)", () => {
  test("빈 DB에서는 도형 열일곱만 심고 eaT 코드가 없으니 대응은 하나도 만들지 않는다", async () => {
    await runMigrateJob();

    const shapes = await owner<Array<{ code: string; valid_from: string }>>`
      select v.code, to_char(v.valid_from at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI') as valid_from
        from core.code_value v join core.code_scheme s using (code_scheme_id)
       where s.namespace = 'svg-maps:south-korea-sido'
       order by v.code
    `;
    expect(shapes.map((row) => row.code)).toEqual([...sidoShapeCodes].sort());
    expect(new Set(shapes.map((row) => row.valid_from))).toEqual(new Set(["2012-07-01 00:00"]));
    expect(await mappings()).toEqual([]);
  }, 180_000);

  test("eaT가 그 코드에 시도 전체 라벨을 붙인 관측이 있는 줄만 근거와 함께 만들고 다시 돌려도 늘지 않는다", async () => {
    await owner.unsafe(`
      insert into ingest.run
        (run_id, mode, status, build_sha, parser_version, started_at, ended_at,
         failure_category, expected_count, captured_count, published_count)
      values ('00000000-0000-4000-8000-000000000923', 'capture', 'published', '${"a".repeat(64)}', 'eat-v2',
        '2026-09-06T00:00:00Z', '2026-09-06T00:01:00Z', null, 1, 1, 1);
      insert into ingest.request_unit
        (request_unit_id, run_id, source, endpoint, request_params, request_params_hash,
         expected_count, observed_count, status)
      overriding system value
      values (923, '00000000-0000-4000-8000-000000000923', 'eat', 'bid-detail', '{}', '${"b".repeat(64)}', 1, 1, 'captured');
      insert into ingest.raw_blob
        (content_sha256, object_key, byte_length, content_type, content_encoding, stored_at)
      values ('${"c".repeat(64)}', 'raw/eat/bid-detail/${"c".repeat(64)}.xml.gz', 10, 'application/xml', 'gzip',
        '2026-09-06T00:00:30Z');
      insert into ingest.raw_observation
        (observation_id, run_id, request_unit_id, source, endpoint, request_params,
         fetched_at, http_status, content_sha256)
      overriding system value
      values (9231, '00000000-0000-4000-8000-000000000923', 923, 'eat', 'bid-detail', '{}',
               '2026-09-07T00:30:00Z', 200, '${"c".repeat(64)}'),
             (9232, '00000000-0000-4000-8000-000000000923', 923, 'eat', 'bid-detail', '{}',
               '2026-09-08T00:30:00Z', 200, '${"c".repeat(64)}');
      insert into core.code_value (code_scheme_id, code)
      select code_scheme_id, code
        from core.code_scheme
        cross join unnest(array['15000', '18000', '05000', '01000', '15653']) as area(code)
       where namespace = 'eat:eligibility-area';
      -- 공고지역 체계에 같은 꼴의 코드가 있어도 참가제한지역 대응의 출발이 되지 않는다. 공고지역 시도 15는 자기 선언으로 잇는다.
      insert into core.code_value (code_scheme_id, code)
      select code_scheme_id, code from core.code_scheme cross join unnest(array['15000', '15', '0']) as sido(code)
       where namespace = 'eat:auction-location-sido';
      insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
      select v.code_value_id, label.label, 'ko', label.observed_at::timestamptz, label.observation_id
        from core.code_value v
        join core.code_scheme s using (code_scheme_id)
        join (values
          ('eat:eligibility-area', '15000', '경남', '2026-09-06T00:00:00Z', 9231),
          ('eat:eligibility-area', '15000', '경남 / 전체', '2026-09-08T00:00:00Z', 9232),
          ('eat:eligibility-area', '15000', '경남/전체', '2026-09-07T00:00:00Z', 9231),
          ('eat:eligibility-area', '18000', '전남광주/전체', '2026-09-07T00:00:00Z', 9232),
          ('eat:eligibility-area', '01000', '서울/강남구', '2026-09-07T00:00:00Z', 9231),
          ('eat:eligibility-area', '15653', '경남/김해시', '2026-09-07T00:00:00Z', 9231),
          ('eat:auction-location-sido', '15000', '경남/전체', '2026-09-07T00:00:00Z', 9231),
          ('eat:auction-location-sido', '15', '경남', '2026-09-07T00:00:00Z', 9232),
          ('eat:auction-location-sido', '0', '기타', '2026-09-07T00:00:00Z', 9232)
        ) as label(namespace, code, label, observed_at, observation_id)
          on label.namespace = s.namespace and label.code = v.code;
    `);

    await runMigrateJob();
    const first = await mappings();
    await runMigrateJob();

    // 15000은 `경남`만 붙은 첫 관측이 아니라 시도 전체 라벨을 처음 붙인 9231이 근거다. 05000은 라벨 관측이 없고
    // 01000은 다른 라벨만 있어 빠진다. 시군구 코드 15653은 선언에 없으니 지도에 오르지 않는다.
    // 공고지역 `15`는 `경남` 관측(9232)이 근거이고, 공고지역 `15000`·`0 기타`는 선언에 없어 빠진다.
    expect(first).toEqual([
      { area: "15", shape: "south-gyeongsang", relation: "exact", status: "reviewed", valid_from: "2012-07-01 00:00", observation_id: "9232" },
      { area: "15000", shape: "south-gyeongsang", relation: "exact", status: "reviewed", valid_from: "2012-07-01 00:00", observation_id: "9231" },
      { area: "18000", shape: "gwangju", relation: "overlaps", status: "reviewed", valid_from: "2012-07-01 00:00", observation_id: "9232" },
      { area: "18000", shape: "south-jeolla", relation: "overlaps", status: "reviewed", valid_from: "2012-07-01 00:00", observation_id: "9232" },
    ]);
    expect(await mappings()).toEqual(first);

    const crossScheme = await owner<Array<{ count: string }>>`
      select count(*)::text as count
        from core.code_mapping m
        join core.code_value f on f.code_value_id = m.from_code_value_id
        join core.code_scheme fs on fs.code_scheme_id = f.code_scheme_id
        join core.code_value t on t.code_value_id = m.to_code_value_id
        join core.code_scheme ts on ts.code_scheme_id = t.code_scheme_id
       where (fs.namespace = 'eat:eligibility-area' and f.code !~ '^[0-9]{2}000$')
          or (fs.namespace = 'eat:auction-location-sido' and f.code !~ '^[1-9][0-9]?$')
          or fs.namespace not in ('eat:eligibility-area', 'eat:auction-location-sido')
          or ts.namespace <> 'svg-maps:south-korea-sido'
    `;
    expect(crossScheme[0]!.count).toBe("0");
  }, 180_000);
});
