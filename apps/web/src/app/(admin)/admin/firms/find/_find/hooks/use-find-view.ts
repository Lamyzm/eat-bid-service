/** @module 책임: 읽은 업체와 주소의 조건에서 화면이 그릴 것을 만든다. 수천 곳을 다시 세지 않게 바뀐 것만 다시 셈한다(#1676). */
'use client';

import { useMemo } from 'react';

import type { OperatorFirmListV1Response } from '@/api/operator';
import type { OperatorCallListV1Response } from '@/api/operator-calls';
import { areaNames } from '@/app/(admin)/admin/firms/_listed-firm/utils/place';
import type { FirmListSearch } from '@/app/(admin)/admin/firms/find/_utils/firm-list-search';

import { contactsOf } from '../utils/contacts';
import { bidAxis } from '../utils/dot-plot';
import { findView, groupingOf, type OccupiedPlaces } from '../utils/find-view';
import { firmRows } from '../utils/firm-rows';
import { countsRecommendable, reasonsOf } from '../utils/set-aside';

export function useFindView(
  response: OperatorFirmListV1Response,
  occupied: OccupiedPlaces,
  calls: OperatorCallListV1Response | null,
  phoneHolders: ReadonlySet<string> | null,
  search: FirmListSearch
) {
  // 통화 목록은 자주 다시 읽는다. 연락이 바뀌지 않았으면 업체 줄을 다시 만들지 않는다.
  const contacted = calls?.contactedFirms ?? null;
  const today = calls?.today ?? null;
  const contacts = useMemo(
    () => (contacted === null || today === null ? null : contactsOf(contacted, today)),
    [contacted, today]
  );
  const rows = useMemo(
    () => firmRows(response, contacts, phoneHolders),
    [response, contacts, phoneHolders]
  );
  const axis = useMemo(() => bidAxis(rows), [rows]);
  const names = useMemo(() => areaNames(response.areas), [response]);
  const view = useMemo(
    () =>
      findView({
        rows,
        grouping: groupingOf(response),
        reasons: reasonsOf(response),
        occupied,
        contactsRead: contacts !== null,
        phonesRead: phoneHolders !== null,
        recommendableCounted: countsRecommendable(response),
        search
      }),
    [rows, response, occupied, contacts, phoneHolders, search]
  );
  return { view, axis, names, today };
}
