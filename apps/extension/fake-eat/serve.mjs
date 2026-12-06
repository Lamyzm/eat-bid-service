/** @module 책임: 확장 e2e가 여는 가짜 eaT 페이지를 127.0.0.1에서만 내주는 정적 서버를 소유한다. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";

const port = Number.parseInt(process.env.EATBID_FAKE_EAT_PORT ?? "4611", 10);
const page = new URL("./index.html", import.meta.url);

// 진짜 eaT로 이어질 길을 만들지 않으려고 다른 경로는 모두 404로 둔다. 프록시나 리다이렉트를 두지 않는다.
const server = createServer(async (request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "text/plain; charset=utf-8" }).end("ok");
    return;
  }
  if (request.url === "/" || request.url?.startsWith("/eat/detail")) {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(await readFile(page));
    return;
  }
  response.writeHead(404).end();
});

server.listen(port, "127.0.0.1", () => console.log(`가짜 eaT가 http://127.0.0.1:${port} 에서 열렸습니다.`));
