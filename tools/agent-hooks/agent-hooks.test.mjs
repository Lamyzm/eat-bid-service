import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, test } from 'node:test';

import { cdCompoundReason } from './cd-compound.mjs';
import { webFormatTarget } from './format-target.mjs';
import { englishReplyReason, prose } from './korean-reply.mjs';
import { opsConfirmReason } from './ops-command.mjs';
import { productionPushReason } from './production-push.mjs';

describe('배포 경로 push 막기', () => {
  test('main·deploy/prod 가지로 가는 push를 막는다', () => {
    assert.match(productionPushReason('git push origin main', 'feat/1-x'), /main/);
    assert.match(productionPushReason('git push origin HEAD:main', 'feat/1-x'), /main/);
    assert.match(productionPushReason('git push --force origin deploy/prod', 'feat/1-x'), /deploy\/prod/);
    assert.match(productionPushReason('git -C F:/repo push origin +refs/heads/main', null), /main/);
  });

  test('main 가지에서 인자 없이 push하면 막는다', () => {
    assert.match(productionPushReason('git push', 'main'), /main/);
    assert.match(productionPushReason('git push origin HEAD', 'main'), /main/);
  });

  test('release 태그를 손으로 만들거나 태그를 한꺼번에 push하면 막는다', () => {
    assert.match(productionPushReason('git push origin release/v0.1.93', 'feat/1-x'), /release/);
    assert.match(productionPushReason('git push origin refs/tags/release/v0.1.93', 'feat/1-x'), /release/);
    assert.match(productionPushReason('git push --tags', 'feat/1-x'), /태그/);
    assert.match(productionPushReason('gh api -X POST repos/o/r/git/refs -f ref=refs/tags/release/v1 -f sha=abc', null), /gh api/);
  });

  test('잠금 감싸개에 따옴표로 통째로 넘긴 push도 막는다', () => {
    for (const wrapper of ['pnpm heavy --', 'pnpm heavy', 'pnpm heavy --wait 5 --', 'node "F:/내 폴더/tools/dev/heavy.mjs" --']) {
      assert.match(productionPushReason(`${wrapper} "git push origin main"`, 'feat/1-a'), /main/, wrapper);
      assert.match(productionPushReason(`${wrapper} 'pnpm build && git push origin HEAD:deploy/prod'`, 'feat/1-a'), /deploy\/prod/, wrapper);
    }
    assert.equal(productionPushReason('pnpm heavy -- "pnpm build && git push origin feat/1-a"', 'feat/1-a'), null);
  });

  test('작업 가지 push와 정해진 명령은 지나간다', () => {
    assert.equal(productionPushReason('git push --set-upstream origin feat/228-work', 'feat/228-work'), null);
    assert.equal(productionPushReason('git push', 'feat/228-work'), null);
    assert.equal(productionPushReason('pnpm workflow:pr', 'feat/228-work'), null);
    assert.equal(productionPushReason('pnpm workflow:tag -- v0.1.93', 'main'), null);
    assert.equal(productionPushReason('git status && git log -1', 'main'), null);
  });
});

