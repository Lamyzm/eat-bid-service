# 상태 그림 출처와 라이선스

상태 사전의 그림 열쇠(`src/art.ts`)가 가리키는 그림 묶음의 출처와 조건이다. 묶음은 `docs/product/state-words.md` §4의 G다.
이 패키지는 그림 파일을 싣지 않고 열쇠와 출처만 둔다. 그림 파일을 번들에 넣는 web·확장은 아래 조건을 지키고, 이 폴더의 라이선스
전문을 함께 싣는다.

| 묶음 | 쓰는 단 | 저작권 | 라이선스 | 전문 | 조건 |
|---|---|---|---|---|---|
| Fluent Emoji Animated | 전체 화면 | © Microsoft Corporation | MIT | [`fluentui-emoji-MIT.txt`](fluentui-emoji-MIT.txt) | `microsoft/fluentui-emoji-animated` 공식 자산만 쓴다. Teams에서 뽑은 묶음은 쓰지 않는다. 저작권 고지와 MIT 전문을 함께 싣는다 |
| Fluent Emoji 3D | 화면 안 블록(전체 화면의 첫 장면) | © Microsoft Corporation | MIT | [`fluentui-emoji-MIT.txt`](fluentui-emoji-MIT.txt) | `microsoft/fluentui-emoji` 공식 자산. 저작권 고지와 MIT 전문을 함께 싣는다 |
| 토스페이스 | 글 안 한 글자 그림(web만) | © 2022, 2023 Viva Republica, Reserved Font Name Tossface | 토스페이스 라이선스 | [`tossface-LICENSE.txt`](tossface-LICENSE.txt) | 출처 표시 `토스팀에서 제공한 토스페이스` 필수. 공식 woff2를 그대로 싣고 글리프를 뽑거나 SVG·PNG로 바꾸거나 subset하지 않는다(포맷 변경도 수정본). 움직이지 않는다. 판매 금지 |
| Tabler Icons | 칸·줄 | © Paweł Kuna | MIT | `@tabler/icons-react` 패키지에 들어 있다 | web이 이미 쓰는 의존성 그대로 |

토스페이스 저작권 안내(공식 `tossface.css` 머리 그대로):

```
Copyright (c) 2022, 2023 Viva Republica, with Reserved Font Name Tossface.
https://github.com/toss/tossface
```

Noto Animated Emoji(CC BY 4.0)는 2026-12-09 비교판(시안 ⑦)의 후보 E였지만 G에 들지 않아 쓰지 않는다. 재생기 `lottie_light`가 확장
번들에 들어가기 때문이다. 다시 쓰게 되면 출처 표기 의무(CC BY 4.0, Google)를 이 표에 더한다.
