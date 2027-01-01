/**
 * @module 책임: 잴 서버 프로세스 안에서 이벤트 루프가 가장 길게 멈춘 시간과 일한 시간을 재어, 부모 프로세스가 물을 때마다 돌려준다(#1451).
 *
 * `node --import`로 먼저 읽힌다. 서버 코드는 이 파일을 모른다. 부모와는 IPC로만 말하므로 재는 일이 서버의 요청 수에 섞이지 않는다.
 */
import { monitorEventLoopDelay, performance } from "node:perf_hooks";

const delay = monitorEventLoopDelay({ resolution: 1 });
delay.enable();
let since = performance.eventLoopUtilization();

process.on("message", (message) => {
  if (message?.probe === "reset") {
    delay.reset();
    since = performance.eventLoopUtilization();
    process.send({ probe: "reset" });
  } else if (message?.probe === "read") {
    const used = performance.eventLoopUtilization(since);
    process.send({ probe: "read", longestStall: delay.max / 1e6, busy: used.active });
  }
});
