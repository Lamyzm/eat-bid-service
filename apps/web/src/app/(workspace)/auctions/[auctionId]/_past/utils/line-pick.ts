/** @module 책임: 명단이나 그림에서 누른 업체가 그림의 어느 줄인지 찾아 켜거나 끈다. 처음부터 있는 줄이면 그 줄을, 없으면 업체를 더하거나 뺀다. */
import { lineKeyOf, type PastLine } from './past-lines';

/** 명단의 줄 하나다. 업체의 줄은 `party`를, eatbid 값의 줄은 `line`을 갖는다. */
export interface PickedName {
  readonly party: string | null;
  readonly line: string | null;
}

export interface NamePick {
  /** 켜진 줄의 표지 색이다. 꺼졌으면 null이다. */
  readonly swatchOf: (row: PickedName) => string | null;
  readonly flip: (row: PickedName & { readonly name: string }) => void;
}

export interface LineActions {
  readonly showLine: (key: string, on: boolean) => void;
  readonly flipFirm: (party: string, name: string) => void;
}

export function flipParty(
  lines: readonly PastLine[],
  ownParty: string | null,
  { showLine, flipFirm }: LineActions,
  party: string,
  name: string
): void {
  const key = lineKeyOf(lines, party, ownParty);
  const line = lines.find((each) => each.key === key);
  if (line === undefined) flipFirm(party, name);
  else showLine(line.key, !line.on);
}

export function namePick(
  lines: readonly PastLine[],
  ownParty: string | null,
  actions: LineActions
): NamePick {
  const lineOf = ({ party, line: key }: PickedName) =>
    lines.find((line) =>
      key === null
        ? line.key === lineKeyOf(lines, party ?? '', ownParty) || line.added?.party === party
        : line.key === key
    );
  return {
    swatchOf: (row) => {
      const found = lineOf(row);
      return found?.on === true ? found.look.swatch : null;
    },
    flip: ({ party, line, name }) => {
      if (party !== null) return flipParty(lines, ownParty, actions, party, name);
      const found = lineOf({ party: null, line });
      if (found !== undefined) actions.showLine(found.key, !found.on);
    }
  };
}
