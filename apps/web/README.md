# eatbid web

eatbid 사이트(eatbid.net)의 Next.js 앱이다. 작업 규칙은 [`AGENTS.md`](AGENTS.md), 화면 규칙은
[`docs/product/screen-system.md`](../../docs/product/screen-system.md)와 [`docs/product/ui-words.md`](../../docs/product/ui-words.md)가 소유한다.

## 실행

루트에서 실행한다. 로컬 로그인과 시드는 [`docs/operations/local-dev-login.md`](../../docs/operations/local-dev-login.md)를 따른다.

```text
pnpm dev:local
pnpm --filter @eatbid/web typecheck
pnpm --filter @eatbid/web test
```

## 출처

처음 뼈대는 [Kiranism/next-shadcn-dashboard-starter](https://github.com/Kiranism/next-shadcn-dashboard-starter)(MIT)에서
가져왔다. 스타터 화면은 지웠지만 남은 코드의 사용 허락 문구는 [`LICENSE`](LICENSE)에 그대로 둔다.
