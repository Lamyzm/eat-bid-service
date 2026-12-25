/**
 * @module 책임: 서버가 뜰 때 지역 값 목록을 요청 밖에서 미리 만든다(ADR 0147). 만들지 않아도 `값 받기`가 그 지역의 목록을 만들므로, 실패하거나 끝나기 전에 받은
 * 요청은 조금 더 기다릴 뿐 값이 달라지지 않는다.
 */
import type { OnApplicationBootstrap, OnApplicationShutdown } from "@nestjs/common";

import type { AreaValueLists } from "../../shared/value-split/application/area-value-lists";

export class WarmAreaLists implements OnApplicationBootstrap, OnApplicationShutdown {
  #stopped = false;

  /** 공고 전체에서 값을 나누지 않는 서버에서는 `lists`가 null이고 아무것도 읽지 않는다. */
  constructor(private readonly lists: Pick<AreaValueLists, "warm"> | null, private readonly onFailure: (error: unknown) => void) {}

  onApplicationBootstrap(): void {
    // 기다리지 않는다. 기동은 이 읽기와 무관하게 끝나야 한다.
    void this.warm();
  }

  onApplicationShutdown(): void {
    this.#stopped = true;
  }

  async warm(): Promise<void> {
    if (this.lists === null) return;
    const fail = (error: unknown) => this.fail(error);
    await this.lists.warm(() => this.#stopped, fail).catch(fail);
  }

  /** 종료가 끊은 읽기는 실패로 남기지 않는다. */
  private fail(error: unknown): void {
    if (!this.#stopped) this.onFailure(error);
  }
}
