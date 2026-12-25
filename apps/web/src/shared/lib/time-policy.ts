/**
 * @module 책임: Web의 시간 값(쿼리 신선도·재시도 대기·요청 예산·토스트 머무는 시간·뒤로 가기 기다림·RSC 캐시 무효화 유예)을 한 곳에서 소유한다. 다른 파일에
 * 시간 숫자를 적는 것은 `time-literal` 검사가 막는다(#570). 층 순서(DB < API < 바깥)는 서버 값이 바뀌는 #571 뒤에 시험으로 고정한다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

/**
 * `@eatbid/domain`의 `seconds()`와 같은 뜻이지만 그 runtime은 client bundle에 싣지 않으므로(apps/web AGENTS.md) 단위를 지키는
 * 브랜드 타입만 빌려 오고 변환은 여기서 끝낸다.
 */
function elapsedSeconds(value: number): ElapsedMilliseconds {
  return (value * 1_000) as ElapsedMilliseconds;
}

function elapsedMinutes(value: number): ElapsedMilliseconds {
  return elapsedSeconds(value * 60);
}

/** 창을 잇달아 오갈 때 학교 화면 전체를 다시 받는 간격의 아래 한도다. */
export const unopenedValueRefreshGap = elapsedSeconds(10);

/** 브라우저 쿼리가 다시 묻지 않고 cache 값을 쓰는 시간. */
export const queryFreshness = Object.freeze({
  /** 전역 기본값. 화면 전환 사이에 같은 값을 다시 묻지 않을 만큼이다. */
  standard: elapsedMinutes(1),
  /** 공고를 열어야 정해지는 값이 남은 목록이다. 공고를 보고 돌아오면 방금 정해진 값이 보여야 한다. */
  unopenedValue: elapsedSeconds(0),
  /** 업체 이름과 최근 명단은 하루에 몇 번 바뀌는 관측이다. 같은 검색어를 되돌아 칠 때 다시 묻지 않는다. */
  firmSearch: elapsedMinutes(5),
  /** 머리 찾기의 지역·학교·공고번호다. 학교 목록은 하루 네 번 바뀌는 build라 같은 검색어를 되돌아 칠 때 다시 묻지 않는다(#938). */
  headSearch: elapsedMinutes(5),
  /**
   * 업체 한 곳 운영 판과 함께 넣은 고객 판. 우리 고객의 이용권·사업장은 고객 화면 명령으로 바뀌고 그 명령은 업체 갈래를 무효화하지 않는다 —
   * 업체 화면에 들어올 때마다 다시 읽는다(#712).
   */
  operatorFirm: elapsedSeconds(0),
  /** 수집 표지는 읽을 때마다 새 판정이다. 옛 `asOf`가 남으면 `마지막 수집 N분 전`이 거짓이 되므로 화면에 들어올 때마다 다시 읽는다. */
  intake: elapsedSeconds(0),
  /**
   * 오늘 수집 줄·회차 쪽은 표지 시점(`mark`)·쪽 키가 key에 들어 있어 같은 key는 같은 사실이다. 스스로 다시 읽으면 보던 줄이 통째로 갈리므로
   * 다시 묻지 않고, 새 줄은 표지 시점이 바뀐 새 key로만 받는다(web redesign 05 §5.5).
   */
  intakeToday: Number.POSITIVE_INFINITY as ElapsedMilliseconds,
  /**
   * 전국 개찰의 하루다. 스스로 다시 읽으면 보던 줄이 최대 110px 밀리므로 다시 묻지 않는다. 새 결과는 제목 옆 단추를 눌렀을 때만 받는다(PDR-0040 결정 7).
   */
  openingDay: Number.POSITIVE_INFINITY as ElapsedMilliseconds
});

/**
 * 화면이 보지 않는 query를 cache에 남기는 시간. 오늘 수집 목록은 시도 거름을 바꿨다 돌아오면 남은 옛 쪽(그사이 들어온 줄이 빠진 쪽)이
 * 다시 보이므로 남기지 않는다 — 돌아오면 그때 다시 읽는다(web redesign 05 §5.5).
 */
export const queryKeep = Object.freeze({
  intakeTodayList: elapsedSeconds(0),
  /** 홈에서 펼쳐 둔 칸의 자료다. 공고를 보러 간 사이 지워지면 돌아왔을 때 펼친 판과 고른 지역이 처음으로 돌아간다. */
  openTile: elapsedMinutes(60),
  /** 전국 개찰의 하루다. 공고를 보고 돌아왔을 때 보던 그림이 다시 읽히지 않을 만큼이고, 많은 날 하나가 몇 MB라 홈 칸만큼 오래 두지는 않는다. */
  openingDay: elapsedMinutes(10)
});

/**
 * 수집 관제가 원장을 다시 읽는 주기. 수집 중인 실행이 있으면 끝나는 순간을 바로 보이려 빠르게, 아니면 평가기 주기보다 짧게만 읽는다(#576).
 */
export const collectionPoll = Object.freeze({
  running: elapsedSeconds(2.5),
  idle: elapsedSeconds(30)
});

