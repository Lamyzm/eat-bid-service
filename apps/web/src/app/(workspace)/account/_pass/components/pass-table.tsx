/** @module 책임: 이용권이 있을 때와 없을 때 보이는 것을 표로 견준다. */
import { Icons } from '@/shared/ui/icons';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { SheetTable } from '@/shared/ui/expand-board/sheet-table';

/** 서버 guard가 이용권으로 지키는 것(`withoutPass: false`)과 로그인만으로 보는 것이다. */
const ITEMS = [
  { name: '앞으로 넣을 공고의 eatbid 값', withoutPass: false },
  { name: 'eaT 화면 옆 eatbid 값', withoutPass: false },
  { name: '업체별 공고 기록과 차트', withoutPass: false },
  { name: '지난 공고의 eatbid 값', withoutPass: true },
  { name: '내 결과와 개찰 명단', withoutPass: true },
  { name: '넣을 공고 목록', withoutPass: true },
  { name: '업체 검색과 낙찰 건수', withoutPass: true }
] as const;

export function PassTable() {
  return (
    <SheetTable aria-label='이용권이 있을 때와 없을 때'>
      <TableHeader>
        <TableRow>
          <TableHead scope='col'>
            <span className='sr-only'>보는 것</span>
          </TableHead>
          <TableHead scope='col'>이용권 없음</TableHead>
          <TableHead scope='col'>이용 중</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ITEMS.map(({ name, withoutPass }) => (
          <TableRow key={name}>
            <TableHead scope='row' className='font-semibold whitespace-normal'>
              {name}
            </TableHead>
            <TableCell>{withoutPass ? <Seen /> : <Unseen />}</TableCell>
            <TableCell>
              <Seen />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </SheetTable>
  );
}

function Seen() {
  return (
    <>
      <Icons.check aria-hidden className='ml-auto size-5 text-brand' strokeWidth={2.6} />
      <span className='sr-only'>보임</span>
    </>
  );
}

function Unseen() {
  return (
    <>
      <span aria-hidden className='text-ink-3'>
        –
      </span>
      <span className='sr-only'>안 보임</span>
    </>
  );
}
