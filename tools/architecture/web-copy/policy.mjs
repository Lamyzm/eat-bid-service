/**
 * @module 책임: 사용자 화면 글에 두지 않는 우리 연구·코드 말(금지 말 사전)과 질문형 문구 규칙, 옛 위반 목록의 자리를 소유한다.
 *
 * 사전의 권위는 `docs/product/ui-words.md` "문장을 실제 쓰임에 댄다" 3(제품 결정 어휘)과 "쓰지 않는 말" 표다. 흔히 쓰는 낱말은
 * 여기에 올리지 않는다 — 낱말을 막고 대신 쓸 말을 정하면 세션이 그 자리를 메우려고 말을 지어 문장이 어색해졌다(#479). 어색한
 * 문장은 디자인 리뷰의 문장 근거 표와 소리 내 읽기 리뷰어가 잡는다. 규칙은 렌더된 문장이 아니라 소스의 문자열·JSX 글을 보므로
 * 주석은 대상이 아니다 — 주석은 왜 금지인지 말하려고 그 낱말을 쓸 수 있다.
 */
export const COPY_BASELINE_PATH = "tools/architecture/web-copy/baseline.json";

export const COPY_RULES = Object.freeze({
  FORBIDDEN_WORD: "copy-forbidden-word",
  QUESTION: "copy-question",
  SCREEN_WORD: "copy-screen-word",
  COUNT_UNIT: "copy-count-unit",
  INTERNAL_WORD: "copy-internal-word",
});

/**
 * 한 화면에만 두지 않는 말이다. 넣을 공고는 값만 보인다 — 사장님이 사업장마다 eaT에 직접 넣으므로 복사·넘겨주기와 넣었다는
 * 완료 표시가 할 일이 없다(#241, PDR-0011 결정 4를 대체한 결정). 다른 화면(공고 상세의 복사 등)은 이 규칙의 대상이 아니다.
 * `넣음`은 막지 않는다. eaT 기록으로 넣은 것이 확인된 공고에 읽기 전용 표시로 쓴다(PDR-0042 결정 7, #1249). 사용자가 누르는 체크 칸은
 * 여전히 두지 않으며, 그것은 낱말이 아니라 화면 시험(`apps/web/e2e/work-states.spec.ts`)이 본다.
 * 옛 위반이 없는 규칙이라 기준 목록에 올리지 않는다.
 */
export const SCREEN_FORBIDDEN_WORDS = Object.freeze([
  Object.freeze({
    prefix: "apps/web/src/app/(workspace)/work/",
    words: Object.freeze(["복사", "넘겨", "완료", "넣었어요", "안 넣음", "넣지 않음"]),
    reason: "넣을 공고는 값만 보입니다. 복사·넘겨주기·누르는 완료 표시를 두지 않고(#241), 기록이 없는 공고를 넣지 않았다고 적지 않습니다(PDR-0042).",
  }),
]);

/** 그 화면 경로에서 쓰면 안 되는 말을 찾는다. 경로는 저장소 기준 `/` 구분자다. */
export function screenForbiddenWord(displayPath, text) {
  for (const scope of SCREEN_FORBIDDEN_WORDS) {
    if (!displayPath.startsWith(scope.prefix)) continue;
    const word = scope.words.find((candidate) => text.includes(candidate));
    if (word !== undefined) return { word, reason: scope.reason };
  }
  return undefined;
}

/**
 * `ui-words.md`가 제품 결정으로 막은 말이다. 대신 쓸 이름은 그 문서가 소유한다. `검증`·`무작위`는 흔한 말이라 뺐다(#479) — 방법
 * 검증이나 무작위 비교를 화면에 두지 않는 것은 낱말이 아니라 내용의 규칙(ui-words 원칙 1)이고 리뷰가 본다.
 */
