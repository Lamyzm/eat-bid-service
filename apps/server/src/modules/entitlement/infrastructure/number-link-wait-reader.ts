/**
 * @module 책임: 이용권 운영 명령이 묻는 "연결 계정 결정을 기다리는 계정인가"를 번호 연결 저장소와 procurement의 판정 규칙
 * (`awaitsNumberLink`)으로 답한다(ADR 0089 결정 3).
 *
 * 규칙을 여기서 다시 쓰지 않는 이유: 연결 계정 정하기의 미리 보기·값 판정·계산 대상 view가 같은 규칙 하나를 따라야 운영자가 본
 * 막힘과 실제 막힘이 어긋나지 않는다.
 */
import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import type { NumberLinkStore } from "../../procurement/application/number-link-store";
import { awaitsNumberLink } from "../../procurement/domain/number-holding";
import type { NumberLinkWait } from "../application/account-pass-store";

export class NumberLinkWaitReader implements NumberLinkWait {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly links: Pick<NumberLinkStore, "listStandings">,
  ) {}

  async awaitingWorkspaces(workspaceIds: readonly bigint[]): Promise<ReadonlySet<bigint>> {
    return this.snapshot.run(async (transaction) => {
      const awaiting = new Set<bigint>();
      for (const workspaceId of workspaceIds) {
        const standings = await this.links.listStandings(transaction, workspaceId);
        if (standings.some((standing) => awaitsNumberLink(workspaceId, standing.registrations, standing.decidedWorkspaceId))) {
          awaiting.add(workspaceId);
        }
      }
      return awaiting;
    });
  }
}
