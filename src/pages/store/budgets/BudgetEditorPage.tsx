import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Breadcrumb, DatePicker, Empty, Form, Input, Modal, Radio, Segmented, Select, Spin, message } from 'antd';
import dayjs from 'dayjs';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Card from '@/components/Card/Card';
import { Button } from '@/components/Button';
import { CommercialProductTable } from '@/components/CommercialProductTable';
import { QuantityInput } from '@/components/QuantityInput';
import '@/components/CommercialProductTable/CommercialProductTable.css';
import { BudgetProductSearch } from '@/features/store/budgets/components/BudgetProductSearch';
import { BudgetsService } from '@/features/store/budgets/services/budgets.service';
import type {
    BudgetItem,
    BudgetItemInput,
    BudgetPreview,
} from '@/features/store/budgets/types/budget.types';
import {
    buildBudgetCustomerOptions,
    buildBudgetRecipientPayload,
} from '@/features/store/budgets/utils/customerRecipient';
import { CustomersService } from '@/features/store/customers/services/customers.service';
import type { CommercialProductSearchItem } from '@/features/store/orders/interfaces/commercial-product.interface';
import { CommercialProductsService } from '@/features/store/orders/services/commercial-products.service';
import { PriceListsService } from '@/features/store/price-lists/services/priceLists.service';
import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import { usePermissions } from '@/hooks/usePermissions';
import {
    addDecimalStrings,
    compareDecimalStrings,
    isMultipleOfDecimalStrings,
    isPositiveDecimal,
} from '@/utils/quantity';
import { formatCurrencyWithCents } from '@/utils/formatters';
import { generateUuidV4 } from '@/utils/uuid';

type Line = BudgetItemInput & {
    key: string;
    name: string;
    sku: string;
    unit: string;
    step: string;
    original?: string | null;
};
const toLine = (item: BudgetItem): Line => ({
    id: item.id,
    key: item.id,
    product_id: item.product_id,
    quantity: item.quantity,
    price_list_id: item.price_list_id,
    name: item.product_name,
    sku: item.product_sku,
    unit: item.measurement_unit.symbol,
    step: item.sale_quantity_step,
    original: item.price_list_id,
});
const listKey = (id?: string | null) => id ?? null;
const lineKey = (productId: string, listId?: string | null) =>
    `${productId}:${listKey(listId) ?? 'common'}`;
const money = (value: string) => formatCurrencyWithCents(Number(value));
const discount = (value?: string) =>
    !value || /^0(?:\.0+)?$/.test(value) ? '—' : `-${money(value)}`;

