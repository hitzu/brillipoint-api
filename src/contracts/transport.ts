import { BadRequestException } from '@nestjs/common';

import { CONTRACT_TRANSPORT_STATUS } from './types/contract-transport-status.types';

/** Only a quoted transport has an amount, and it always has one. */
export const transportColumns = (
  status: CONTRACT_TRANSPORT_STATUS | undefined,
  amount: number | null | undefined,
) => {
  const isQuoted = status === CONTRACT_TRANSPORT_STATUS.QUOTED;
  if (isQuoted && !(amount && amount > 0)) {
    throw new BadRequestException(
      'amount must be greater than 0 when transport is quoted',
    );
  }
  if (!isQuoted && amount !== undefined) {
    throw new BadRequestException('amount is only allowed when quoted');
  }
  return {
    transportStatus: status,
    transportAmount: isQuoted ? amount : null,
  };
};
