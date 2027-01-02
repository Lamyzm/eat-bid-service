/** @module 책임: 운영자가 업체 한 곳에 하는 명령(전화하지 않을 업체 표시, 출처별 전화번호 적기·지우기·고르기)을 요청 함수 하나에 묶는다(#712·#1685). */
import type { SetOperatorFirmDeclineCommand } from '@eatbid/contracts/api/v1/operator';

import type { ContractRequest } from '../_transport/request-contract';
import {
  chooseOperatorFirmPhoneWith,
  removeOperatorFirmPhoneWith,
  saveOperatorFirmPhoneWith,
  type FirmPhoneSourceInput,
  type SaveFirmPhoneInput
} from './firm-phones';
import { setOperatorFirmDeclineWith } from './firm-sales';

export function operatorFirmCommands(request: ContractRequest) {
  return {
    /** 전화하지 않을 업체로 표시하거나 표시를 푼다. 표시하면 서버가 같은 거래로 다시 연락할 날을 비운다. */
    setOperatorFirmDecline: (supplierPartyId: string, command: SetOperatorFirmDeclineCommand) =>
      setOperatorFirmDeclineWith(request, { supplierPartyId, command }),
    /** 운영자가 찾은 번호를 그 출처의 칸에 적는다. 정본 꼴(`phoneNumberInputSchema`로 맞춘 값)만 보낸다. */
    saveOperatorFirmPhone: (input: SaveFirmPhoneInput) => saveOperatorFirmPhoneWith(request, input),
    removeOperatorFirmPhone: (input: FirmPhoneSourceInput) =>
      removeOperatorFirmPhoneWith(request, input),
    /** 전화에 쓸 번호를 고른다. 업체마다 하나다. */
    chooseOperatorFirmPhone: (input: FirmPhoneSourceInput) =>
      chooseOperatorFirmPhoneWith(request, input)
  };
}