export const FORBIDDEN_WORDS = Object.freeze([
  "회차",
  "사정률",
  "맞춤",
  "표본",
  "아침 갱신",
  "전국 공식",
  "참고로만",
  "운영자 전용",
  // 결정 어휘다(decision-support §9). 낱말 `기대`는 막지 않는다(#479). 결정 어휘 게이트는 Web만 보므로 확장·상태 사전도 여기서 본다.
  "기대 낙찰",
  "추천가",
  "추천 금액",
  "놓친 공고",
  "놓친 기회",
  "보장",
  "반드시",
  // 2026-12-08 짧게 쓰기(#329).
  "비교군",
  "자료 기준",
  "1등 자리",
  "실제 낸 값",
  "명암",
  "거두기",
  // 2026-12-09 화면 모드는 실제로 쓰는 말이다(#408, 짧게 쓰기 8).
  "화면 밝기",
  "채점",
  // 옛 공고 상세를 걷으며 더했다(#314). 모르는 값은 `모름`이다(ui-words 짧게 쓰기 4).
  "미확인",
  "미관측",
  "미상",
  "모집단",
  "스냅샷",
  "하한 미만",
  // 옛 확장 표지(`outside-pass`·`not-computed`)의 글이다. 고객에게는 `입금 확인 전`·`아직 계산 전이에요`다(#387, state-words §3).
  "이용권 밖",
  "계산 안 됨",
]);

/**
 * 2026-12-20 사장님이 운영 화면에서 읽고 걸린 내부어다(#1166). 금지 말 사전과 규칙을 나눈 까닭은 기준 목록이다 — 이미 있는 규칙에
 * 낱말을 더하면 지금 쓰는 화면이 "손으로 늘린 열쇠"로 읽혀 옛 위반을 실을 수 없다. `셈 밖`은 띄어쓰기를 무시하고, `못담`은 우리끼리
 * 줄여 부른 붙여 쓴 꼴만 막는다(띄어 쓴 `못 담았어요`는 사장님 말로 쓸 수 있다).
 */
export const INTERNAL_WORDS = Object.freeze(["셈 밖"]);
export const JOINED_INTERNAL_WORDS = Object.freeze(["못담"]);

/**
 * 띄어 쓴 꼴만 금지하는 말이다. `하한미달`은 쓰는 말이고 `하한 미달`만 같은 대상의 두 번째 이름이라, 띄어쓰기를 무시하는
 * 위 사전에 넣으면 쓰는 말까지 막는다.
 */
export const SPACED_FORBIDDEN_WORDS = Object.freeze(["하한 미달"]);

const FORBIDDEN_PATTERN = new RegExp(
  [
    ...FORBIDDEN_WORDS.map((word) => word.replace(/\s+/gu, "\\s*")),
    ...SPACED_FORBIDDEN_WORDS.map((word) => word.replace(/\s+/gu, "\\s+")),
  ].join("|"),
  "u",
);
// 한글 문장 뒤의 물음표만 질문형으로 본다. 주소의 `?q=`나 코드 기호는 한글 뒤에 오지 않는다.
const QUESTION_PATTERN = /[가-힣][)"'」]?\s*[?？]/u;

/**
 * 건수 단위 `줄`이다(#1166). 사장님에게 공고·사업장은 `건`·`곳`이지 표의 `줄`이 아니다 — 줄은 우리가 표를 짜며 쓴 말이다. 낱말 `줄`
 * 자체(한 줄 요약·줄이다)는 막지 않고, 숫자 뒤에 붙은 단위 꼴만 본다: 글자값 `'줄'`(단위 인자), `3줄`, 그리고 `${n}줄`·`{n}줄`처럼
 * 값 바로 뒤에 오는 template·JSX 조각.
 */
const COUNT_UNIT_AFTER_NUMBER = /\d\s*줄(?=$|[\s,.)·을은과만도에])/u;
const COUNT_UNIT_AFTER_VALUE = /^줄(?=$|[\s,.)·을은과만도에])/u;

export function countUnit(text, kind) {
  if (text.trim() === "줄") return "줄";
  if (COUNT_UNIT_AFTER_NUMBER.test(text)) return "줄";
  if (kind === "after-value" && COUNT_UNIT_AFTER_VALUE.test(text)) return "줄";
  return undefined;
}

const INTERNAL_PATTERN = new RegExp([...INTERNAL_WORDS.map((word) => word.replace(/\s+/gu, "\\s*")), ...JOINED_INTERNAL_WORDS].join("|"), "u");

export function internalWord(text) {
  return INTERNAL_PATTERN.exec(text)?.[0];
}

export function forbiddenWord(text) {
  return FORBIDDEN_PATTERN.exec(text)?.[0];
}

export function isQuestion(text) {
  return QUESTION_PATTERN.test(text);
}