export const BudgetEditorPage = () => {
    const { id } = useParams();
    const editing = Boolean(id);
    const navigate = useNavigate();
    const cache = useQueryClient();
    const { can } = usePermissions();
    const [mode, setMode] = useState<'registered' | 'occasional'>('registered');
    const [customerId, setCustomerId] = useState<string>();
    const [selectedCustomerName, setSelectedCustomerName] = useState<string>();
    const [customerSearch, setCustomerSearch] = useState('');
    const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [terms, setTerms] = useState('');
    const [validUntil, setValidUntil] = useState<string>();
    const [notes, setNotes] = useState('');
    const [lines, setLines] = useState<Line[]>([]);
    const [lockVersion, setLockVersion] = useState<number>();
    const [attempted, setAttempted] = useState(false);
    const [conflict, setConflict] = useState(false);
    const [query, setQuery] = useState('');
    const [results, setResults] = useState<CommercialProductSearchItem[]>([]);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const [loading, setLoading] = useState(false);
    const [addPriceListId, setAddPriceListId] = useState<string | null>(null);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const budget = useQuery({
        queryKey: ['budget', id],
        queryFn: () => BudgetsService.get(id!),
        enabled: editing,
    });
    const revision = budget.data?.draft_revision;
    const customers = useQuery({
        queryKey: ['budget-customers', debouncedCustomerSearch],
        queryFn: () =>
            CustomersService.getAll({
                search: debouncedCustomerSearch,
                per_page: 20,
                status: 'active',
            }),
        enabled: mode === 'registered' && debouncedCustomerSearch.length >= 2,
    });
    const selectedCustomer = useQuery({
        queryKey: ['budget-customer', customerId],
        queryFn: () => CustomersService.getById(customerId!),
        enabled: mode === 'registered' && Boolean(customerId) && !selectedCustomerName,
        retry: false,
    });
    const lists = useQuery({
        queryKey: ['budget-price-lists'],
        queryFn: PriceListsService.getActive,
    });
    useEffect(() => {
        if (!revision) return;
        setMode(revision.recipient.customer_id ? 'registered' : 'occasional');
        setCustomerId(revision.recipient.customer_id ?? undefined);
        setSelectedCustomerName(revision.recipient.display_name_snapshot ?? undefined);
        setName(revision.recipient.occasional_name ?? '');
        setPhone(revision.recipient.occasional_phone ?? '');
        setTerms(revision.terms ?? '');
        setValidUntil(revision.valid_until ?? undefined);
        setNotes(revision.notes ?? '');
        setLines(revision.items.map(toLine));
        setLockVersion(revision.lock_version);
        setHasUnsavedChanges(false);
    }, [revision]);
    useEffect(() => {
        const timer = setTimeout(() => setDebouncedCustomerSearch(customerSearch), 300);
        return () => clearTimeout(timer);
    }, [customerSearch]);
    useEffect(() => {
        if (query.length < 2) {
            setResults([]);
            setOpen(false);
            return;
        }
        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                setResults(await CommercialProductsService.search({ q: query }));
                setOpen(true);
                setActive(-1);
            } catch {
                setResults([]);
                setOpen(true);
            } finally {
                setLoading(false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [query]);
    const payload = useCallback(
        () => ({
            ...buildBudgetRecipientPayload(mode, customerId, name),
            ...(editing ? { occasional_customer_phone: phone || null, terms: terms || null } : {}),
            valid_until: validUntil ?? null,
            notes: notes || null,
            items: lines.map(
                ({ id: itemId, product_id, quantity, price_list_id, price_list_changed }) => ({
                    ...(itemId ? { id: itemId } : {}),
                    product_id,
                    quantity,
                    ...(price_list_id ? { price_list_id } : {}),
                    ...(price_list_changed ? { price_list_changed: true } : {}),
                })
            ),
        }),
        [customerId, editing, lines, mode, name, notes, phone, terms, validUntil]
    );
    // Preview is economic only: customer, date and notes must not trigger HTTP
    // recalculation or replace visible totals while the user edits them.
    const economicPayload = useMemo(
        () => ({
            items: lines.map(
                ({ id: itemId, product_id, quantity, price_list_id, price_list_changed }) => ({
                    ...(itemId ? { id: itemId } : {}),
                    product_id,
                    quantity,
                    ...(price_list_id ? { price_list_id } : {}),
                    ...(price_list_changed ? { price_list_changed: true } : {}),
                })
            ),
        }),
        [lines]
    );
    const previewPayload = useDeferredValue(economicPayload);
    const preview = useQuery<BudgetPreview>({
        queryKey: ['budget-preview', id, previewPayload],
        queryFn: () => BudgetsService.preview(previewPayload, id),
        enabled: lines.length > 0 && lines.every((line) => isPositiveDecimal(line.quantity)),
        placeholderData: keepPreviousData,
        retry: false,
    });
    const changeQuantity = (line: Line, value: string | null) => {
        if (!value || !isPositiveDecimal(value) || !isMultipleOfDecimalStrings(value, line.step))
            return message.error('Ingresá una cantidad válida para la unidad comercial.');
        setHasUnsavedChanges(true);
        setLines((current) =>
            current.map((item) => (item.key === line.key ? { ...item, quantity: value } : item))
        );
    };
    const changeMode = (value: 'registered' | 'occasional') => {
        setHasUnsavedChanges(true);
        setMode(value);
    };
    const changeList = (line: Line, value: string) => {
        setHasUnsavedChanges(true);
        setLines((current) =>
            current.map((item) =>
                item.key === line.key
                    ? {
                          ...item,
                          price_list_id: value === '__common__' ? null : value,
                          price_list_changed: item.id
                              ? listKey(value === '__common__' ? null : value) !== item.original
                              : undefined,
                      }
                    : item
            )
        );
    };
    const add = (product: CommercialProductSearchItem) => {
        const selectedPriceListId = addPriceListId;
        if (
            lines.some(
                (line) =>
                    lineKey(line.product_id, line.price_list_id) ===
                    lineKey(product.id, selectedPriceListId)
            )
        )
            return message.info('El producto ya está agregado con esa lista de precios.');
        setHasUnsavedChanges(true);
        setLines((current) => [
            ...current,
            {
                key: generateUuidV4(),
                product_id: product.id,
                quantity: product.sale_quantity_step,
                price_list_id: selectedPriceListId,
                name: product.name,
                sku: product.sku ?? '',
                unit: product.stock_measurement_unit?.symbol ?? '',
                step: product.sale_quantity_step,
            },
        ]);
        setQuery('');
        setOpen(false);
    };
    const save = useMutation({
        mutationFn: () =>
            editing
                ? BudgetsService.update(id!, { ...payload(), revision_lock_version: lockVersion })
                : BudgetsService.create(payload()),
        onSuccess: (saved) => {
            cache.invalidateQueries({ queryKey: ['budgets'] });
            if (!editing) return navigate(`/tienda/ventas/presupuestos/${saved.id}`);
            cache.setQueryData(['budget', id], saved);
            message.success('Cambios guardados.');
            navigate(`/tienda/ventas/presupuestos/${id}`);
        },
        onError: (error: {
            response?: { status?: number; data?: { errors?: Record<string, string[]> } };
        }) =>
            error.response?.data?.errors?.revision_lock_version
                ? setConflict(true)
                : message.error('No fue posible guardar el presupuesto.'),
    });
    if (editing && budget.isLoading) return <Spin />;
    if (editing && (!revision || !can('budgets.update')))
        return <Alert type="warning" message="No hay un borrador editable disponible." />;
    const isInvalid = mode === 'registered' ? !customerId : !name.trim();
    const returnToDetail = () => {
        const target = `/tienda/ventas/presupuestos/${id}`;
        if (!editing || !hasUnsavedChanges) return navigate(target);
        Modal.confirm({
            title: 'Salir sin guardar cambios',
            content: 'Los cambios realizados en este borrador se perderán.',
            okText: 'Salir sin guardar',
            okButtonProps: { danger: true },
            cancelText: 'Seguir editando',
            onOk: () => navigate(target),
        });
    };
    const amounts = (line: Line) =>
        preview.data?.items.find(
            (item) =>
                item.id === line.id ||
                (!line.id &&
                    lineKey(item.product_id, item.price_list_id) ===
                        lineKey(line.product_id, line.price_list_id))
        );
    const quantity = (line: Line) => (
        <QuantityInput
            ariaLabel={`Cantidad de ${line.name}`}
            value={line.quantity}
            min={line.step}
            step={line.step}
            unitSymbol={line.unit}
            onChange={(value) => {
                if (!value) return;
                setHasUnsavedChanges(true);
                setLines((current) =>
                    current.map((item) =>
                        item.key === line.key ? { ...item, quantity: value } : item
                    )
                );
            }}
            onCommit={() => changeQuantity(line, line.quantity)}
            onDecrease={() =>
                changeQuantity(line, addDecimalStrings(line.quantity, `-${line.step}`))
            }
            onIncrease={() => changeQuantity(line, addDecimalStrings(line.quantity, line.step))}
            decreaseDisabled={compareDecimalStrings(line.quantity, line.step) <= 0}
        />
    );
    const list = (line: Line, className = 'w-full max-w-[170px]', size: 'small' | 'middle' = 'small') => (
        <Select
            aria-label={`Lista de precios de ${line.name}`}
            size={size}
            className={className}
            value={line.price_list_id ?? '__common__'}
            options={[
                { value: '__common__', label: 'Común' },
                ...(lists.data ?? []).map((item) => ({
                    value: item.id,
                    label: `${item.name} · ${formatDiscountPercentage(item.discount_percentage)}`,
                })),
            ]}
            onChange={(value) => changeList(line, value)}
        />
    );
    const tableLines = lines.map((line) => {
        const item = amounts(line);
        const discountAmount = item && discount(item.discount_amount) !== '—'
            ? money(item.discount_amount)
            : undefined;
        return {
            ...line,
            price: item ? money(item.unit_price) : '—',
            subtotal: item ? money(item.subtotal) : '—',
            total: item ? money(item.line_total) : '—',
            discount: discountAmount,
        };
    });
    const addPriceListOptions = [
        { value: '__common__', label: 'Común' },
        ...(lists.data ?? []).map((item) => ({
            value: item.id,
            label: `${item.name} · ${formatDiscountPercentage(item.discount_percentage)}`,
        })),
    ];
    const customerOptions = buildBudgetCustomerOptions(
        customerId,
        selectedCustomerName ?? selectedCustomer.data?.display_name,
        customers.data?.items
    );
    const cannotResolveSelectedCustomer =
        mode === 'registered' && Boolean(customerId) && !selectedCustomerName && selectedCustomer.isError;
    return (
        <div className="space-y-5">
            <Breadcrumb
                items={[
                    { title: <Link to="/tienda/ventas/pos">Ventas</Link> },
                    { title: <Link to="/tienda/ventas/presupuestos">Presupuestos</Link> },
                    { title: editing ? 'Editar presupuesto' : 'Nuevo presupuesto' },
                ]}
            />
            <div>
                <h1 className="m-0 text-2xl font-bold">
                    {editing ? `Editar ${budget.data?.budget_number}` : 'Nuevo presupuesto'}
                </h1>
                <p className="mt-1 text-gray-500">Prepará una cotización para tu cliente.</p>
            </div>
            {conflict && (
                <Alert type="warning" message="Este presupuesto fue modificado por otro usuario." />
            )}
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
                    <div className="md:hidden">
                        <label className="mb-1 block text-sm font-medium text-gray-700">Lista para agregar</label>
                        <Select
                            aria-label="Lista para agregar"
                            size="large"
                            className="w-full"
                            value={addPriceListId ?? '__common__'}
                            options={addPriceListOptions}
                            onChange={(value) => setAddPriceListId(value === '__common__' ? null : value)}
                        />
                    </div>
                    <BudgetProductSearch
                        query={query}
                        loading={loading}
                        open={open}
                        results={results}
                        activeIndex={active}
                        onQueryChange={setQuery}
                        onKeyDown={(event) => {
                            if (event.key === 'ArrowDown') {
                                event.preventDefault();
                                setActive((current) => current < results.length - 1 ? current + 1 : 0);
                            }
                            if (event.key === 'Enter' && results.length)
                                add(results[active >= 0 ? active : 0]);
                        }}
                        onSelect={add}
                    />
                    <Card
                        title="Productos"
                        className="min-w-0"
                    >
                        {!lines.length ? (
                            <div className="py-7">
                                <Empty
                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    description="Todavía no agregaste productos al presupuesto."
                                />
                            </div>
                        ) : (
                            <CommercialProductTable
                                items={tableLines}
                                renderPriceList={list}
                                renderQuantity={quantity}
                                onRemove={(line) => {
                                    setHasUnsavedChanges(true);
                                    setLines((current) => current.filter((entry) => entry.key !== line.key));
                                }}
                                removeLabel={(line) => `Quitar ${line.name}`}
                                desktopTestId="budget-cart-desktop"
                                mobileTestId="budget-cart-mobile"
                                amountsPending={preview.isPlaceholderData}
                                amountsError={preview.isError}
                                mobileAmountMode="line-total"
                            />
                        )}
                    </Card>
                </div>
                <div className="flex min-w-0 flex-col gap-4 lg:col-span-1">
                    <Card title={<><span className="md:hidden">Destinatario</span><span className="hidden md:inline">Configuración</span></>}>
                        <div className="md:hidden">
                            <Segmented
                                block
                                size="large"
                                value={mode}
                                onChange={(value) => changeMode(value as 'registered' | 'occasional')}
                                options={[
                                    { label: 'Registrado', value: 'registered' },
                                    { label: 'Ocasional', value: 'occasional' },
                                ]}
                            />
                        </div>
                        <div className="hidden md:block">
                            <label className="mb-1 block text-xs text-gray-500">Lista para agregar</label>
                            <Select
                                aria-label="Lista para agregar"
                                className="w-full"
                                value={addPriceListId ?? '__common__'}
                                options={addPriceListOptions}
                                onChange={(value) => setAddPriceListId(value === '__common__' ? null : value)}
                            />
                        </div>
                        <div className="mt-4 md:border-t md:border-gray-100 md:pt-4">
                            <label className="mb-2 hidden text-xs text-gray-500 md:block">Destinatario</label>
                            <Radio.Group
                                className="hidden md:block"
                                value={mode}
                                onChange={(event) => changeMode(event.target.value)}
                                options={[
                                    { label: 'Cliente registrado', value: 'registered' },
                                    { label: 'Cliente ocasional', value: 'occasional' },
                                ]}
                            />
                            {mode === 'registered' ? (
                                <>
                                    <Select
                                        className="mt-4 w-full"
                                        showSearch
                                        filterOption={false}
                                        value={customerId}
                                        onSearch={setCustomerSearch}
                                        onChange={(value, option) => {
                                            setHasUnsavedChanges(true);
                                            setCustomerId(value);
                                            setSelectedCustomerName(
                                                !Array.isArray(option) && typeof option?.label === 'string'
                                                    ? option.label
                                                    : undefined
                                            );
                                        }}
                                        loading={customers.isFetching || selectedCustomer.isFetching}
                                        placeholder="Escribí al menos 2 caracteres"
                                        options={customerOptions}
                                    />
                                    {cannotResolveSelectedCustomer && (
                                        <div className="mt-2 flex items-center justify-between gap-2 text-sm text-amber-700">
                                            <span>No se pudo cargar el nombre del cliente seleccionado.</span>
                                            <Button
                                                variant="link"
                                                label="Reintentar"
                                                action={() => selectedCustomer.refetch()}
                                            />
                                        </div>
                                    )}
                                </>
                            ) : (
                                <Input
                                    className="mt-4"
                                    value={name}
                                    onChange={(event) => { setHasUnsavedChanges(true); setName(event.target.value); }}
                                    placeholder="Nombre del destinatario"
                                />
                            )}
                            {attempted && isInvalid && (
                                <p className="text-red-600">Indicá un destinatario.</p>
                            )}
                        </div>
                    </Card>
                    <Card title="Condiciones">
                        <Form.Item
                            className="mb-0"
                            label="Válido hasta"
                            extra="Podés guardar el borrador sin fecha, pero deberás completarla para emitirlo."
                        >
                            <DatePicker
                                className="w-full"
                                format="DD/MM/YYYY"
                                placeholder="Seleccionar fecha"
                                value={validUntil ? dayjs(validUntil) : null}
                                onChange={(date) => { setHasUnsavedChanges(true); setValidUntil(date?.format('YYYY-MM-DD')); }}
                            />
                        </Form.Item>
                        <label className="mb-1 mt-3 block text-sm">Observaciones (opcional)</label>
                        <Input.TextArea
                            value={notes}
                            onChange={(event) => { setHasUnsavedChanges(true); setNotes(event.target.value); }}
                            rows={3}
                        />
                    </Card>
                    <Card title="Totales">
                        <div className="space-y-2 rounded-lg bg-gray-50 p-4">
                            <div className="flex justify-between">
                                <span>Subtotal</span>
                                <span>{preview.data ? money(preview.data.subtotal) : '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span>Descuentos</span>
                                <span>
                                    {preview.data ? `-${money(preview.data.discount)}` : '—'}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span>Impuestos</span>
                                <span>{preview.data ? money(preview.data.tax) : '—'}</span>
                            </div>
                            <div className="flex justify-between border-t pt-2 font-bold">
                                <span>Total</span>
                                <span>{preview.data ? money(preview.data.total) : '—'}</span>
                            </div>
                        </div>
                    </Card>
                    <div className="flex justify-end gap-2">
                        <Button
                            variant="default"
                            label={editing ? 'Volver al detalle' : 'Cancelar'}
                            action={() => editing ? returnToDetail() : navigate('/tienda/ventas/presupuestos')}
                        />
                        <Button
                            variant="primary"
                            label={editing ? 'Guardar cambios' : 'Guardar borrador'}
                            loading={save.isPending}
                            disabled={
                                save.isPending ||
                                !lines.length ||
                                !can(editing ? 'budgets.update' : 'budgets.create')
                            }
                            action={() => {
                                setAttempted(true);
                                if (!isInvalid) save.mutate();
                            }}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
