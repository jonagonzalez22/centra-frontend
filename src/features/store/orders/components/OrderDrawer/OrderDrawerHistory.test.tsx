import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OrderDrawerHistory from './OrderDrawerHistory';
import type { OrderHistoryEntry } from '../../interfaces/order.interface';

const entry = (overrides: Partial<OrderHistoryEntry> = {}): OrderHistoryEntry => ({
    id: 'history-1',
    type: 'order_created',
    occurred_at: '2026-09-04 15:32:00',
    title: 'Pedido creado',
    description: null,
    status: 'confirmed',
    user: { id: 'user-1', name: 'Ana Pérez' },
    route: null,
    details: null,
    ...overrides,
});

describe('OrderDrawerHistory', () => {
    test('shows payment registration details', () => {
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        type: 'payment_registered',
                        title: 'Pago registrado',
                        details: {
                            payment: {
                                payment_id: 'payment-1',
                                amount: 10000,
                                payment_method_name: 'Efectivo',
                                reference: null,
                                origin: 'manual_collection',
                            },
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Pago registrado')).toBeInTheDocument();
        expect(screen.getByText(/\$ 10\.000.*Efectivo/)).toBeInTheDocument();
    });

    test('shows a payment reversal with its available payment detail', () => {
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        type: 'payment_reversed',
                        title: 'Pago anulado',
                        details: {
                            reason_code: 'duplicate_payment',
                            reason_note: 'Registro duplicado',
                            payment: {
                                payment_id: 'payment-1',
                                amount: 10000,
                                payment_method_name: 'Efectivo',
                                reference: 'REF-1',
                                origin: 'manual_collection',
                            },
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Pago anulado')).toBeInTheDocument();
        expect(screen.getByText(/\$ 10\.000.*Efectivo.*REF-1/)).toBeInTheDocument();
        expect(screen.getByText('Motivo: Pago duplicado')).toBeInTheDocument();
        expect(screen.getByText('Observación: Registro duplicado')).toBeInTheDocument();
    });

    test('renders creation and route assignment as a compact timeline', () => {
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry(),
                    entry({
                        id: 'assignment-1',
                        type: 'route_assigned',
                        title: 'Asignado a ruta',
                        route: {
                            id: '12345678-route',
                            label: '#12345678',
                            status: 'planned',
                            operational_date: '2026-09-04',
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Pedido creado')).toBeInTheDocument();
        expect(screen.getByText('Asignado a ruta')).toBeInTheDocument();
        expect(screen.getByText('Ruta #12345678')).toBeInTheDocument();
    });

    test('marks reported deliveries provisional and keeps products collapsed', async () => {
        const user = userEvent.setup();
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        id: 'delivery-1',
                        type: 'delivery_reported',
                        title: 'Entrega informada',
                        description: 'Pendiente de conciliación',
                        status: 'provisional',
                        route: {
                            id: 'route-1',
                            label: '#RUTA0001',
                            status: 'awaiting_reconciliation',
                            operational_date: '2026-09-04',
                        },
                        details: {
                            driver: { id: 'driver-1', name: 'Juan Pérez' },
                            items: [
                                {
                                    id: 'item-1',
                                    product_id: 'product-1',
                                    product_name: 'Cemento 50kg',
                                    quantity_planned: "10.0000",
                                    quantity_loaded: "10.0000",
                                    quantity_delivered: "8.0000",
                                    stock_measurement_unit: { code: 'kg', symbol: 'kg' },
                                    discrepancies: [],
                                },
                                {
                                    id: 'item-2',
                                    product_id: 'product-2',
                                    product_name: 'Arena fina',
                                    quantity_planned: "5.0000",
                                    quantity_loaded: "5.0000",
                                    quantity_delivered: "5.0000",
                                    stock_measurement_unit: { code: 'kg', symbol: 'kg' },
                                    discrepancies: [],
                                },
                            ],
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Entrega informada')).toBeInTheDocument();
        expect(screen.getByText('Pendiente de conciliación')).toBeInTheDocument();
        expect(screen.getByText('Provisional')).toBeInTheDocument();
        expect(screen.queryByText('Cemento 50kg')).not.toBeInTheDocument();
        expect(screen.queryByText('Arena fina')).not.toBeInTheDocument();

        await user.click(screen.getByText('Ver detalle'));

        expect(screen.getByText('Cemento 50kg')).toBeInTheDocument();
        expect(screen.getByText('Arena fina')).toBeInTheDocument();
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
    });

    test('shows reconciled discrepancy information only inside delivery details', async () => {
        const user = userEvent.setup();
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        id: 'delivery-2',
                        type: 'delivery_reconciled_partial',
                        title: 'Entrega parcial conciliada',
                        description: 'Queda mercadería pendiente',
                        details: {
                            reconciled_by: { id: 'admin-1', name: 'María López' },
                            items: [
                                {
                                    id: 'item-1',
                                    product_id: 'product-1',
                                    product_name: 'Jabón Ariel x 1L',
                                    quantity_planned: "5.0000",
                                    quantity_loaded: "5.0000",
                                    quantity_delivered: "3.0000",
                                    stock_measurement_unit: { code: 'l', symbol: 'L' },
                                    discrepancies: [
                                        {
                                            id: 'discrepancy-1',
                                            quantity: "2.0000",
                                            resolution_type: 'damaged',
                                            status: 'resolved',
                                            notes: 'Merma durante el traslado',
                                            resolved_by: {
                                                id: 'admin-1',
                                                name: 'María López',
                                            },
                                            resolved_at: '2026-09-04 16:00:00',
                                        },
                                    ],
                                },
                            ],
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Entrega parcial conciliada')).toBeInTheDocument();
        expect(screen.getByText('Queda mercadería pendiente')).toBeInTheDocument();
        expect(screen.queryByText('Dañado / merma')).not.toBeInTheDocument();

        await user.click(screen.getByText('Ver detalle'));

        expect(screen.getAllByText('5 L')).toHaveLength(2);
        expect(screen.getByText('3 L')).toBeInTheDocument();
        expect(screen.getByText('2 L — Dañado / merma')).toBeInTheDocument();
        expect(screen.getByText('Merma durante el traslado')).toBeInTheDocument();
    });

    test('renders existing commercial events with their detail', async () => {
        const user = userEvent.setup();
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        id: 'event-1',
                        type: 'delivery_date_changed',
                        title: 'Fecha de entrega reprogramada',
                        details: {
                            previous_date: '2026-09-04',
                            new_date: '2026-09-06',
                            reason_code: 'customer_requested_reschedule',
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('Fecha de entrega reprogramada')).toBeInTheDocument();
        await user.click(screen.getByText('Ver detalle'));
        expect(screen.getByText('Solicitud del cliente')).toBeInTheDocument();
    });

    test('renders an item edit with commercial before and after values', async () => {
        const user = userEvent.setup();
        render(
            <OrderDrawerHistory
                loading={false}
                history={[
                    entry({
                        type: 'order_item_quantity_changed',
                        title: 'Cantidad de producto modificada',
                        description: 'La cantidad de Jabón Ariel x 1 L cambió de 6,5 L a 7 L.',
                        details: {
                            item_changes: [
                                {
                                    previous: {
                                        operation_item_id: 'line-1', product_id: 'product-1', product_name: 'Jabón Ariel x 1 L',
                                        measurement_unit_code: 'l', measurement_unit_symbol: 'L', price_list_id: null, price_list_name: null,
                                        quantity: '6.5000', unit_price: '2000.00', discount_percentage: '8.50', discount_amount: '1105.00',
                                        tax_amount: '0.00', subtotal: '12000.00', total: '12000.00',
                                    },
                                    new: {
                                        operation_item_id: 'line-1', product_id: 'product-1', product_name: 'Jabón Ariel x 1 L',
                                        measurement_unit_code: 'l', measurement_unit_symbol: 'L', price_list_id: null, price_list_name: null,
                                        quantity: '7.0000', unit_price: '2000.00', discount_percentage: '10.00', discount_amount: '1400.00',
                                        tax_amount: '0.00', subtotal: '14000.00', total: '14000.00',
                                    },
                                },
                            ],
                        },
                    }),
                ]}
            />
        );

        expect(screen.getByText('La cantidad de Jabón Ariel x 1 L cambió de 6,5 L a 7 L.')).toBeInTheDocument();
        await user.click(screen.getByText('Ver detalle'));
        expect(screen.getByText('Cantidad: 6,5 L → 7 L')).toBeInTheDocument();
        expect(screen.getByText('Descuento: 8,5 % → 10 %')).toBeInTheDocument();
        expect(screen.getByText('Importe: $ 12.000,00 → $ 14.000,00')).toBeInTheDocument();
        expect(screen.queryByText(/Precio unitario:/)).not.toBeInTheDocument();
    });

    test('renders the empty fallback when history is empty', () => {
        render(<OrderDrawerHistory loading={false} history={[]} />);

        expect(screen.getByText('Sin historial registrado')).toBeInTheDocument();
    });
});
