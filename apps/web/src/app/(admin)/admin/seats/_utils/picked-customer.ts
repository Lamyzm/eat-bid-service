/** @module 책임: 고객 화면이나 고객 목록에서 고르고 들어온 고객 한 명의 꼴을 정한다. 서버가 읽어 화면에 넘기고, 표와 칸 창이 함께 쓴다(#1600). */
import type { OperatorCustomerName } from '@/api/operator';

export interface PickedCustomer {
  readonly workspaceId: string;
  readonly name: OperatorCustomerName;
  /** 최근 12달에 투찰한 자리 지역과 그 지역에 투찰한 사업장 수다. 참고로만 보이고 저절로 넣지 않는다. */
  readonly pastBidAreas: readonly {
    readonly areaCodeValueId: string;
    readonly businessCount: number;
  }[];
}
