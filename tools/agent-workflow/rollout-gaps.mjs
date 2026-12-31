/** @module 책임: 배포가 반영되는 동안 화면 서버와 API 서버를 한 번씩 불러 표본을 만들고, 표본에서 공개 주소가 응답하지 않은 구간을 가려 기록 문장으로 바꾼다. */

/** 응답을 기다리는 상한. 넘으면 사용자에게도 응답이 없는 것과 같다. 배포 후 확인의 화면 예산(3초)과 같게 둔다. */
export const SAMPLE_TIMEOUT_MS = 3_000;

/** 서버가 모든 응답에 붙이는 빌드 커밋 헤더다(apps/server create-app). 이 값이 바뀌면 새 서버 파드가 응답한다. */
export const BUILD_HEADER = "x-eatbid-build";

/**
 * 두 서버는 따로 바뀌므로 하나씩 부른다. 배포마다 천 번 넘게 부르므로 DB를 읽거나 쓰지 않고 Cloudflare가 캐시하지 않는
 * 경로만 둔다. `/work`는 쿠키가 없으면 화면 서버의 proxy가 바로 로그인으로 보내고, 확장 버전 판정은 설정값만 읽는다.
 * 인증 API(`get-session`)는 부른 횟수를 DB에 적고, `robots.txt`는 캐시되어 서버가 멈춰도 응답할 수 있어 쓰지 않는다.
 */
export const GAP_TARGETS = [
  { key: "web", label: "화면 서버", path: "/work" },
  { key: "api", label: "API 서버", path: "/api/v1/extension/compatibility?version=1.0.0" },
];

/** 한 번 부른 결과다. 4xx와 리다이렉트는 서버가 답한 것이므로 끊김이 아니다. 코드가 맞는지는 배포 후 확인의 확인 목록이 본다. */
export async function takeSample({ origin, target, fetchImpl, now }) {
  const at = now();
  try {
    const response = await fetchImpl(`${origin}${target.path}`, { redirect: "manual", signal: AbortSignal.timeout(SAMPLE_TIMEOUT_MS) });
    await response.arrayBuffer();
    return { at, ok: response.status < 500, seen: String(response.status), build: response.headers.get(BUILD_HEADER) ?? undefined };
  } catch (error) {
    return { at, ok: false, seen: `오류 ${error instanceof Error ? error.name : String(error)}`, build: undefined };
  }
}

/**
 * 연달아 두 번 이상 실패한 구간만 끊김이다. GitHub runner와 운영 사이의 인터넷이 한 번 흔들린 것을 배포 탓으로 세지 않기
 * 위해서다. 시간은 처음 실패한 요청부터 다시 응답한 요청까지라 앞뒤로 부르는 간격만큼 오차가 있다.
 */
export function judgeGaps(samples, endedAt) {
  const gaps = [];
  let singles = 0;
  let failed = [];
  const close = (at, open) => {
    if (failed.length === 1) singles += 1;
    if (failed.length >= 2) {
      const seen = {};
      for (const sample of failed) seen[sample.seen] = (seen[sample.seen] ?? 0) + 1;
      gaps.push({ ms: at - failed[0].at, count: failed.length, open, seen });
    }
    failed = [];
  };
  for (const sample of samples) {
    if (sample.ok) close(sample.at, false);
    else failed.push(sample);
  }
  close(endedAt, true);
  return { total: samples.length, singles, gaps };
}

/** 서버마다 한 줄로 적는다. */
export function describeGaps(results) {
  return results.map(({ target, verdict }) => {
    const parts = [];
    if (verdict.gaps.length === 0) parts.push(`${verdict.total}번 불러 끊김 없음`);
    else {
      const longest = verdict.gaps.reduce((left, right) => (right.ms > left.ms ? right : left));
      const seen = Object.entries(longest.seen).map(([name, count]) => `${name} ${count}번`).join(", ");
      parts.push(`${verdict.total}번 불러 ${verdict.gaps.length}번 끊김`, `가장 긴 끊김 약 ${Math.round(longest.ms / 1_000)}초(${seen})`);
      if (verdict.gaps.at(-1).open) parts.push("재기를 마칠 때까지 이어짐");
    }
    if (verdict.singles > 0) parts.push(`한 번만 실패 ${verdict.singles}번`);
    return `${target.label}: ${parts.join(", ")}`;
  });
}
