/**
 * @module 책임: 브라우저 시험이 띄우는 프로세스의 시계를 일정한 만큼 옮긴다(#1597). 옮길 양은 환경 값 하나로 받고, 이 파일을 먼저 읽는 프로세스(`bun --preload`, `node --import`)에
 * 그 자리에서 적용한다. 언제로 옮길지와 어느 프로세스에 넣을지는 `test-clock.ts`가 정한다. 제품 코드는 이 파일을 모른다.
 */

/** 옮길 양(ms)을 넘기는 환경 값이다. */
export const CLOCK_SHIFT_VARIABLE = 'EATBID_E2E_CLOCK_SHIFT_MS';

/**
 * 멈춘 시계가 아니라 흐르는 시계다. 기다림과 타이머, 두 시각의 차이는 그대로고 '지금'만 달라진다.
 *
 * 브라우저 화면에도 글로 옮겨 넣으므로(`addInitScript`) 이 함수 밖의 것을 쓰지 않는다.
 *
 * @param {number} milliseconds 더할 양이다. 지난 시각으로 옮기면 음수다.
 */
export function shiftClock(milliseconds) {
  const RealDate = Date;
  const realNow = RealDate.now;
  RealDate.now = () => realNow() + milliseconds;
  const ShiftedDate = new Proxy(RealDate, {
    construct: (target, values, newTarget) =>
      Reflect.construct(target, values.length === 0 ? [target.now()] : values, newTarget),
    apply: (target) => new target(target.now()).toString()
  });
  RealDate.prototype.constructor = ShiftedDate;
  globalThis.Date = ShiftedDate;

  // Next는 캐시의 나이를 `performance.timeOrigin + performance.now()`로 센다. `Date`와 어긋나면 갓 만든 것이 낡은 것이 된다.
  Object.defineProperty(performance, 'timeOrigin', {
    configurable: true,
    value: performance.timeOrigin + milliseconds
  });

  // `temporal-polyfill`은 `Date.now`를 읽지만, 엔진에 Temporal이 있으면 그것을 그대로 내준다.
  const now = globalThis.Temporal?.Now;
  if (now === undefined) return;
  const realInstant = now.instant.bind(now);
  const realZoned = now.zonedDateTimeISO.bind(now);
  const zoned = (...timeZone) => realZoned(...timeZone).add({ milliseconds });
  Object.assign(now, {
    instant: () => realInstant().add({ milliseconds }),
    zonedDateTimeISO: zoned,
    plainDateTimeISO: (...timeZone) => zoned(...timeZone).toPlainDateTime(),
    plainDateISO: (...timeZone) => zoned(...timeZone).toPlainDate(),
    plainTimeISO: (...timeZone) => zoned(...timeZone).toPlainTime()
  });
}

const milliseconds = Number(process.env[CLOCK_SHIFT_VARIABLE] ?? 0);
if (!Number.isSafeInteger(milliseconds))
  throw new Error(`${CLOCK_SHIFT_VARIABLE}는 밀리초 정수여야 한다`);
if (milliseconds !== 0) shiftClock(milliseconds);
