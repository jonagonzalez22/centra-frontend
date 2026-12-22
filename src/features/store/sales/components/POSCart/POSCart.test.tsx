import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { usePOSStore } from '../../stores/usePOSStore';
import { POSCart } from './POSCart';
import { POSTotals } from '../POSTotals/POSTotals';

interface TestSelectProps {
    'aria-label': string;
    value: string;
    options: Array<{ value: string; label: ReactNode }>;
    onChange: (value: string) => void;
}

vi.mock('antd', async (importOriginal) => {
    const actual = await importOriginal<typeof import('antd')>();
    return {
        ...actual,
        Select: ({ 'aria-label': ariaLabel, value, options, onChange }: TestSelectProps) => (
            <select aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)}>
                {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
        ),
    };
});

const product = {
    id: 'paper-1', name: 'Papel higiénico', sku: 'PAP-1', barcode: null, price: 25000,
    commercial_available_quantity: '10.0000', sale_quantity_step: '1.0000',
    stock_measurement_unit_symbol: 'u',
    stock_source_id: 'paper-source', stock_source_available_stock: '10000.0000', stock_consumption_quantity: '1.0000',
};

const liquidProduct = {
    ...product,
    id: 'bleach-1',
    name: 'Cloro suelto',
    commercial_available_quantity: '100.0000',
    sale_quantity_step: '0.2500',
    stock_measurement_unit_symbol: 'L',
};

const lists = [
    { id: 'wholesale-id', name: 'Mayorista', discount_percentage: '10.00', is_active: true, created_at: '', updated_at: '' },
    { id: 'distributor-id', name: 'Distribuidor', discount_percentage: '15.00', is_active: true, created_at: '', updated_at: '' },
    { id: 'zero-id', name: 'Convenio Empresa X', discount_percentage: '0.00', is_active: true, created_at: '', updated_at: '' },
];

beforeEach(() => {
    usePOSStore.getState().resetPOS();
    usePOSStore.getState().setAvailablePriceLists(lists);
    usePOSStore.getState().addItem(product);
});

test('shows the shared empty state when the cart has no products', () => {
    usePOSStore.getState().resetPOS();

    render(<POSCart />);

    expect(screen.getByText('No hay productos en el carrito')).toBeInTheDocument();
    expect(screen.getByText('Buscá un producto para comenzar la venta.')).toBeInTheDocument();
    expect(screen.queryByTestId('pos-cart-mobile')).not.toBeInTheDocument();
    expect(screen.queryByTestId('pos-cart-desktop')).not.toBeInTheDocument();
});

test('shows the line selector with virtual Common and active lists and changes only that line', async () => {
    const { container } = render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const desktopCart = screen.getByTestId('pos-cart-desktop');
    const selectors = within(mobileCart).getAllByRole('combobox', { name: 'Lista de precios de Papel higiénico' });
    expect(container.querySelector('.pos-cart-scroll')).toHaveClass(
        'min-h-0',
        'lg:h-full',
        'lg:flex-1'
    );
    expect(container.querySelector('.pos-cart-table')).toBeInTheDocument();
    expect(mobileCart).toHaveClass('md:hidden');
    expect(desktopCart).toHaveClass('hidden', 'md:block');
    expect(selectors).toHaveLength(1);
    expect(within(mobileCart).getByRole('option', { name: 'Común' })).toBeInTheDocument();
    expect(within(mobileCart).getByRole('option', { name: 'Distribuidor · 15%' })).toBeInTheDocument();
    fireEvent.change(selectors[0], { target: { value: 'wholesale-id' } });

    expect(usePOSStore.getState().items[0]).toMatchObject({
        line_key: 'paper-1:wholesale-id',
        price_list_id: 'wholesale-id',
        discount_percentage: 10,
        discount_amount: 2500,
        subtotal: 25000,
    });
});

test('offers a real zero percent list as a distinct option from Common', async () => {
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const selectors = within(mobileCart).getAllByRole('combobox', { name: 'Lista de precios de Papel higiénico' });
    expect(within(mobileCart).getByRole('option', { name: 'Común' })).toBeInTheDocument();
    fireEvent.change(selectors[0], { target: { value: 'zero-id' } });

    expect(usePOSStore.getState().items[0]).toMatchObject({
        line_key: 'paper-1:zero-id',
        price_list_id: 'zero-id',
        price_list_name: 'Convenio Empresa X',
        discount_percentage: 0,
        discount_amount: 0,
    });
});

