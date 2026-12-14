import { Collapse, Descriptions, Empty, Spin, Timeline } from 'antd';
import Table from '@/components/Table/Table';
import Tag from '@/components/Tag/Tag';
import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import { formatCurrencyWithCents, formatDate, formatDateShort } from '@/utils/formatters';
import { formatQuantityForDisplay, formatQuantityWithUnit } from '@/utils/quantity';
import type {
    OrderHistoryDetails,
    OrderHistoryItemChange,
    OrderHistoryDiscrepancy,
    OrderHistoryEntry,
    OrderHistoryItem,
} from '../../interfaces/order.interface';

interface OrderDrawerHistoryProps {
    history: OrderHistoryEntry[];
    loading: boolean;
}

const RESOLUTION_LABELS: Record<string, string> = {
    returned: 'Devuelto a depósito',
    rejected_by_customer: 'Rechazado por cliente',
    missing: 'Faltante / extraviado',
    damaged: 'Dañado / merma',
    pending_redelivery: 'Pendiente de reentrega',
    extra_sale: 'Venta extra',
    other: 'Otro',
};

const REASON_LABELS: Record<string, string> = {
    customer_requested_reschedule: 'Solicitud del cliente',
    customer_absent: 'Cliente ausente',
    address_closed: 'Domicilio cerrado',
    weather_conditions: 'Condiciones climáticas',
    operational_issue: 'Problema operativo',
    customer_cancelled: 'Cancelado por cliente',
    payment_failed: 'Pago fallido',
    out_of_stock: 'Sin stock',
    pricing_error: 'Error de precio',
    duplicate_order: 'Pedido duplicado',
    payment_error: 'Pago registrado por error',
    duplicate_payment: 'Pago duplicado',
    wrong_amount: 'Importe incorrecto',
    wrong_payment_method: 'Medio de pago incorrecto',
    other: 'Otro',
};

const discrepancySummary = (
    discrepancy: OrderHistoryDiscrepancy,
    unitSymbol?: string | null,
): string => {
    const resolution = discrepancy.resolution_type
        ? (RESOLUTION_LABELS[discrepancy.resolution_type] ?? discrepancy.resolution_type)
        : 'Sin resolver';

    return `${formatQuantityWithUnit(discrepancy.quantity, unitSymbol)} — ${resolution}`;
};

