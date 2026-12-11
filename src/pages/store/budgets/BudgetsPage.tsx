import { useQuery } from '@tanstack/react-query';
import {
    Alert,
    Breadcrumb,
    DatePicker,
    Empty,
    Form,
    Input,
    Pagination,
    Select,
    Spin,
    Table,
    Tag,
} from 'antd';
import dayjs from 'dayjs';
import { Plus } from 'lucide-react';
import { debounce } from 'lodash';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/Button';
import { CustomersService } from '@/features/store/customers/services/customers.service';
import { BudgetsService } from '@/features/store/budgets/services/budgets.service';
import type { Budget, BudgetFilters } from '@/features/store/budgets/types/budget.types';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDateShort } from '@/utils/formatters';

const money = (value: string) => {
    const [integer, decimal = '00'] = value.split('.');
    return `$ ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.').replace('-', '-')} ,${decimal.padEnd(2, '0').slice(0, 2)}`.replace(
        ' ,',
        ','
    );
};

const revisionOf = (budget: Budget) => budget.draft_revision ?? budget.current_revision;
const recipientOf = (budget: Budget) => {
    const recipient = revisionOf(budget)?.recipient;
    return recipient?.display_name_snapshot ?? recipient?.occasional_name ?? 'Sin destinatario';
};
const pickerDate = (value?: string) => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = dayjs(value);
    return date.isValid() ? date : null;
};

