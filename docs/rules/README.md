---
id: RULES-INDEX
status: active
canonical_for: current-rules-index
last_reviewed: 2026-12-11
review_trigger: rules-area-added-or-removed
---

# 지금 규칙

영역마다 "지금 무엇이 참인가"를 한 장에 둔다. ADR·PDR은 왜 그렇게 정했는지의 역사이고, 지금 규칙을 알려고 여러 ADR을 겹쳐 읽지
않는다([ADR 0120](../adr/0120-decision-docs-in-three-layers-and-work-starts-on-board.md)). 사장님 결정은
[장부](../product/owner-decisions.md)가 권위이고, 장부와 이 장들이 다르면 장부가 맞다.

| 영역 | 지금 규칙 | 상태 |
|---|---|---|
| 값 | [value.md](value.md) | 있음(2026-12-11) |
| 이용권 | — | 2단계(#844). 그 전에는 ADR 0089·0095·0116이 권위 |
| 수집 | — | 2단계(#844). 그 전에는 ADR 0115·`docs/architecture/runtime-and-deployment.md`가 권위 |
| 화면 | — | 3단계(#844). 그 전에는 `docs/product/screen-system.md`와 PDR이 권위 |

운영·배포는 [`docs/architecture/`](../architecture/README.md)가, 작업 방식은 [`AGENTS.md`](../../AGENTS.md)가 지금 규칙 역할을 한다.

## 한 장의 꼴

- 머리에 무엇을 다루는지와 기준 코드(커밋)를 적는다. 200줄 이하.
- 규칙 줄은 `1.1 …` 번호로 시작하고 끝에 근거 꼬리표 `[OD-YYYYMMDD-n · ADR NNNN]`를 단다. 근거 없는 규칙은 쓰지 않는다.
- 시각·cron·코드가 가진 문턱은 베끼지 않고 `시각: 파일`, `문턱: 파일(심볼)`처럼 값을 가진 곳을 적는다.
- 지금 코드에 없는 결정은 본문 규칙에 넣지 않고 "정했지만 아직 코드에 없는 것"에 둔다. 코드와 다른 주석·문서는 "고칠 곳"에 둔다.
- 결정이 바뀌면 ADR·장부를 쓰는 같은 변경에서 이 장을 고친다. 결정 문서는 코드 변경과 섞지 않는다.
