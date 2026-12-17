import { ClearOutlined, MoreOutlined, SearchOutlined } from '@ant-design/icons';
import {
    Alert,
    DatePicker,
    Descriptions,
    Dropdown,
    Empty,
    Select,
    Spin,
    Table as AntTable,
    Tooltip,
} from 'antd';
import type { MenuProps } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { TableProps } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import Drawer from '@/components/Drawer/Drawer';
import { Button } from '@/components/Button';
import Input from '@/components/Input/Input';
import { CanDo } from '@/components/auth/CanDo';
import Tag from '@/components/Tag/Tag';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/useAuthStore.store';
import { formatCurrencyWithCents } from '@/utils/formatters';
import { formatQuantityWithUnit } from '@/utils/quantity';
import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import { CancelSaleModal } from '@/features/store/sales/components/CancelSaleModal';
import { SaleDetailHistory } from '@/features/store/sales/components/SaleDetailHistory';
import { printTicketReceipt } from '@/features/store/sales/documents/ticket-print.service';
import {
    createA4ReceiptPdf,
    printA4PdfBlob,
} from '@/features/store/sales/documents/a4-pdf.service';
import { SalesService } from '@/features/store/sales/services/sales.service';
import type {
    PaginatedSales,
    SaleDetail,
    SaleListItem,
    SalesFilters,
} from '@/features/store/sales/interfaces/sale.interface';
import './SalesHistoryPage.css';

const initialFilters: SalesFilters = {
    page: 1,
    per_page: 15,
    sort_by: 'created_at',
    sort_direction: 'desc',
};

const statusLabel = (status: string) =>
    status === 'confirmed' ? 'Confirmada' : status === 'cancelled' ? 'Cancelada' : status;
const statusColor = (status: string) =>
    status === 'confirmed' ? 'green' : status === 'cancelled' ? 'red' : 'default';
