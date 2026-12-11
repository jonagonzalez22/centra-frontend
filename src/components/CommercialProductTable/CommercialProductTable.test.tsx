import { fireEvent, render, screen, within } from '@testing-library/react';
import { QuantityInput } from '@/components/QuantityInput';
import { CommercialProductTable } from './CommercialProductTable';

const item = {
    key: 'line-1',
    name: 'Toalla intercalada blanca caja',
    sku: 'PAPE-000003',
    unit: 'u',
    price: '$ 13.000,00',
    subtotal: '$ 13.000,00',
    total: '$ 11.050,00',
    discount: '$ 1.950,00',
};

const renderPriceList = () => <select aria-label="Lista de precios de Toalla"><option>Distribuidor · 15%</option></select>;
const renderQuantity = () => (
    <QuantityInput
        ariaLabel="Cantidad de Toalla"
        value="1.0000"
        min="1.0000"
        step="1.0000"
        onChange={() => undefined}
        onCommit={() => undefined}
        onDecrease={() => undefined}
        onIncrease={() => undefined}
        unitSymbol="u"
    />
);

const renderTable = (pending = false, onRemove = vi.fn()) => render(
    <CommercialProductTable
        items={[item]}
        amountsPending={pending}
        renderPriceList={renderPriceList}
        renderQuantity={renderQuantity}
        onRemove={onRemove}
    />
);

test('uses Total, not a redundant Subtotal, for an undiscounted budget mobile line', () => {
    const undiscounted = { ...item, key: 'line-2', discount: undefined, total: '$ 4.000,00' };
    render(
        <CommercialProductTable
            items={[undiscounted]}
            mobileAmountMode="line-total"
            renderPriceList={renderPriceList}
            renderQuantity={renderQuantity}
            onRemove={() => undefined}
        />
    );

    const mobile = screen.getByTestId('commercial-product-table-mobile');
    expect(within(mobile).getByText('Total')).toBeInTheDocument();
    expect(within(mobile).getByText('$ 4.000,00')).toBeInTheDocument();
    expect(within(mobile).queryByText('Subtotal')).not.toBeInTheDocument();
});

test('keeps subtotal, discount, and final total for a discounted budget mobile line', () => {
    render(
        <CommercialProductTable
            items={[item]}
            mobileAmountMode="line-total"
            renderPriceList={renderPriceList}
            renderQuantity={renderQuantity}
            onRemove={() => undefined}
        />
    );

    const mobile = screen.getByTestId('commercial-product-table-mobile');
    expect(within(mobile).getByText('Subtotal')).toBeInTheDocument();
    expect(within(mobile).getByText('Descuento')).toBeInTheDocument();
    expect(within(mobile).getByText('$ 11.050,00')).toBeInTheDocument();
});

test('uses the POS table structure and puts the discount below the SKU', () => {
    const { container } = renderTable();

    expect(screen.getByText('Lista de precios')).toBeInTheDocument();
    expect(screen.getAllByText('Descuento: -$ 1.950,00').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('option', { name: 'Distribuidor · 15%' }).length).toBeGreaterThan(0);
    expect(container.querySelector('.pos-cart-scroll')).toHaveClass('min-h-0');
    expect(container.querySelector('.pos-cart-scroll')).not.toHaveClass('pos-cart-scroll--vertical', 'lg:h-full');
});

test('only enables internal vertical scrolling when the caller explicitly requests it', () => {
    const { container } = render(
        <CommercialProductTable
            items={[item]}
            verticalScroll
            renderPriceList={renderPriceList}
            renderQuantity={renderQuantity}
            onRemove={() => undefined}
        />
    );

    expect(container.querySelector('.pos-cart-scroll')).toHaveClass('pos-cart-scroll--vertical', 'lg:h-full');
});

test('keeps the quantity input mounted while preview amounts are pending', () => {
    const view = renderTable();
    const input = screen.getAllByRole('spinbutton', { name: 'Cantidad de Toalla' })[0];
    input.focus();

    view.rerender(
        <CommercialProductTable
            items={[item]}
            amountsPending
            renderPriceList={renderPriceList}
            renderQuantity={renderQuantity}
            onRemove={() => undefined}
        />
    );

    expect(screen.getByText('Actualizando importes…')).toBeInTheDocument();
    expect(screen.getAllByRole('spinbutton', { name: 'Cantidad de Toalla' })[0]).toBe(input);
    expect(document.activeElement).toBe(input);
});

test('keeps the POS deletion action separate from totals', () => {
    const onRemove = vi.fn();
    renderTable(false, onRemove);

    fireEvent.click(screen.getAllByRole('button', { name: 'Eliminar Toalla intercalada blanca caja' })[0]);
    expect(onRemove).toHaveBeenCalledWith(item);
});

test('reports a preview error without replacing the product controls', () => {
    render(
        <CommercialProductTable
            items={[item]}
            amountsError
            renderPriceList={renderPriceList}
            renderQuantity={renderQuantity}
            onRemove={() => undefined}
        />
    );

    expect(screen.getByRole('status')).toHaveTextContent('No fue posible actualizar los importes');
    expect(screen.getAllByRole('spinbutton', { name: 'Cantidad de Toalla' })).toHaveLength(2);
});
