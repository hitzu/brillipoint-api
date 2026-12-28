import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';

import { BrandFactory } from '../../test/factories/brands/brands.factories';
import { CatalogProduct } from '../catalog/entities/catalog-product.entity';
import { CatalogService } from '../catalog/entities/catalog-service.entity';
import { AppDataSource as TestDataSource } from '../config/database/data-source';
import { EXCEPTION_RESPONSE } from '../config/errors/exception-response.config';
import { UpdateRuleCategoryDto } from './dto/rule-category.dto';
import { OperationalRule } from './entities/operational-rule.entity';
import { RuleCategory } from './entities/rule-category.entity';
import { RuleGroup } from './entities/rule-group.entity';
import { RuleService } from './entities/rule-service.entity';
import { OperationalRulesService } from './operational-rules.service';
import { RuleCategoriesService } from './rule-categories.service';
import { RuleGroupsService } from './rule-groups.service';

const invalidAssignment = new BadRequestException(
  EXCEPTION_RESPONSE.RULE_ASSIGNMENT_INVALID,
);

describe('Operational rules library', () => {
  let categories: RuleCategoriesService;
  let rules: OperationalRulesService;
  let groups: RuleGroupsService;

  beforeEach(() => {
    categories = new RuleCategoriesService(
      TestDataSource.getRepository(RuleCategory),
    );
    rules = new OperationalRulesService(
      TestDataSource.getRepository(OperationalRule),
      TestDataSource.getRepository(RuleService),
    );
    groups = new RuleGroupsService(TestDataSource.getRepository(RuleGroup));
  });

  it('returns the whole category after a partial update', async () => {
    const category = await categories.create({ name: 'Trato' });

    const updated = await categories.update(
      category.id,
      plainToInstance(UpdateRuleCategoryDto, { active: false }),
    );

    expect(updated).toMatchObject({
      id: category.id,
      name: 'Trato',
      active: false,
    });
  });

  const createService = (name = 'Photobooth') =>
    TestDataSource.getRepository(CatalogService).save({
      name,
      description: name,
    });

  const createTargets = async () => {
    const brand = await new BrandFactory(TestDataSource).create();
    const service = await createService();
    const product = await TestDataSource.getRepository(CatalogProduct).save({
      name: 'Fotollaveros',
      description: 'Fotollaveros',
    });
    return { brand, service, product };
  };

  const createCategory = () => categories.create({ name: 'Trato' });

  const createGlobalRule = async (title = 'Respeto') => {
    const category = await createCategory();
    return rules.create({
      title,
      content: 'Trato respetuoso',
      categoryId: category.id,
      modality: 'global',
    });
  };

  const createServiceRule = async (serviceIds: number[], title = 'Espacio') => {
    const category = await createCategory();
    return rules.create({
      title,
      content: 'Dos metros libres',
      categoryId: category.id,
      modality: 'specific',
      serviceIds,
    });
  };

  it('starts empty', async () => {
    expect(await categories.findAll()).toEqual([]);
    expect(await rules.findAll()).toEqual([]);
    expect(await groups.findAll()).toEqual([]);
  });

  it('renames and deactivates a category without deleting it', async () => {
    const category = await createCategory();

    await categories.update(category.id, { name: 'Montaje', active: false });

    expect(await categories.findAll()).toEqual([
      { id: category.id, name: 'Montaje', active: false, sortOrder: 1 },
    ]);
    await expect(categories.update(999, { name: 'x' })).rejects.toThrow(
      NotFoundException,
    );
  });

  describe('category order', () => {
    const invalidOrder = new BadRequestException(
      EXCEPTION_RESPONSE.RULE_CATEGORY_ORDER_INVALID,
    );
    const createThree = async () => {
      const ids: number[] = [];
      for (const name of ['Trato', 'Pagos', 'Montaje']) {
        ids.push((await categories.create({ name })).id);
      }
      return ids;
    };
    const order = async () => (await categories.findAll()).map(({ id }) => id);

    it('saves the whole list in the given order', async () => {
      const [treatment, payments, setup] = await createThree();

      const saved = await categories.reorder([payments, setup, treatment]);

      expect(saved.map(({ id }) => id)).toEqual([payments, setup, treatment]);
      expect(await order()).toEqual([payments, setup, treatment]);
    });

    it('adds a new category at the end', async () => {
      const [treatment, payments, setup] = await createThree();
      await categories.reorder([setup, payments, treatment]);

      const added = await categories.create({ name: 'Acceso' });

      expect(await order()).toEqual([setup, payments, treatment, added.id]);
    });

    it('keeps the place when renaming, deactivating or reactivating', async () => {
      const [treatment, payments, setup] = await createThree();
      const expected = [payments, treatment, setup];
      await categories.reorder(expected);

      await categories.update(payments, { name: 'Zeta' });
      expect(await order()).toEqual(expected);
      await categories.update(payments, { active: false });
      expect(await order()).toEqual(expected);
      await categories.update(payments, { active: true });
      expect(await order()).toEqual(expected);
    });

    it.each([
      ['missing', ([a, b]: number[]) => [b, a]],
      ['extra', ([a, b, c]: number[]) => [c, b, a, 999_999]],
      ['unknown', ([a, b]: number[]) => [b, a, 999_999]],
      ['repeated', ([a, b]: number[]) => [b, a, a]],
    ])('rejects a list with %s categories', async (_, list) => {
      const ids = await createThree();

      await expect(categories.reorder(list(ids))).rejects.toThrow(invalidOrder);
      expect(await order()).toEqual(ids);
    });
  });

  it('stores absent or blank example and summary as null, independently', async () => {
    const category = await createCategory();
    const base = { content: 'c', categoryId: category.id, modality: 'global' };

    const none = await rules.create({
      ...base,
      title: 'none',
      example: '   ',
    } as never);
    const example = await rules.create({
      ...base,
      title: 'example',
      example: 'Mesa junto a la pared',
    } as never);
    const summary = await rules.create({
      ...base,
      title: 'summary',
      summary: 'Deja espacio',
    } as never);

    expect([none.example, none.summary]).toEqual([null, null]);
    expect([example.example, example.summary]).toEqual([
      'Mesa junto a la pared',
      null,
    ]);
    expect([summary.example, summary.summary]).toEqual([null, 'Deja espacio']);

    const cleared = await rules.update(example.id, { example: '' });
    expect(cleared.example).toBeNull();
  });

  it('shares one specific rule across brands, services and products', async () => {
    const { brand, service, product } = await createTargets();
    const category = await createCategory();

    const rule = await rules.create({
      title: 'Entrega a adultos',
      content: 'Solo a adultos',
      categoryId: category.id,
      modality: 'specific',
      brandIds: [brand.id, brand.id],
      serviceIds: [service.id],
      productIds: [product.id],
    });

    expect(await rules.findOne(rule.id)).toMatchObject({
      brandIds: [brand.id],
      serviceIds: [service.id],
      productIds: [product.id],
      category: { name: 'Trato' },
      active: true,
    });
    expect(await rules.findAll()).toHaveLength(1);
  });

  it('keeps the assignments when a rule is deactivated or edited', async () => {
    const { service } = await createTargets();
    const rule = await createServiceRule([service.id]);

    await rules.update(rule.id, { active: false });
    await rules.update(rule.id, { title: 'Nuevo', active: true });

    expect(await rules.findOne(rule.id)).toMatchObject({
      title: 'Nuevo',
      serviceIds: [service.id],
      active: true,
    });
  });

  it('rejects a global rule with assignments', async () => {
    const { service } = await createTargets();
    const category = await createCategory();

    await expect(
      rules.create({
        title: 't',
        content: 'c',
        categoryId: category.id,
        modality: 'global',
        serviceIds: [service.id],
      }),
    ).rejects.toThrow(invalidAssignment);
    expect(await rules.findAll()).toEqual([]);
  });

  it('rejects a specific rule without assignments', async () => {
    const category = await createCategory();
    const global = await createGlobalRule();

    await expect(
      rules.create({
        title: 't',
        content: 'c',
        categoryId: category.id,
        modality: 'specific',
      }),
    ).rejects.toThrow(invalidAssignment);
    await expect(
      rules.update(global.id, { modality: 'specific' }),
    ).rejects.toThrow(invalidAssignment);
    expect((await rules.findOne(global.id)).modality).toBe('global');
  });

  it('clears the assignments when a specific rule becomes global', async () => {
    const { service } = await createTargets();
    const rule = await createServiceRule([service.id]);

    const global = await rules.update(rule.id, { modality: 'global' });

    expect(global.serviceIds).toEqual([]);
  });

  it('rejects unknown categories and targets', async () => {
    const category = await createCategory();
    const base = { title: 't', content: 'c', modality: 'specific' as const };

    await expect(
      rules.create({ ...base, categoryId: 999, serviceIds: [1] }),
    ).rejects.toThrow(
      new BadRequestException(EXCEPTION_RESPONSE.RULE_CATEGORY_NOT_FOUND),
    );
    for (const target of ['brandIds', 'serviceIds', 'productIds']) {
      await expect(
        rules.create({ ...base, categoryId: category.id, [target]: [999] }),
      ).rejects.toThrow(
        new BadRequestException(EXCEPTION_RESPONSE.RULE_TARGET_NOT_FOUND),
      );
    }
    expect(await rules.findAll()).toEqual([]);
  });

  describe('groups', () => {
    it('references rules without copying their text', async () => {
      const rule = await createGlobalRule();
      const group = await groups.create({
        name: 'Básicas',
        ruleIds: [rule.id, rule.id],
      });

      await rules.update(rule.id, { title: 'Editada' });

      expect(await groups.findAll()).toEqual([
        { id: group.id, name: 'Básicas', active: true, ruleIds: [rule.id] },
      ]);
    });

    it('rejects unknown rules', async () => {
      await expect(
        groups.create({ name: 'x', ruleIds: [999] }),
      ).rejects.toThrow(BadRequestException);
      expect(await groups.findAll()).toEqual([]);
    });

    it('does not reconfigure services when the group changes', async () => {
      const service = await createService();
      const other = await createService('Glitter Bar');
      const first = await createServiceRule([other.id], 'first');
      const second = await createServiceRule([other.id], 'second');
      const group = await groups.create({ name: 'g', ruleIds: [first.id] });

      await rules.setServiceRules(service.id, group.ruleIds);
      await groups.update(group.id, { ruleIds: [second.id] });

      expect(await rules.findServiceRuleIds(service.id)).toEqual([first.id]);
    });
  });

  describe('rules of a service', () => {
    it('replaces the selection without touching the group or other targets', async () => {
      const service = await createService();
      const other = await createService('Glitter Bar');
      const first = await createServiceRule([other.id], 'first');
      const second = await createServiceRule([other.id], 'second');
      const group = await groups.create({
        name: 'g',
        ruleIds: [first.id, second.id],
      });

      await rules.setServiceRules(service.id, [first.id, second.id]);
      await rules.setServiceRules(service.id, [second.id]);

      expect(await rules.findServiceRuleIds(service.id)).toEqual([second.id]);
      expect(await rules.findServiceRuleIds(other.id)).toEqual([
        first.id,
        second.id,
      ]);
      expect((await groups.findOne(group.id)).ruleIds).toEqual([
        first.id,
        second.id,
      ]);
    });

    it('rejects global rules', async () => {
      const service = await createService();
      const global = await createGlobalRule();

      await expect(
        rules.setServiceRules(service.id, [global.id]),
      ).rejects.toThrow(invalidAssignment);
    });

    it('rejects leaving a specific rule without any assignment', async () => {
      const service = await createService();
      const rule = await createServiceRule([service.id]);

      await expect(rules.setServiceRules(service.id, [])).rejects.toThrow(
        invalidAssignment,
      );
      expect(await rules.findServiceRuleIds(service.id)).toEqual([rule.id]);
    });

    it('ignores repeated ids, accepts no changes and rejects unknown rules', async () => {
      const target = await createService();
      const owner = await createService('Owner');
      const rule = await createServiceRule([owner.id]);

      expect(await rules.setServiceRules(target.id, [])).toEqual([]);
      expect(
        await rules.setServiceRules(target.id, [rule.id, rule.id]),
      ).toEqual([rule.id]);
      expect(await rules.setServiceRules(target.id, [rule.id])).toEqual([
        rule.id,
      ]);
      await expect(
        rules.setServiceRules(target.id, [rule.id, 999]),
      ).rejects.toThrow(BadRequestException);
      expect(await rules.findServiceRuleIds(target.id)).toEqual([rule.id]);
    });

    it('fails on an unknown service', async () => {
      await expect(rules.findServiceRuleIds(999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('rules of a product', () => {
    const createProduct = (name: string) =>
      TestDataSource.getRepository(CatalogProduct).save({
        name,
        description: name,
      });

    it('replaces the selection without touching the other assignments', async () => {
      const { brand, service, product } = await createTargets();
      const other = await createProduct('Stickers');
      const category = await createCategory();
      const shared = await rules.create({
        title: 'shared',
        content: 'c',
        categoryId: category.id,
        modality: 'specific',
        brandIds: [brand.id],
        serviceIds: [service.id],
        productIds: [other.id],
      });
      const second = await createServiceRule([service.id], 'second');

      await rules.setProductRules(product.id, [shared.id, second.id]);
      expect(await rules.findProductRuleIds(product.id)).toEqual([
        shared.id,
        second.id,
      ]);
      expect((await rules.findOne(shared.id)).productIds).toEqual(
        [product.id, other.id].sort((a, b) => a - b),
      );

      await rules.setProductRules(product.id, [second.id]);
      expect(await rules.findProductRuleIds(product.id)).toEqual([second.id]);
      expect(await rules.findOne(shared.id)).toMatchObject({
        brandIds: [brand.id],
        serviceIds: [service.id],
        productIds: [other.id],
      });
    });

    it('rejects global rules', async () => {
      const product = await createProduct('Stickers');
      const global = await createGlobalRule();

      await expect(
        rules.setProductRules(product.id, [global.id]),
      ).rejects.toThrow(invalidAssignment);
    });

    it('rejects leaving a specific rule without any assignment', async () => {
      const product = await createProduct('Stickers');
      const service = await createService();
      const rule = await createServiceRule([service.id]);
      await rules.setProductRules(product.id, [rule.id]);
      await rules.setServiceRules(service.id, []);

      await expect(rules.setProductRules(product.id, [])).rejects.toThrow(
        invalidAssignment,
      );
      expect(await rules.findProductRuleIds(product.id)).toEqual([rule.id]);
    });

    it('ignores repeated ids, accepts no changes and rejects unknown rules', async () => {
      const target = await createProduct('Stickers');
      const owner = await createService('Owner');
      const rule = await createServiceRule([owner.id]);

      expect(await rules.setProductRules(target.id, [])).toEqual([]);
      expect(
        await rules.setProductRules(target.id, [rule.id, rule.id]),
      ).toEqual([rule.id]);
      expect(await rules.setProductRules(target.id, [rule.id])).toEqual([
        rule.id,
      ]);
      await expect(
        rules.setProductRules(target.id, [rule.id, 999]),
      ).rejects.toThrow(BadRequestException);
      expect(await rules.findProductRuleIds(target.id)).toEqual([rule.id]);
    });

    it('fails on an unknown product', async () => {
      await expect(rules.findProductRuleIds(999)).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
