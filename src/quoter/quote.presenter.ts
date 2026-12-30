import type { ApplicableRule } from '../operational-rules/operational-rules.resolver';
import { QuoteFollowUp } from './entities/quote-follow-up.entity';
import { QuoteItem } from './entities/quote-item.entity';
import { Quote } from './entities/quote.entity';
import { businessDate } from './quote-validity';

const byPosition = <T extends { id: number; position: number }>(
  rows: T[] = [],
) => [...rows].sort((a, b) => a.position - b.position);

const byId = <T extends { id: number }>(rows: T[] = []) =>
  [...rows].sort((a, b) => a.id - b.id);

const hourAndMinute = (time: string | null) => time?.slice(0, 5) ?? null;

const toFollowUpDto = (row: QuoteFollowUp) => ({
  id: row.id,
  reason: row.reason,
  comment: row.comment,
  createdAt: row.createdAt,
  author: `${row.author!.firstName} ${row.author!.lastName}`,
});

export const toQuoteSummary = (quote: Quote) => ({
  id: quote.id,
  token: quote.token,
  brandId: quote.brandId,
  brand: {
    name: quote.brand!.name,
    logoUrl: quote.brand!.logoUrl,
  },
  customerName: quote.customerName,
  customerPhone: quote.customerPhone,
  customerEmail: quote.customerEmail,
  eventDate: quote.eventDate,
  startTime: hourAndMinute(quote.startTime),
  endTime: hourAndMinute(quote.endTime),
  validUntil: quote.validUntil,
  status: quote.status,
  expired: businessDate(new Date()) > quote.validUntil,
  total: quote.total,
  contractId: quote.contractId ?? null,
  leadSource: quote.leadSource,
  lastFollowUp: quote.followUps?.[0] ? toFollowUpDto(quote.followUps[0]) : null,
});

export const toQuoteDto = (quote: Quote) => ({
  ...toQuoteSummary(quote),
  followUps: (quote.followUps ?? []).map(toFollowUpDto),
  discounts: quote.discounts,
  discountAmounts: quote.discountAmounts,
  transportStatus: quote.transportStatus,
  transportAmount: quote.transportAmount,
  initial: quote.initial,
  savings: quote.savings,
  items: byPosition(quote.items).map((item) => ({
    id: item.id,
    productId: item.productId,
    serviceId: item.serviceId,
    name: item.name,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    giftUnits: item.giftUnits,
    promotional: item.promotional,
    discounts: item.discounts,
    discountAmounts: item.discountAmounts,
    initial: item.initial,
    gift: item.gift,
    total: item.total,
    components: byId(item.components).map(
      ({ productId, name, quantity, text }) => ({
        productId,
        name,
        quantity,
        text,
      }),
    ),
  })),
});

type PublicComponent = {
  name: string | null;
  quantity: number | null;
  text: string | null;
};

type PublicItem = Pick<
  QuoteItem,
  | 'name'
  | 'quantity'
  | 'unitPrice'
  | 'giftUnits'
  | 'promotional'
  | 'discounts'
  | 'discountAmounts'
  | 'initial'
  | 'gift'
  | 'total'
> & { components?: PublicComponent[] };

/** One concept as the client sees it, offered or already sold. */
export const toPublicItem = (item: PublicItem) => ({
  name: item.name,
  quantity: item.quantity,
  unitPrice: item.unitPrice,
  giftUnits: item.giftUnits,
  promotional: item.promotional,
  discounts: item.discounts,
  discountAmounts: item.discountAmounts,
  initial: item.initial,
  gift: item.gift,
  total: item.total,
  components: (item.components ?? []).map(({ name, quantity, text }) => ({
    name,
    quantity,
    text,
  })),
});

export const toPublicRules = (rules: ApplicableRule[]) =>
  rules.map(({ number, title, content, example, summary }) => ({
    number,
    title,
    content,
    example,
    summary,
  }));

/** What anyone with the link can see: no contact data and no internal ids. */
export const toPublicQuoteDto = (quote: Quote, rules: ApplicableRule[]) => {
  const {
    status,
    brand,
    expired,
    validUntil,
    customerName,
    eventDate,
    startTime,
    endTime,
    discounts,
    discountAmounts,
    initial,
    savings,
    total,
    transportStatus,
    transportAmount,
    items,
  } = toQuoteDto(quote);

  return {
    status,
    expired,
    validUntil,
    brand,
    customerName,
    eventDate,
    startTime,
    endTime,
    items: items.map(toPublicItem),
    discounts,
    discountAmounts,
    initial,
    savings,
    total,
    transportStatus,
    transportAmount,
    rules: toPublicRules(rules),
  };
};

export const toCancelledQuoteDto = (quote: Quote) => ({
  status: quote.status,
  brand: { name: quote.brand!.name, logoUrl: quote.brand!.logoUrl },
});