const formatSaleDateTime = (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm');

export const SalesHistoryPage = () => {
    const { can } = usePermissions();
    const user = useAuthStore((state) => state.user);
    const sessionKey = `${user?.id ?? ''}:${user?.store_id ?? ''}`;
    const activeSessionKey = useRef(sessionKey);
    const listRequestId = useRef(0);
    const detailRequestId = useRef(0);
    const [searchParams] = useSearchParams();
    const [filters, setFilters] = useState<SalesFilters>(() => {
        const operationNumber = searchParams.get('operation_number')?.trim();
        return operationNumber
            ? { ...initialFilters, operation_number: operationNumber }
            : initialFilters;
    });
    const [data, setData] = useState<PaginatedSales>({
        items: [],
        total: 0,
        per_page: 15,
        current_page: 1,
        last_page: 1,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [detail, setDetail] = useState<SaleDetail | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [printing, setPrinting] = useState(false);
    const [saleToCancel, setSaleToCancel] = useState<SaleListItem | null>(null);

    const load = useCallback(async () => {
        const requestId = ++listRequestId.current;
        const requestSessionKey = sessionKey;
        setLoading(true);
        setError(null);
        try {
            const result = await SalesService.getHistory(filters);
            if (requestId === listRequestId.current && activeSessionKey.current === requestSessionKey) {
                setData(result);
            }
        } catch {
            if (requestId === listRequestId.current && activeSessionKey.current === requestSessionKey) {
                setError('No se pudieron cargar las ventas.');
            }
        } finally {
            if (requestId === listRequestId.current && activeSessionKey.current === requestSessionKey) {
                setLoading(false);
            }
        }
    }, [filters, sessionKey]);
    useEffect(() => {
        void load();
    }, [load]);
    const getReceipt = async (sale: SaleListItem | SaleDetail) => SalesService.getSalesReceipt(sale.id);
    const handleUnavailableSale = () => {
        setDetail(null);
        setSaleToCancel(null);
        void load().finally(() => setError('La venta ya no está disponible.'));
    };
    useEffect(() => {
        if (activeSessionKey.current === sessionKey) return;
        activeSessionKey.current = sessionKey;
        listRequestId.current += 1;
        setData({ items: [], total: 0, per_page: 15, current_page: 1, last_page: 1 });
        setDetail(null);
        setDetailLoading(false);
        setSaleToCancel(null);
        setError(null);
        detailRequestId.current += 1;
        void load();
    }, [load, sessionKey]);
    const printTicket = async (sale: SaleListItem | SaleDetail) => {
        const requestSessionKey = activeSessionKey.current;
        setPrinting(true);
        try {
            const receipt = await getReceipt(sale);
            if (activeSessionKey.current !== requestSessionKey) return;
            await printTicketReceipt(receipt);
        } catch (error) {
            if ((error as { status?: number }).status === 404) handleUnavailableSale();
            else setError('No se pudo imprimir el ticket.');
        } finally {
            setPrinting(false);
        }
    };
    const printA4 = async (sale: SaleListItem | SaleDetail) => {
        const requestSessionKey = activeSessionKey.current;
        setPrinting(true);
        try {
            const value = await getReceipt(sale);
            if (activeSessionKey.current !== requestSessionKey) return;
            await printA4PdfBlob(await createA4ReceiptPdf(value));
        } catch (error) {
            if ((error as { status?: number }).status === 404) handleUnavailableSale();
            else setError('No se pudo generar el comprobante A4.');
        } finally {
            setPrinting(false);
        }
    };
    const openDetail = async (id: string) => {
        const requestId = ++detailRequestId.current;
        const requestSessionKey = activeSessionKey.current;
        setDetail(null);
        setDetailLoading(true);
        try {
            const result = await SalesService.getSaleById(id);
            if (requestId === detailRequestId.current && activeSessionKey.current === requestSessionKey) {
                setDetail(result);
            }
        } catch (error) {
            if (requestId !== detailRequestId.current || activeSessionKey.current !== requestSessionKey) return;
            if ((error as { status?: number }).status === 404) handleUnavailableSale();
            else setError('No se pudo cargar el detalle de la venta.');
        } finally {
            if (requestId === detailRequestId.current && activeSessionKey.current === requestSessionKey) {
                setDetailLoading(false);
            }
        }
    };
    const handleSaleCancelled = async (saleId: string) => {
        await load();
        if (detail?.id === saleId) await openDetail(saleId);
    };
    const columns: ColumnsType<SaleListItem> = [
        {
            title: 'Venta',
            dataIndex: 'operation_number',
            key: 'operation_number',
            render: (value, sale) => (
                <Button
                    variant="link"
                    label={value}
                    className="sales-history-operation-link h-auto p-0 font-medium"
                    aria-label={`Ver detalle de ${value}`}
                    action={() => void openDetail(sale.id)}
                />
            ),
        },
        {
            title: 'Fecha',
            dataIndex: 'created_at',
            key: 'created_at',
            sorter: true,
            sortDirections: ['ascend', 'descend', 'ascend'],
            sortOrder: filters.sort_direction === 'asc' ? 'ascend' : 'descend',
            render: (v) => formatSaleDateTime(v),
        },
        {
            title: 'Cliente',
            key: 'customer',
            responsive: ['md'],
            render: (_, sale) => sale.customer_display_name ?? sale.customer?.name ?? '—',
        },
        {
            title: 'Cajero',
            key: 'cashier',
            responsive: ['md'],
            render: (_, sale) => sale.created_by?.name ?? '—',
        },
        {
            title: 'Total',
            dataIndex: 'total',
            key: 'total',
            align: 'right',
            render: (v) => formatCurrencyWithCents(v),
        },
        {
            title: 'Estado',
            dataIndex: 'status',
            key: 'status',
            render: (v) => <Tag color={statusColor(v)}>{statusLabel(v)}</Tag>,
        },
        ...(can('sales_history.print') || can('sales.cancel')
            ? [
                  {
                      title: 'Acciones',
                      key: 'actions',
                      width: 72,
                      align: 'center' as const,
                      render: (_: unknown, sale: SaleListItem) => {
                          const canPrint = can('sales_history.print');
                          const canCancel = can('sales.cancel') && sale.status === 'confirmed';
                          const items: MenuProps['items'] = [
                              ...(canPrint
                                  ? [
                                        {
                                            key: 'ticket',
                                            label: 'Imprimir ticket',
                                            disabled: printing,
                                            onClick: () => void printTicket(sale),
                                        },
                                        {
                                            key: 'a4',
                                            label: 'Imprimir A4',
                                            disabled: printing,
                                            onClick: () => void printA4(sale),
                                        },
                                    ]
                                  : []),
                              ...(canPrint && canCancel ? [{ type: 'divider' as const }] : []),
                              ...(canCancel
                                  ? [
                                        {
                                            key: 'cancel',
                                            label: 'Cancelar venta',
                                            danger: true,
                                            onClick: () => setSaleToCancel(sale),
                                        },
                                    ]
                                  : []),
                          ];
                          if (items.length === 0) return null;
                          return (
                              <Dropdown
                                  menu={{ items }}
                                  trigger={['click']}
                                  placement="bottomRight"
                              >
                                  <Button
                                      variant="text"
                                      icon={<MoreOutlined />}
                                      aria-label={`Acciones de ${sale.operation_number}`}
                                  />
                              </Dropdown>
                          );
                      },
                  },
              ]
            : []),
    ] as ColumnsType<SaleListItem>;
    const handleTableChange: TableProps<SaleListItem>['onChange'] = (_, __, sorter, extra) => {
        if (extra.action !== 'sort') return;

        const activeSorter = Array.isArray(sorter) ? sorter[0] : sorter;

        if (activeSorter.field !== 'created_at') return;

        setFilters((current) => ({
            ...current,
            page: 1,
            sort_by: 'created_at',
            sort_direction: activeSorter.order === 'ascend' ? 'asc' : 'desc',
        }));
    };
    const clearFilters = () => setFilters({ ...initialFilters });
    const hasActiveFilters = Boolean(
        filters.operation_number || filters.date_from || filters.date_to || filters.status
    );
    const renderProductDetails = (name: string, item: SaleDetail['items'][number]) => {
        const rawPercentage = item.discount_percentage;
        const hasPercentage =
            rawPercentage !== null &&
            rawPercentage !== undefined &&
            (item.price_list_id != null || Number(rawPercentage) > 0);
        const percentage = hasPercentage ? formatDiscountPercentage(String(rawPercentage)) : null;
        const listLabel = item.price_list_name
            ? `${item.price_list_name}${percentage ? ` · ${percentage}` : ''}`
            : null;
        const discount = Number(item.discount_amount ?? 0);
        return (
            <div className="min-w-[130px]">
                <div>{name}</div>
                {listLabel && <div className="text-xs text-gray-500">{listLabel}</div>}
                <div className="mt-1 space-y-0.5 text-xs text-gray-500 md:hidden">
                    <div>
                        {formatQuantityWithUnit(item.quantity, item.stock_measurement_unit?.symbol)}{' '}
                        · {formatCurrencyWithCents(item.price)} c/u
                    </div>
                    <div>
                        Descuento:{' '}
                        {discount > 0
                            ? `-${formatCurrencyWithCents(discount)}${hasPercentage ? ` (${percentage})` : ''}`
                            : '—'}
                    </div>
                </div>
            </div>
        );
    };
    const renderNetSubtotal = (subtotal: number, item: SaleDetail['items'][number]) =>
        formatCurrencyWithCents(Math.max(0, Number(subtotal) - Number(item.discount_amount ?? 0)));
    return (
        <>
            <div className="space-y-5">
                <div>
                    <h1 className="m-0 text-2xl font-bold">Historial de ventas</h1>
                    <p className="mt-1 text-gray-500">
                        Consultá ventas y reimprimí sus comprobantes.
                    </p>
                </div>
                {error && (
                    <Alert
                        type="error"
                        message={error}
                        showIcon
                        closable
                        onClose={() => setError(null)}
                    />
                )}
                <div className="flex flex-wrap items-center gap-3">
                    <div className="w-full sm:w-[220px]">
                        <Input
                            prefix={<SearchOutlined />}
                            placeholder="Nro. de venta"
                            value={filters.operation_number}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                setFilters({
                                    ...filters,
                                    operation_number: e.target.value,
                                    page: 1,
                                })
                            }
                        />
                    </div>
                    <DatePicker
                        className="w-full sm:w-40"
                        format="DD/MM/YYYY"
                        placeholder="Desde"
                        value={filters.date_from ? dayjs(filters.date_from) : null}
                        onChange={(v) =>
                            setFilters({ ...filters, date_from: v?.format('YYYY-MM-DD'), page: 1 })
                        }
                    />
                    <DatePicker
                        className="w-full sm:w-40"
                        format="DD/MM/YYYY"
                        placeholder="Hasta"
                        value={filters.date_to ? dayjs(filters.date_to) : null}
                        onChange={(v) =>
                            setFilters({ ...filters, date_to: v?.format('YYYY-MM-DD'), page: 1 })
                        }
                    />
                    <div className="flex w-full gap-3 sm:w-auto">
                        <Select
                            allowClear
                            placeholder="Estado"
                            className="flex-1 sm:w-40 sm:flex-none"
                            value={filters.status}
                            options={[
                                { value: 'confirmed', label: 'Confirmada' },
                                { value: 'cancelled', label: 'Cancelada' },
                            ]}
                            onChange={(v) => setFilters({ ...filters, status: v, page: 1 })}
                        />
                        <Tooltip title="Limpiar">
                            <Button
                                variant="default"
                                icon={<ClearOutlined />}
                                aria-label="Limpiar"
                                action={clearFilters}
                                disabled={!hasActiveFilters}
                            />
                        </Tooltip>
                    </div>
                </div>
                <AntTable
                    className="sales-history-table"
                    columns={columns}
                    dataSource={data.items}
                    rowKey="id"
                    loading={loading}
                    scroll={{ x: 'max-content' }}
                    locale={{ emptyText: <Empty description="No se encontraron ventas." /> }}
                    onChange={handleTableChange}
                    pagination={{
                        current: data.current_page,
                        pageSize: data.per_page,
                        total: data.total,
                        onChange: (page) => setFilters({ ...filters, page }),
                    }}
                />
            </div>
            <Drawer
                open={!!detail || detailLoading}
                onClose={() => setDetail(null)}
                title={detail ? `Venta ${detail.operation_number}` : 'Detalle de venta'}
                width="clamp(760px, 58vw, 960px)"
                loading={detailLoading}
                footer={
                    <div className="flex flex-wrap justify-end gap-2">
                        <CanDo permission="sales_history.print">
                            <Button
                                variant="default"
                                label="Imprimir ticket"
                                action={() => detail && void printTicket(detail)}
                                disabled={printing}
                            />
                            <Button
                                variant="default"
                                label="Imprimir A4"
                                action={() => detail && void printA4(detail)}
                                disabled={printing}
                            />
                        </CanDo>
                        <Button variant="default" label="Cerrar" action={() => setDetail(null)} />
                    </div>
                }
            >
                {detailLoading ? (
                    <div className="flex justify-center py-16" data-testid="sale-detail-loading">
                        <Spin size="large" />
                    </div>
                ) : (
                    detail && (
                        <div className="min-w-0 max-w-full space-y-5 overflow-x-hidden">
                            <Descriptions column={1} size="small" bordered>
                                <Descriptions.Item label="Estado">
                                    {statusLabel(detail.status)}
                                </Descriptions.Item>
                                <Descriptions.Item label="Fecha">
                                    {formatSaleDateTime(detail.created_at)}
                                </Descriptions.Item>
                                <Descriptions.Item label="Cliente">
                                    {detail.customer_display_name ?? detail.customer?.name ?? '—'}
                                </Descriptions.Item>
                                <Descriptions.Item label="Cajero">
                                    {detail.created_by?.name ?? '—'}
                                </Descriptions.Item>
                            </Descriptions>
                            <h3 className="m-0 text-sm font-semibold">PRODUCTOS</h3>
                            <div
                                className="min-w-0 max-w-full overflow-x-hidden md:overflow-x-auto"
                                data-testid="sale-products-scroll"
                            >
                                <AntTable
                                    className="md:hidden"
                                    size="small"
                                    rowKey="id"
                                    pagination={false}
                                    dataSource={detail.items}
                                    tableLayout="fixed"
                                    columns={[
                                        {
                                            title: 'Producto',
                                            dataIndex: 'product_name',
                                            width: '68%',
                                            render: renderProductDetails,
                                        },
                                        {
                                            title: 'Subtotal',
                                            dataIndex: 'subtotal',
                                            align: 'right',
                                            width: '32%',
                                            render: renderNetSubtotal,
                                        },
                                    ]}
                                />
                                <AntTable
                                    className="hidden md:block"
                                    size="small"
                                    rowKey="id"
                                    pagination={false}
                                    dataSource={detail.items}
                                    scroll={{ x: 'max-content' }}
                                    columns={[
                                        {
                                            title: 'Producto',
                                            dataIndex: 'product_name',
                                            width: 250,
                                            render: renderProductDetails,
                                        },
                                        {
                                            title: 'Cantidad',
                                            dataIndex: 'quantity',
                                            align: 'right',
                                            width: 70,
                                            render: (quantity, item) =>
                                                formatQuantityWithUnit(
                                                    quantity,
                                                    item.stock_measurement_unit?.symbol
                                                ),
                                        },
                                        {
                                            title: 'Precio unitario',
                                            dataIndex: 'price',
                                            align: 'right',
                                            width: 115,
                                            render: formatCurrencyWithCents,
                                        },
                                        {
                                            title: 'Descuento',
                                            dataIndex: 'discount_amount',
                                            align: 'right',
                                            width: 105,
                                            render: (amount) => {
                                                const discount = Number(amount ?? 0);
                                                if (discount <= 0) return '—';
                                                return `-${formatCurrencyWithCents(discount)}`;
                                            },
                                        },
                                        {
                                            title: 'Subtotal',
                                            dataIndex: 'subtotal',
                                            align: 'right',
                                            width: 115,
                                            render: renderNetSubtotal,
                                        },
                                    ]}
                                />
                            </div>
                            <Descriptions column={1} size="small" bordered>
                                <Descriptions.Item label="Subtotal">
                                    {formatCurrencyWithCents(detail.subtotal)}
                                </Descriptions.Item>
                                {detail.discount > 0 && (
                                    <Descriptions.Item label="Descuento">
                                        {formatCurrencyWithCents(detail.discount)}
                                    </Descriptions.Item>
                                )}
                                {detail.tax > 0 && (
                                    <Descriptions.Item label="Impuestos">
                                        {formatCurrencyWithCents(detail.tax)}
                                    </Descriptions.Item>
                                )}
                                <Descriptions.Item label="TOTAL">
                                    <strong>{formatCurrencyWithCents(detail.total)}</strong>
                                </Descriptions.Item>
                            </Descriptions>
                            <h3 className="m-0 text-sm font-semibold">FORMAS DE PAGO</h3>
                            <AntTable
                                size="small"
                                rowKey="id"
                                pagination={false}
                                dataSource={detail.payments}
                                columns={[
                                    {
                                        title: 'Método',
                                        render: (_, p) => p.store_payment_method?.name ?? '—',
                                    },
                                    {
                                        title: 'Importe',
                                        dataIndex: 'amount',
                                        align: 'right',
                                        render: formatCurrencyWithCents,
                                    },
                                ]}
                            />
                            <SaleDetailHistory
                                createdAt={detail.created_at}
                                createdBy={detail.created_by}
                                history={detail.history ?? []}
                            />
                        </div>
                    )
                )}
            </Drawer>
            <CancelSaleModal
                sale={saleToCancel}
                open={!!saleToCancel}
                onClose={() => setSaleToCancel(null)}
                onSuccess={handleSaleCancelled}
                onUnavailable={handleUnavailableSale}
            />
        </>
    );
};
