---
name: eatbid-component-design
description: Eatbid Web 컴포넌트를 새로 만들거나 나누거나 리팩터링하거나 리뷰할 때 사용한다. 네 층(순수 판단·좁은 hook·도메인 UI·조립)과 god 컴포넌트·god hook 금지, 리팩터링에 동작 변경을 섞지 않는 규칙, 복잡도 표(`pnpm report:web-complexity`)로 대상 고르기, 상태 분기, compound·Provider를 쓸 때와 쓰지 않을 때, 일 폴더를 지우면 고칠 파일 세기(`--folders`), client 경계, 중복과 결합도, 자료형 선택 판단, PR 본문의 컴포넌트 구조 리뷰 일곱 칸을 다룬다.
---

# Eatbid 컴포넌트 설계

좋은 코드는 **변경하기 쉬운 코드**다. 새 요구가 왔을 때 고칠 자리를 빨리 찾고 옆을 안 깨뜨리면 좋은 코드다.
아래 기준은 그 목적의 수단이지 목적이 아니다.

## 0. 네 기준은 서로 상충한다

| 기준 | 변경 관점의 정의 | 주된 수단 |
| --- | --- | --- |
| 가독성 | 한 번에 담아야 할 맥락이 적고 위에서 아래로 읽힌다 | 맥락 줄이기, 구현 상세를 이름 뒤로, 조건에 이름 붙이기, 시점 이동 줄이기 |
| 예측 가능성 | 이름·인자·반환만 보고 동작을 안다 | 숨은 부수효과 드러내기, 같은 종류 함수는 반환 타입 통일 |
| 응집도 | 함께 고칠 코드가 항상 함께 고쳐진다 | 함께 바뀌는 파일을 같은 폴더에, 매직 넘버 없애기 |
| 결합도 | 고칠 때 영향 범위가 좁고 예측 가능하다 | 책임 하나씩, 중복 허용, props drilling 제거 |

**넷을 동시에 최대로 만들 수 없다.** 응집도를 위해 공통화하면 가독성이 떨어진다. 중복을 허용하면 결합도는
낮아지지만 응집도가 떨어진다. 그러니 매번 저울질한다.

- 함께 안 고치면 **버그가 나는** 관계다 → 응집도를 택한다. 공통화하고 한 곳에 둔다.
- 갈라질 가능성이 있고 안 고쳐도 위험이 낮다 → 가독성과 결합도를 택한다. **중복을 허용한다.**

DRY는 반사가 아니라 판단이다. "중복이니까 합친다"와 "선언적 컴포넌트를 썼으니 됐다"는 둘 다 기계적 적용이다.
매번 물어라. 이 선택이 변경 용이성을 높이는가, 지금 무엇을 우선해야 하는가.

## 1. 선언적 판정: 본문은 무엇을 보여주는지의 선언이다

컴포넌트 본문은 **무엇을** 보여주는지 선언한다. **어떻게**(주소 파싱, 조건 계산, 분기 기계장치, 포맷)는 이름
뒤로 숨긴다. 숨기는 것이 오히려 읽기 어려우면 숨기지 않는다.

판정은 프리미티브를 썼는지가 아니라 이것으로 한다. **한 줄씩 읽어서 무엇을 보여주는지 한 번에 이해되는가.
어떻게가 본문에 새어 나오는가.**

```tsx
// ❌ 어떻게가 본문에 샌다
function TodayScreen({ data }) {
  const region = data.search.region;
  const label = data.presentation.rows.find((row) => row.region.sido?.codeValueId === region)?.region.sido?.text;
  return <>{!data.presentation.hasSnapshotBuild ? <A /> : data.presentation.rows.length === 0 ? <B /> : <C />}</>;
}

// ✅ 본문이 무엇의 선언이다
function TodayScreen({ data }) {
  const regionText = regionTextOf(rowsOf(data.presentation), data.search.region);
  return <TodayFrame header={<TodayHeader …/>} filters={<TodayFilters …/>} list={<TodayList …/>} />;
}
```

