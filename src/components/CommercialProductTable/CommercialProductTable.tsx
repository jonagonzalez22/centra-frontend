import { Button, Table } from 'antd';
import { Trash2 } from 'lucide-react';
import { useRef } from 'react';
import type { ReactNode } from 'react';
import type { ColumnsType } from 'antd/es/table';

export type CommercialProductTableItem = {
    key: string;
    name: string;
    sku: string;
    unit: string;
    price: ReactNode;
    subtotal: ReactNode;
    total: ReactNode;
    discount?: ReactNode;
};

type CommercialProductTableProps<T extends CommercialProductTableItem> = {
    items: T[];
    renderPriceList: (item: T, className?: string, size?: 'small' | 'middle') => ReactNode;
    renderQuantity: (item: T, className: string, unitClassName: string) => ReactNode;
    onRemove: (item: T) => void;
    removeLabel?: (item: T) => string;
    desktopTestId?: string;
    mobileTestId?: string;
    amountsPending?: boolean;
    amountsError?: boolean;
    desktopScroll?: boolean;
    verticalScroll?: boolean;
    mobileAmountMode?: 'pos' | 'line-total';
};

/**
 * POS cart presentation, deliberately free of commercial state and calculations.
 * Callers provide their own product lines and domain callbacks.
 */
export const CommercialProductTable = <T extends CommercialProductTableItem>({
    items,
    renderPriceList,
    renderQuantity,
    onRemove,
    removeLabel = (item) => `Eliminar ${item.name}`,
    desktopTestId = 'commercial-product-table-desktop',
    mobileTestId = 'commercial-product-table-mobile',
    amountsPending = false,
    amountsError = false,
    desktopScroll = true,
    verticalScroll = false,
    mobileAmountMode = 'pos',
}: CommercialProductTableProps<T>) => {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const columns: ColumnsType<T> = [
        {
            title: 'Producto',
            dataIndex: 'name',
            key: 'name',
            render: (_, record) => (
                <div className="min-w-0">
                    <div
                        className="break-words text-sm font-medium"
                    >
                        {record.name}
                    </div>
                    <div className="text-xs text-gray-400">{record.sku}</div>
                    {record.discount && (
                        <div className="whitespace-nowrap text-xs text-emerald-700">Descuento: -{record.discount}</div>
                    )}
                </div>
            ),
        },
        {
            title: 'Lista',
            key: 'price_list',
            width: 160,
            responsive: ['md'],
            render: (_, record) => renderPriceList(record, 'w-full max-w-[170px]'),
        },
        {
            title: 'Cant.',
            dataIndex: 'quantity',
            key: 'quantity',
            width: 170,
            render: (_, record) =>
                renderQuantity(record, 'w-20 [&_.ant-input-number-input]:text-center', 'text-xs text-gray-500'),
        },
        {
            title: 'Precio',
            dataIndex: 'price',
            key: 'price',
            width: 90,
            align: 'right',
            render: (_, record) => <span className="whitespace-nowrap text-sm">{record.price}</span>,
        },
        {
            title: 'Total',
            dataIndex: 'total',
            key: 'total',
            width: 100,
            align: 'right',
            render: (_, record) => <span className="whitespace-nowrap text-sm font-medium">{record.total}</span>,
        },
        {
            key: 'actions',
            width: 44,
            render: (_, record) => (
                <Button
                    type="text"
                    danger
                    size="small"
                    aria-label={removeLabel(record)}
                    icon={<Trash2 size={14} />}
                    onClick={() => onRemove(record)}
                />
            ),
        },
    ];

    return (
        <>
            {amountsPending && (
                <div className="mb-2 text-xs text-gray-500" aria-live="polite">
                    Actualizando importes…
                </div>
            )}
            {amountsError && (
                <div className="mb-2 text-xs text-red-600" role="status">
                    No fue posible actualizar los importes. Podés volver a intentarlo.
                </div>
            )}
            <div className="pos-cart-mobile space-y-3 md:hidden" data-testid={mobileTestId}>
                {items.map((item) => (
                    <article className="min-w-0 rounded-lg border border-gray-200 bg-white p-4" key={item.key}>
                        <header className="flex min-w-0 items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="m-0 break-words text-sm font-semibold text-gray-900">{item.name}</h3>
                                <p className="mt-1 break-all text-xs text-gray-500">{item.sku}</p>
                            </div>
                            <Button
                                type="text"
                                danger
                                size="small"
                                aria-label={removeLabel(item)}
                                className="min-h-10 min-w-10 shrink-0"
                                icon={<Trash2 size={14} />}
                                onClick={() => onRemove(item)}
                            />
                        </header>
                        <div className="mt-4">
                            <label className="mb-1 block text-xs font-medium text-gray-600">Lista de precios</label>
                            {renderPriceList(item, 'w-full', 'middle')}
                        </div>
                        <div className="mt-4 flex min-w-0 items-center justify-center gap-3">
                            {renderQuantity(item, 'w-24 [&_.ant-input-number-input]:text-center', 'shrink-0 text-sm font-medium text-gray-600')}
                        </div>
                        <div className="mt-4 flex items-end justify-between gap-3 border-t border-gray-100 pt-3">
                            <div className="text-xs text-gray-500">
                                <div>Precio unitario</div>
                                <div className="mt-1 text-sm font-medium text-gray-800">{item.price}/{item.unit}</div>
                            </div>
                            <div className="text-right">
                                <div className="text-xs text-gray-500">
                                    {mobileAmountMode === 'line-total' && !item.discount ? 'Total' : 'Subtotal'}
                                </div>
                                <div className="mt-1 text-base font-semibold text-gray-900">
                                    {mobileAmountMode === 'line-total' && !item.discount ? item.total : item.subtotal}
                                </div>
                            </div>
                        </div>
                        {item.discount && (
                            <div className="mt-2 flex items-center justify-between text-sm text-emerald-700">
                                <span>Descuento</span><span className="font-medium">-{item.discount}</span>
                            </div>
                        )}
                        {item.discount && (
                            <div className="mt-2 flex items-center justify-between text-sm font-semibold text-gray-900">
                                <span>Total</span><span>{item.total}</span>
                            </div>
                        )}
                    </article>
                ))}
            </div>
            <div
                ref={scrollContainerRef}
                className={`pos-cart-scroll hidden min-h-0 md:block${verticalScroll ? ' pos-cart-scroll--vertical lg:h-full lg:flex-1' : ''}`}
                data-testid={desktopTestId}
                tabIndex={0}
                aria-label="Tabla de productos. Desplazable horizontalmente cuando sea necesario."
            >
                <Table
                    className="pos-cart-table"
                    columns={columns}
                    dataSource={items}
                    rowKey="key"
                    pagination={false}
                    size="small"
                    tableLayout={desktopScroll ? undefined : 'fixed'}
                    scroll={desktopScroll ? { x: 'max-content' } : undefined}
                    sticky={desktopScroll ? { getContainer: () => scrollContainerRef.current ?? document.body } : undefined}
                />
            </div>
        </>
    );
};
