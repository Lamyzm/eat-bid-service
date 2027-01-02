/** @module 책임: 점검에 쓸 사실을 공개 API에서 모은다. 체험 계정이 준 사업자번호와 자리로 맞춰져 있는지 먼저 확인하고, 열린 공고와 사업장마다의 값을 읽는다. */
import { AUCTION_ITEM_ATOMS, auctionV1Operations, maxNoticeValueIds, meV1Operations, myAuctionV1Operations, myNoticeValuesV1Operations, myReadinessV1Operations, sessionV1Operations } from "@eatbid/contracts";
import { seatAreaCodeOf } from "@eatbid/domain";

const LIST_PAGE = 200;
const digitsOf = (text) => text.replaceAll(/\D/gu, "");

/** 계정이 점검할 수 있는 상태인지 본다. 아니면 무엇을 바꿔야 하는지 말하고 멈춘다. */
export async function readAccount(read, businessNumbers) {
  const session = await read(sessionV1Operations.getCurrentSession);
  if (session.state !== "active") throw new Error("체험 계정으로 로그인되지 않았습니다");
  const { businesses } = await read(meV1Operations.listMyBusinesses, { query: { include: "supplier-label" } });
  const wanted = new Set(businessNumbers.map(digitsOf));
  if (businesses.length !== wanted.size || businesses.some(({ businessNumber }) => !wanted.has(digitsOf(businessNumber)))) {
    throw new Error(`체험 계정에 등록된 사업자번호(${businesses.length}개)가 준 번호(${wanted.size}개)와 다릅니다. docs/operations/trial-account.md 2절대로 바꾼 뒤 다시 실행하세요`);
  }
  const { pass } = await read(myReadinessV1Operations.getMyReadiness);
  if (pass.state !== "active") throw new Error("체험 계정의 이용권이 끝났습니다. 값이 보이지 않아 점검할 수 없습니다");
  return businesses.map(({ businessId, businessNumber, supplierLabel }, index) => ({
    id: businessId,
    number: businessNumber,
    name: supplierLabel ?? `사업장 ${index + 1}`,
  }));
}

/** 열린 공고 전부다. 처음 목록에 빠진 공고까지 견주려면 전부 있어야 한다. */
export async function readOpenNotices(read) {
  const notices = new Map();
  let cursor;
  do {
    const page = await read(auctionV1Operations.listOpen, { path: {}, query: { state: "open", limit: LIST_PAGE, ...(cursor === undefined ? {} : { cursor }) } });
    for (const row of page.auctions) {
      notices.set(row.auctionAttemptId, {
        id: row.auctionAttemptId,
        bidNo: row.displayBidNo,
        school: row.organization?.label ?? "이름 모름",
        items: (row.itemLabel ?? "").split(",").map((item) => item.trim()).filter((item) => AUCTION_ITEM_ATOMS.includes(item)),
        eligibilityAreas: row.eligibilityAreas,
        baseAmount: row.baseAmount?.amount.split(".")[0] ?? null,
        floorRate: row.floorRate?.value ?? null,
        closesAt: row.closesAt,
      });
    }
    cursor = page.nextCursor ?? undefined;
  } while (cursor !== undefined);
  return notices;
}

/** 사람이 적은 지역과 품목을 자리의 지역 코드로 바꾼다. 이름 하나가 자리 지역 하나로 정해지지 않으면 멈춘다. */
export function resolveSeat(notices, { areas, items }) {
  const unknownItem = items.find((item) => !AUCTION_ITEM_ATOMS.includes(item));
  if (unknownItem !== undefined) throw new Error(`품목은 ${AUCTION_ITEM_ATOMS.join(", ")} 가운데 하나입니다: ${unknownItem}`);
  const known = new Map([...notices.values()].flatMap(({ eligibilityAreas }) => eligibilityAreas ?? []).map(({ code, label }) => [code, label ?? ""]));
  const areaCodes = areas.map((wanted) => {
    const same = [...known].filter(([, label]) => label === wanted);
    const found = same.length > 0 ? same : [...known].filter(([, label]) => label.split(/[\s/]/u).at(-1) === wanted);
    if (found.length === 1) {
      const seat = seatAreaCodeOf(found[0][0]);
      if (seat === null) throw new Error(`도 전체는 자리가 아닙니다. 시나 군으로 적으세요: ${wanted}`);
      return seat;
    }
    throw new Error(found.length === 0 ? `열린 공고에 이 지역이 없습니다: ${wanted}` : `지역이 하나로 정해지지 않습니다. 전체 이름으로 적으세요: ${found.map(([, label]) => label).join(", ")}`);
  });
  return { areaCodes: [...new Set(areaCodes)], items: new Set(items) };
}

/** 공고마다 사업장들의 값 칸이다. 넣을 공고 화면이 부르는 조회와 같다. */
export async function readValues(read, ids) {
  const values = new Map();
  for (let start = 0; start < ids.length; start += maxNoticeValueIds) {
    const { rows } = await read(myNoticeValuesV1Operations.getMyNoticeValues, { query: { ids: ids.slice(start, start + maxNoticeValueIds) } });
    for (const row of rows) values.set(row.auctionId, row);
  }
  return values;
}

/** 공고 상세 화면이 부르는 조회의 값 칸이다. 그 사이 개찰했거나 칸이 없으면 undefined다. */
export async function readDetailCell(read, { auctionId, businessId }) {
  const answer = await read(myAuctionV1Operations.getMyAuctionOutcome, { path: { auctionId }, query: { include: ["before-opening"] } });
  return answer.state === "opened" ? undefined : answer.beforeOpening?.rows.find((row) => row.businessId === businessId)?.eatbid;
}
