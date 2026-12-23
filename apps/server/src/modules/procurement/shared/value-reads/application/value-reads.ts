/**
 * @module 책임: 값 하나를 고르는 재료(이번 달 선정·K2 값 표·V6 재료·업체 시장)를 읽을 때 실패를 짧게 한 번 다시 읽고, 끝내 못 읽었는지와 그
 * 원인을 기록하는 규칙을 한곳에서 소유한다(ADR 0124 읽기 실패 보완, #1308).
 *
 * 재료마다 실패를 `null`로 바꾸면 "값이 없는 업체"와 "읽지 못한 업체"가 같은 말이 되고, 고객은 선정과 다른 방식의 금액을 자기 값으로 본다.
 * 그래서 읽는 쪽은 `ok: false`를 받아 읽지 못했다고 말하고, 까닭은 여기서 빠짐없이 남긴다.
 */
import { milliseconds, seconds, toMilliseconds, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

export type ValueReadSource = "selection" | "learned" | "segment" | "market";

/** 읽기 하나가 실패한 사실이다. 업체·공고·금액을 싣지 않는다 — 받는 쪽이 그대로 로그로 쓴다. */
export interface ValueReadFailure {
  readonly source: ValueReadSource;
  /** `recovered`는 다시 읽어 값이 나간 것이고, `failed`는 고객이 값을 받지 못한 것이다. 둘을 나눠 셀 수 있어야 한다. */
  readonly outcome: "recovered" | "failed";
  readonly error: unknown;
}

export type ValueRead<Value> = { readonly ok: true; readonly value: Value } | { readonly ok: false };

/** 끊긴 연결이 새 연결로 바뀔 틈만 준다. 길게 기다리면 넣을 공고 한 요청이 그만큼 늦는다. */
const RETRY_DELAY = milliseconds(100);
/**
 * 첫 읽기가 이보다 오래 걸려 실패했으면 다시 읽지 않는다. 문장 시간 초과처럼 느려서 실패한 읽기는 다시 해도 같은 시간을 쓰고, 부르는 쪽의
 * 시간 예산(ADR 0109)을 넘긴다.
 */
const RETRY_ONLY_WITHIN = seconds(2);

const sleep = (duration: ElapsedMilliseconds): Promise<void> =>
  new Promise((resolve) => { setTimeout(resolve, toMilliseconds(duration)); });

export class ValueReads {
  constructor(
    private readonly clock: Clock,
    private readonly record: (failure: ValueReadFailure) => void,
    private readonly wait: (duration: ElapsedMilliseconds) => Promise<void> = sleep,
  ) {}

  async read<Value>(source: ValueReadSource, work: () => Promise<Value>): Promise<ValueRead<Value>> {
    const startedAt = this.clock.now();
    try {
      return { ok: true, value: await work() };
    } catch (error) {
      const spent = this.clock.now().epochMilliseconds - startedAt.epochMilliseconds;
      if (spent > toMilliseconds(RETRY_ONLY_WITHIN)) return this.fail(source, error);
      await this.wait(RETRY_DELAY);
      try {
        const value = await work();
        this.record({ source, outcome: "recovered", error });
        return { ok: true, value };
      } catch (retried) {
        return this.fail(source, retried);
      }
    }
  }

  /** 읽기는 됐지만 내용이 계약을 어겨 쓸 수 없는 재료다. 다시 읽어도 같으므로 바로 실패로 남긴다. */
  fail(source: ValueReadSource, error: unknown): { readonly ok: false } {
    this.record({ source, outcome: "failed", error });
    return { ok: false };
  }
}
