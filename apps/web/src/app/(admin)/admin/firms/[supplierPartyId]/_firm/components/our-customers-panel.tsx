/**
 * @module 책임: 업체의 `우리 고객`(spec §3 — 세는 고객 가운데 이 업체를 사업장으로 가진 계정)을 고객마다 고객 화면 링크 한 줄로 그린다
 * (admin-ia spec §1.4). 우리 고객이 없으면 판 자체를 두지 않는다.
 */
import Link from 'next/link';

import type { OperatorFirmCustomer } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';

import { ourCustomerLine } from '../utils/present-firm';

interface OurCustomersPanelProps {
  readonly customers: readonly OperatorFirmCustomer[];
  readonly count: number;
}

export function OurCustomersPanel({ customers, count }: OurCustomersPanelProps) {
  if (count === 0) return null;
  const hidden = count - customers.length;
  return (
    <section aria-labelledby='firm-customers-title' className='rounded-panel bg-panel px-3.5 py-4'>
      <h2 id='firm-customers-title' className='mb-2 text-body font-bold'>
        우리 고객 <span className='font-normal text-ink-3 tabular-nums'>{count}</span>
      </h2>
      <ul className='grid gap-1.5 text-body'>
        {customers.map((customer) => {
          const line = ourCustomerLine(customer);
          return (
            <li key={line.workspaceId} className='flex flex-wrap gap-x-2 tabular-nums'>
              <Link
                href={buildCustomerRoute(line.workspaceId)}
                className='font-semibold text-brand-strong hover:underline'
              >
                {line.name}
              </Link>
              <span className='text-ink-3'>
                {[
                  `고객 ${line.workspaceId}`,
                  line.standing,
                  ...(line.expiry === null ? [] : [line.expiry])
                ].join(' · ')}
              </span>
            </li>
          );
        })}
      </ul>
      {hidden > 0 ? (
        <p className='mt-1.5 text-label text-ink-3 tabular-nums'>그 밖에 {hidden}명</p>
      ) : null}
    </section>
  );
}