test('merges a changed line into the matching line and updates operation totals immediately', () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.setAvailablePriceLists(lists);
    store.setSelectedPriceListId('wholesale-id', 'Mayorista', 10);
    store.addItem(product);
    store.updateQuantity('paper-1:wholesale-id', '2.0000');
    store.setSelectedPriceListId(null);
    store.addItem(product);

    render(<><POSCart /><POSTotals /></>);
    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const lineSelectors = within(mobileCart).getAllByRole('combobox', { name: 'Lista de precios de Papel higiénico' });
    fireEvent.change(lineSelectors[1], { target: { value: 'wholesale-id' } });

    expect(usePOSStore.getState().items).toHaveLength(1);
    expect(usePOSStore.getState().items[0]).toMatchObject({
        line_key: 'paper-1:wholesale-id', quantity: '3.0000', subtotal: 75000, discount_amount: 7500,
    });
    expect(screen.getAllByText(/75\.000,00/)).toHaveLength(2);
    expect(screen.getAllByText(/^-\$\s*7\.500,00/)).toHaveLength(2);
    expect(screen.getAllByText(/67\.500,00/)).toHaveLength(3);
});

test('shows the undiscounted subtotal, exact discount, and final total with cents', () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem({ ...product, id: 'sponge-1', price: 950 });
    store.changeItemPriceList('sponge-1:common', 'retail-id', 'Minorista', 8.5);

    render(<><POSCart /><POSTotals /></>);

    expect(screen.getAllByText(/950,00/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/80,75/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/869,25/).length).toBeGreaterThanOrEqual(2);
});

test.each([
    ['1.0000', '1'],
    ['5.0000', '5'],
    ['0.5000', '0,5'],
    ['0.2500', '0,25'],
    ['10.5000', '10,5'],
    ['100.0000', '100'],
])('renders the complete localized quantity %s as %s in the POS stepper', (quantity, displayedQuantity) => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.setAvailablePriceLists(lists);
    store.addItem(liquidProduct);
    store.updateQuantity('bleach-1:common', quantity);

    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const input = within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Cloro suelto' });
    expect(input).toHaveValue(displayedQuantity);
    expect(input.closest('.ant-input-number')).toHaveClass('w-24');
    expect(within(mobileCart).getByText('L')).toBeInTheDocument();
});

test('keeps all POS actions and commercial information available in the mobile product card', () => {
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    expect(within(mobileCart).getByText('Papel higiénico')).toBeInTheDocument();
    expect(within(mobileCart).getByText('PAP-1')).toBeInTheDocument();
    expect(within(mobileCart).getByText('Lista de precios')).toBeInTheDocument();
    expect(within(mobileCart).getByText('Precio unitario')).toBeInTheDocument();
    expect(within(mobileCart).getByText('Subtotal')).toBeInTheDocument();

    fireEvent.click(within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Papel higiénico' }));
    expect(usePOSStore.getState().items[0].quantity).toBe('2.0000');

    fireEvent.change(
        within(mobileCart).getByRole('combobox', { name: 'Lista de precios de Papel higiénico' }),
        { target: { value: 'wholesale-id' } }
    );
    expect(within(screen.getByTestId('pos-cart-mobile')).getByText('Descuento')).toBeInTheDocument();
    expect(within(screen.getByTestId('pos-cart-mobile')).getByText(/^-\$\s*5\.000,00/)).toBeInTheDocument();
    expect(within(screen.getByTestId('pos-cart-mobile')).getByText(/^\$\s*45\.000,00/)).toBeInTheDocument();

    fireEvent.click(within(screen.getByTestId('pos-cart-mobile')).getByRole('button', { name: 'Eliminar Papel higiénico' }));
    expect(screen.getByText('No hay productos en el carrito')).toBeInTheDocument();
});

test.each([
    ['1500', 'Aumentar cantidad de Cloro suelto', '1500.5000'],
    ['1500', 'Reducir cantidad de Cloro suelto', '1499.5000'],
    ['999,5', 'Aumentar cantidad de Cloro suelto', '1000.0000'],
    ['1000', 'Aumentar cantidad de Cloro suelto', '1000.5000'],
])('uses the valid text draft as the base for the %s stepper interaction', (draft, action, expected) => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem({ ...liquidProduct, sale_quantity_step: '0.5000', commercial_available_quantity: '2000.0000' });
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    fireEvent.change(within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Cloro suelto' }), {
        target: { value: draft },
    });
    fireEvent.click(within(mobileCart).getByRole('button', { name: action }));

    expect(usePOSStore.getState().items[0].quantity).toBe(expected);
});

test('rejects incomplete POS text instead of applying a step to the previous quantity', () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem({ ...liquidProduct, sale_quantity_step: '0.5000' });
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const input = within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Cloro suelto' });
    fireEvent.change(input, { target: { value: '1,' } });

    expect(within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Cloro suelto' })).toBeDisabled();
    expect(usePOSStore.getState().items[0].quantity).toBe('0.5000');
    expect(within(mobileCart).getByRole('alert')).toHaveTextContent('Ingresá una cantidad válida.');
});

test('keeps four-decimal commercial steps exact when incrementing a valid draft', () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem({ ...liquidProduct, sale_quantity_step: '0.1250', commercial_available_quantity: '10.0000' });
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    fireEvent.change(within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Cloro suelto' }), {
        target: { value: '1,875' },
    });
    fireEvent.click(within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Cloro suelto' }));

    expect(usePOSStore.getState().items[0].quantity).toBe('2.0000');
});