/**
 * 수집 즉시 반영(ADR 0121, web redesign 02 §2.2·§2.4). 표지는 성수기 수집 회차(수 분)보다 촘촘하게 읽어 줄이 늦게 와도 30초 안에 보인다.
 * 강조는 1.2초 옅은 파랑이 0.8초에 걷히고 `animationend`로 거두지만, 숨은 탭은 움직임을 돌리지 않아 타이머가 한 번 더 거둔다.
 * 들어온 줄 표지와 머리 건수는 수집 뒤 30분까지 둔다.
 */
export const intakePoll = Object.freeze({
  interval: elapsedSeconds(30),
  flashSweep: elapsedSeconds(2.1),
  arrivalLife: elapsedMinutes(30)
});

/**
 * 반영한 지 이만큼이 넘은 갈래의 소식은 읽지 못한 것으로 보고 `0건`이라고 하지 않는다(#1332). 서버의 `수집 늦음` 판정(ADR 0121 결정 5)과는
 * 따로 정한 값이다. 서버는 도는 회차의 시작부터, 여기서는 마지막으로 반영한 때부터 잰다. 그래서 회차가 길어지면 `수집 늦음` 표지가 없어도 그 사이의 소식은 아직
 * 읽지 못한 것이다.
 */
export const intakeUnread = Object.freeze({
  after: elapsedMinutes(90)
});

/** 홈의 남은 시간이 바뀌는 주기와 초까지 세기 시작하는 때(`bySecond`, #1289), 순위 펼침의 `처음부터 보기`가 달을 넘기는 간격이다(#1179). */
export const homeBeat = Object.freeze({
  second: elapsedSeconds(1),
  minute: elapsedMinutes(1),
  bySecond: elapsedMinutes(10),
  raceMonth: elapsedSeconds(0.95)
});

/**
 * 굴러가는 숫자(`shared/ui/flow-number`)의 시간이다. 누른 결과를 읽기까지 기다리게 하지 않을 만큼 짧다(#1289).
 * `settle`은 다 선 뒤 보통 글자로 돌아가기까지다. 움직임이 끝나기 전에 바꾸면 마지막 자리가 튄다.
 */
export const flowNumberTime = Object.freeze({
  roll: elapsedSeconds(0.45),
  fade: elapsedSeconds(0.2),
  settle: elapsedSeconds(0.5)
});

/**
 * 칸을 여닫을 때 점이 옮겨 가는 시간이다(`shared/ui/expand-board/dot-flight`). 점 하나가 `travel` 동안 가고 맨 나중 점은 `stagger`만큼 늦게 떠나, 한 동작이
 * 0.48초다. `wait`은 펼친 내용을 받는 동안 제자리에서 기다리는 한도다(#1289).
 */
export const dotFlightTime = Object.freeze({
  travel: elapsedSeconds(0.34),
  stagger: elapsedSeconds(0.14),
  wait: elapsedSeconds(0.4)
});

/** 고른 표시가 옆 것으로 미끄러지는 시간이다. 누른 반응이 늦어 보이지 않게 펼침판이 옮겨 가는 시간(0.32초)보다 짧다. */
export const pickedMarkTime = elapsedSeconds(0.24);

/** 보는 동안 순위가 바뀐 줄이 새 자리로 가는 시간이다. 함께 바뀌는 막대(`--motion-duration-grow`)·숫자와 같이 끝난다(#1289). */
export const changedRowTime = elapsedSeconds(0.44);
/** 새것이 목록 맨 위에 들어오고 보던 것이 그만큼 내려가는 시간이다(`shared/ui/arriving-list`). */
export const arrivedItemTime = elapsedSeconds(0.44);
/** 새 소식이 들어온 시도가 한 번 짙어졌다 제 색으로 돌아오는 시간이다. 함께 바뀌는 건수보다 조금 늦게 끝나 어느 곳인지 눈이 따라간다. */
export const arrivedFlashTime = elapsedSeconds(0.5);
/** 바뀐 이름이 서서히 서는 시간이다. */
export const changedTextTime = elapsedSeconds(0.24);

/** 적거나 줄을 옮기는 손이 멈췄다고 보는 시간이다. 그동안에는 새로 묻지 않는다(넣을 공고, #1249). */
export const settleWait = Object.freeze({
  search: elapsedSeconds(0.3),
  row: elapsedSeconds(0.2)
});

/** 재시도 지수 대기의 첫 칸과 상한. Problem 응답은 Retry-After를 싣지 않아 429도 같은 대기를 쓴다. */
export const retryWait = Object.freeze({
  first: elapsedSeconds(1),
  max: elapsedSeconds(30)
});

/**
 * 요청 한 번의 예산(재시도 포함 전체). 층 순서는 DB `statement_timeout` < API 요청 < 바깥(가이드 템플릿 §2-6)이고 안쪽이 먼저
 * 끊어야 Problem code를 담아 답한다. DB·API 값은 서버가 소유한다(#571).
 */
