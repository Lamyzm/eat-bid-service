/** @module 책임: 명단이나 그림에서 업체를 누르면 그 업체의 줄을 켜고 끈다. 처음부터 있는 줄이면 그 줄을, 없으면 업체를 더하거나 뺀다. */
'use client';

import { useCallback, useMemo } from 'react';

import type { NamePick } from '../components/past-names';
import { lineKeyOf, type PastLine } from '../utils/past-lines';
import type { PastPicks } from './use-past-view';

export function useLinePick(
  lines: readonly PastLine[],
  ownParty: string | null,
  { showLine, flipFirm }: Pick<PastPicks, 'showLine' | 'flipFirm'>
) {
  const flipParty = useCallback(
    (party: string, name: string) => {
      const key = lineKeyOf(lines, party, ownParty);
      const line = lines.find((each) => each.key === key);
      if (line === undefined) flipFirm(party, name);
      else showLine(line.key, !line.on);
    },
    [lines, ownParty, flipFirm, showLine]
  );
  const pick = useMemo((): NamePick => {
    const lineOf = (party: string | null, key: string | null) =>
      lines.find((line) =>
        key === null
          ? line.key === lineKeyOf(lines, party ?? '', ownParty) || line.added?.party === party
          : line.key === key
      );
    return {
      swatchOf: ({ party, line }) => {
        const found = lineOf(party, line);
        return found?.on === true ? found.look.swatch : null;
      },
      flip: ({ party, line, name }) => {
        if (party !== null) return flipParty(party, name);
        const found = lineOf(null, line);
        if (found !== undefined) showLine(found.key, !found.on);
      }
    };
  }, [lines, ownParty, flipParty, showLine]);
  return { pick, flipParty };
}
