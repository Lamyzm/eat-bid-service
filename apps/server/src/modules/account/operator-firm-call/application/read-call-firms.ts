/** @module 책임: 연락할 업체 목록과, 업체 하나와 통화할 때 보는 것을 한 시점에서 읽는 use case를 소유한다(ADR 0158). */
import { maxOperatorFirmCalls } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";
import { kstDateOf, type KstDate } from "../../../procurement/domain/kst-day";
import type { ClosestNextRankRecord, FirmPeriodReader } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import type { OperatorSharedCustomers } from "../../application/operator-shared-customers";
import type { ListedFirm, ListedFirms, ListedFirmsView } from "../../shared/listed-firms/application/listed-firms";
import { callOrder, firmSeat, holderAt, liveCallAt, sharesSeat, type CallListEntry, type FirmHolder, type OpenCall } from "../domain/call-rules";
import { FirmCallTargetNotFound, firmCallFailure, type FirmCallFailure } from "./firm-call-failures";
import type { EndedFirmCall, FirmCallReader, FirmCallState } from "./firm-call-reader";
import { workspacesInSeat, type SeatCustomer, type SeatCustomers } from "./seat-customers";

export interface SeatRecordFirm {
  readonly supplierPartyId: bigint;
  readonly supplierLabel: string | null;
  readonly sentOn: KstDate;
}

export interface CallFirm {
  readonly state: FirmCallState;
  readonly listed: ListedFirm | null;
  readonly holder: FirmHolder | null;
  readonly openCall: OpenCall | null;
  readonly seatCustomers: readonly SeatCustomer[];
  readonly seatRecordFirms: readonly SeatRecordFirm[];
}

interface SharedView {
  readonly asOf: Temporal.Instant;
  readonly today: KstDate;
  readonly operators: Awaited<ReturnType<FirmCallReader["operators"]>>;
  readonly build: ListedFirmsView["build"];
  readonly areas: readonly CodeReferenceRecord[];
}

export interface CallListView extends SharedView {
  readonly firms: readonly CallFirm[];
  readonly contactedFirms: Awaited<ReturnType<FirmCallReader["contactedFirms"]>>;
}

export interface CallSheetView extends SharedView {
  readonly firm: CallFirm;
  /** 목록에 없으면 null이다. */
  readonly place: { readonly at: number; readonly of: number } | null;
  readonly calls: readonly EndedFirmCall[];
  readonly closestNextRank: ClosestNextRankRecord | null;
}

/** 고객 이름은 다른 연결에서 읽으므로 거래 안에서는 계정 번호까지만 붙인다. */
type Draft = Omit<CallFirm, "seatCustomers"> & { readonly seatWorkspaceIds: readonly bigint[] };

