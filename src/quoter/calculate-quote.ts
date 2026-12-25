export type AdjustmentType = 'percent' | 'amount';

export interface Adjustment {
  type: AdjustmentType;
  value: number;
}

export interface QuoteLineInput {
  quantity: number;
  unitPrice: number | null;
  giftUnits?: number;
  discounts?: Adjustment[];
}

export interface QuoteInput {
  lines: QuoteLineInput[];
  discounts?: Adjustment[];
}

export type QuoteWarning =
  | { code: 'PRICE_MISSING' | 'GIFT_CAPPED'; line: number }
  | { code: 'DISCOUNT_CAPPED'; line?: number; discount: number };

export interface QuoteLineResult {
  initial: number | null;
  gift: number;
  discounts: number[];
  total: number | null;
}

export interface QuoteResult {
  lines: QuoteLineResult[];
  discounts: number[];
  initial: number;
  savings: number;
  total: number;
  complete: boolean;
  warnings: QuoteWarning[];
}

// All arithmetic runs in integer cents so halves round up exactly.
// Drops float noise before rounding, so 1.005 is 101 cents and not 100.
const roundCents = (cents: number) => Math.round(Number(cents.toFixed(6)));
const toCents = (value: number) => roundCents(value * 100);
const fromCents = (cents: number) => cents / 100;

const applyDiscounts = (
  start: number,
  discounts: Adjustment[],
  onCapped: (index: number) => void,
) => {
  let balance = start;
  const applied = discounts.map(({ type, value }, index) => {
    const requested =
      type === 'percent' ? roundCents((balance * value) / 100) : toCents(value);
    if (requested > balance) {
      onCapped(index);
    }
    const discount = Math.min(requested, balance);
    balance -= discount;
    return fromCents(discount);
  });
  return { applied, balance };
};

export const calculateQuote = ({
  lines,
  discounts = [],
}: QuoteInput): QuoteResult => {
  const warnings: QuoteWarning[] = [];
  let initial = 0;
  let subtotal = 0;
  let complete = true;

  const results = lines.map((line, index): QuoteLineResult => {
    if (line.unitPrice === null) {
      complete = false;
      warnings.push({ code: 'PRICE_MISSING', line: index });
      return { initial: null, gift: 0, discounts: [], total: null };
    }

    const giftUnits = line.giftUnits ?? 0;
    if (giftUnits > line.quantity) {
      warnings.push({ code: 'GIFT_CAPPED', line: index });
    }
    const unit = toCents(line.unitPrice);
    const lineInitial = unit * line.quantity;
    const gift = unit * Math.min(giftUnits, line.quantity);
    const { applied, balance } = applyDiscounts(
      lineInitial - gift,
      line.discounts ?? [],
      (discount) =>
        warnings.push({ code: 'DISCOUNT_CAPPED', line: index, discount }),
    );
    initial += lineInitial;
    subtotal += balance;
    return {
      initial: fromCents(lineInitial),
      gift: fromCents(gift),
      discounts: applied,
      total: fromCents(balance),
    };
  });

  const { applied, balance } = applyDiscounts(subtotal, discounts, (discount) =>
    warnings.push({ code: 'DISCOUNT_CAPPED', discount }),
  );

  return {
    lines: results,
    discounts: applied,
    initial: fromCents(initial),
    savings: fromCents(initial - balance),
    total: fromCents(balance),
    complete,
    warnings,
  };
};
