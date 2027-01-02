/**
 * @module 책임: RSC가 업체 한 곳의 투찰 기록을 읽는다(ADR 0163). 로그인을 묻지 않는 조회라 쿠키를 싣지 않는다.
 *
 * `use cache`에 두지 않는다. 운영자가 링크를 끄면 곧바로 닫혀야 하는데 캐시에 남은 기록이 대신 열린다. 한 요청 안에서 제목과 화면이 함께 읽는 것만 React
 * `cache`로 한 번에 묶는다.
 */
import 'server-only';

import { cache } from 'react';

import { serverRequest } from '../_transport/server-request.server';
import { getFirmRecordWith, type FirmRecordRead } from './get-firm-record';

export type { FirmRecordRead };

export const getFirmRecordFromServer = cache(
  (token: string): Promise<FirmRecordRead> => getFirmRecordWith(serverRequest, token)
);
