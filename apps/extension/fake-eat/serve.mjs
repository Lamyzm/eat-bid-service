/** @module 책임: 확장 빌드 산출물의 연습 화면(가짜 eaT)을 127.0.0.1에서만 내주는 정적 서버를 소유한다. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const port = Number.parseInt(process.env.EATBID_FAKE_EAT_PORT ?? "4611", 10);
// 크롬에 싣는 폴더와 같은 곳에서 내준다. 끝에 구분자를 붙여 이름이 비슷한 옆 폴더를 산출물로 보지 않는다.
const outputRoot = path.join(path.resolve(process.env.EATBID_EXTENSION_DIR ?? fileURLToPath(new URL("../.output/chrome-mv3", import.meta.url))), path.sep);
const CONTENT_TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };

/**
 * 확장 안의 연습 화면과 같은 파일을 http로도 내준다. content script는 chrome-extension:// 페이지에 들어가지 못하므로
 * eaT 화면에서 도는 기능은 이 주소로 시험한다. 진짜 eaT로 이어질 길을 만들지 않으려고 프록시·리다이렉트를 두지 않고,
 * 산출물 폴더 밖 경로와 연습 화면에 쓰이지 않는 파일 종류는 404로 둔다.
 */
const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/health") {
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("ok");
    return;
  }
  // `/eat/start`는 확장이 쓸 eaT 탭이 없을 때 여는 첫 화면이다(ADR 0143). 같은 파일이 주소를 보고 첫 화면으로 뜬다.
  const relative = url.pathname === "/eat/detail" || url.pathname === "/eat/start" ? "practice.html" : url.pathname.slice(1);
  const file = path.resolve(outputRoot, relative);
  const type = CONTENT_TYPES[path.extname(file)];
  if (!file.startsWith(outputRoot) || type === undefined) {
    response.writeHead(404).end();
    return;
  }
  try {
    response.writeHead(200, { "content-type": type }).end(await readFile(file));
  } catch {
    response.writeHead(404).end();
  }
});

server.listen(port, "127.0.0.1", () => console.log(`연습 화면이 http://127.0.0.1:${port}/eat/detail 에서 열렸습니다.`));
