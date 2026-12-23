// 이 진입점은 Web이 소비해도 안전한 개찰 하루 계약만 공개한다.
export { openingDayAuctionSchema, submittedAmountDeltasSchema, type OpeningDayAuctionWire } from "./opening-day.resource";
export { maxOpeningDayAuctions, openingDayV1ResponseSchema, type OpeningDayV1Response } from "./get-opening-day.response";
export { openingDayPathSchema, openingDayQuerySchema, openingDayV1OperationRegistry, openingDayV1Operations } from "./operations";
