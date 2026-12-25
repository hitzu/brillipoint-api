import { calculateQuote, QuoteLineInput } from './calculate-quote';

const line = (
  unitPrice: number | null,
  extra: Partial<QuoteLineInput> = {},
): QuoteLineInput => ({ quantity: 1, unitPrice, ...extra });

const percent = (value: number) => ({ type: 'percent' as const, value });
const amount = (value: number) => ({ type: 'amount' as const, value });

const photobooth = (extra: Partial<QuoteLineInput> = {}) => line(2900, extra);
const album = () => line(250);
const keychains = (extra: Partial<QuoteLineInput> = {}) =>
  line(20, { quantity: 50, ...extra });
const combo = () => [photobooth(), album(), keychains()];

describe('calculateQuote', () => {
  it('adds quantities times negotiated prices', () => {
    expect(calculateQuote({ lines: combo() })).toMatchObject({
      initial: 4150,
      savings: 0,
      total: 4150,
      complete: true,
      warnings: [],
    });
    expect(
      calculateQuote({ lines: [line(3200), album(), keychains()] }).total,
    ).toBe(4450);
  });

  it('applies successive discounts over the remaining negotiated amount', () => {
    const result = calculateQuote({
      lines: [line(3500, { discounts: [percent(10), percent(15)] })],
    });

    expect(result.lines[0].discounts).toEqual([350, 472.5]);
    expect(result).toMatchObject({
      initial: 3500,
      savings: 822.5,
      total: 2677.5,
    });
  });

  it('compounds two percentages differently from their sum', () => {
    const total = (discounts: ReturnType<typeof percent>[]) =>
      calculateQuote({ lines: [photobooth({ discounts })] }).total;

    expect(total([percent(10), percent(15)])).toBe(2218.5);
    expect(total([percent(25)])).toBe(2175);
  });

  it('adds nothing for a fully gifted service', () => {
    const result = calculateQuote({
      lines: [
        photobooth({ discounts: [percent(10)] }),
        album(),
        keychains(),
        line(800, { giftUnits: 1 }),
      ],
    });

    expect(result.lines[3]).toMatchObject({
      initial: 800,
      gift: 800,
      total: 0,
    });
    expect(result.total).toBe(3860);
  });

  it('applies line discounts before global ones', () => {
    const lines = [
      photobooth({ discounts: [amount(290)] }),
      album(),
      keychains({ discounts: [amount(200)] }),
    ];

    expect(calculateQuote({ lines }).total).toBe(3660);
    const result = calculateQuote({ lines, discounts: [percent(10)] });
    expect(result.discounts).toEqual([366]);
    expect(result.total).toBe(3294);
  });

  it('keeps a fixed final-price discount when items are added later', () => {
    const lines = [
      photobooth({ discounts: [amount(290)] }),
      album(),
      keychains({ discounts: [amount(200)] }),
    ];

    expect(calculateQuote({ lines, discounts: [amount(160)] }).total).toBe(
      3500,
    );
    expect(
      calculateQuote({
        lines: [...lines, line(250)],
        discounts: [amount(160)],
      }).total,
    ).toBe(3750);
  });

  it('charges only the units that are not gifted', () => {
    const result = calculateQuote({ lines: [keychains({ giftUnits: 10 })] });

    expect(result.lines[0]).toMatchObject({
      initial: 1000,
      gift: 200,
      total: 800,
    });
  });

  it('applies gifts before discounts within a line', () => {
    const result = calculateQuote({
      lines: [keychains({ giftUnits: 10, discounts: [percent(10)] })],
    });

    expect(result.total).toBe(720);
  });

  it('rounds each discount half up before applying the next', () => {
    const result = calculateQuote({
      lines: [line(1299.9, { discounts: [percent(15)] })],
    });

    expect(result.lines[0].discounts).toEqual([194.99]);
    expect(result.total).toBe(1104.91);
  });

  it('rounds only the discount, not the captured value', () => {
    const discountOf = (
      price: number,
      discount: ReturnType<typeof amount | typeof percent>,
    ) =>
      calculateQuote({ lines: [line(price, { discounts: [discount] })] })
        .lines[0].discounts[0];

    expect(discountOf(3000, percent(33.333))).toBe(999.99);
    expect(discountOf(100, amount(1.005))).toBe(1.01);
  });

  it('caps a discount to the available amount and warns', () => {
    const result = calculateQuote({
      lines: [
        keychains({ quantity: 5, discounts: [amount(200)] }),
        photobooth(),
      ],
    });

    expect(result.lines[0]).toMatchObject({ discounts: [100], total: 0 });
    expect(result.total).toBe(2900);
    expect(result.warnings).toEqual([
      { code: 'DISCOUNT_CAPPED', line: 0, discount: 0 },
    ]);
  });

  it('caps a global discount without going negative', () => {
    const result = calculateQuote({
      lines: [album()],
      discounts: [amount(300)],
    });

    expect(result).toMatchObject({ discounts: [250], total: 0 });
    expect(result.warnings).toEqual([{ code: 'DISCOUNT_CAPPED', discount: 0 }]);
  });

  it('caps gifted units to the quantity and warns', () => {
    const result = calculateQuote({
      lines: [keychains({ quantity: 5, giftUnits: 10 })],
    });

    expect(result.total).toBe(0);
    expect(result.warnings).toEqual([{ code: 'GIFT_CAPPED', line: 0 }]);
  });

  it('marks the total as incomplete while a price is missing', () => {
    const result = calculateQuote({ lines: [photobooth(), line(null)] });

    expect(result.lines[1]).toMatchObject({ initial: null, total: null });
    expect(result).toMatchObject({ total: 2900, complete: false });
    expect(result.warnings).toEqual([{ code: 'PRICE_MISSING', line: 1 }]);
  });
});
