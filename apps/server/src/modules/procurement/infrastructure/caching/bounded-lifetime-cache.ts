/**
 * @module 책임: 조회 port 장식자들이 함께 쓰는 프로세스 안 재사용 저장소의 수명 만료와 개수 상한(가장 오래 안 쓴 것부터 버림)을 소유한다.
 *
 * 무엇을 넣어도 되는지는 이 저장소가 아니라 그것을 쓰는 장식자가 정한다. 여기 든 값은 같은 pod의 모든 요청이 나눠 받으므로, 장식자는
 * 키가 답을 완전히 정하고 그 답이 요청한 사람과 무관한 사실만 넣는다(ADR 0113 결정 3).
 */
import { Temporal, toMilliseconds, type Clock, type ElapsedMilliseconds } from "@eatbid/domain";

interface Entry<V> {
  readonly value: V;
  readonly expiresAt: Temporal.Instant;
}

export class BoundedLifetimeCache<V> {
  readonly #entries = new Map<string, Entry<V>>();

  constructor(
    private readonly clock: Clock,
    private readonly lifetime: ElapsedMilliseconds,
    private readonly maxEntries: number,
  ) {}

  /** 살아 있는 값이다. 꺼낼 때 사용 순서를 최신으로 옮긴다 — Map은 삽입 순서를 지키므로 이것이 곧 LRU 순서다. */
  get(key: string): V | undefined {
    const hit = this.#entries.get(key);
    if (hit === undefined) return undefined;
    this.#entries.delete(key);
    if (Temporal.Instant.compare(hit.expiresAt, this.clock.now()) <= 0) return undefined;
    this.#entries.set(key, hit);
    return hit.value;
  }

  set(key: string, value: V): void {
    this.#entries.delete(key);
    this.#entries.set(key, { value, expiresAt: this.clock.now().add({ milliseconds: toMilliseconds(this.lifetime) }) });
    while (this.#entries.size > this.maxEntries) {
      const oldest = this.#entries.keys().next();
      if (oldest.done === true) return;
      this.#entries.delete(oldest.value);
    }
  }

  delete(key: string): void {
    this.#entries.delete(key);
  }
}
