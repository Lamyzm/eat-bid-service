/**
 * @module 책임: 서버가 바깥 주소에 연결할 때 주소 하나를 얼마나 기다릴지 프로세스 전체에 한 번 정한다.
 */
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";

/**
 * Node 24는 이름 하나에 주소가 둘 이상이면 주소마다 250ms만 기다리고 다음 주소로 넘어간다. 운영에는 IPv6 길이 없어 IPv4가 그 안에
 * 답하지 않으면 남는 주소가 없고, Google 토큰 요청이 그대로 실패한다(#1450, nodejs/node#67375).
 *
 * 2.5초인 이유: 첫 SYN을 잃으면 커널이 1초 뒤에 다시 보내므로 그 답까지 기다린다. 더 늘리면 정말 닿지 않는 주소에 머무는 시간만
 * 길어진다. 주소가 여럿이어도 연결까지의 대기는 fetch(undici)의 10초 상한에서 끝난다.
 */
const CONNECT_ATTEMPT_MILLISECONDS = 2_500;

/** 연결을 만들기 전에 한 번 부른다. DB 연결처럼 주소가 하나인 곳은 이 값을 쓰지 않는다. */
export function configureOutboundConnect(): void {
  setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_MILLISECONDS);
}
