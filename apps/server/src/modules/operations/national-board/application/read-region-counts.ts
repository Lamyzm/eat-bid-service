/**
 * @module 책임: 오늘 전국 소식을 공고지역 시도·시군구 사전에 얹어, 단추(전국)·지도(시도)·타일(시군구)의 수가 서로 맞는 건수 표를 만드는 use case다(#1182).
 *
 * 사전이 기준이고 건수는 붙이는 값이다. 줄에서 지역을 뽑으면 0건인 지역이 사라져 지도에 빈자리가 생긴다. 지역을 번역하지 못한 줄은 버리지 않고
 * 시도를 모르면 전국의, 시군구만 모르면 그 시도의 미표시 건수로 남긴다(AGENTS 3).
 */
import type { Clock } from "@eatbid/domain";
import type { Effect } from "effect";

import { kstDateOf, type KstDate } from "../../../procurement/domain/kst-day";
import type { IntakeTodayCodeRecord } from "../../application/intake-today-reader";
import { INTAKE_OPENINGS_LOOKAHEAD_DAYS } from "../../application/intake-openings";
import type { NationalBoardReader, RegionCodeRecord, RegionCountRecord, RegionCounts, SidoCodeRecord } from "./national-board-reader";
import { foldedSidoHosts } from "./folded-sidos";
import { nationalDay, readNational, type NationalBasis, type NationalBoardUnavailable } from "./national-day";

export interface SigunguCounts {
  readonly sigungu: IntakeTodayCodeRecord;
  readonly counts: RegionCounts;
}

export interface SidoCounts {
  readonly sido: IntakeTodayCodeRecord;
  readonly shapeKeys: readonly string[];
  /** `sigungus`의 합에 `unknownSigungu`를 더한 수다. */
  readonly counts: RegionCounts;
  readonly sigungus: readonly SigunguCounts[];
  readonly unknownSigungu: RegionCounts;
  /** `counts`에 더한 통합 전 시도와 그 가운데 오늘 개찰 수다. */
  readonly foldedSidos: readonly { readonly sido: IntakeTodayCodeRecord; readonly openings: number }[];
}

export interface RegionCountTable {
  /** `sidos`의 합에 `unknownRegion`을 더한 수다. */
  readonly totals: RegionCounts;
  readonly sidos: readonly SidoCounts[];
  readonly unknownRegion: RegionCounts;
}

export interface NationalRegionCounts extends RegionCountTable, NationalBasis {
  /** 오늘 개찰이 없을 때만 찾는다. */
  readonly nextOpening: { readonly day: KstDate; readonly openings: number } | null;
}

const NOTHING: RegionCounts = { notices: 0, results: 0, openings: 0, opened: 0 };

function sum(counts: readonly RegionCounts[]): RegionCounts {
  return counts.reduce((left, right) => ({
    notices: left.notices + right.notices,
    results: left.results + right.results,
    openings: left.openings + right.openings,
    opened: left.opened + right.opened,
  }), NOTHING);
}

/** eaT가 그만 쓴다고 말한 코드는 오늘 소식이 있을 때만 남긴다. 심화 분석의 지역 목록과 같은 규칙이다. */
function shownCodes<Code extends RegionCodeRecord>(codes: readonly Code[], countedIds: readonly (bigint | null)[]): readonly Code[] {
  const counted = new Set(countedIds);
  return codes.filter((code) => code.active || counted.has(code.codeValueId));
}

/** 통합 전 코드의 시군구는 오늘 소식이 있는 것만 받는 쪽 타일로 옮긴다. 0건인 옛 코드를 모두 옮기면 같은 구 이름의 타일이 둘씩 선다. */
function sidoCounts(code: SidoCodeRecord, folded: readonly SidoCodeRecord[], rows: readonly RegionCountRecord[]): SidoCounts {
  const bySigungu = new Map<bigint | null, RegionCounts>();
  for (const row of rows) bySigungu.set(row.sigunguId, sum([bySigungu.get(row.sigunguId) ?? NOTHING, row.counts]));
  const sigungus = [
    ...shownCodes(code.sigungus, rows.map((row) => row.sigunguId)),
    ...folded.flatMap((from) => from.sigungus).filter((sigungu) => bySigungu.has(sigungu.codeValueId)),
  ];
  const known = new Set<bigint | null>(sigungus.map((sigungu) => sigungu.codeValueId));
  return {
    sido: code,
    shapeKeys: code.shapeKeys,
    counts: sum(rows.map((row) => row.counts)),
    sigungus: sigungus
      .map((sigungu) => ({ sigungu, counts: bySigungu.get(sigungu.codeValueId) ?? NOTHING })),
    // 시군구를 모르는 줄과, 원천의 부모 관계로는 이 시도에 속하지 않는 시군구의 줄이다. 둘 다 타일이 없다.
    unknownSigungu: sum(rows.filter((row) => !known.has(row.sigunguId)).map((row) => row.counts)),
    foldedSidos: folded.map((from) => ({
      sido: from,
      openings: sum(rows.filter((row) => row.sidoId === from.codeValueId).map((row) => row.counts)).openings,
    })),
  };
}

export function regionCountTable(codes: readonly SidoCodeRecord[], rows: readonly RegionCountRecord[]): RegionCountTable {
  const known = new Set<bigint | null>(codes.map((code) => code.codeValueId));
  const folded = foldedSidoHosts(codes);
  const hostOf = (id: bigint | null) => id === null ? null : folded.get(id) ?? id;
  return {
    totals: sum(rows.map((row) => row.counts)),
    sidos: shownCodes(codes.filter((code) => !folded.has(code.codeValueId)), rows.map((row) => hostOf(row.sidoId)))
      .map((code) => sidoCounts(
        code,
        codes.filter((from) => folded.get(from.codeValueId) === code.codeValueId),
        rows.filter((row) => hostOf(row.sidoId) === code.codeValueId),
      )),
    unknownRegion: sum(rows.filter((row) => !known.has(row.sidoId)).map((row) => row.counts)),
  };
}

export class ReadNationalRegionCounts {
  constructor(private readonly reader: NationalBoardReader, private readonly clock: Clock) {}

  execute(): Effect.Effect<NationalRegionCounts, NationalBoardUnavailable> {
    const { day, window } = nationalDay(this.clock);
    return readNational(() => this.reader.inSnapshot(async (snapshot) => {
      const table = regionCountTable(await snapshot.regionCodes(window.asOf), await snapshot.regionCounts(window));
      // 전국 개찰 예정 수(`getIntakeOpenings`)와 같은 창이다. 오늘은 이미 세었으므로 내일부터 본다.
      const lookahead = window.from.add({ hours: 24 * (INTAKE_OPENINGS_LOOKAHEAD_DAYS + 1) });
      const next = table.totals.openings > 0 ? null : await snapshot.nextOpening(window.until, lookahead);
      return {
        ...table,
        day,
        window,
        builds: snapshot.builds,
        roundSummary: snapshot.roundSummary,
        nextOpening: next === null ? null : { day: kstDateOf(next.dayStart), openings: next.openings },
      };
    }));
  }
}
