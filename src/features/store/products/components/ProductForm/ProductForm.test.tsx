import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { useEffect } from 'react';
import { Form } from 'antd';
import type { FormInstance } from 'antd';
import { ProductForm } from './ProductForm';
import { buildStockConsumptionDescription, sourceOptionMatches } from '../../utils/stockSourcePresentation';

const measurementUnits = [
    { id: 'unit-1', code: 'unit', name: 'Unidad', symbol: 'u', category: 'unit' },
    { id: 'kg-1', code: 'kg', name: 'Kilogramo', symbol: 'kg', category: 'weight' },
    { id: 'l-1', code: 'l', name: 'Litro', symbol: 'L', category: 'volume' },
];

const renderForm = (overrides: Partial<ComponentProps<typeof ProductForm>> = {}) => render(
    <ProductForm
        loading={false}
        categories={[{ id: 'category-1', name: 'Herramientas', description: null, is_active: true }]}
        categoriesLoading={false}
        measurementUnits={measurementUnits}
        measurementUnitsLoading={false}
        defaultMeasurementUnitId="unit-1"
        onSubmit={vi.fn().mockResolvedValue(undefined)}
        {...overrides}
    />,
);

const ProductFormHarness = ({
    onReady,
    ...props
}: ComponentProps<typeof ProductForm> & { onReady: (form: FormInstance) => void }) => {
    const [form] = Form.useForm();

    useEffect(() => {
        onReady(form);
    }, [form, onReady]);

    return <ProductForm {...props} form={form} />;
};

const renderControlledForm = (overrides: Partial<ComponentProps<typeof ProductForm>> = {}) => {
    let controlledForm: FormInstance | undefined;
    const onSubmit = overrides.onSubmit ?? vi.fn().mockResolvedValue(undefined);

    render(
        <ProductFormHarness
            loading={false}
            categories={[{ id: 'category-1', name: 'Herramientas', description: null, is_active: true }]}
            categoriesLoading={false}
            measurementUnits={measurementUnits}
            measurementUnitsLoading={false}
            defaultMeasurementUnitId="unit-1"
            onSubmit={onSubmit}
            onReady={(form) => { controlledForm = form; }}
            {...overrides}
        />,
    );

    return {
        form: () => controlledForm as FormInstance,
        onSubmit,
    };
};

describe('ProductForm UOM configuration', () => {
    it('renders the measurement unit selector and sale step with safe defaults', () => {
        renderForm();

        expect(screen.getByText('Código')).toBeInTheDocument();
        expect(screen.getByText('Disponible para venta')).toBeInTheDocument();
        expect(screen.getByText('Estado')).toBeInTheDocument();
        expect(screen.queryByText('Código Interno (SKU)')).not.toBeInTheDocument();
        expect(screen.getByText('Unidad de medida')).toBeInTheDocument();
        expect(screen.getByText('Cantidad mínima de venta')).toBeInTheDocument();
        expect(screen.getByText('Define la cantidad mínima en la que se puede vender o pedir este producto.')).toBeInTheDocument();
        expect(screen.getByText('Marca')).toBeInTheDocument();
        expect(screen.getAllByRole('combobox')).toHaveLength(3);
    });

    it('matches source options by name or code', () => {
        const option = { label: 'Jabón Ariel granel · ARIEL-GR · L' };

        expect(sourceOptionMatches('ariel', option)).toBe(true);
        expect(sourceOptionMatches('ARIEL-GR', option)).toBe(true);
        expect(sourceOptionMatches('detergente', option)).toBe(false);
    });

    it('formats the contextual consumption copy without technical trailing zeroes', () => {
        const source = {
            id: 'source-1',
            name: 'Producto fuente',
            sku: 'FUENTE-1',
            stock_source_product_id: null,
            stock_measurement_unit: measurementUnits[1],
        };

        expect(buildStockConsumptionDescription(source, '1.0000', 'u'))
            .toBe('Consumo: 1 kg de Producto fuente por cada 1 u de este producto.');
        expect(buildStockConsumptionDescription(source, '0.5000', 'u'))
            .toBe('Consumo: 0,5 kg de Producto fuente por cada 1 u de este producto.');
    });
});