describe('운영 변경 확인', () => {
  test('운영 문맥의 쓰기 kubectl은 묻는다', () => {
    assert.match(opsConfirmReason('kubectl --context eatbid-prod -n eatbid rollout restart deploy/web', null), /rollout/);
    assert.match(opsConfirmReason('kubectl --context=eatbid-prod delete pod x', null), /delete/);
    assert.match(opsConfirmReason('kubectl -n argocd patch application eatbid --type merge -p x', 'eatbid-prod'), /patch/);
  });

  test('운영 읽기는 묻지 않는다', () => {
    assert.equal(opsConfirmReason('kubectl --context eatbid-prod -n argocd get application eatbid -o yaml', null), null);
    assert.equal(opsConfirmReason('kubectl --context eatbid-prod -n eatbid logs deploy/server --tail 50', null), null);
    assert.equal(opsConfirmReason('kubectl --context eatbid-prod -n eatbid rollout status deploy/web', null), null);
  });

  test('보기 전용 문맥도 운영으로 보고, 그 접속을 새로 받는 명령은 묻는다', () => {
    assert.equal(opsConfirmReason('kubectl --context eatbid-prod-read -n eatbid get pods', null), null);
    assert.equal(opsConfirmReason('kubectl --context eatbid-prod-read port-forward svc/postgres :5432', null), null);
    assert.match(opsConfirmReason('kubectl --context eatbid-prod-read delete pod x', null), /delete/);
    assert.match(opsConfirmReason('kubectl delete pod x', 'eatbid-prod-read'), /delete/);
    assert.match(opsConfirmReason('argo --context eatbid-prod-read submit --from workflowtemplate/x', null), /argo submit/);
    for (const command of ['pnpm ops:access', 'pnpm -s run ops:access', 'npm run ops:access', 'bun run ops:access', 'pnpm run "ops:access"', 'uv run --project apps/dataplane python -m eatbid.cli.ops_access', 'python apps/dataplane/src/eatbid/cli/ops_access.py']) {
      assert.match(opsConfirmReason(command, null), /새로 받/, command);
    }
    for (const command of ['pnpm ops:status --json', 'pnpm ops:sql "select 1"', 'grep -rn ops:access docs', 'git diff -- apps/dataplane/src/eatbid/cli/ops_access.py', 'git commit -m "docs: pnpm ops:access 안내"']) {
      assert.equal(opsConfirmReason(command, 'eatbid-prod'), null, command);
    }
  });

  test('파드 안 psql은 읽기 전용으로 묶였을 때만 지나간다', () => {
    const read = "kubectl --context eatbid-prod -n eatbid exec deploy/postgres -- psql \"$URL\" -c \"SET default_transaction_read_only=on;\" -c \"select 1\"";
    assert.equal(opsConfirmReason(read, null), null);
    assert.match(opsConfirmReason('kubectl --context eatbid-prod exec deploy/postgres -- psql -c "update app.x set y=1"', null), /실행/);
    assert.match(opsConfirmReason('kubectl --context eatbid-prod exec deploy/server -- sh', null), /실행/);
  });

  test('메모·커밋 메시지 글 안의 kubectl 낱말에는 묻지 않는다', () => {
    const note = "printf '# 인계\\n\\n- 병합 뒤 사람이 할 일: AppProject kubectl apply, 잔해 삭제\\n' > F:/notes/a.md";
    assert.equal(opsConfirmReason(note, 'eatbid-prod'), null);
    const commit = "git commit -F - <<'EOF'\nfix: kubectl --context eatbid-prod delete pod 안내를 고친다\nEOF";
    assert.equal(opsConfirmReason(commit, 'eatbid-prod'), null);
    assert.equal(opsConfirmReason('echo "다음에 kubectl rollout restart 할 것"', 'eatbid-prod'), null);
  });

  test('실행되는 문자열·셸에 먹이는 글·따옴표 친 문맥은 계속 묻는다', () => {
    assert.match(opsConfirmReason('bash -c "kubectl --context eatbid-prod delete pod x"', null), /delete/);
    assert.match(opsConfirmReason('echo "kubectl delete pod x" | sh', 'eatbid-prod'), /delete/);
    assert.match(opsConfirmReason('kubectl --context "eatbid-prod" apply -f a.yaml', null), /apply/);
    assert.match(opsConfirmReason("kubectl --context eatbid-prod apply -f - <<'EOF'\nkind: ConfigMap\nEOF", null), /apply/);
    assert.match(
      opsConfirmReason('kubectl --context eatbid-prod exec deploy/postgres -- psql -c "update app.x set y = 1"', null),
      /실행/
    );
  });

  test('잠금 감싸개에 넘긴 운영 명령은 감싸지 않은 것과 똑같이 묻는다', () => {
    const write = 'kubectl --context eatbid-prod -n eatbid delete pod x';
    for (const command of [
      `pnpm heavy -- ${write}`, `pnpm heavy -- "${write}"`, `pnpm heavy "${write}"`, `pnpm heavy --wait 5 -- '${write}'`, `pnpm run heavy -- "pnpm build && ${write}"`,
      `node "F:/repo/tools/dev/heavy.mjs" -- "${write}"`, `node F:/repo/tools/dev/heavy.mjs -- "${write}"`, `pnpm heavy -- "kubectl --context eatbid-prod exec deploy/postgres -- psql -c \\"delete from app.x\\""`
    ]) assert.notEqual(opsConfirmReason(command, null), null, command);
    assert.equal(opsConfirmReason('pnpm heavy -- "kubectl --context eatbid-prod get pods && pnpm build"', null), null);
    assert.equal(opsConfirmReason(`git commit -m "pnpm heavy" -m "${write} 금지"`, null), null);
    // 벗기면 따옴표 짝이 어긋나는 글이다. 뒤에 이어진 명령을 놓치면 안 된다.
    for (const command of [`grep -n "heavy " AGENTS.md; ${write}; echo "a b"`, `pnpm heavy -- "echo it's" && ${write} && echo "it's"`]) assert.match(opsConfirmReason(command, null), /delete/, command);
  });

  test('운영 Argo 제출·Argo CD 동기화는 묻고 다른 문맥은 묻지 않는다', () => {
    assert.match(opsConfirmReason('argo --context eatbid-prod -n eatbid submit --from workflowtemplate/x', null), /argo submit/);
    assert.match(opsConfirmReason('argocd app sync eatbid', null), /Argo CD/);
    assert.equal(opsConfirmReason('argo --context eatbid-prod -n eatbid list', null), null);
    assert.equal(opsConfirmReason('kubectl --context k3d-local delete pod x', 'eatbid-prod'), null);
    assert.equal(opsConfirmReason('kubectl delete pod x', 'k3d-local'), null);
  });
});