const DeliveryDetails = ({ details }: { details: OrderHistoryDetails }) => {
    const items = details.items ?? [];
    const columns = [
        {
            title: 'Producto',
            key: 'product_name',
            render: (_: unknown, record?: Record<string, unknown>) =>
                (record as unknown as OrderHistoryItem).product_name || 'Producto',
        },
        {
            title: 'Plan.',
            dataIndex: 'quantity_planned',
            key: 'quantity_planned',
            width: 70,
            render: (quantity: unknown, record?: Record<string, unknown>) => {
                const item = record as unknown as OrderHistoryItem;

                return typeof quantity === 'string'
                    ? formatQuantityWithUnit(quantity, item.stock_measurement_unit?.symbol)
                    : '—';
            },
        },
        {
            title: 'Carg.',
            dataIndex: 'quantity_loaded',
            key: 'quantity_loaded',
            width: 70,
            render: (quantity: unknown, record?: Record<string, unknown>) => {
                const item = record as unknown as OrderHistoryItem;

                return typeof quantity === 'string'
                    ? formatQuantityWithUnit(quantity, item.stock_measurement_unit?.symbol)
                    : '—';
            },
        },
        {
            title: 'Entreg.',
            dataIndex: 'quantity_delivered',
            key: 'quantity_delivered',
            width: 80,
            render: (quantity: unknown, record?: Record<string, unknown>) => {
                const item = record as unknown as OrderHistoryItem;

                return typeof quantity === 'string'
                    ? formatQuantityWithUnit(quantity, item.stock_measurement_unit?.symbol)
                    : '—';
            },
        },
    ];

    return (
        <div className="space-y-3">
            {(details.driver || details.reconciled_by) && (
                <Descriptions column={1} size="small">
                    {details.driver && (
                        <Descriptions.Item label="Conductor">
                            {details.driver.name}
                        </Descriptions.Item>
                    )}
                    {details.reconciled_by && (
                        <Descriptions.Item label="Conciliado por">
                            {details.reconciled_by.name}
                        </Descriptions.Item>
                    )}
                </Descriptions>
            )}

            <Table
                columns={columns}
                dataSource={items as unknown as Record<string, unknown>[]}
                pagination={false}
                size="small"
                scroll={{ x: 'max-content' }}
            />

            {items.some((item) => item.discrepancies.length > 0) && (
                <div>
                    <div className="font-medium text-xs mb-2">Discrepancias</div>
                    <div className="space-y-2">
                        {items.flatMap((item) =>
                            item.discrepancies.map((discrepancy) => (
                                <div
                                    key={discrepancy.id}
                                    className="rounded border border-gray-200 px-3 py-2 text-xs"
                                >
                                    <div className="font-medium">
                                        {item.product_name || 'Producto'}
                                    </div>
                                    <div className="text-gray-600">
                                        {discrepancySummary(
                                            discrepancy,
                                            item.stock_measurement_unit?.symbol,
                                        )}
                                    </div>
                                    {discrepancy.notes && (
                                        <div className="text-gray-500">{discrepancy.notes}</div>
                                    )}
                                    {discrepancy.resolved_by && (
                                        <div className="text-gray-400 mt-1">
                                            {discrepancy.resolved_by.name}
                                            {discrepancy.resolved_at &&
                                                ` — ${formatDate(discrepancy.resolved_at)}`}
                                        </div>
                                    )}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

const CommercialDetails = ({ details }: { details: OrderHistoryDetails }) => (
    <Descriptions column={1} size="small">
        {details.previous_date && details.new_date && (
            <Descriptions.Item label="Fecha de entrega">
                {formatDateShort(details.previous_date)} → {formatDateShort(details.new_date)}
            </Descriptions.Item>
        )}
        {details.reason_code && (
            <Descriptions.Item label="Motivo">
                {REASON_LABELS[details.reason_code] ?? details.reason_code}
            </Descriptions.Item>
        )}
        {details.reason_note && (
            <Descriptions.Item label="Detalle">{details.reason_note}</Descriptions.Item>
        )}
    </Descriptions>
);

const CommercialItemChanges = ({ changes }: { changes: OrderHistoryItemChange[] }) => (
    <div className="space-y-3 text-sm">
        {changes.map((change, index) => {
            const previous = change.previous;
            const current = change.new;
            const item = current ?? previous;
            if (!item) return null;

            const quantity = (snapshot: typeof item) =>
                formatQuantityWithUnit(snapshot.quantity, snapshot.measurement_unit_symbol);
            const money = (value: string) => formatCurrencyWithCents(Number(value));
            const percentage = (value: string) => `${formatDiscountPercentage(value).replace('%', '')} %`;
            const changed = (field: keyof typeof item) =>
                !previous || !current || previous[field] !== current[field];
            const singleValue = <T,>(value: T, formatter: (input: T) => string) => formatter(value);
            const transition = <T,>(before: T, after: T, formatter: (input: T) => string) =>
                `${formatter(before)} → ${formatter(after)}`;

            return (
                <div key={item.operation_item_id ?? index} className="space-y-1">
                    <div className="font-medium">{item.product_name || 'Producto'}</div>
                    {changed('quantity') && (
                        <div>
                            {previous && current
                                ? `Cantidad: ${transition(previous, current, quantity)}`
                                : `${current ? 'Cantidad agregada' : 'Cantidad eliminada'}: ${singleValue(item, quantity)}`}
                        </div>
                    )}
                    {changed('price_list_name') && (
                        <div>
                            {previous && current
                                ? `Lista de precios: ${previous.price_list_name ?? 'Común'} → ${current.price_list_name ?? 'Común'}`
                                : `Lista de precios: ${item.price_list_name ?? 'Común'}`}
                        </div>
                    )}
                    {changed('unit_price') && (
                        <div>
                            {previous && current
                                ? `Precio unitario: ${transition(previous.unit_price, current.unit_price, money)}`
                                : `Precio unitario: ${singleValue(item.unit_price, money)}`}
                        </div>
                    )}
                    {changed('discount_percentage') && (
                        <div>
                            {previous && current
                                ? `Descuento: ${transition(previous.discount_percentage, current.discount_percentage, percentage)}`
                                : `Descuento: ${singleValue(item.discount_percentage, percentage)}`}
                        </div>
                    )}
                    {changed('tax_amount') && (
                        <div>
                            {previous && current
                                ? `Impuesto: ${transition(previous.tax_amount, current.tax_amount, money)}`
                                : `Impuesto: ${singleValue(item.tax_amount, money)}`}
                        </div>
                    )}
                    {changed('total') && (
                        <div>
                            {previous && current
                                ? `Importe: ${transition(previous.total, current.total, money)}`
                                : `Importe: ${singleValue(item.total, money)}`}
                        </div>
                    )}
                    {change.created_line_id && <div className="text-gray-500">Se creó una línea por el snapshot físico vigente.</div>}
                    {change.merged_into_line_id && <div className="text-gray-500">La línea se integró con otra de las mismas condiciones comerciales.</div>}
                </div>
            );
        })}
    </div>
);

const EventDetails = ({ event }: { event: OrderHistoryEntry }) => {
    if (!event.details) return null;

    const isDelivery = (event.details.items?.length ?? 0) > 0;
    const isRemainingCancellation = event.type === 'remaining_delivery_cancelled';
    const itemChanges = event.details.item_changes ?? [];

    if (
        (event.type === 'payment_registered' || event.type === 'payment_reversed') &&
        event.details.payment
    ) {
        const payment = event.details.payment;
        return (
            <div className="mt-1 text-xs text-gray-600">
                <div>
                    {formatCurrencyWithCents(payment.amount)} · {payment.payment_method_name}
                    {payment.reference && ` · Ref. ${payment.reference}`}
                </div>
                {event.type === 'payment_reversed' && event.details.reason_code && (
                    <div>Motivo: {REASON_LABELS[event.details.reason_code] ?? '—'}</div>
                )}
                {event.type === 'payment_reversed' && event.details.reason_note && (
                    <div>Observación: {event.details.reason_note}</div>
                )}
            </div>
        );
    }

    return (
        <Collapse
            ghost
            size="small"
            className="mt-1"
            items={[
                {
                    key: 'details',
                    label: 'Ver detalle',
                    children: isRemainingCancellation ? (
                        <div className="space-y-1 text-sm">
                            {event.details.items?.map((item) => (
                                <div key={item.product_id} className="flex justify-between gap-3">
                                    <span>{item.product_name || 'Producto'}</span>
                                    <span>
                                        {formatQuantityForDisplay(item.pending_quantity ?? '0.0000')}{' '}
                                        canceladas
                                    </span>
                                </div>
                            ))}
                        </div>
                    ) : itemChanges.length > 0 ? (
                        <CommercialItemChanges changes={itemChanges} />
                    ) : isDelivery ? (
                        <DeliveryDetails details={event.details} />
                    ) : (
                        <CommercialDetails details={event.details} />
                    ),
                },
            ]}
        />
    );
};

const OrderDrawerHistory: React.FC<OrderDrawerHistoryProps> = ({ history, loading }) => {
    if (loading) {
        return (
            <div className="flex justify-center py-8">
                <Spin />
            </div>
        );
    }

    if (history.length === 0) {
        return (
            <Empty description="Sin historial registrado" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        );
    }

    return (
        <Timeline
            items={history.map((event) => ({
                color: event.status === 'provisional' ? 'orange' : 'blue',
                children: (
                    <div className="text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{event.title}</span>
                            {event.status === 'provisional' && (
                                <Tag color="orange">Provisional</Tag>
                            )}
                        </div>

                        {event.description && (
                            <div className="text-gray-600">{event.description}</div>
                        )}

                        {event.route && (
                            <div className="text-gray-500 text-xs mt-1">
                                Ruta {event.route.label}
                            </div>
                        )}

                        <div className="text-gray-400 text-xs mt-1">
                            {event.user && `${event.user.name} — `}
                            {formatDate(event.occurred_at)}
                        </div>

                        <EventDetails event={event} />
                    </div>
                ),
            }))}
        />
    );
};

export default OrderDrawerHistory;
