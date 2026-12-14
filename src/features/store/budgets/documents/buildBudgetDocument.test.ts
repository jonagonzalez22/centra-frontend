import { buildBudgetDocument } from './buildBudgetDocument';

const revision = {
    id: 'revision-4',
    revision_number: 4,
    status: 'issued' as const,
    is_current: true,
    lock_version: 1,
    is_expired: false,
    is_convertible: false,
    issued_at: '2026-12-10T13:00:00-03:00',
    valid_until: '2026-12-31',
    updated_at: null,
    recipient: {
        customer_id: 'customer-1',
        display_name_snapshot: 'Cliente histórico',
        occasional_name: null,
        occasional_phone: null,
    },
    notes: 'Entregar en horario comercial.',
    terms: 'Precios válidos hasta la fecha indicada.',
    subtotal: '1000.00',
    tax: '210.00',
    discount: '100.00',
    total: '1110.00',
    items: [
        {
            id: 'item-1',
            product_id: 'product-current-id',
            product_name: 'Producto V4 histórico',
            product_sku: 'HIST-004',
            quantity: '1.2500',
            measurement_unit: { code: 'kg', symbol: 'kg' },
            sale_quantity_step: '0.2500',
            unit_price: '800.00',
            price_list_id: 'list-1',
            price_list_name: 'Mayorista histórica',
            discount_percentage: '10.00',
            discount_amount: '100.00',
            subtotal: '1000.00',
            tax_amount: '210.00',
            line_total: '1110.00',
        },
    ],
};

test('builds an A4 budget from the selected revisions snapshots and exact totals', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision,
        store: { name: 'Comercio actual' },
    });
    const serialized = JSON.stringify(document);

    expect(document.pageSize).toBe('A4');
    expect(document.pageMargins).toEqual([32, 30, 32, 26]);
    expect(serialized).toContain('PRESUPUESTO');
    expect(serialized).toContain('PRES-000002');
    expect(serialized).toContain('Versión 4');
    expect(serialized).toContain('Cliente histórico');
    expect(serialized).toContain('Producto V4 histórico');
    expect(serialized).not.toContain('HIST-004');
    expect(revision.items[0].product_sku).toBe('HIST-004');
    expect(serialized).toContain('1,25 kg');
    expect(serialized).toContain('$ 1.110,00');
    expect(serialized).toContain('Entregar en horario comercial.');
    expect(serialized).toContain('Precios válidos hasta la fecha indicada.');
    expect(serialized).not.toContain('Producto actual');
    expect(serialized).toContain('"Cant."');
    expect(serialized).toContain('"Total"');
    expect(serialized).not.toContain('"Importe"');
});

test('shows only the historical discount percentage, without the internal price-list name', () => {
    const item = {
        ...revision.items[0],
        price_list_name: 'Revendedor',
        discount_percentage: '8.50',
        discount_amount: '85.00',
        line_total: '915.00',
    };
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision: { ...revision, items: [item] },
        store: { name: 'Comercio actual' },
    });
    const serialized = JSON.stringify(document);

    expect(serialized).toContain('Descuento 8,50%');
    expect(serialized).not.toContain('Revendedor');
    expect(item.price_list_name).toBe('Revendedor');
    expect(item.discount_amount).toBe('85.00');
    expect(item.line_total).toBe('915.00');
});

test('does not create a secondary product line when a price list has no discount', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision: {
            ...revision,
            items: [
                {
                    ...revision.items[0],
                    price_list_name: 'Distribuidor',
                    discount_percentage: '0.00',
                    discount_amount: '0.00',
                },
            ],
        },
        store: { name: 'Comercio actual' },
    });
    const serialized = JSON.stringify(document);

    expect(serialized).not.toContain('Distribuidor');
    expect(serialized).not.toContain('Descuento 0,00%');
});

test('uses only the store supplied for the current authenticated context', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision,
        store: { name: 'Tienda B' },
    });
    const serialized = JSON.stringify(document);

    expect(serialized).toContain('Tienda B');
    expect(serialized).not.toContain('Comercio actual');
    expect(serialized).not.toContain('CUIT');
    expect(serialized).not.toContain('Dirección');
});

test('marks a superseded revision as historical without replacing its snapshot', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision: { ...revision, revision_number: 1, status: 'superseded', is_current: false },
        store: { name: 'Comercio actual' },
    });

    expect(JSON.stringify(document)).toContain('VERSIÓN HISTÓRICA');
    expect(JSON.stringify(document)).toContain('Producto V4 histórico');
    expect(JSON.stringify(document)).not.toContain('Mayorista histórica');
});

test('labels a cancelled budget without changing the issued revisions validity', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'cancelled' },
        revision,
        store: { name: 'Comercio actual' },
    });

    const serialized = JSON.stringify(document);
    expect(serialized).toContain('PRESUPUESTO CANCELADO');
    expect(serialized).toContain('31/12/2026');
});

test('keeps rows together and repeats their header for multi-page documents', () => {
    const document = buildBudgetDocument({
        budget: { budget_number: 'PRES-000002', status: 'issued' },
        revision: {
            ...revision,
            items: Array.from({ length: 300 }, (_, index) => ({
                ...revision.items[0],
                id: `item-${index}`,
                product_name: `Producto comercial con descripción extensa ${index}`,
            })),
        },
        store: { name: 'Comercio actual' },
    });
    const table = document.content.find((node) => node.table) as {
        table: {
            headerRows: number;
            dontBreakRows: boolean;
            keepWithHeaderRows: number;
            widths: unknown[];
        };
    };

    expect(table.table).toMatchObject({
        headerRows: 1,
        dontBreakRows: true,
        keepWithHeaderRows: 1,
    });
    expect(table.table.widths).toEqual(['*', 42, 76, 76, 76]);
});
