import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const moduleUrl = pathToFileURL(`${import.meta.dir}/outbound-connect.ts`).href;

/**
 * 주소별 대기는 Node의 연결 코드가 정하므로 bun이 아니라 운영과 같은 Node 프로세스에서 본다. 이름 풀이는 운영에서 본 꼴(IPv4 하나와 길이
 * 없는 IPv6 하나)로 바꾸고, IPv4 연결을 늦춰 첫 SYN을 잃고 커널이 다시 보낸 때를 흉내 낸다.
 */
function fetchThroughSlowConnect(input: { readonly configured: boolean; readonly delay: number }): string {
  const script = `
    import dns from "node:dns";
    import http from "node:http";
    const { TCP } = process.binding("tcp_wrap");
    const connect = TCP.prototype.connect;
    TCP.prototype.connect = function (...args) {
      setTimeout(() => connect.apply(this, args), ${input.delay});
      return 0;
    };
    const unreachable = process.platform === "win32" ? -4062 : process.platform === "darwin" ? -51 : -101;
    TCP.prototype.connect6 = () => unreachable;
    dns.lookup = (_name, _options, callback) => callback(null, [
      { address: "127.0.0.1", family: 4 },
      { address: "2001:db8::1", family: 6 },
    ]);
    if (${input.configured}) (await import(${JSON.stringify(moduleUrl)})).configureOutboundConnect();
    const server = http.createServer((_request, response) => response.end("ok"));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const outcome = await fetch("http://token.test:" + server.address().port)
      .then((response) => response.text(), (error) => error.cause.constructor.name + " " + error.cause.code);
    process.stdout.write(outcome);
    process.exit(0);
  `;
  const run = spawnSync("node", ["--no-warnings", "--input-type=module", "-e", script], { encoding: "utf8", timeout: 20_000 });
  if (run.status !== 0) throw run.error ?? new Error(run.stderr);
  return run.stdout;
}

test("설정하지 않은 Node는 첫 연결이 1초 늦으면 운영에서 본 오류로 실패한다", () => {
  expect(fetchThroughSlowConnect({ configured: false, delay: 1_000 })).toBe("AggregateError ETIMEDOUT");
});

test("서버 설정에서는 첫 연결이 1초 늦어도 이어진다", () => {
  expect(fetchThroughSlowConnect({ configured: true, delay: 1_000 })).toBe("ok");
});

test("끝내 이어지지 않는 주소 하나는 정한 시간 안에 실패로 끝난다", () => {
  const started = performance.now();

  expect(fetchThroughSlowConnect({ configured: true, delay: 60_000 })).toBe("AggregateError ETIMEDOUT");
  // 2.5초 시도 하나에 프로세스 시작 시간을 넉넉히 더한 값이다.
  expect(performance.now() - started).toBeLessThan(10_000);
});