test('does not transfer an invalid draft to a removed and re-added product line', () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem(liquidProduct);
    render(<POSCart />);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    fireEvent.change(within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Cloro suelto' }), {
        target: { value: '1,' },
    });
    expect(usePOSStore.getState().invalid_quantity_drafts).toHaveProperty('bleach-1:common');

    fireEvent.click(within(mobileCart).getByRole('button', { name: 'Eliminar Cloro suelto' }));
    expect(usePOSStore.getState().invalid_quantity_drafts).toEqual({});
    store.addItem(liquidProduct);
    expect(usePOSStore.getState().items[0].quantity).toBe('0.2500');
});

test('steps an integer commercial line consecutively without retaining an obsolete value', () => {
    render(<POSCart />);
    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const increase = within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Papel higiénico' });
    const decrease = within(mobileCart).getByRole('button', { name: 'Reducir cantidad de Papel higiénico' });

    ['2.0000', '3.0000', '4.0000', '5.0000'].forEach((quantity) => {
        fireEvent.click(increase);
        expect(usePOSStore.getState().items[0].quantity).toBe(quantity);
    });
    ['4.0000', '3.0000', '2.0000', '1.0000'].forEach((quantity) => {
        fireEvent.click(decrease);
        expect(usePOSStore.getState().items[0].quantity).toBe(quantity);
    });
});

test('keeps the POS input and totals synchronized when stepping from 2 to 1 and back to 2', async () => {
    const store = usePOSStore.getState();
    store.resetPOS();
    store.addItem({
        ...product,
        id: 'dove-1',
        name: 'Jabón Dove Botella 125 ml',
        sku: 'JABO-000001',
        price: 50,
        commercial_available_quantity: '80.0010',
    });
    const user = userEvent.setup();

    render(<><POSCart /><POSTotals /></>);

    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const input = within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Jabón Dove Botella 125 ml' });
    const increase = within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Jabón Dove Botella 125 ml' });
    const decrease = within(mobileCart).getByRole('button', { name: 'Reducir cantidad de Jabón Dove Botella 125 ml' });

    for (const expected of ['2', '3', '4', '5']) {
        await user.click(increase);
        expect(input).toHaveValue(expected);
    }
    for (const expected of ['4', '3', '2']) {
        await user.click(decrease);
        expect(input).toHaveValue(expected);
    }

    await user.click(decrease);
    expect(input).toHaveValue('1');
    expect(usePOSStore.getState().items[0]).toMatchObject({ quantity: '1.0000', subtotal: 50 });
    expect(decrease).toBeDisabled();
    expect(screen.getAllByText(/50,00/).length).toBeGreaterThanOrEqual(2);

    await user.click(increase);
    expect(input).toHaveValue('2');
    expect(usePOSStore.getState().items[0]).toMatchObject({ quantity: '2.0000', subtotal: 100 });
    expect(decrease).toBeEnabled();
    expect(screen.getAllByText(/100,00/).length).toBeGreaterThanOrEqual(2);
});

test('commits a valid manual POS quantity once before applying its step', () => {
    usePOSStore.getState().resetPOS();
    usePOSStore.getState().addItem({ ...product, commercial_available_quantity: '20.0000' });
    render(<POSCart />);
    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const input = within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Papel higiénico' });
    const increase = within(mobileCart).getByRole('button', { name: 'Aumentar cantidad de Papel higiénico' });
    const decrease = within(mobileCart).getByRole('button', { name: 'Reducir cantidad de Papel higiénico' });

    fireEvent.change(input, { target: { value: '10' } });
    fireEvent.click(increase);
    expect(usePOSStore.getState().items[0].quantity).toBe('11.0000');
    fireEvent.click(increase);
    expect(usePOSStore.getState().items[0].quantity).toBe('12.0000');
    fireEvent.click(increase);
    expect(usePOSStore.getState().items[0].quantity).toBe('13.0000');
    fireEvent.click(decrease);
    expect(usePOSStore.getState().items[0].quantity).toBe('12.0000');
    fireEvent.click(decrease);
    expect(usePOSStore.getState().items[0].quantity).toBe('11.0000');
});

test('keeps local quantity validation inline with distinct positive and unit-step messages', () => {
    render(<POSCart />);
    const mobileCart = screen.getByTestId('pos-cart-mobile');
    const input = within(mobileCart).getByRole('spinbutton', { name: 'Cantidad de Papel higiénico' });

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.blur(input);
    expect(within(mobileCart).getByRole('alert')).toHaveTextContent('La cantidad debe ser mayor a cero.');

    fireEvent.change(input, { target: { value: '1,5' } });
    fireEvent.blur(input);
    expect(within(mobileCart).getByRole('alert')).toHaveTextContent('Este producto se vende por unidad.');

    fireEvent.change(input, { target: { value: '2' } });
    fireEvent.blur(input);
    expect(within(mobileCart).queryByRole('alert')).not.toBeInTheDocument();
    expect(usePOSStore.getState().items[0].quantity).toBe('2.0000');
});
