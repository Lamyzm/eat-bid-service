import { describe, expect, test } from "bun:test";

import { isSeatArea, opensInSeatAreas, seatAreaCodeOf, seatAreasOfNotice } from "./seat-area";
import cases from "./seat-area-cases.json";

const GWANGJU_DISTRICTS = ["18060", "18061", "18062", "18063", "18064"];
/** 자리로 고를 수 있는 지역의 표본이다. 서울, 부산, 대구, 인천, 광주, 경기와 경남의 시, 전남의 시군이다. */
const SEATS = ["01000", "02000", "03000", "04000", "05000", "08706", "08712", "15653", "15714", "18577", "18582"];

const opened = (...noticeAreaCodes: readonly string[]) => {
  const areas = seatAreasOfNotice(noticeAreaCodes, SEATS);
  return areas.kind === "known" ? areas.seatAreaCodes : areas.kind;
};

describe("참가제한지역 코드가 드는 자리 지역", () => {
  test("아홉 시도는 전체, 구, 군이 모두 시도 전체 자리 하나에 든다", () => {
    for (const sido of ["01", "02", "03", "04", "05", "06", "07", "16", "17"]) {
      expect(seatAreaCodeOf(`${sido}000`)).toBe(`${sido}000`);
      expect(seatAreaCodeOf(`${sido}718`)).toBe(`${sido}000`);
    }
  });

  test("전남광주의 다섯 구는 광주 자리 하나에 들고, 전남의 시군은 저마다 자리다", () => {
    expect(new Set(GWANGJU_DISTRICTS.map(seatAreaCodeOf))).toEqual(new Set(["05000"]));
    expect(["18570", "18582", "18591"].map(seatAreaCodeOf)).toEqual(["18570", "18582", "18591"]);
  });

  test("나머지 도의 시군구는 저마다 자리이고, 도 전체는 자리 하나가 아니다", () => {
    expect(["08706", "15653"].map(seatAreaCodeOf)).toEqual(["08706", "15653"]);
    expect(["08000", "12000", "13000", "15000", "18000"].map(seatAreaCodeOf)).toEqual([null, null, null, null, null]);
    // 자리로 고를 수 있는 것은 시군과 시도 하나가 자리 하나인 곳의 `전체`뿐이다.
    expect(["08706", "01000", "15000", "18060"].map(isSeatArea)).toEqual([true, true, false, false]);
  });

  test("다른 시도로 옮긴 옛 코드는 지금 시도의 자리에 든다", () => {
    expect(seatAreaCodeOf("14604")).toBe("03000");
    expect(seatAreaCodeOf("11718")).toBe("17000");
  });
});

describe("공고 하나가 열리는 자리 지역", () => {
  test("값 계산의 SQL과 함께 읽는 표본에서 지역 코드마다 열리는 자리가 같다", () => {
    // 같은 표본을 dataplane의 `test_learned_pick_seats.py`가 SQL로 푼다. 한쪽 규칙만 바뀌면 둘 가운데 하나가 실패한다.
    for (const [noticeAreaCode, seatAreaCodes] of Object.entries(cases.opensAt)) {
      expect([noticeAreaCode, seatAreasOfNotice([noticeAreaCode], cases.seatAreaCodes)])
        .toEqual([noticeAreaCode, { kind: "known", seatAreaCodes }]);
    }
  });

  test("서울, 부산, 대구, 인천의 구나 군만 적힌 공고는 그 시도 전체 자리에 열린다", () => {
    expect(opened("01005")).toEqual(["01000"]);
    expect(opened("02031", "02041")).toEqual(["02000"]);
    expect(opened("03042", "03043", "03719")).toEqual(["03000"]);
    expect(opened("04051")).toEqual(["04000"]);
  });

  test("광주 다섯 구가 함께 적힌 공고는 광주 자리 한 곳에만 열린다", () => {
    expect(opened(...GWANGJU_DISTRICTS)).toEqual(["05000"]);
  });

  test("도 전체 공고는 그 도의 모든 시군구 자리에 열리고 다른 도에는 열리지 않는다", () => {
    expect(opened("15000")).toEqual(["15653", "15714"]);
    expect(opened("08000", "15653")).toEqual(["08706", "08712", "15653"]);
  });

  test("전남광주 전체 공고는 광주와 전남 시군에, 옛 전남 전체 공고는 전남 시군에만 열린다", () => {
    expect(opened("18000")).toEqual(["05000", "18577", "18582"]);
    expect(opened("13000")).toEqual(["18577", "18582"]);
  });

  test("지역 코드가 없는 공고는 어디에도 안 열린 것이 아니라 모름이다", () => {
    expect(seatAreasOfNotice([], SEATS)).toEqual({ kind: "unknown" });
    expect(opensInSeatAreas([], SEATS)).toBe(false);
    // 코드는 있는데 자리 목록에 없는 지역이면 열리는 자리가 없는 것이다.
    expect(opened("14610")).toEqual([]);
  });
});