## 2. 상태는 표시 모델의 union이고 화면은 고르기만 한다

화면이 boolean 두세 개로 상태를 다시 계산하면 같은 판정이 두 곳에 살고, 상태가 늘 때 화면이 조용히 빠뜨린다.

- 표시 모델이 `{ kind: … }` union을 돌려주고 화면은 `switch`로 갈래마다 일찍 반환한다.
- 삼항은 하나까지다. 두 단 이상 겹치면 union으로 올린다.
- 갈래 이름은 사용자가 할 일이 다른 만큼만 나눈다. "표시할 수 없음" 하나로 뭉치면 사용자가 무엇을 해야 할지 모른다.

**기존 규칙과의 관계.** 예상된 실패(없는 자원, 사라진 cursor, build 전환)는 **값**으로 돌려준다. 캐시 경계를
넘은 예외는 class 정체성을 잃기 때문이다. 예상 밖 실패만 그대로 던져 route error 경계가 받는다. 즉 union은
"무엇을 보여줄지"를, 경계는 "우리가 모르는 실패"를 맡는다. 둘은 대체재가 아니다.

## 3. 네 층: 판단은 밖으로, 조정은 조립에

god 컴포넌트는 만들지 않는다. 한 파일이 판정·조회·상태·그리기를 함께 떠안으면 아래 네 층으로 나눈다. 층은
ADR 0075의 종류 폴더와 한 줄씩 맞는다. 원본은 뭇별(onnuri-attendance)의 네 층이고, 우리 규칙과 맞춘 판정은
[references/four-layers-origin.md](references/four-layers-origin.md)에 있다.

| 층 | 무엇 | 사는 곳 | 규칙 |
| --- | --- | --- | --- |
| ① 순수 판단 | 입력 → 결정 → 결과. 표시 모델 union, 규칙표, 상태 전이 | `utils/`(`present-*.ts`), 업무 계산은 `packages/domain` | React·DOM·fetch 없음. 결정만 돌려주고 부수효과는 부르는 쪽이 한다. React 없이 시험한다 |
| ② 좁은 hook | 조회 하나, 폼 하나, 수명·타이머·이벤트 순서 하나 | `hooks/use-*.ts`, 조회·쓰기는 `remotes/*-queries.ts` | 한 hook 한 관심사. JSX를 만들지 않는다. 순수 전이를 묶기만 하는 hook은 만들지 않는다(`useState`와 ① 함수로 충분) |
| ③ 도메인 UI(dumb) | 도메인 말을 하는 그리기 | `components/*.tsx` | 계산된 값과 콜백을 받아 그리기만 한다. 조회·mutation·판정을 부르지 않는다. 그 자리만의 UI 상태(열림·펼침)는 가져도 된다 |
| ④ 조립 | 어느 hook 결과를 어느 자식에, 틀의 어느 칸에 | 화면의 `_components/*-screen.tsx`, 일 폴더의 뿌리 컴포넌트 | 여러 hook과 자식 사이를 잇는 조정은 여기 남는다. 판정이 보이면 ①로 뺀다 |

- **나누는 잣대는 줄 수가 아니라 "이 파일이 바뀌는 까닭이 몇 개인가"다.** 데이터 관리·표시 결정·사용자 상호작용
  가운데 둘 이상이 한 컴포넌트에 있으면 나눌 후보다. 같은 상호작용의 가까운 코드(단추와 그 열림 상태)는 ③에 함께 둔다.
- **god hook 금지.** 조립 파일이 300줄에서 60줄로 줄고 `use<화면>Model`이 240줄을 떠안으면 실패다. 복잡도를 파일만
  옮긴 것이다. hook이 돌려주는 칸이 많아지면 흐름마다 hook을 나누고, 그 hook들을 잇는 일은 ④가 한다.
