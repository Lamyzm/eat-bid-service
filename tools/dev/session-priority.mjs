/**
 * @module 책임: 지금 Claude 세션의 프로세스를 낮은 우선순위로 바꿔, 그 세션이 띄우는 명령이 사용자가 쓰는 프로그램에 CPU를 양보하게 한다(#1297).
 *
 * 대상은 `CLAUDE_PID` 하나다. Claude Code가 hook을 띄울 때 자기 PID를 넣어 주므로 이름이 같은 앱 본체나 다른 세션을 찾아다니지
 * 않는다. 자식은 부모의 낮은 우선순위를 물려받아 이 뒤에 부르는 검사·빌드·계산에 모두 적용된다.
 */
import os from "node:os";

const LOWERED = os.constants.priority.PRIORITY_BELOW_NORMAL;

/**
 * 낮췄거나 이미 낮으면 true다. 세션을 찾지 못했거나 권한이 없으면 던지지 않고 false를 낸다 — 세션 시작을 막을 일이 아니다.
 * 사용자가 더 낮춰 둔 것은 올리지 않는다(값이 클수록 우선순위가 낮다).
 */
export function lowerSessionPriority({ pid = Number(process.env.CLAUDE_PID), get = os.getPriority, set = os.setPriority } = {}) {
  // 0은 "부른 프로세스 자신"이라는 뜻이라 빈 환경 변수가 0이 되면 엉뚱한 것을 낮추고 성공했다고 답한다.
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    if (get(pid) < LOWERED) set(pid, LOWERED);
    return get(pid) >= LOWERED;
  } catch {
    return false;
  }
}