describe('ProductForm initial suppliers', () => {
    const suppliers = [
        { id: 'supplier-1', business_name: 'Proveedor uno', is_active: true },
        { id: 'supplier-2', business_name: 'Proveedor dos', is_active: true },
    ];

    it('renders an optional supplier section without implying it is required', () => {
        renderForm({ suppliers, canManageSupplierAssociations: true });

        expect(screen.getByText('Proveedores')).toBeInTheDocument();
        expect(screen.getByText('Opcional')).toBeInTheDocument();
        expect(screen.getByText('Asociá proveedores sólo si este producto se compra a terceros.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Agregar proveedor' })).toBeInTheDocument();
    });

    it('adds and removes an initial supplier relation', () => {
        renderForm({ suppliers, canManageSupplierAssociations: true });

        fireEvent.click(screen.getByRole('button', { name: 'Agregar proveedor' }));
        expect(screen.getByText('Proveedor')).toBeInTheDocument();
        expect(screen.getByText('Código proveedor')).toBeInTheDocument();
        expect(screen.getByText('Nombre según proveedor')).toBeInTheDocument();
        expect(screen.getByRole('checkbox', { name: 'Proveedor preferido' })).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Quitar proveedor' }));
        expect(screen.queryByRole('checkbox', { name: 'Proveedor preferido' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Agregar proveedor' })).toBeInTheDocument();
    }, 10000);

    it('hides and clears suppliers when changing to shared stock, then restores an empty section for own stock', async () => {
        const { form } = renderControlledForm({ suppliers, canManageSupplierAssociations: true });

        await waitFor(() => expect(form()).toBeDefined());
        act(() => {
            form().setFieldValue('suppliers', [{ supplier_id: 'supplier-1', is_preferred: true }]);
        });

        fireEvent.click(screen.getByRole('switch', { name: 'Usa stock de otro producto' }));

        await waitFor(() => {
            expect(screen.queryByText('Proveedores')).not.toBeInTheDocument();
            expect(form().getFieldValue('suppliers')).toEqual([]);
        });

        fireEvent.click(screen.getByRole('switch', { name: 'Usa stock de otro producto' }));

        await waitFor(() => {
            expect(screen.getByText('Proveedores')).toBeInTheDocument();
            expect(form().getFieldValue('suppliers')).toEqual([]);
        });
    });

    it('omits supplier associations from a shared-stock create payload', async () => {
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        const { form } = renderControlledForm({ suppliers, onSubmit, canManageSupplierAssociations: true });

        await waitFor(() => expect(form()).toBeDefined());
        act(() => {
            form().setFieldsValue({
                name: 'Producto compartido',
                sku: 'SHARED-001',
                category_id: 'category-1',
                price: 100,
                cost: 50,
                stock_measurement_unit_id: 'unit-1',
                sale_quantity_step: '1.0000',
                stock_source_product_id: 'source-1',
                stock_consumption_quantity: '1.0000',
                suppliers: [{ supplier_id: 'supplier-1' }],
            });
        });

        fireEvent.click(screen.getByRole('switch', { name: 'Usa stock de otro producto' }));
        await waitFor(() => expect(form().getFieldValue('suppliers')).toEqual([]));

        await act(async () => {
            form().submit();
        });

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0].suppliers).toBeUndefined();
    }, 10000);
});

