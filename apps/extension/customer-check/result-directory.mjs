/** @module 책임: 점검 결과를 두는 저장소 밖의 폴더와, 지금 열려 있는 점검이 어느 폴더를 쓰는지를 소유한다. 결과에는 업체 이름과 번호가 들어가 저장소에 둘 수 없다. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = () => process.env.EATBID_CUSTOMER_CHECK_DIR ?? "F:/eatbid-local/customer-check";
const openMark = () => path.join(root(), "open.json");

/** `<날짜>/<시각>` 폴더를 만든다. 둘 다 한국 시각이다. */
export async function newResultDirectory() {
  const [date, time] = new Date().toLocaleString("sv-SE", { timeZone: "Asia/Seoul" }).split(" ");
  const directory = path.join(root(), date, time.replaceAll(":", ""));
  await mkdir(directory, { recursive: true });
  return { directory, startedAt: `${date} ${time}` };
}

export const markOpen = (directory) => writeFile(openMark(), JSON.stringify({ directory }));
export const clearOpen = () => rm(openMark(), { force: true });

/** 지금 열려 있는 점검의 폴더다. 열린 점검이 없으면 null이다. */
export async function openDirectory() {
  const text = await readFile(openMark(), "utf8").catch(() => null);
  return text === null ? null : JSON.parse(text).directory;
}