- **조립은 중재자다.** 조정(쿼리 결과를 폼 기본값으로, 저장 뒤 다른 칸 다시 읽기)은 ④에 남기고 결정만 ①로 뺀다.
  ④가 다시 커지는 까닭은 판정을 더했기 때문이다.
- **중계 props가 생기면 먼저 합성한다.** 중간 컴포넌트가 받은 값을 그대로 넘기면 ④가 slot·`children`으로 자식을
  직접 만든다. context는 트리가 깊고 정말 공유될 때만 쓴다(차례는 4절 "상태를 함께 쓰는 법").
- **server component 조립에는 ② 층이 없다.** route 조립이 server면 읽기는 로더 `load-*.ts`가 `{ kind }` union으로
  돌려주고, ②는 브라우저 상태가 필요한 client 잎 안에만 생긴다(5절).
- **폼 값·오류·제출 상태는 TanStack Form 하나가 소유한다(#868).** 폼 정의는 ②, 칸 그리기는 shadcn Field로 감싼 ③이다.
  같은 값을 `useState`로 복제하지 않는다.
- **shadcn·Base UI primitive는 층 밖의 재료다.** `shared/ui`의 primitive는 도메인을 모르고, ③이 그것을 조합한다.
  primitive에 도메인 판정을 넣지 않는다.

**나눌 이유가 없으면 나누지 않는다.** 분리 목적은 복잡도를 낮추거나 재사용하거나 둘뿐이다. 길이만 보고 나누기,
한 번 쓰는 6줄 DOM 도우미, 이름만 바꾸는 hook, `utils`·`helpers`·`common` 통, 구현이 하나뿐인 interface는 증거
없이 만들지 않는다.

**렌더링하지 않는 모듈을 표현 폴더에 두지 않는다.** 계산은 ①로 간다. 확장자가 `.ts`인데 `components/`에 있으면
그 자체가 신호다(`*.frame.ts` 제외). **도메인 계산은 web의 층이 아니다.** 사정률·금액·시간 계산은 `packages/domain`이
소유한다(AGENTS 15).

## 4. 결합도를 낮추는 판단

- **중복을 허용한다.** 지금 비슷하다는 이유로 합치면, 화면마다 요구가 갈라질 때 공통 코드가 조건으로 부풀고
  고칠 때마다 모든 사용처를 확인해야 한다.
- **props drilling을 지운다.** 부모가 받은 값을 그대로 자식에 넘기는 사슬은 값 하나가 바뀔 때 사슬 전체를
  고치게 만든다. 합성이나 context로 끊는다.
- **boolean prop이 셋을 넘으면** 합성 컴포넌트를 검토한다. 소비자가 조합을 고르게 한다.
- **client provider에 넘기는 것은 키와 식별자이지 데이터 본문이 아니다.** 서버에서 넘긴 props는 RSC
  페이로드로 직렬화되어 HTML과 함께 두 번 실린다. 행 배열을 통째로 넘기면 그만큼 응답이 커진다.

### 상태를 함께 쓰는 법: props → 합성 → compound·Provider

탭·토글·펼침·대화상자는 고를 것이 없다. `shared/ui`의 compound(`Tabs`·`ToggleGroup`·`Popover`·`AppDialog`)를 쓰고 같은 상태를 새로 만들지
않는다. 그 밖에는 위에서부터 맞는 것 하나를 고른다. 아래로 갈수록 상태가 어디서 오는지 찾기 어려워지므로 Provider는 앞의 둘로 풀리지 않을
때만 쓴다(FF-K3, `vercel-composition-patterns`의 `state-lift-state`).

| 상황 | 쓰는 것 |
| --- | --- |
| 부모가 바로 아래 자식에게 값을 준다 | props |
| 중간 컴포넌트가 값을 쓰지 않고 넘기기만 한다 | 합성. ④ 조립이 자식을 직접 만들어 `children`·slot으로 넣는다 |
| 서로 떨어진 조각 여럿이 한 상태를 읽거나 바꾸고, 합성으로 풀면 조립이 그 조각을 모두 알아야 한다 | compound + Provider |

중계가 한 겹이면 합성으로 끝난다.

```tsx
// ❌ 개선 전: CardPanel은 selected·onSelect를 쓰지 않고 넘기기만 한다.
<CardPanel selected={selected} onSelect={setSelected} />

// ✅ 개선 후: 조립이 목록을 직접 만들어 넣는다. CardPanel은 children만 받는다.
<CardPanel>
  <CardList selected={selected} onSelect={setSelected} />
</CardPanel>
```

고르는 자리가 여러 컴포넌트의 안쪽에 흩어져 있으면 합성으로 풀리지 않는다. 도움말이 그 경우다.

```tsx
// ❌ 개선 전: 글을 고르는 링크가 첫 화면·묶음 목록·글 본문의 안쪽에 하나씩 있다. 링크를 slot으로 빼면 조립이 세 컴포넌트의 속까지 알아야 해서,
//    결국 모두가 selected·onSelect를 받는다. 고르는 자리가 늘 때마다 그 위의 props를 모두 고친다.
<HelpHome selected={selected} onSelect={setSelected} />
<HelpShelves groups={GROUPS} selected={selected} onSelect={setSelected} />
{selected === article.id && <HelpArticle article={article} selected={selected} onSelect={setSelected} />}

// ✅ 개선 후: 고른 글은 Provider가 갖는다. 안쪽 링크 <HelpPick to={…}>와 화면 칸 <HelpScreen>만 그것을 읽고, 나머지는 server component로 남는다.
<HelpSelection names={NAMES}>
  <HelpScreen id={HOME_ID} first>
    <HelpHome>
      <HelpShelves groups={GROUPS} />
    </HelpHome>
  </HelpScreen>
  <HelpArticle article={article} side={<HelpPicture sign={sign} />} />
</HelpSelection>
```

위 도움말은 #1713에서 글마다 제 주소를 갖게 되면서 Provider를 없앴다. 주소가 주인이 되면 Provider는 필요 없다. 그때의 코드는
`git show 47fe36970:'apps/web/src/app/(public)/help/_guide/components/help-selection.tsx'`로 본다. 지금 쓰는 본보기는 내 계정의
`_hooks/use-account-scope.ts`와 그것을 감싸는 `_components/account-screen.tsx`다.

만들 때 지킬 것:

- Provider와 조각은 그 일 폴더의 `components/`에 함께 둔다. 조립이 감싼다.
- 상태를 무엇으로 들고 있는지(`useState`·주소·hash)는 Provider만 안다. 조각은 `use<이름>()` 하나로 값과 바꾸는 함수를 받는다.
- 그 hook은 Provider 밖에서 부르면 던진다. 기본값을 돌려주면 감싸지 않은 실수가 화면에서야 드러난다.
- 판정은 ①에 둔다. Provider는 상태를 갖고 나눠 주기만 한다.

Provider를 만들지 않는 때:

- **주인이 이미 있다.** 기간·사업장·정렬은 주소, 조회 결과는 TanStack Query(조각마다 같은 key의 hook을 부르면 된다), 폼 값은
  TanStack Form이 갖는다. Provider에 옮겨 담으면 같은 값이 두 벌이 된다.
- **한 겹이다.** 쓰는 자식이 부모 바로 아래에 있으면 props가 더 짧고 어디서 온 값인지도 보인다.
- **화면 상태를 한데 모으려 한다.** 화면 전체의 값을 담은 Provider는 god hook을 context로 옮긴 것이다. 값 하나가 바뀔 때 읽는 조각이
  모두 다시 그려진다. 함께 바뀌는 값끼리 나누고, 나눌 수 없으면 조립에 남긴다.

### 일 폴더를 지우면 기능도 지워지나

일 폴더 `_<일>/`은 그 기능을 뺄 때 폴더 하나와 조립 몇 줄만 지우면 끝나야 한다(FF-C1). 이렇게 확인한다.

1. `pnpm report:web-complexity -- --folders "<일 폴더 경로>"`로 바깥 파일을 센다. 폴더를 지웠을 때 import가 깨지는 파일 수다. 조립(page·
   로더·화면 `_components/`)이 쓰는 것은 정상이다. 다른 일 폴더의 뿌리 컴포넌트가 쓰면 두 일이 묶인 것이라 조립 밖으로 센다. 전/후는 `--ref origin/main`으로 비교한다.
2. 조립 밖 파일은 하나씩 까닭을 본다.

   | 조립 밖에서 쓰는 것 | 고치는 법 |
   | --- | --- |
   | 다른 일이 이 일의 부품을 그린다 | 조립이 두 일을 나란히 놓거나 slot으로 넣는다 |
   | 다른 일이 이 일의 계산·자료형을 쓴다 | 두 일에서 늘 함께 바뀌는 규칙이면 화면 `_utils/`나 `entities/`로 올린다. 지금 우연히 같을 뿐이면 각자 둔다(FF-K2) |
   | 한쪽만 있으면 뜻이 없다 | 두 폴더를 한 일로 합친다 |

3. 폴더 밖에 남는 것도 본다. 화면 `_utils/`·`_hooks/`·`_remotes/`의 파일을 이 일만 쓰면 폴더를 지워도 그 파일이 남는다. 일 폴더 안으로
   옮긴다. `git grep -l "<파일 이름>" -- apps/web/src`로 부르는 곳을 찾는다.

수를 낮추려고 파일을 화면 `_utils/`로 옮기지 않는다. 기능이 폴더 밖에 흩어져 지우기 더 어려워진다. 그래서 이 수도 gate가 아니라 보고다(#1233).

## 5. server와 client 경계 (Eatbid)

- 기본은 server component다. 브라우저 상태·이벤트·브라우저 API가 필요한 **잎**에서만 `'use client'`를 쓴다.
- **라이브러리 때문에 client가 되지 않는다.** 표만 그리는데 headless 표 라이브러리를 들이면 그 순간 표 전체가
  브라우저로 넘어간다. 정렬·필터·가상화가 실제로 필요할 때 들인다.
- 공유 사실은 서버가 스냅샷 키와 함께 렌더하고, 개인 겹침은 그 키를 인용해 브라우저가 조회한다. 개인 자료는
  공유 캐시에 넣지 않는다(ADR 0028·0032).
- **주소 값이 질의를 바꾸면 서버 왕복, 이미 받은 것 중 무엇을 보일지만 바꾸면 클라이언트 전환이다.** 탭 전환
  같은 표시 전환을 링크로 만들면 데이터가 같은데도 페이지를 다시 받는다.

## 6. 자료형이 의도를 드러낸다

| 의도 | 자료형 |
| --- | --- |
| 순서와 중복이 의미 있다 | 배열 |
| 존재 여부만 반복해서 묻는다 | `Set` |
| 키로 자주 찾고 런타임에 키가 늘거나 준다 | `Map` |
| 키가 고정된 표다 | `as const` 객체 |

다섯 개 이하 목록은 배열 검색으로 충분하다. 반복 조회가 있으면 `Map`으로 바꾼다. 이미 있는 유틸(`es-toolkit`)을
먼저 찾고 직접 만들지 않는다.

## 7. 코드 스멜

| 신호 | 대응 |
| --- | --- |
| 삼항이 두 단 이상 겹친다 | 표시 모델 union + `switch` |
| 표현 폴더에 `.ts` 계산 파일이 있다 | 표시 모델 또는 `packages/domain`으로 |
| 한 파일이 상태 판정·조회·조립을 겸한다 | 네 층으로 나눈다. 판정은 ①, 조회는 ②, 조정은 ④ |
| hook 하나가 화면의 상태를 다 돌려준다 | god hook이다. 흐름마다 좁은 hook으로 나누고 잇는 일은 ④에 |
| 중간 컴포넌트가 받은 props를 그대로 넘긴다 | ④가 slot·`children`으로 자식을 직접 만든다. 떨어진 조각 여럿이 쓰면 compound·Provider(4절) |
| 화면의 값을 모두 담은 Provider가 있다 | 주인이 따로 있는 값(주소·조회·폼)은 빼고, 남은 값은 함께 바뀌는 것끼리 나눈다(4절) |
| 다른 일 폴더의 파일을 여럿 import한다 | 조립에서 합성하거나 한 일로 합친다(4절 "일 폴더를 지우면") |
| 같은 표시 규칙이 두 화면에 복사돼 있다 | 함께 고쳐야 하면 한 곳으로, 갈라질 것 같으면 그대로 둔다 |
| `use client`인데 상호작용이 링크뿐이다 | server component로 되돌린다 |
| 같은 열 정의가 여러 표에 흩어져 있다 | 한 서술에서 파생한다 |
| 값 union 안에 함수가 들어 있다 | 상태는 데이터, 행동은 화면이 갖는다 |
| 비활성 조회에 빈 문자열 키를 넣는다 | 조회를 만들지 않는다(`skipToken`) |

## 8. 리팩터링: 대상 고르기와 동작 보존

**동작 변경을 섞지 않는다.** 리팩터링 묶음은 화면이 하는 일·문구·주소·요청을 바꾸지 않는다. 나누다가 버그를 찾으면
그 자리에서 고치지 않고 별도 issue로 남긴다. 구조 개선과 동작 변경은 서로 다른 검토 단위다(루트 AGENTS "변경 절차").

1. **대상 고르기.** `pnpm report:web-complexity -- --top 0 <화면 폴더>`로 표를 뽑는다. 신호가 둘 이상인 파일, 없으면
   위의 셋이 대상 후보다. 숫자는 단서이고 판정은 위 네 층과 질문으로 한다. 숫자를 낮추려고 쪼개지 않는다.
2. **다시 그릴 화면은 리팩터링하지 않는다.** 디자인 시안으로 곧 새로 지을 화면은 지금 나눠 봐야 버린다. 새로 지을 때
   처음부터 네 층으로 짓는다.
3. **성격 시험을 먼저 둔다.** 고치기 전에 지금 동작을 잡는 시험이 통과해야 한다. ① 층은 React 없이 시험하고, 고친 뒤에도
   같은 단언이 그대로 통과해야 한다. 단언을 고쳐야 통과하면 동작이 바뀐 것이다.
4. **전/후를 PR에 남긴다.** 같은 경로를 `--ref origin/main`으로 한 번 더 뽑아 전/후 표를 붙이고, 대상마다 고침/유지와
   그 까닭(유지한 상태와 그 이유 포함)을 한 줄씩 적는다. 유지도 유효한 판정이다.
5. **켜서 본다.** 바꾼 화면을 실제로 열어 전과 같은지 확인한다. 화면 구조를 바꾼 묶음은 design-judge 절차를 따른다.

복잡도 표는 **보고이지 gate가 아니다.** 결정적으로 막는 선은 AGENTS 18의 300줄(`lint:web-boundaries`의
`source-file-size`, waiver 형식은 `apps/web/AGENTS.md`) 하나다. 표는 같은 줄 셈과 waiver 표지를 읽어 그 선과 같은 말을 한다.

## 9. 구조 리뷰: PR 본문 `## 컴포넌트 구조 리뷰`

부품이나 훅을 바꾼 PR은 **구현하지 않은 새 서브에이전트**가 이 스킬과 `ext-toss-frontend-fundamentals`, `vercel-composition-patterns`를 읽고
아래 일곱 칸에 답한다. 구현자는 막는 지적을 고친 뒤 다시 리뷰받고 답을 PR 본문에 옮긴다(#1233).

| 칸 | 묻는 것 | 보는 법 |
| --- | --- | --- |
| 책임 분리(네 층) | 한 파일이 판정·조회·상태·그리기 가운데 둘 이상을 맡고 있나 | 3절, FF-R2(함께 실행되지 않는 분기는 FF-R1) |
| 상태의 주인 | 값마다 주인이 하나인가. 같은 값을 복제하거나 effect로 맞추는 곳이 있나 | 2·3절, vercel `state-lift-state` |
| 한곳에 몰린 컴포넌트·훅 | 바뀌는 까닭이 여럿인 파일이나 화면 상태를 다 돌려주는 hook이 있나 | 3·8절, FF-K1·FF-R3, 복잡도 표 |
| 그리기만 하는 부품 | `components/`의 부품이 계산된 값과 콜백만 받아 그리나 | 3절 ③ |
| 상태 공유(합성·compound·Provider) | 값을 넘기기만 하는 컴포넌트가 있나. 고른 방법이 4절 차례에 맞나. 없어도 되는 Provider가 있나 | 4절, FF-K3 |
| 폴더를 지울 때 고칠 바깥 파일 | 바꾼 일 폴더마다 몇 곳인가. 조립 밖 파일은 왜 쓰나 | 4절, `--folders` |
| shadcn 부품 | 손으로 지은 단추·고르기·펼침이 있나. `shared/ui`에 있는 부품을 다시 만들었나 | `apps/web/AGENTS.md` "화면 토대" |

- 칸은 `통과`·`고침`·`해당 없음 — 까닭`으로 시작하고, 지적은 `파일:줄`과 카드 ID(`FF-…`)를 함께 적는다.
- `지적과 처리` 표에는 지적마다 `처리`를 적는다. 고치지 않기로 했으면 그 까닭을 적는다. 비어 있으면 게이트가 몇 번째 지적인지 짚어 막는다.
- 바깥 파일 칸은 조립과 조립 밖을 더한 수를 `N곳`으로 적고, 조립 밖이 있으면 까닭을 붙인다: `고침 — _mine 1곳, _awards 5곳에서 2곳(조립 밖 0)`. 일 폴더를 바꾸지 않았으면 `해당 없음 — shared/ui만 바꿈`이다.
- 글자·클래스·속성 값만 바꾼 PR은 `- 구조 변경: 없음 — 까닭` 한 줄이면 된다. diff에 새 파일·import·훅·부품·자료형·props가 있으면
  게이트(`tools/agent-workflow/structure-review.mjs`)가 그 한 줄을 받지 않는다. 일곱 칸을 모두 `해당 없음`으로 적어도 똑같이 diff와 대조한다.
- 게이트는 기록이 있는지만 본다. 구조가 좋은지는 리뷰어가 판정한다(AGENTS 22).

## 10. 여기서 다루지 않는 것

- 파일 크기의 막는 선과 waiver는 AGENTS 18과 `apps/web/AGENTS.md`가 소유한다.
- 계약·의미 값·endpoint 소유권은 AGENTS 15·16·19와 `packages/contracts`가 소유한다.
- 화면 문구·상태 표현·색 규칙과 접근성은 `apps/web/AGENTS.md`와 `docs/product/screen-system.md` §11이 소유한다.
- 모듈 경계, import 방향과 종류 폴더 자리는 ADR 0023·0075와 `lint:web-boundaries`가 소유한다.
- 구현자와 리뷰어를 나누는 위임 절차는 `eatbid-supervised-delivery`와 `REVIEW.md`가 소유한다.

## 출처

토스 Frontend Fundamentals(변경 용이성 네 기준과 상충, 함께 수정되는 파일, 중복 허용, props drilling),
뭇별(onnuri-attendance)의 네 층과 god hook 실패 조건(2026-09-29 월 편집기 재구성 기록 §9),
토스 SLASH Effective Component(분리 이유와 한 가지 역할), Feature-Sliced Design(slice 안의 ui·model·lib 분리),
React Server Components 문서(client props 직렬화 비용).