describe('ProductForm physical quantities', () => {
    const completeRequiredFields = (form: FormInstance) => {
        act(() => {
            form.setFieldsValue({
                name: 'Producto de prueba',
                sku: 'TEST-001',
                category_id: 'category-1',
                price: 100,
                cost: 50,
                stock_measurement_unit_id: 'unit-1',
                stock_min: '100.0000',
                sale_quantity_step: '0.5000',
            });
        });
    };

    it('keeps the full magnitude while entering 10000 one digit at a time and formats only on blur', async () => {
        const user = userEvent.setup();
        const { form } = renderControlledForm();
        await waitFor(() => expect(form()).toBeDefined());
        const stock = screen.getByRole('textbox', { name: 'Stock inicial' });

        for (const [typed, expected] of [
            ['1', '1'],
            ['0', '10'],
            ['0', '100'],
            ['0', '1000'],
            ['0', '10000'],
        ]) {
            await user.type(stock, typed);
            expect(stock).toHaveValue(expected);
        }

        expect(form().getFieldValue('stock')).toBe('10000.0000');
        await user.tab();
        expect(stock).toHaveValue('10.000');
        expect(form().getFieldValue('stock')).toBe('10000.0000');
    });

    it.each([
        ['1000000', '1.000.000', '1000000.0000'],
        ['10000,125', '10.000,125', '10000.1250'],
        ['0.125', '0,125', '0.1250'],
    ])('accepts %s through real typing and preserves its canonical value', async (typed, display, canonical) => {
        const user = userEvent.setup();
        const { form } = renderControlledForm();
        await waitFor(() => expect(form()).toBeDefined());
        const stock = screen.getByRole('textbox', { name: 'Stock inicial' });

        await user.type(stock, typed);
        expect(form().getFieldValue('stock')).toBe(canonical);
        await user.tab();
        expect(stock).toHaveValue(display);
    });

    it('accepts a pasted quantity without losing its magnitude', async () => {
        const user = userEvent.setup();
        const { form } = renderControlledForm();
        await waitFor(() => expect(form()).toBeDefined());
        const stock = screen.getByRole('textbox', { name: 'Stock inicial' });

        await user.click(stock);
        await user.paste('10000');

        expect(stock).toHaveValue('10000');
        expect(form().getFieldValue('stock')).toBe('10000.0000');
        await user.tab();
        expect(stock).toHaveValue('10.000');
    });

    it('sends canonical quantities on immediate create without requiring a prior blur', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        const { form } = renderControlledForm({ onSubmit });
        await waitFor(() => expect(form()).toBeDefined());
        completeRequiredFields(form());

        const stock = screen.getByRole('textbox', { name: 'Stock inicial' });
        await user.type(stock, '10000,125');
        expect(stock).toHaveValue('10000,125');

        await act(async () => {
            form().submit();
        });

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
            stock: '10000.1250',
            stock_min: '100.0000',
            sale_quantity_step: '0.5000',
        }));
    });

    it('formats canonical edit values without parsing them as localized text', async () => {
        const user = userEvent.setup();
        const product = {
            id: 'product-1', name: 'Producto existente', sku: 'EXIST-001', barcode: null,
            description: null, price: 100, cost: 50, stock: '10000.0000', stock_reserved: '0.0000',
            available_stock: '10000.0000', stock_min: '1.5000', stock_measurement_unit_id: 'unit-1',
            stock_measurement_unit: measurementUnits[0], stock_source_product: null,
            stock_consumption_quantity: null, sale_quantity_step: '0.5000', commercial_available_quantity: '10000.0000',
            is_active: true, is_sellable: true, category: { id: 'category-1', name: 'Herramientas' },
            parent_product_id: null, created_at: '', updated_at: '',
        };
        const { form } = renderControlledForm({ product });
        await waitFor(() => expect(form()).toBeDefined());
        act(() => form().setFieldsValue({ stock_min: product.stock_min, sale_quantity_step: product.sale_quantity_step }));

        const minimum = screen.getByRole('textbox', { name: 'Stock mínimo' });
        await waitFor(() => expect(minimum).toHaveValue('1,5'));
        await user.click(minimum);
        expect(minimum).toHaveValue('1,5');
        await user.tab();
        expect(minimum).toHaveValue('1,5');
        expect(form().getFieldValue('stock_min')).toBe('1.5000');
    });

    it('sends the edited physical quantity canonically and never enables direct stock editing', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue(undefined);
        const product = {
            id: 'product-1', name: 'Producto existente', sku: 'EXIST-001', barcode: null,
            description: null, price: 100, cost: 50, stock: '10000.0000', stock_reserved: '0.0000',
            available_stock: '10000.0000', stock_min: '100.0000', stock_measurement_unit_id: 'unit-1',
            stock_measurement_unit: measurementUnits[0], stock_source_product: null,
            stock_consumption_quantity: null, sale_quantity_step: '0.5000', commercial_available_quantity: '10000.0000',
            is_active: true, is_sellable: true, category: { id: 'category-1', name: 'Herramientas' },
            parent_product_id: null, created_at: '', updated_at: '',
        };
        const { form } = renderControlledForm({ product, onSubmit });
        await waitFor(() => expect(form()).toBeDefined());
        act(() => {
            form().setFieldsValue({
                name: product.name,
                sku: product.sku,
                category_id: 'category-1',
                price: product.price,
                cost: product.cost,
                stock_measurement_unit_id: 'unit-1',
                stock_min: product.stock_min,
                sale_quantity_step: product.sale_quantity_step,
            });
        });

        expect(screen.queryByRole('textbox', { name: 'Stock inicial' })).not.toBeInTheDocument();
        const minimum = screen.getByRole('textbox', { name: 'Stock mínimo' });
        await waitFor(() => expect(minimum).toHaveValue('100'));
        await user.click(minimum);
        await user.clear(minimum);
        await user.type(minimum, '10000,125');

        await act(async () => {
            form().submit();
        });

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
            stock: undefined,
            stock_min: '10000.1250',
            sale_quantity_step: '0.5000',
        }));
    });
});