export const requestBudget = Object.freeze({
  /**
   * 서버 렌더 조회. 운영 실측에서 결정 화면 응답 전체가 0.35~0.49초이므로 3초는 정상의 열 배다. 공개 조회는 `use cache` 안에서
   * 돌아 같은 3초를 재시도 포함 전체 예산으로 쓴다.
   */
  serverRead: elapsedSeconds(3),
  /**
   * 서버 렌더의 무거운 계산 조회(복기 2,974ms, 오늘 투찰 3,284·3,391ms, 내 하한선 2,990ms 실측). 15초는 운영 DB
   * `statement_timeout` 16초와 짝이라 혼자 줄이지 않는다 — 웹이 먼저 끊으면 DB는 계속 돌고 다시 누른 계산이 쌓인다(2026-12-08
   * 풀 고갈). DB 8초·API 10초가 들어오는 변경(#571)과 같은 배포에서 브라우저와 같은 12초로 내린다.
   */
  serverHeavyRead: elapsedSeconds(15),
  /**
   * 브라우저 조회·쓰기. 이미 그려진 화면 위에서 기다리는 바깥 층이다. 상태 사전의 `LOADING_GIVES_UP_AFTER`(10초, "그 뒤엔 실패로")는
   * 아직 어느 화면도 읽지 않아 이 예산이 실제 포기 시각이다. 둘을 잇는 일은 #570 장부 후속에 있다.
   */
  browser: elapsedSeconds(12)
});

/**
 * 토스트가 스스로 닫히기까지. 실패 문장 두 줄을 읽고 넘길 만큼이며 sonner 시절 기본값과 같다(#881). 토스트 위에 마우스나 초점이
 * 있으면 Base UI가 시간을 멈춘다.
 */
export const toastTimeout = Object.freeze({
  failure: elapsedSeconds(4)
});

/**
 * 찾기 칸에 적던 손을 멈추고 목록을 부르기까지(#1180). 글자마다 부르면 한 이름을 적는 동안 서버 조회와 주소가 여러 번 바뀐다. 0.3초는 이어 치는
 * 손을 끊지 않으면서 멈춘 뒤 바로 바뀌었다고 느끼는 만큼이다.
 */
export const searchPause = Object.freeze({
  typing: elapsedSeconds(0.3)
});

/**
 * 결과의 점이 내 값에서 eatbid 값으로 옮겨 가는 시간(#1180). 사장님이 시안에서 고른 0.45~0.50초다. 짧으면 점을 눈으로 따라가지 못하고, 길면 바뀐
 * 숫자를 읽으려고 기다린다.
 */
export const dotTravel = Object.freeze({
  move: elapsedSeconds(0.48)
});

/**
 * 개찰 하루 그림이 바뀌는 시간이다(PDR-0040 `크기와 움직임`). 처음에는 왼쪽 줄부터 나타나고(`appear`), 순서나 지역을 바꾸면 줄이 새 자리로 옮겨
 * 가며(`move`), 공고가 아주 많은 날에는 두 장을 겹쳐 바꾼다(`fade`). 명단이 늦게 오면 모여 있던 점이 넣은 순서대로 옆으로 펴진다(`fan`).
 */
export const dayPictureTime = Object.freeze({
  appear: Object.freeze({
    wait: elapsedSeconds(0.12),
    lasts: elapsedSeconds(1.75),
    boxes: elapsedSeconds(0.3),
    lanes: elapsedSeconds(1),
    lane: elapsedSeconds(0.6),
    text: elapsedSeconds(0.9),
    textLasts: elapsedSeconds(0.5)
  }),
  move: Object.freeze({ lasts: elapsedSeconds(0.95), travel: elapsedSeconds(0.9) }),
  fade: Object.freeze({ lasts: elapsedSeconds(0.3) }),
  fan: Object.freeze({ lasts: elapsedSeconds(0.5) })
});

/**
 * 크게 보기 판을 닫으며 쌓은 주소 칸을 뒤로 가기로 지운 뒤 그 끝(popstate)을 기다리는 한도. 사건이 오지 않아도 닫기가 멈춰 서지 않게
 * 넘어간다. 뒤로 가기는 같은 화면 안이라 한 박자 안에 끝나므로 1초면 넉넉하다.
 */
export const historyBackWait = Object.freeze({
  popState: elapsedSeconds(1)
});

/**
 * `revalidateTag`의 둘째 인자는 "표시한 뒤에도 얼마나 더 옛 값을 내보내도 되는가"다. 기본 profile을 주면 발행 직후 첫 열람이
 * 여전히 옛 값을 받아 "전환 뒤 첫 열람은 새 값"을 정의상 만족하지 못한다. push는 이미 새 사실이 있다는 신호이므로 유예를 두지
 * 않는다(ADR 0036-2).
 *
 * `use cache`를 다시 들일 때 쓸 유계 수명(stale 300·revalidate 900·expire 3600초, 수집 주기 15분 근거)은 ADR 0036-5가 소유한다.
 * 쓰는 곳이 0곳이던 사본(`READ_CACHE_LIFE`)은 지웠으니 그때 그 ADR에서 옮겨 온다.
 */
export const REVALIDATE_IMMEDIATELY = Object.freeze({ expire: 0 });
