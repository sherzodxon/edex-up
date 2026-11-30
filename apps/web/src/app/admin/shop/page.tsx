'use client';

import { shopItemCreateSchema, shopItemUpdateSchema, uz, type ShopItem } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { Badge } from '@/components/ui';

const t = uz.shop;

export default function ShopPage() {
  return (
    <CrudPage<ShopItem>
      title={uz.nav.shop}
      createLabel={t.newItem}
      endpoint="/admin/coins/shop/items"
      fields={[
        { name: 'name', label: t.name },
        { name: 'description', label: t.description, type: 'textarea' },
        { name: 'price', label: t.price, type: 'number' },
        { name: 'stock', label: t.stock, type: 'number', hint: t.stockHint },
        { name: 'isActive', label: uz.fields.isActive, type: 'checkbox' },
      ]}
      defaults={{ isActive: true }}
      createSchema={shopItemCreateSchema}
      updateSchema={shopItemUpdateSchema}
      toForm={(i) => ({
        name: i.name,
        description: i.description ?? '',
        price: String(i.price),
        stock: i.stock === null ? '' : String(i.stock),
        isActive: i.isActive,
      })}
      columns={[
        { label: t.name, render: (i) => <span className="font-medium">{i.name}</span> },
        { label: t.price, render: (i) => uz.coins.coin(i.price) },
        { label: t.stock, render: (i) => (i.stock === null ? t.unlimited : i.stock === 0 ? <Badge tone="red">{t.outOfStock}</Badge> : i.stock) },
        { label: uz.fields.status, render: (i) => <Badge tone={i.isActive ? 'green' : 'slate'}>{i.isActive ? uz.common.active : uz.common.inactive}</Badge> },
      ]}
    />
  );
}