export const BudgetsPage = () => {
    const navigate = useNavigate();
    const { can } = usePermissions();
    const [filters, setFilters] = useState<BudgetFilters>({ page: 1, per_page: 15 });
    const query = useQuery({
        queryKey: ['budgets', filters],
        queryFn: () => BudgetsService.list(filters),
    });
    const [customerOptions, setCustomerOptions] = useState<Array<{ value: string; label: string }>>(
        []
    );
    const [customersLoading, setCustomersLoading] = useState(false);
    const customerSearchRequest = useRef(0);
    const searchCustomers = useCallback(async (search: string) => {
        const request = ++customerSearchRequest.current;
        if (!search.trim()) {
            setCustomerOptions([]);
            return;
        }
        setCustomersLoading(true);
        try {
            const response = await CustomersService.getAll({
                search,
                status: 'active',
                page: 1,
                per_page: 20,
            });
            if (request === customerSearchRequest.current)
                setCustomerOptions(
                    response.items.map((customer) => ({
                        value: customer.id,
                        label: customer.display_name,
                    }))
                );
        } catch {
            if (request === customerSearchRequest.current) setCustomerOptions([]);
        } finally {
            if (request === customerSearchRequest.current) setCustomersLoading(false);
        }
    }, []);
    const debouncedCustomerSearch = useMemo(
        () => debounce((search: string) => void searchCustomers(search), 300),
        [searchCustomers]
    );
    useEffect(() => () => debouncedCustomerSearch.cancel(), [debouncedCustomerSearch]);
    const reset = () => setFilters({ page: 1, per_page: 15 });
    const items = query.data?.items ?? [];
    const hasFilters = Boolean(
        filters.search ||
        filters.status ||
        filters.customer_id ||
        filters.date_from ||
        filters.date_to
    );

    return (
        <div className="space-y-5">
            <Breadcrumb
                items={[
                    { title: <Link to="/tienda/ventas/pos">Ventas</Link> },
                    { title: 'Presupuestos' },
                ]}
            />
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="m-0 text-2xl font-bold">Presupuestos</h1>
                    <p className="mt-1 text-gray-500">
                        Creá y gestioná presupuestos para tus clientes.
                    </p>
                </div>
                {can('budgets.create') && (
                    <Button
                        variant="primary"
                        label="Nuevo presupuesto"
                        icon={<Plus size={16} />}
                        action={() => navigate('/tienda/ventas/presupuestos/nuevo')}
                    />
                )}
            </div>
            <Form layout="vertical" className="mb-0">
                <div className="grid grid-cols-1 gap-x-3 gap-y-1 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto]">
                    <Form.Item label="Creado desde">
                        <DatePicker
                            className="w-full"
                            format="DD/MM/YYYY"
                            placeholder="Creado desde"
                            value={pickerDate(filters.date_from)}
                            onChange={(date) =>
                                setFilters((current) => ({
                                    ...current,
                                    date_from: date?.format('YYYY-MM-DD') || undefined,
                                    page: 1,
                                }))
                            }
                        />
                    </Form.Item>
                    <Form.Item label="Creado hasta">
                        <DatePicker
                            className="w-full"
                            format="DD/MM/YYYY"
                            placeholder="Creado hasta"
                            value={pickerDate(filters.date_to)}
                            onChange={(date) =>
                                setFilters((current) => ({
                                    ...current,
                                    date_to: date?.format('YYYY-MM-DD') || undefined,
                                    page: 1,
                                }))
                            }
                        />
                    </Form.Item>
                    <Form.Item label="Número de presupuesto">
                        <Input
                            allowClear
                            placeholder="Número de presupuesto"
                            value={filters.search}
                            onChange={(event) =>
                                setFilters((current) => ({
                                    ...current,
                                    search: event.target.value || undefined,
                                    page: 1,
                                }))
                            }
                        />
                    </Form.Item>
                    <Form.Item label="Estado">
                        <Select
                            allowClear
                            className="min-w-36"
                            placeholder="Estado"
                            value={filters.status}
                            onChange={(status) =>
                                setFilters((current) => ({ ...current, status, page: 1 }))
                            }
                            options={[
                                ['draft', 'Borrador'],
                                ['issued', 'Emitido'],
                                ['cancelled', 'Cancelado'],
                                ['converted', 'Convertido'],
                            ].map(([value, label]) => ({ value, label }))}
                        />
                    </Form.Item>
                    <Form.Item label="Cliente">
                        <Select
                            allowClear
                            className="w-full"
                            placeholder="Cliente"
                            showSearch
                            filterOption={false}
                            loading={customersLoading}
                            value={filters.customer_id}
                            onSearch={debouncedCustomerSearch}
                            onChange={(customer_id) =>
                                setFilters((current) => ({ ...current, customer_id, page: 1 }))
                            }
                            notFoundContent={
                                customersLoading ? <Spin size="small" /> : 'Buscá un cliente activo'
                            }
                            options={customerOptions}
                        />
                    </Form.Item>
                    {hasFilters && (
                        <Form.Item label={<span aria-hidden="true">&nbsp;</span>}>
                            <Button variant="default" label="Limpiar" action={reset} />
                        </Form.Item>
                    )}
                </div>
            </Form>
            {query.isError && (
                <Alert
                    type="error"
                    showIcon
                    message="No fue posible cargar los presupuestos."
                    action={
                        <Button
                            variant="default"
                            label="Reintentar"
                            action={() => query.refetch()}
                        />
                    }
                />
            )}
            {!query.isError && (
                <Table<Budget>
                    rowKey="id"
                    loading={query.isLoading}
                    dataSource={items}
                    pagination={false}
                    scroll={{ x: 'max-content' }}
                    locale={{
                        emptyText: (
                            <Empty
                                description={
                                    hasFilters
                                        ? 'No se encontraron presupuestos con los filtros aplicados'
                                        : 'Todavía no hay presupuestos registrados'
                                }
                            />
                        ),
                    }}
                    onRow={(record) => ({
                        onClick: () => navigate(`/tienda/ventas/presupuestos/${record.id}`),
                        className: 'cursor-pointer',
                    })}
                    columns={[
                        {
                            title: 'Número',
                            key: 'number',
                            render: (_, budget) => (
                                <div>
                                    <div>{budget.budget_number}</div>
                                    <small className="text-gray-500">
                                        Creado {formatDateShort(budget.created_at)}
                                    </small>
                                </div>
                            ),
                        },
                        {
                            title: 'Cliente',
                            key: 'recipient',
                            render: (_, budget) => recipientOf(budget),
                        },
                        {
                            title: 'Válido hasta',
                            key: 'valid',
                            responsive: ['md'],
                            render: (_, budget) =>
                                formatDateShort(revisionOf(budget)?.valid_until ?? null),
                        },
                        {
                            title: 'Estado',
                            key: 'status',
                            render: (_, budget) => {
                                const isExpired =
                                    budget.status === 'issued' &&
                                    revisionOf(budget)?.is_expired === true;

                                return (
                                    <div className="flex flex-wrap gap-1">
                                        <Tag
                                            color={
                                                budget.status === 'issued'
                                                    ? 'green'
                                                    : budget.status === 'cancelled'
                                                      ? 'red'
                                                      : 'blue'
                                            }
                                        >
                                            {budget.status === 'draft'
                                                ? 'Borrador'
                                                : budget.status === 'issued'
                                                  ? 'Emitido'
                                                  : budget.status === 'cancelled'
                                                    ? 'Cancelado'
                                                    : 'Convertido'}
                                        </Tag>
                                        {isExpired && <Tag color="volcano">Vencido</Tag>}
                                    </div>
                                );
                            },
                        },
                        {
                            title: 'Total',
                            key: 'total',
                            align: 'right',
                            render: (_, budget) => money(revisionOf(budget)?.total ?? '0.00'),
                        },
                    ]}
                />
            )}
            {(query.data?.total ?? 0) > (query.data?.per_page ?? 15) && (
                <div className="flex justify-center">
                    <Pagination
                        current={query.data?.current_page}
                        total={query.data?.total}
                        pageSize={query.data?.per_page}
                        showSizeChanger={false}
                        onChange={(page) => setFilters((current) => ({ ...current, page }))}
                    />
                </div>
            )}
        </div>
    );
};
