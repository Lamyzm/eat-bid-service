/** @module 책임: 열린 시험대에서 고객이 볼 화면과 확장을 차례로 보고, 센 것과 확인할 것을 한 결과로 모은다. */
import path from "node:path";

import { choosePairs, compareAnswers, countLists, measureValues, modelNamesIn, noticesInSeat } from "./count.mjs";
import { readAccount, readDetailCell, readOpenNotices, readValues, resolveSeat } from "./facts.mjs";
import { findProblems } from "./problems.mjs";
import { lookAtScreen } from "./screens.mjs";
import { openSiteReader } from "./site-reader.mjs";

const WORK = { name: "넣을 공고", path: "/work", file: "02-work.png" };
/** 고객 메뉴의 나머지 화면이다. */
const SCREENS = [
  { name: "홈", path: "/home", file: "01-home.png" },
  { name: "결과", path: "/results", file: "05-results.png" },
  { name: "내 지역 낙찰", path: "/results/others", file: "06-results-others.png" },
  { name: "전국 개찰", path: "/openings", file: "07-openings.png" },
  { name: "사업장", path: "/account", file: "08-account.png" },
  { name: "확장 설치", path: "/extension", file: "09-extension.png" },
  { name: "도움말", path: "/help", file: "10-help.png" },
];

/** 넣을 공고를 처음 열었을 때 목록에 선 공고 id다. 화면의 차례다. */
const shownNoticeIds = (page) => page.locator('#main-content [data-slot="notice-row"] [data-notice]').evaluateAll((buttons) => buttons.map((button) => button.dataset.notice));

/** 확장 패널을 열어 그 사업장에 보이는 답을 읽고, 목록과 공고 상세의 답과 견준다. `notice`는 가짜 eaT에 띄울 공고다. */
async function checkPair({ bench, read, values, directory }, { notice, business, file, fills }) {
  const label = `${notice.school}, ${business.name}`;
  if (notice.bidNo === null || notice.baseAmount === null) return { label, skipped: "공고번호나 기초금액을 아직 모릅니다" };
  const eatNotice = { firmName: business.name, businessNumber: business.number, bidNo: notice.bidNo, baseAmount: notice.baseAmount };
  const opened = await bench.openNotice(eatNotice);
  try {
    const panel = await opened.read();
    const complete = await opened.photograph(path.join(directory, file));
    const list = values.get(notice.id).businesses.find(({ businessId }) => businessId === business.id)?.cell;
    const detail = await readDetailCell(read, { auctionId: notice.id, businessId: business.id });
    const fill = fills && panel.won !== null ? { won: panel.won.replace("원", ""), ...(await opened.fill()) } : null;
    return { label, auctionId: notice.id, businessId: business.id, eatNotice, file, complete, ...compareAnswers({ list, detail, panel }), fill };
  } catch (error) {
    return { label, skipped: error instanceof Error ? error.message.split("\n")[0] : String(error) };
  } finally {
    await opened.close();
  }
}

/**
 * @param {Awaited<ReturnType<typeof import("../e2e/trial-bench.mjs").openTrialBench>>} bench
 * @param {{ siteOrigin: string, directory: string, businessNumbers: readonly string[], areas: readonly string[], items: readonly string[], pairs: number }} request
 */
export async function checkCustomer(bench, { siteOrigin, directory, businessNumbers, areas, items, pairs: limit }) {
  const { read, close } = await openSiteReader(bench.context, siteOrigin);
  const businesses = await readAccount(read, businessNumbers);
  const look = async (screen) => {
    await bench.keepSignedIn();
    const { text, ...seen } = await lookAtScreen(bench.context, { siteOrigin, directory, ...screen });
    return { ...seen, models: modelNamesIn(text) };
  };

  const { collected: shownIds, ...work } = await look({ ...WORK, collect: shownNoticeIds });
  const notices = await readOpenNotices(read);
  const seat = resolveSeat(notices, { areas, items });
  const values = await readValues(read, [...new Set([...shownIds, ...noticesInSeat(notices, seat).map(({ id }) => id)])]);
  const lists = countLists({ shownIds, notices, values, seat });

  const chosen = choosePairs({ shownIds: shownIds.filter((id) => notices.has(id)), values, limit });
  const pairs = [];
  for (const [index, { auctionId, businessId }] of chosen.entries()) {
    const business = businesses.find(({ id }) => id === businessId);
    pairs.push(await checkPair({ bench, read, values, directory }, { notice: notices.get(auctionId), business, file: `panel-${String(index + 1).padStart(2, "0")}.png`, fills: pairs.every(({ fill }) => !fill) }));
  }

  const details = [
    { name: "공고 상세(값 있음)", id: shownIds.find((id) => values.get(id)?.businesses.some(({ cell }) => cell.state === "value")), file: "03-detail-value.png" },
    { name: "공고 상세(값 없음)", id: shownIds.find((id) => values.get(id)?.businesses.every(({ cell }) => cell.state !== "value")), file: "04-detail-no-value.png" },
  ].filter(({ id }) => id !== undefined).map(({ id, ...screen }) => ({ ...screen, path: `/auctions/${id}` }));
  const screens = [work];
  for (const screen of [...details, ...SCREENS]) screens.push(await look(screen));
  screens.sort((left, right) => left.file.localeCompare(right.file));
  await close();

  const measured = measureValues(values);
  const fill = pairs.find((pair) => pair.fill)?.fill ?? null;
  // 이어서 눌러 볼 공고는 방금 확장으로 열린 것이어야 한다.
  const opened = pairs.find(({ skipped }) => skipped === undefined);
  return {
    seatName: `${areas.join(", ")} ${items.join(", ")}`,
    businessCount: businesses.length,
    lists,
    values: measured,
    pairs,
    screens,
    problems: findProblems({ lists, values: measured, pairs, fill, screens, outsideRequests: bench.outsideRequests }),
    noticeToOpen: opened?.eatNotice ?? null,
  };
}