describe('편집 뒤 포맷 대상', () => {
  const root = path.resolve('/repo');
  test('apps/web의 코드·json·css만 oxfmt 대상이다', () => {
    assert.deepEqual(webFormatTarget(path.join(root, 'apps/web/src/a.tsx'), root), { cwd: path.join(root, 'apps', 'web'), file: 'src/a.tsx' });
    assert.notEqual(webFormatTarget(path.join(root, 'apps/web/package.json'), root), null);
  });

  test('web 밖·마크다운·node_modules는 손대지 않는다', () => {
    assert.equal(webFormatTarget(path.join(root, 'apps/server/src/a.ts'), root), null);
    assert.equal(webFormatTarget(path.join(root, 'apps/web/AGENTS.md'), root), null);
    assert.equal(webFormatTarget(path.join(root, 'apps/web/node_modules/x/index.js'), root), null);
    assert.equal(webFormatTarget(path.resolve('/other/apps/web/src/a.tsx'), root), null);
  });
});

describe('한국어 답 확인', () => {
  test('영문이 80자 넘고 한글보다 많으면 다시 쓰게 한다', () => {
    const english = 'This change replaces the work screen with value cards and closing day groups so owners can pass values quickly.';
    assert.match(englishReplyReason(english), /한국어가 아니에요/);
  });

  test('코드·경로·URL이 섞인 한국어 답은 지나간다', () => {
    const korean = '`pnpm workflow:tag -- v0.1.92`로 태그를 찍었어요. https://github.com/Lamyzm/eat-bid-service/pull/231 과 apps/web/src/app/work/page.tsx 를 고쳤어요.';
    assert.equal(englishReplyReason(korean), null);
    assert.equal(prose('```ts\nconst x = 1;\n```').trim(), '');
  });
});

describe('cd 복합 명령 되돌리기', () => {
  test('cd 뒤에 다른 명령을 이으면 되돌린다', () => {
    assert.ok(cdCompoundReason('cd F:/repo && git status'));
    assert.ok(cdCompoundReason('cd F:/repo; sed -n 1,5p a.txt'));
    assert.ok(cdCompoundReason('cd "F:/my repo" || exit 1'));
    assert.ok(cdCompoundReason('cd apps/server | tee x'));
    assert.ok(cdCompoundReason('git fetch && cd F:/repo && pnpm test'));
    assert.ok(cdCompoundReason('cd F:/repo\ngit status'));
  });

  test('cd 하나만 쓰거나 cd가 없는 명령은 지나간다', () => {
    assert.equal(cdCompoundReason('cd F:/repo'), null);
    assert.equal(cdCompoundReason('git -C F:/repo status && pnpm --dir F:/repo test'), null);
    assert.equal(cdCompoundReason('grep -rn "abcd" src; echo done'), null);
    assert.equal(cdCompoundReason('pnpm run build:cd && echo ok'), null);
  });

  test('heredoc 본문 안의 cd 글은 명령으로 보지 않는다', () => {
    for (const [open, close] of [["<<\\EOF", 'EOF'], ["<<'EOF-1'", 'EOF-1']]) assert.equal(cdCompoundReason(`git commit -F - ${open}\n제목\ncd apps/web && pnpm test\n${close}`), null, open);
    assert.equal(cdCompoundReason("git commit -m @'\n제목\ncd apps/web && pnpm test\n'@"), null);
    const commit = "git commit -F - <<'EOF'\ndocs: cd 경로; 명령 꼴을 막는다\n\ncd F:/x && y 를 쓰지 않는다\nEOF";
    assert.equal(cdCompoundReason(commit), null);
    assert.ok(cdCompoundReason("cd F:/x && git commit -F - <<'EOF'\n본문\nEOF"));
  });
});
