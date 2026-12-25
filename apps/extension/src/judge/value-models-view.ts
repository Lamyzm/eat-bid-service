/**
 * @module 책임: 값 판의 `이번 달 선정` 줄과 모델 칸(접힌 칸의 모델마다 낙찰 건수, 펼친 면의 이름·설명·이 공고 값)이 보일 글을 서버의 값 모델 칸에서
 * 정한다(ADR 0124, #967 B안 §7 결정 3). 사이트 공고 상세 값 판과 같은 사전 글을 써서 두 화면이 같은 사실을 다른 말로 부르지 않게 한다.
 *
 * 목록은 고르는 자리가 아니다(사장님 결정 4). 줄 순서는 서버가 보낸 등록부 순서 그대로이고 순위로 바꾸지 않는다 — 1등을 맨 위로 올리면
 * 그 줄을 넣으라는 조언으로 읽힌다(AGENTS 8).
 */
import type { BusinessValueModelsWire } from '@eatbid/contracts/api/v1/me';
import {
  valueModelSelectionReasonText,
  valueModelsPanelBasisText,
  valueModelWords,
} from '@eatbid/state-words';

import { truncatedRate } from './eat-amount';

export interface PanelModelLine {
  readonly modelId: string;
  readonly name: string;
  /** 사전에 없는 새 모델이면 비어 있다. 그 줄은 설명 없이 그린다. */
  readonly description: string;
  /**
   * 이 공고에 그 모델이 낸 기초금액 대비 %다. 위 큰 값과 같은 규칙(eaT 칸 옆 표시처럼 셋째 자리 버림, 글자 그대로 자르기)이라 선정 모델 줄이
   * 큰 값과 같은 글자로 보인다. 못 냈으면 null이고 패널은 `–`로 그린다.
   */
  readonly percent: string | null;
  /** 접힌 칸에 보일 건수다(`12건`). 이 기간 기록이 없으면 `–`다. */
  readonly winsText: string;
  readonly selected: boolean;
}

export interface PanelModels {
  readonly selectedName: string;
  readonly reasonText: string;
  /** 접힌 칸의 이름이다(`모델 3개`). */
  readonly title: string;
  /** 어느 모델도 이 사업장 기록으로 센 낙찰이 없다. 건수 칸과 계산 설명을 두지 않는다. */
  readonly noRecord: boolean;
  /** 펼친 면의 첫 줄이다. 건수가 무엇을 센 것인지 말한다. 기록이 없으면 null이다. */
  readonly basisText: string | null;
  readonly lines: readonly PanelModelLine[];
}

export function panelModels(wire: BusinessValueModelsWire): PanelModels {
  const { selection } = wire;
  const noRecord = wire.models.every((line) => line.windowWins === null);
  return {
    selectedName: valueModelWords(selection.modelId).name,
    reasonText: valueModelSelectionReasonText({ selection, models: wire.models }),
    title: `모델 ${wire.models.length}개`,
    noRecord,
    basisText: noRecord ? null : valueModelsPanelBasisText(wire.windowAuctions),
    lines: wire.models.map((line) => {
      const words = valueModelWords(line.modelId);
      return {
        modelId: line.modelId,
        name: words.name,
        description: words.description,
        percent: line.value === null ? null : truncatedRate(line.value.baseRelativeRate.value) ?? line.value.baseRelativeRate.value,
        winsText: line.windowWins === null ? '–' : `${line.windowWins}건`,
        selected: line.modelId === selection.modelId,
      };
    }),
  };
}
