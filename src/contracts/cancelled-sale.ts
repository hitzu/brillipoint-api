import { Contract } from './entities/contract.entity';
import { CONTRACT_ORIGIN } from './types/contract-origin.types';
import { CONTRACT_STATUS } from './types/contract-status.types';

/**
 * A cancelled contract of the new flow: its date is free and its payments are
 * history, not money. Older contracts keep both when cancelled.
 */
export const isCancelledSale = (
  contract: Pick<Contract, 'origin' | 'status'>,
) =>
  contract.origin === CONTRACT_ORIGIN.QUOTER &&
  contract.status === CONTRACT_STATUS.CANCELLED;
