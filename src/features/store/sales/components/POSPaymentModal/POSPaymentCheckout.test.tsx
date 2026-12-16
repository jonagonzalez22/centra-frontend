import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, vi } from 'vitest';
import { SalesService } from '../../services/sales.service';
import { POSPaymentCheckout } from './POSPaymentCheckout';

vi.mock('../../services/sales.service', () => ({
    SalesService: { getPaymentMethods: vi.fn() },
}));

const renderCheckout = (onConfirm = vi.fn().mockResolvedValue(undefined)) =>
    render(
        <POSPaymentCheckout
            open
            title="Convertir presupuesto a venta"
            total={12869.25}
            subtotal={12869.25}
            discount={0}
            itemCount={2}
            confirmLabel="Confirmar venta"
            onClose={vi.fn()}
            onConfirm={onConfirm}
        />
    );

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(SalesService.getPaymentMethods).mockResolvedValue([
        { id: 'cash-store', name: 'Efectivo', code: 'cash', requires_reference: false },
        {
            id: 'transfer-store',
            name: 'Transferencia',
            code: 'transfer',
            requires_reference: true,
        },
        { id: 'card-store', name: 'Tarjeta', code: 'card', requires_reference: false },
    ]);
});

test('sends only the applied cash amount in a mixed payment with change', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    renderCheckout(onConfirm);

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Transferencia'));
    await user.type(screen.getByRole('spinbutton', { name: 'Importe aplicado' }), '10000');
    await user.type(screen.getByRole('textbox', { name: 'Referencia' }), 'TRX-123');
    await user.click(screen.getByRole('button', { name: 'Agregar otro medio de pago' }));
    await user.click(screen.getAllByRole('combobox')[1]);
    const cashOptions = await screen.findAllByText('Efectivo');
    await user.click(cashOptions[cashOptions.length - 1]);
    await user.type(screen.getByRole('spinbutton', { name: 'Efectivo recibido' }), '3000');

    const summary = screen.getByRole('region', { name: 'Resumen del pago' });
    expect(summary).toHaveTextContent('Importe aplicado');
    expect(summary).toHaveTextContent('12.869,25');
    expect(summary).toHaveTextContent('Vuelto');
    expect(summary).toHaveTextContent('130,75');
    await user.click(screen.getByRole('button', { name: 'Confirmar venta' }));

    await waitFor(() =>
        expect(onConfirm).toHaveBeenCalledWith([
            { store_payment_method_id: 'transfer-store', amount: 10000, reference: 'TRX-123' },
            { store_payment_method_id: 'cash-store', amount: 2869.25 },
        ])
    );
});

test('requires a reference before confirming a payment method that requires one', async () => {
    const user = userEvent.setup();
    renderCheckout();

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByText('Transferencia'));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Importe aplicado' }), {
        target: { value: '12869,25' },
    });

    expect(screen.getByText('Completá las referencias requeridas.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled();

    await user.type(screen.getByRole('textbox', { name: 'Referencia' }), 'TRX-123');
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeEnabled();
});

test('uses a compact, scrollable payment presentation for budget conversion without repeating totals', async () => {
    render(
        <POSPaymentCheckout
            open
            title="Convertir presupuesto a venta"
            total={12869.25}
            subtotal={12869.25}
            discount={0}
            itemCount={1}
            confirmLabel="Confirmar venta"
            presentation="budget-conversion"
            onClose={vi.fn()}
            onConfirm={vi.fn().mockResolvedValue(undefined)}
            summary={
                <div>
                    <span>PRES-000001 · Versión 1</span>
                    <span>Mostrador</span>
                    <span>1 producto</span>
                    <span>Total a cobrar</span>
                </div>
            }
        />
    );

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    expect(screen.getAllByText('Total a cobrar')).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Medios de pago' })).toBeInTheDocument();
    const paymentSummary = screen.getByRole('region', { name: 'Resumen del pago' });
    expect(paymentSummary).not.toHaveTextContent('Subtotal');
    expect(paymentSummary).not.toHaveTextContent(/^Total$/);
    const heading = screen.getByRole('heading', { name: 'Medios de pago' });
    const checkoutBody = heading.closest('.ant-modal-body, .ant-drawer-body');
    expect(checkoutBody).not.toBeNull();
    expect(checkoutBody).toHaveStyle({ minHeight: '0', overflowY: 'auto' });
    expect(
        heading.closest('.pos-payment-checkout-modal, .pos-payment-checkout-drawer')
    ).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled();
});

test('keeps a single scrollable payment body and accessible footer with three payment rows', async () => {
    const user = userEvent.setup();
    renderCheckout();

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Agregar otro medio de pago' }));
    await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Agregar otro medio de pago' }));
    await waitFor(() => expect(screen.getAllByRole('combobox')).toHaveLength(3));

    const heading = screen.getByRole('heading', { name: 'Medios de pago' });
    const checkoutBody = heading.closest('.ant-modal-body, .ant-drawer-body');
    expect(checkoutBody).toHaveStyle({ minHeight: '0', overflowY: 'auto' });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Confirmar venta' })).toBeDisabled();
});

test('keeps payments, hides the stock notice, and allows retry after a structured stock error', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn().mockRejectedValueOnce(new Error('stock')).mockResolvedValueOnce(undefined);
    render(
        <POSPaymentCheckout
            open
            title="Convertir presupuesto a venta"
            total={100}
            subtotal={100}
            discount={0}
            itemCount={1}
            presentation="budget-conversion"
            confirmLabel="Confirmar venta"
            notice={<p>El stock se verificará al confirmar.</p>}
            formatError={() => ({
                kind: 'stock',
                title: 'Stock insuficiente',
                description: <p>No hay stock suficiente en las siguientes fuentes:</p>,
            })}
            onClose={vi.fn()}
            onConfirm={onConfirm}
        />
    );

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    await user.click(screen.getByRole('combobox'));
    const cashOptions = await screen.findAllByText('Efectivo');
    await user.click(cashOptions[cashOptions.length - 1]);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Efectivo recibido' }), {
        target: { value: '100' },
    });

    const confirm = screen.getByRole('button', { name: 'Confirmar venta' });
    await user.click(confirm);
    await waitFor(() => expect(screen.getByText('Stock insuficiente')).toBeInTheDocument());

    expect(screen.queryByText('El stock se verificará al confirmar.')).not.toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Efectivo recibido' })).not.toHaveValue('');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Cerrar error' }));
    expect(screen.queryByText('Stock insuficiente')).not.toBeInTheDocument();
    expect(screen.getByText('El stock se verificará al confirmar.')).toBeInTheDocument();

    await user.click(confirm);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(2));
});

test('prevents duplicate confirmation while a sale request is pending', async () => {
    const user = userEvent.setup();
    let resolveConfirmation: (() => void) | undefined;
    const onConfirm = vi.fn(
        () =>
            new Promise<void>((resolve) => {
                resolveConfirmation = resolve;
            })
    );
    renderCheckout(onConfirm);

    await waitFor(() => expect(SalesService.getPaymentMethods).toHaveBeenCalled());
    await user.click(screen.getByRole('combobox'));
    const cashOptions = await screen.findAllByText('Efectivo');
    await user.click(cashOptions[cashOptions.length - 1]);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Efectivo recibido' }), {
        target: { value: '12869,25' },
    });

    const confirm = screen.getByRole('button', { name: 'Confirmar venta' });
    await user.dblClick(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    resolveConfirmation?.();
    await waitFor(() => expect(confirm).toBeEnabled());
});
