import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { ContractFactory } from '../../test/factories/contracts/contract.factory';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { Quote } from '../quoter/entities/quote.entity';
import { ContractItemComponent } from './entities/contract-item-component.entity';
import { ContractItem } from './entities/contract-item.entity';
import { Contract } from './entities/contract.entity';
import { CONTRACT_ORIGIN } from './types/contract-origin.types';

describe('new-flow contract persistence', () => {
  const contracts = () => new ContractFactory(TestDataSource);

  const createQuote = async () => {
    const brand = await new BrandFactory(TestDataSource).create();
    return TestDataSource.getRepository(Quote).save({
      token: '11111111-1111-4111-8111-111111111111',
      brandId: brand.id,
      customerName: 'Ana',
      eventDate: '2027-03-20',
      startTime: '10:00',
      endTime: '14:00',
      validUntil: '2027-01-20',
      status: 'active',
      discounts: [],
      discountAmounts: [],
      initial: 4150,
      savings: 0,
      total: 4150,
    });
  };

  const item = (contractId: number, extra: Partial<ContractItem> = {}) => ({
    contractId,
    position: 0,
    name: 'Glitter Bar',
    quantity: 1,
    unitPrice: 4150,
    initial: 4150,
    gift: 0,
    total: 4150,
    ...extra,
  });

  it('defaults an existing contract to the legacy origin without a quote', async () => {
    const { id } = await contracts().create();

    const saved = await TestDataSource.getRepository(Contract).findOneByOrFail({
      id,
    });

    expect(saved.origin).toBe(CONTRACT_ORIGIN.LEGACY);
    expect(saved.quoteId).toBeNull();
    expect(saved.confirmationKey).toBeNull();
    expect(saved.discounts).toEqual([]);
    expect(saved.discountAmounts).toEqual([]);
  });

  it('keeps its own copy of what was sold', async () => {
    const service = await TestDataSource.getRepository(CatalogService).save({
      name: 'Glitter Bar',
      description: 'Glitter Bar',
      suggestedPrice: 4150,
    });
    const contract = await contracts().create({
      origin: CONTRACT_ORIGIN.QUOTER,
    });
    const items = TestDataSource.getRepository(ContractItem);
    const { id } = await items.save(
      items.create(
        item(contract.id, {
          serviceId: service.id,
          components: [{ text: '2 horas de servicio' } as ContractItemComponent],
        }),
      ),
    );

    const saved = await items.findOneOrFail({
      where: { id },
      relations: { components: true },
    });

    expect(saved.total).toBe(4150);
    expect(saved.components).toMatchObject([{ text: '2 horas de servicio' }]);
    await expect(items.save(items.create(item(contract.id)))).rejects.toThrow(
      /chk_contract_item_target/,
    );
  });

  it('allows one contract per quote and per confirmation key', async () => {
    const quote = await createQuote();
    const confirmationKey = '22222222-2222-4222-8222-222222222222';
    await contracts().create({ quoteId: quote.id, confirmationKey });

    await expect(contracts().create({ quoteId: quote.id })).rejects.toThrow(
      /UQ_contracts_quote/,
    );
    await expect(contracts().create({ confirmationKey })).rejects.toThrow(
      /UQ_contracts_confirmation_key/,
    );
  });
});
