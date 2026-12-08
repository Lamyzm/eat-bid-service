/** @module 책임: Effect 실행을 Promise와 AbortSignal 취소로 번역하는 server의 유일한 런타임 경계를 소유한다. */
import { Injectable } from "@nestjs/common";
import { Effect } from "effect";

// 운영 runtime(Node)의 DOMException은 (message, name) 생성자다. bun-types 1.2.22는 DOM lib가 없을 때 이를 인자 없는 생성자로
// 잘못 선언해 시험 typecheck(#345)에서만 거부되므로, 같은 값을 넓은 시그니처로 받아 실행 동작은 그대로 두고 타입만 맞춘다.
const AbortDomException: new (message: string, name: string) => DOMException = DOMException;

export interface EffectRunOptions {
  readonly signal?: AbortSignal;
}

@Injectable()
export class EffectRunner {
  /** Effect를 Promise와 AbortSignal로 번역하는 유일한 런타임 경계이며 환경 의존성은 받지 않는다. */
  async run<A, E>(
    effect: Effect.Effect<A, E, never>,
    options: EffectRunOptions = {},
  ): Promise<A> {
    try {
      return await Effect.runPromise(effect, { signal: options.signal });
    } catch (error) {
      if (options.signal?.aborted) {
        throw new AbortDomException("The operation was aborted", "AbortError");
      }
      throw error;
    }
  }
}
