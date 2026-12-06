/**
 * @module 책임: eaT 화면이 보이는 공고번호-차수(`ELCTRN_BID_NO`) 표기의 wire 형태와, 사람이 옮겨 적은 표기를 그 형태로 맞추는 일만 소유한다.
 *
 * 이 값은 eaT가 화면에 내는 표시 코드다. 정체성은 우리 숫자 id(`auctionAttemptId`)이고, 이 표기는 eaT 화면에서 읽은 공고를
 * 우리 공고와 맞추는 조회 키로만 쓴다(AGENTS 2). 차수 접미사를 재입찰 관계로 읽지 않는다(AGENTS 4).
 */
import { z } from "zod";

/**
 * 원천 census(2026-09)에서 상세 `ds_info.ELCTRN_BID_NO`와 이력 `ETN_BID_NO`가 모두 `E` + 날짜 여섯 자리 + 일련 여섯 자리 + 차수
 * 꼴이었다(`E230913-178198-0`). 꼴을 넓혀 받으면 화면의 다른 글자를 공고번호로 잘못 읽은 값이 서버까지 가서 "없는 공고"로
 * 둔갑한다. 꼴이 바뀌면 이 정규식과 확장의 읽기가 함께 실패해 바로 드러난다.
 */
const EAT_BID_NUMBER = /^E[0-9]{6}-[0-9]{6}-[0-9]{1,3}$/;

export const eatBidNumberTextSchema = z.string()
  .min(16)
  .max(20)
  .regex(EAT_BID_NUMBER)
  .meta({
    id: "EatBidNumberText",
    description: "eaT display bid number with round suffix as shown on the eaT detail screen; a lookup key, never an identity.",
    example: "E261204-702470-0",
  });

/** 화면 글자에서 앞뒤 공백·줄바꿈을 걷고 꼴이 맞으면 그 표기를, 아니면 null을 낸다. 비슷한 글자를 고쳐 맞추지 않는다. */
export function readEatBidNumber(text: string): string | null {
  const trimmed = text.trim();
  return EAT_BID_NUMBER.test(trimmed) ? trimmed : null;
}
