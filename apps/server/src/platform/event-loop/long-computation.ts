/**
 * @module 책임: 이어서 하면 서버 전체를 붙드는 긴 계산을 짧은 조각으로 나누고, 조각 사이에 밀린 다른 요청에 차례를 주고, 받을 사람이 떠난 계산을
 * 멈추는 규칙을 소유한다(#1451).
 *
 * 서버는 이벤트 루프 하나로 모든 요청에 답한다. 결과 화면이 긴 기간을 고르면 세는 줄이 많아지고, 이어서 세면 그동안 로그인 확인 같은 가벼운
 * 요청도 답을 받지 못한다. 무엇을 세는지는 모르고 언제 쉬는지만 정한다.
 */

/**
 * 한 번에 이어서 계산하는 시간이다(밀리초). 가벼운 요청 하나는 DB를 몇 번 다녀오며 그때마다 이 조각이 끝나기를 기다린다. 조각이 짧을수록 빨리
 * 답하지만 차례를 바꾸는 값이 늘어난다.
 */
const SLICE_MILLISECONDS = 8;

/** 차례를 기다리는 계산이다. 온 순서대로 하나씩 깨운다. */
const waiting: (() => void)[] = [];

/**
 * 이벤트 루프 한 바퀴에 계산 하나만 깨운다. 결과 화면은 긴 계산 여럿을 함께 부르는데, 계산마다 따로 `setImmediate`를 걸면 한 바퀴에 모두 한 조각씩
 * 돌아 가벼운 요청의 기다림이 계산 수만큼 길어진다.
 */
function nextTurn(): Promise<void> {
  return new Promise((resolve) => {
    waiting.push(resolve);
    if (waiting.length === 1) setImmediate(wakeOne);
  });
}

function wakeOne(): void {
  waiting.shift()?.();
  if (waiting.length > 0) setImmediate(wakeOne);
}

/**
 * 요청 하나의 긴 계산이다. 반복문마다 `if (work.due()) await work.turn();` 한 줄을 넣는다. 한 요청의 계산은 하나를 끝까지 넘겨 쓴다 — 새로 만들면
 * 취소 신호를 잃는다.
 */
export class LongComputation {
  #sliceEndsAt = 0;
  /** 조각을 시작한 뒤 이벤트 루프가 돌았는가다. 계산이 이어지는 동안에는 돌지 않으므로, 돌았으면 DB 답을 기다린 것이다. */
  #rested = false;

  /** `signal`이 끊기면 다음 차례에 그 이유를 던지고 멈춘다. 여러 요청이 함께 쓰는 계산에는 넘기지 않는다. 한 사람이 떠나도 나머지는 답을 기다린다. */
  constructor(private readonly signal?: AbortSignal) {
    this.#startSlice();
  }

  /**
   * 지금 조각이 끝났는가다. DB 답을 기다린 뒤에는 새 조각을 시작한다. 기다린 시간을 조각에 넣으면 줄 하나를 읽는 가벼운 요청도 답을 받자마자 긴
   * 계산들 뒤에 줄을 선다.
   */
  due(): boolean {
    if (this.#rested) this.#startSlice();
    return performance.now() >= this.#sliceEndsAt;
  }

  /** 다른 요청에 차례를 주고, 돌아온 뒤 새 조각을 시작한다. */
  async turn(): Promise<void> {
    await nextTurn();
    this.signal?.throwIfAborted();
    this.#startSlice();
  }

  #startSlice(): void {
    this.#sliceEndsAt = performance.now() + SLICE_MILLISECONDS;
    this.#rested = false;
    setImmediate(() => { this.#rested = true; });
  }

  /** 하나씩 옮긴 목록이다. `make`가 기다리는 일이면 앞의 것이 끝난 뒤 다음을 시작한다. 함께 시작하면 한 요청이 차례를 여럿 맡는다. */
  async map<Item, Row>(items: Iterable<Item>, make: (item: Item) => Row | Promise<Row>): Promise<Row[]> {
    const rows: Row[] = [];
    for (const item of items) {
      if (this.due()) await this.turn();
      const row = make(item);
      rows.push(row instanceof Promise ? await row : row);
    }
    return rows;
  }

  /** 고른 것만 남긴 목록이다. */
  async filter<Item>(items: Iterable<Item>, keep: (item: Item) => boolean): Promise<Item[]> {
    const kept: Item[] = [];
    for (const item of items) {
      if (this.due()) await this.turn();
      if (keep(item)) kept.push(item);
    }
    return kept;
  }
}
