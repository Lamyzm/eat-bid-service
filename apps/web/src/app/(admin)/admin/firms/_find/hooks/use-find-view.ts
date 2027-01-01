/** @module 책임: 읽은 업체와 주소의 조건에서 화면이 그릴 것을 만든다. 수천 곳을 다시 세지 않게 바뀐 것만 다시 셈한다(#1676). */
'use client';

import { useMemo } from 'react';

import type { OperatorFirmListV1Response } from '@/api/operator';
import type { FirmListSearch } from '@/app/(admin)/admin/firms/_utils/firm-list-search';

import { bidAxis } from '../utils/dot-plot';
import { findView, groupingOf, reasonsOf, type OccupiedPlaces } from '../utils/find-view';
import { areaNames, firmRows } from '../utils/firm-rows';

export function useFindView(
  response: OperatorFirmListV1Response,
  occupied: OccupiedPlaces,
  search: FirmListSearch
) {
  const rows = useMemo(() => firmRows(response), [response]);
  const axis = useMemo(() => bidAxis(rows), [rows]);
  const names = useMemo(() => areaNames(response), [response]);
  const view = useMemo(
    () =>
      findView({
        rows,
        grouping: groupingOf(response),
        reasons: reasonsOf(response.rule),
        occupied,
        search
      }),
    [rows, response, occupied, search]
  );
  return { view, axis, names };
}
