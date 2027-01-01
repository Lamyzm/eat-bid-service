@AGENTS.md

# Claude Code adapter

이 파일은 Claude Code를 저장소의 공통 작업 계약에 연결하는 얇은 adapter다.

- "이어서 진행", "작업 인계", "Codex 종료 후 재개" 요청은 먼저
  [`docs/operations/agent-resume.md`](docs/operations/agent-resume.md)를 읽는다. 다른 실행자가 살아 있는지
  확인하기 전에 같은 세션을 resume하거나 그 worktree에서 쓰기를 시작하지 않는다.

- 제품·아키텍처·데이터 불변식은 `AGENTS.md`와 Accepted ADR만 권위가 있다.
- 문서 권위와 읽기 순서는 `docs/README.md`를 따른다.
- 작업 범위·상태·acceptance는 GitHub issue 또는 승인된 변경 계약에서 읽는다(ADR 0073).
- Claude auto memory, 대화 기록, 로컬 task list는 개인 실행 보조물이며 프로젝트 사실이나
  완료 상태의 진실 원천이 아니다.
- 다른 Codex/Claude 세션과 병렬 작업할 때는 같은 파일을 공동 편집하지 말고 별도 worktree와
  한 명의 writing agent를 사용한다.
- `.claude/settings.json`의 hook이 위험한 손동작을 막는다(#233·#361·#1283). main·deploy/prod로 가는 push와 손으로 만드는
  release 태그는 막고, 운영 클러스터(`eatbid-prod`)·운영 DB를 바꾸는 명령은 사람에게 묻고, 고친 web 파일은 oxfmt로
  맞추고, 영어로 쏠린 답은 다시 쓰게 하고, cd 복합 명령과 잠금 없이 부른 무거운 명령(전체·브라우저·컨테이너 시험, 빌드)은
  되돌린다. 세션이 시작할 때는 저장소 현황을 보여 주고, 끝난 세션이 남긴 서버·시험 브라우저·컨테이너를 치우며, 3일 넘게 안 바뀐
  worktree의 web 빌드 결과물을 하루에 한 번 지운다(ADR 0132).
  판정 로직과 시험은 `tools/agent-hooks/`와 `tools/dev/`에 있다.
- 운영을 조사할 때는 `pnpm ops:status`, `pnpm ops:sql "<sql>"`, `kubectl --context eatbid-prod-read`를 쓴다. 모두 보기 전용이다(ADR 0154).
  `eatbid-prod`는 운영을 바꾸는 명령, `pnpm ops:speed`, 관측 화면 포트포워드에만 쓴다. 질의는 [`docs/operations/diagnosis-map.md`](docs/operations/diagnosis-map.md)에 있다.
- Bash 명령을 `cd 경로; ...`·`cd 경로 && ...`처럼 cd로 시작하는 복합 명령으로 쓰지 않는다. 앱이 bypass 모드에서도
  승인 창을 띄워 병렬 세션이 사람을 기다리며 멈춘다(#351). 세션은 이미 자기 worktree에서 시작하므로 명령을 바로 쓰고,
  다른 폴더는 `git -C`, `pnpm --dir`·`--filter`, `uv run --project`, 절대 경로 인자로 가리킨다. 세션·서브에이전트에
  일을 넘길 때도 이 규칙을 brief에 넣는다. 어기면 PreToolUse hook이 되돌린다(#361).
