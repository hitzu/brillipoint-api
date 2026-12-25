import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CalculateQuoteDto } from './calculate-quote.dto';

const errorsFor = (body: object) =>
  validate(plainToInstance(CalculateQuoteDto, body));

const validLine = { quantity: 50, unitPrice: 20 };

describe('CalculateQuoteDto', () => {
  it('accepts lines with a missing price, gifts and discounts', async () => {
    expect(
      await errorsFor({
        lines: [
          { quantity: 1, unitPrice: null },
          {
            ...validLine,
            giftUnits: 10,
            discounts: [{ type: 'percent', value: 12.5 }],
          },
        ],
        discounts: [{ type: 'amount', value: 160 }],
      }),
    ).toEqual([]);
  });

  it.each([
    ['no lines', {}],
    ['zero quantity', { lines: [{ ...validLine, quantity: 0 }] }],
    ['fractional quantity', { lines: [{ ...validLine, quantity: 1.5 }] }],
    ['omitted price', { lines: [{ quantity: 1 }] }],
    ['negative price', { lines: [{ ...validLine, unitPrice: -1 }] }],
    ['negative gift', { lines: [{ ...validLine, giftUnits: -1 }] }],
    [
      'unknown discount type',
      {
        lines: [{ ...validLine, discounts: [{ type: 'free', value: 1 }] }],
      },
    ],
    [
      'negative discount',
      { lines: [validLine], discounts: [{ type: 'amount', value: -1 }] },
    ],
  ])('rejects %s', async (_, body) => {
    expect((await errorsFor(body)).length).toBeGreaterThan(0);
  });
});
