/** @module 책임: 릴리스 커밋과 같은 tree를 이미 초록으로 검증한 validate 회차를 찾아 "검증 증거"로 판정하고, 태그 도구와 태그 빌드가 같은 규칙으로 그 증거를 읽게 한다. */
import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const VALIDATE_WORKFLOW = "validate.yml";
const SHA = /^[0-9a-f]{40}$/u;

/**
 * 후보 회차 가운데 릴리스 커밋의 tree를 검증한 것으로 인정할 회차 하나를 고른다. 순수 함수다.
 *
 * 왜 tree가 같으면 인정하는가: 시험은 커밋이 아니라 파일 내용을 본다. main ruleset은 병합 전 최신화(strict)와
 * force-push 금지를 강제하므로 병합 커밋의 tree는 PR head의 tree와 같다(2026-12-08 최근 병합 12건 전부 실측).
 * 그래서 병합 뒤 main에서 도는 validate와 태그 빌드의 시험은 PR CI가 이미 초록으로 본 tree를 다시 돌린 것이다.
 *
 * 왜 첫 부모 포함까지 보는가: pull_request 회차는 PR head가 아니라 그 순간 main과 합친 merge ref를 시험한다.
 * head가 병합 직전 main(릴리스 커밋의 첫 부모)을 품고 있으면 그 merge ref는 head의 tree와 같다 — main은
 * 앞으로만 움직이므로 회차 당시의 main도 head의 조상이다. 이 조건이 없으면 tree가 같아도 시험한 내용이 다를 수 있다.
 *
 * 왜 후보마다 가장 최근 회차만 보는가: 같은 커밋을 다시 돌려 실패했다면 앞선 초록은 흔들린 결과일 수 있다.
 */
export function judgeValidationEvidence({ releaseSha, releaseTree, candidates = [] }) {
  const reasons = [];
  for (const candidate of candidates) {
    const label = `${candidate.headSha.slice(0, 8)}`;
    const run = candidate.run;
    if (!run) {
      reasons.push(`${label}: ${VALIDATE_WORKFLOW} 회차 없음`);
      continue;
    }
    const seen = `#${run.databaseId}(${run.event}, ${run.status}/${run.conclusion ?? "-"})`;
    if (run.status !== "completed" || run.conclusion !== "success") {
      reasons.push(`${label}: 최근 회차 ${seen}가 초록이 아님`);
      continue;
    }
    if (candidate.tree !== releaseTree) {
      reasons.push(`${label}: tree가 릴리스 커밋과 다름`);
      continue;
    }
    const isRelease = candidate.headSha === releaseSha;
    if (!isRelease && !candidate.containsFirstParent) {
      reasons.push(`${label}: 병합 직전 main을 품지 않아 ${seen}가 시험한 merge ref의 내용을 보증할 수 없음`);
      continue;
    }
    return {
      ok: true,
      evidence: { runId: run.databaseId, event: run.event, headSha: candidate.headSha },
      reasons,
    };
  }
  if (candidates.length === 0) reasons.push("후보 커밋 없음");
  return { ok: false, evidence: null, reasons };
}

/** 증거를 사람이 읽는 한 줄로 쓴다. 태그 메시지와 빌드 로그에 같은 꼴로 남긴다. */
export function describeEvidence(evidence) {
  return `${VALIDATE_WORKFLOW} #${evidence.runId} (${evidence.event}, ${evidence.headSha.slice(0, 8)})`;
}

/** `command`는 시험이 gh 자리에 다른 실행 파일을 세우는 자리다. */
export function ghApi(path, { command: [file, ...leading] = ["gh"] } = {}) {
  const result = spawnSync(file, [...leading, "api", path], { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`gh api ${path} 실패: ${(result.error?.message ?? result.stderr ?? "").trim()}`);
  return JSON.parse(result.stdout);
}

/**
 * 원격에서 후보를 모은다. 후보는 릴리스 커밋 자신(main push 회차)과 그 커밋을 만든 병합된 PR의 head(PR 회차)다.
 * 자기 자신을 먼저 두어 main 회차가 이미 초록이면 그것을 쓴다.
 */
export function collectValidationEvidence({ repository, sha, api = ghApi }) {
  if (!SHA.test(sha)) throw new Error(`커밋 sha 꼴이 아닙니다: ${sha}`);
  const release = api(`repos/${repository}/git/commits/${sha}`);
  const firstParent = release.parents?.[0]?.sha;
  const pulls = api(`repos/${repository}/commits/${sha}/pulls`);
  const heads = [sha, ...pulls.filter((pr) => pr.merged_at).map((pr) => pr.head.sha)];
  const candidates = [...new Set(heads)].map((headSha) => {
    const tree = headSha === sha ? release.tree.sha : api(`repos/${repository}/git/commits/${headSha}`).tree.sha;
    const containsFirstParent =
      headSha !== sha && firstParent
        ? ["ahead", "identical"].includes(api(`repos/${repository}/compare/${firstParent}...${headSha}`).status)
        : false;
    const [latest] = api(
      `repos/${repository}/actions/workflows/${VALIDATE_WORKFLOW}/runs?head_sha=${headSha}&per_page=1`,
    ).workflow_runs;
    const run = latest
      ? { databaseId: latest.id, event: latest.event, status: latest.status, conclusion: latest.conclusion }
      : undefined;
    return { headSha, tree, containsFirstParent, run };
  });
  return judgeValidationEvidence({ releaseSha: sha, releaseTree: release.tree.sha, candidates });
}

/**
 * 태그 빌드 preflight 진입점: `node validation-evidence.mjs <sha>`. 증거가 없어도 실패하지 않는다 — 그때는
 * 빌드가 시험 전부를 돈다(hotfix 태그가 이 길이다). 출력 `validated_run`이 비어 있으면 "증거 없음"이다.
 */
function main() {
  const sha = process.argv[2];
  const repository = process.env.GITHUB_REPOSITORY;
  if (!sha || !repository) throw new Error("Usage: GITHUB_REPOSITORY=<owner/name> node validation-evidence.mjs <sha>");
  const verdict = collectValidationEvidence({ repository, sha });
  const line = verdict.ok ? `검증 증거: ${describeEvidence(verdict.evidence)}` : "검증 증거 없음 — 시험 전부를 돈다";
  process.stdout.write(`${line}\n${verdict.reasons.map((reason) => `- ${reason}\n`).join("")}`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `validated_run=${verdict.ok ? verdict.evidence.runId : ""}\n`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main();
  } catch (error) {
    // 조회가 깨지면 증거 없음으로 본다. 빌드를 세우는 대신 시험 전부를 도는 쪽으로 닫힌다.
    process.stderr.write(`검증 증거 조회 실패 — 시험 전부를 돈다: ${error?.message ?? String(error)}\n`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "validated_run=\n");
    else process.exitCode = 1;
  }
}