export class ReadCallFirms {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: FirmCallReader,
    private readonly firms: ListedFirms,
    private readonly periods: Pick<FirmPeriodReader, "closestNextRank">,
    private readonly customers: Pick<OperatorSharedCustomers, "counted">,
    private readonly seats: Pick<SeatCustomers, "named">,
    private readonly clock: Clock,
  ) {}

  list(): Effect.Effect<CallListView, FirmCallFailure> {
    return this.attempt(async (asOf, customerWorkspaceIds) => {
      const { drafts, ...view } = await this.snapshot.run(async (transaction) => {
        const entries = await this.reader.listEntries(transaction);
        const read = await this.readFirms(transaction, entries, asOf, customerWorkspaceIds);
        return {
          ...read.shared,
          drafts: read.order.flatMap((id) => read.draftOf(id) ?? []),
          contactedFirms: await this.reader.contactedFirms(transaction),
        };
      });
      return { ...view, firms: await this.named(drafts) };
    });
  }

  sheet(supplierPartyId: bigint): Effect.Effect<CallSheetView, FirmCallFailure> {
    return this.attempt(async (asOf, customerWorkspaceIds) => {
      const { draft, ...view } = await this.snapshot.run(async (transaction) => {
        const entries = await this.reader.listEntries(transaction);
        const read = await this.readFirms(transaction, entries, asOf, customerWorkspaceIds, supplierPartyId);
        const draft = read.draftOf(supplierPartyId);
        if (draft === null) throw new FirmCallTargetNotFound();
        const at = read.order.indexOf(supplierPartyId);
        return {
          ...read.shared,
          draft,
          place: at < 0 ? null : { at: at + 1, of: read.order.length },
          calls: await this.reader.endedCalls(transaction, supplierPartyId, maxOperatorFirmCalls),
          closestNextRank: read.shared.build === null || draft.listed === null
            ? null
            : await this.periods.closestNextRank(transaction, supplierPartyId, read.shared.build),
        };
      });
      const [firm] = await this.named([draft]);
      if (firm === undefined) throw new FirmCallTargetNotFound();
      return { ...view, firm };
    });
  }

  /**
   * 담은 업체와 (있으면) 보는 업체 하나를 읽는다. 같은 지역과 품목에서 이미 기록을 받은 업체를 가리려면 그 업체들의 지역과 품목도 있어야 해서, 합계는
   * 기록을 받은 업체까지 한 번에 읽는다.
   */
  private async readFirms(
    transaction: TransactionHandle,
    entries: readonly CallListEntry[],
    asOf: Temporal.Instant,
    customerWorkspaceIds: readonly bigint[],
    viewed?: bigint,
  ) {
    const inList = entries.map((entry) => entry.supplierPartyId);
    const shown = viewed === undefined ? inList : [viewed];
    const states = await this.reader.states(transaction, shown);
    const sent = await this.reader.recordSentFirms(transaction);
    const { build, areas, firms } = await this.firms.read(transaction, {
      customerWorkspaceIds,
      supplierPartyIds: [...new Set([...inList, ...shown, ...sent.map((firm) => firm.supplierPartyId)])],
    });
    const accountSeats = await this.reader.accountSeats(transaction);
    const listed = new Map(firms.map((firm) => [firm.totals.supplierPartyId, firm]));
    const seatOf = (id: bigint) => firmSeat(listed.get(id)?.totals);

    const draftOf = (id: bigint): Draft | null => {
      const state = states.get(id);
      if (state === undefined) return null;
      const seat = seatOf(id);
      return {
        state,
        listed: listed.get(id) ?? null,
        holder: holderAt(state.hold, asOf),
        openCall: liveCallAt(state.openCall, asOf),
        seatWorkspaceIds: workspacesInSeat(accountSeats, seat),
        seatRecordFirms: seat === null ? [] : sent.flatMap((firm) => {
          const other = firm.supplierPartyId === id ? null : seatOf(firm.supplierPartyId);
          return other !== null && sharesSeat(seat, other)
            ? [{ ...firm, supplierLabel: listed.get(firm.supplierPartyId)?.totals.supplierLabel ?? null }]
            : [];
        }),
      };
    };
    const shownAreaIds = new Set(shown.flatMap((id) => listed.get(id)?.totals.mainArea?.codeValueId ?? []));
    return {
      draftOf,
      order: callOrder(entries, seatOf),
      shared: {
        asOf,
        today: kstDateOf(asOf),
        operators: await this.reader.operators(transaction),
        build,
        areas: areas.filter((area) => shownAreaIds.has(area.codeValueId)),
      },
    };
  }

  private async named(drafts: readonly Draft[]): Promise<readonly CallFirm[]> {
    const customers = await this.seats.named([...new Set(drafts.flatMap((draft) => draft.seatWorkspaceIds))]);
    const byId = new Map(customers.map((customer) => [customer.workspaceId, customer]));
    return drafts.map(({ seatWorkspaceIds, ...draft }) => ({ ...draft, seatCustomers: seatWorkspaceIds.flatMap((id) => byId.get(id) ?? []) }));
  }

  private attempt<A>(run: (asOf: Temporal.Instant, customerWorkspaceIds: readonly bigint[]) => Promise<A>): Effect.Effect<A, FirmCallFailure> {
    return Effect.tryPromise({
      // 우리 고객은 업체 목록과 같은 집합이다(ADR 0157).
      try: async () => {
        const asOf = this.clock.now();
        return run(asOf, [...(await this.customers.counted(asOf)).keys()]);
      },
      catch: firmCallFailure,
    });
  }
}
