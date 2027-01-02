/**
 * @module 책임: `가금류, 경남 김해시`처럼 이은 사실 사이의 쉼표를 그린다. 뒤의 사실이 다음 줄로 내려가면 쉼표가 보이지 않아 줄 끝에 홀로 남지 않는다. 줄을 감싸는 문단에
 * `data-comma-line`을 적는다.
 */
import './comma.css';

/** 뒤 사실의 맨 앞에 둔다. */
export const Comma = () => <i data-slot='comma'>, </i>;
