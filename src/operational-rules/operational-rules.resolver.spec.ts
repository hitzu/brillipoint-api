import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { CatalogProductsService } from '../catalog/catalog-products.service';
import { CatalogServicesService } from '../catalog/catalog-services.service';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import type { CreateOperationalRuleDto } from './dto/create-operational-rule.dto';
import { OperationalRule } from './entities/operational-rule.entity';
import { RuleCategory } from './entities/rule-category.entity';
import { RuleService } from './entities/rule-service.entity';
import { OperationalRulesResolver } from './operational-rules.resolver';
import { OperationalRulesService } from './operational-rules.service';
import { RuleCategoriesService } from './rule-categories.service';

describe('OperationalRulesResolver', () => {
  let resolver: OperationalRulesResolver;
  let rules: OperationalRulesService;
  let categories: RuleCategoriesService;
  let categoryId: number;
  let lusso: number;
  let other: number;
  let photobooth: number;
  let glitterBar: number;
  let keychains: number;
  let tattoos: number;

  beforeEach(async () => {
    resolver = new OperationalRulesResolver(
      TestDataSource.getRepository(OperationalRule),
    );
    rules = new OperationalRulesService(
      TestDataSource.getRepository(OperationalRule),
      TestDataSource.getRepository(RuleService),
    );
    categories = new RuleCategoriesService(
      TestDataSource.getRepository(RuleCategory),
    );
    const products = new CatalogProductsService(
      TestDataSource.getRepository(CatalogProduct),
    );
    const services = new CatalogServicesService(
      TestDataSource.getRepository(CatalogService),
      TestDataSource.getRepository(CatalogProduct),
    );
    categoryId = (await categories.create({ name: 'Trato' })).id;
    lusso = (await new BrandFactory(TestDataSource).create()).id;
    other = (await new BrandFactory(TestDataSource).create()).id;
    const product = async (name: string) =>
      (await products.create({ name, description: name })).id;
    keychains = await product('Fotollaveros');
    tattoos = await product('Tatuajes temporales');
    const service = async (name: string) =>
      (await services.create({ name, description: name, components: [] })).id;
    photobooth = await service('Photobooth');
    glitterBar = await service('Glitter Bar');
  });

  const rule = async (
    title: string,
    assignments: Partial<CreateOperationalRuleDto> = {},
  ) => {
    const specific = Object.keys(assignments).length > 0;
    return (
      await rules.create({
        title,
        content: `${title} content`,
        categoryId,
        modality: specific ? 'specific' : 'global',
        ...assignments,
      })
    ).id;
  };

  const titles = async (
    composition: Parameters<OperationalRulesResolver['resolve']>[0],
  ) => (await resolver.resolve(composition)).map((item) => item.title);

  it('returns a continuous list ordered global, brand, service, product', async () => {
    await rule('Product', { productIds: [keychains] });
    await rule('Service', { serviceIds: [glitterBar] });
    await rule('Brand', { brandIds: [lusso] });
    await rule('Global');

    const result = await resolver.resolve({
      brandId: lusso,
      serviceIds: [photobooth, glitterBar],
      productIds: [keychains],
    });

    expect(result.map(({ number, title }) => [number, title])).toEqual([
      [1, 'Global'],
      [2, 'Brand'],
      [3, 'Service'],
      [4, 'Product'],
    ]);
    expect(Object.keys(result[0]).sort()).toEqual([
      'content',
      'example',
      'id',
      'number',
      'summary',
      'title',
    ]);
  });

  it('groups by category order, keeping the level order inside each one', async () => {
    const payments = (await categories.create({ name: 'Pagos' })).id;
    await rule('Treatment global');
    await rule('Treatment product', { productIds: [keychains] });
    await rule('Payment product', {
      productIds: [keychains],
      categoryId: payments,
    });
    await rule('Payment service', {
      serviceIds: [photobooth],
      categoryId: payments,
    });
    await rule('Payment brand', { brandIds: [lusso], categoryId: payments });
    await rule('Payment global', {
      modality: 'global',
      categoryId: payments,
    });
    const composition = {
      brandId: lusso,
      serviceIds: [photobooth],
      productIds: [keychains],
    };
    const treatment = ['Treatment global', 'Treatment product'];
    const payment = [
      'Payment global',
      'Payment brand',
      'Payment service',
      'Payment product',
    ];

    expect(await titles(composition)).toEqual([...treatment, ...payment]);

    await categories.reorder([payments, categoryId]);

    const result = await resolver.resolve(composition);
    expect(result.map(({ title }) => title)).toEqual([
      ...payment,
      ...treatment,
    ]);
    expect(result.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('excludes other brands and absent services or products', async () => {
    await rule('Other brand', { brandIds: [other] });
    await rule('Absent service', { serviceIds: [glitterBar] });
    await rule('Absent product', { productIds: [tattoos] });

    expect(
      await titles({
        brandId: lusso,
        serviceIds: [photobooth],
        productIds: [keychains],
      }),
    ).toEqual([]);
  });

  it('lists a rule once, at its most general applicable level', async () => {
    await rule('Service and product', {
      serviceIds: [glitterBar],
      productIds: [tattoos],
    });
    await rule('Brand and product', {
      brandIds: [lusso],
      productIds: [tattoos],
    });

    expect(
      await titles({
        brandId: lusso,
        serviceIds: [glitterBar],
        productIds: [tattoos, tattoos],
      }),
    ).toEqual(['Brand and product', 'Service and product']);
  });

  it('omits the brand level without a brand and never filters products', async () => {
    await rule('Brand', { brandIds: [lusso] });
    await rule('Product', { productIds: [keychains] });

    expect(await titles({ productIds: [keychains] })).toEqual(['Product']);
    expect(await titles({ brandId: other, productIds: [keychains] })).toEqual([
      'Product',
    ]);
  });

  it('places the rules selected by an unsaved draft at service level', async () => {
    const selected = await rule('Draft selection', {
      serviceIds: [photobooth],
    });
    await rule('Product', { productIds: [keychains] });

    expect(
      await titles({ serviceRuleIds: [selected], productIds: [keychains] }),
    ).toEqual(['Draft selection', 'Product']);
    expect(await rules.findServiceRuleIds(glitterBar)).toEqual([]);
  });

  it('drops a product rule with its last reference', async () => {
    await rule('Adult delivery', { productIds: [keychains] });

    expect(await titles({ productIds: [keychains, tattoos] })).toEqual([
      'Adult delivery',
    ]);
    expect(await titles({ productIds: [tattoos] })).toEqual([]);
  });

  it('follows edits, deactivation and reactivation of a rule', async () => {
    const id = await rule('Adult delivery', { productIds: [keychains] });
    const query = { productIds: [keychains] };

    await rules.update(id, { title: 'Deliver to adults' });
    expect(await titles(query)).toEqual(['Deliver to adults']);

    await rules.update(id, { active: false });
    expect(await titles(query)).toEqual([]);

    await rules.update(id, { active: true });
    expect(await titles(query)).toEqual(['Deliver to adults']);
    expect((await rules.findOne(id)).productIds).toEqual([keychains]);
  });
});
