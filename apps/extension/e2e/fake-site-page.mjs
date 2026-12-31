/**
 * @module 책임: 사이트가 확장에 말을 거는 자리(`eaT에서 열기`)를 흉내 낸 페이지를 소유한다. 시험(`open-notice.spec.ts`)과 손으로 눌러 보는
 * 실행기(`open-fake.mjs`)가 같은 페이지를 누른다. 공고 id는 가짜 eaT(`src/entrypoints/practice/main.ts`)의 가짜 공고와 맞춘다.
 */
import { EXTENSION_ORIGIN } from "../scripts/extension-identity.mjs";

const extensionId = new URL(EXTENSION_ORIGIN).host;
const ASKS = [
  ["presence", "확장이 있는지 묻기", { type: "eatbid:presence" }],
  ["open-a", "공고 가 열기", { type: "eatbid:open-notice", externalBidId: "900000000001" }],
  ["open-b", "공고 나 열기", { type: "eatbid:open-notice", externalBidId: "900000000002" }],
  ["open-missing", "eaT에 없는 공고 열기", { type: "eatbid:open-notice", externalBidId: "900000000099" }],
  ["open-wrong", "공고번호를 id로 보내기", { type: "eatbid:open-notice", externalBidId: "E261204-702470-0" }],
];

export const FAKE_SITE_OPEN_PAGE = `<!doctype html><meta charset="utf-8"><title>사이트의 eaT에서 열기</title>
<body style="font:15px sans-serif;line-height:2.2;padding:16px">
<h1 style="font-size:18px">사이트에서 확장에 거는 말</h1>
<p>${ASKS.map(([name, label]) => `<button data-testid="${name}">${label}</button>`).join(" ")}</p>
<p>확장의 답</p><ol data-testid="replies"></ol>
<script>
  const asks = ${JSON.stringify(Object.fromEntries(ASKS.map(([name, , message]) => [name, message])))};
  document.addEventListener("click", async (event) => {
    const message = asks[event.target.dataset?.testid];
    if (message === undefined) return;
    const row = document.querySelector("ol").appendChild(document.createElement("li"));
    row.textContent = "기다리는 중";
    const started = performance.now();
    const reply = await chrome.runtime.sendMessage("${extensionId}", message).catch((error) => ({ error: error.message }));
    row.textContent = JSON.stringify(reply);
    row.title = Math.round(performance.now() - started) + "ms";
  });
</script></body>`;
