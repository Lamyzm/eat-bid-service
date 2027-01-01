/**
 * @module 책임: 서버가 뜰 때 값을 나누는 계정들의 지난 값을 요청 밖에서 한 번씩 읽어 보관함을 채운다(ADR 0142 결정 12, #1416).
 *
 * 나눈 지난 값은 process 안에만 보관하므로 배포할 때마다 비워진다. 미리 읽지 않으면 배포마다 계정의 첫 화면이 계산을 기다린다. 화면이 부르는 셈 읽기를 그대로
 * 불러 화면과 같은 열쇠가 채워진다. 실패해도 서버 기동을 막지 않는다 — 그 계정의 첫 요청이 다시 계산할 뿐이다.
 */
import type { Clock } from "@eatbid/domain";
import type { OnApplicationBootstrap, OnApplicationShutdown } from "@nestjs/common";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../platform/event-loop/long-computation";
import { RESULT_PERIODS_FIRST_MONTH } from "../../application/get-my-result-periods";
import { spanThrough, type MyResultTallyReader } from "../../application/my-result-tallies";

export interface SplitWorkspaceReader {
  /** 활성 사업장이 둘 이상인 계정이다. 최근에 추천 값을 본 계정부터다. */
  list(snapshot: TransactionHandle): Promise<readonly bigint[]>;
}

export class WarmPastSplits implements OnApplicationBootstrap, OnApplicationShutdown {
  #stopped = false;

  constructor(
    private readonly snapshot: UnitOfWork,
    /** 나누기가 꺼진 서버에서는 null이고 아무것도 읽지 않는다. */
    private readonly workspaces: SplitWorkspaceReader | null,
    private readonly tallies: Pick<MyResultTallyReader, "read">,
    private readonly clock: Clock,
    private readonly onFailure: (error: unknown) => void,
  ) {}

  onApplicationBootstrap(): void {
    // 기다리지 않는다. 기동은 이 읽기와 무관하게 끝나야 한다.
    void this.warm();
  }

  onApplicationShutdown(): void {
    this.#stopped = true;
  }

  /** 계정을 하나씩 읽는다. 함께 읽으면 배포 직후의 요청이 DB 연결과 CPU를 기다린다. */
  async warm(): Promise<void> {
    if (this.workspaces === null) return;
    const workspaces = this.workspaces;
    const workspaceIds = await this.snapshot.run((handle) => workspaces.list(handle)).catch((error: unknown) => {
      this.fail(error);
      return [];
    });
    for (const workspaceId of workspaceIds) {
      if (this.#stopped) return;
      // 결과 화면의 기록 전부다. 홈·결과·장부가 묻는 지난 공고가 모두 이 안에 있다.
      const { asOf, span } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
      await this.tallies.read(this.snapshot, { work: new LongComputation(), workspaceId, businessIds: null, span, asOf }).catch((error: unknown) => this.fail(error));
    }
  }

  /** 종료가 끊은 읽기는 실패로 남기지 않는다. */
  private fail(error: unknown): void {
    if (!this.#stopped) this.onFailure(error);
  }
}
