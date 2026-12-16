import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Button, Drawer, Grid, Input, InputNumber, Modal, Select } from 'antd';
import { CloseOutlined, ExclamationCircleFilled } from '@ant-design/icons';
import { Plus, Trash2 } from 'lucide-react';
import { SalesService } from '../../services/sales.service';
import { formatCurrencyWithCents } from '@/utils/formatters';
import { calculatePOSPaymentAmounts, moneyToCents } from '../../utils/posPaymentAmounts';
import type { POSPayment } from '../../interfaces/sale.interface';
import type { CommercialPaymentMethod } from '@features/store/payment-methods/interfaces/commercial-payment-method.interface';
import './POSPaymentCheckout.css';

type PaymentRow = {
    id: string;
    store_payment_method_id: string | null;
    amount: number | null;
    reference: string;
};
type ErrorPresentation = {
    kind?: string;
    title: ReactNode;
    description?: ReactNode;
};
type CheckoutError = ReactNode | ErrorPresentation;
const isErrorPresentation = (error: CheckoutError): error is ErrorPresentation =>
    typeof error === 'object' && error !== null && 'title' in error;
export interface POSPaymentCheckoutProps {
    open: boolean;
    title: string;
    total: number;
    subtotal: number;
    discount: number;
    tax?: number;
    itemCount: number;
    summary?: ReactNode;
    notice?: ReactNode;
    presentation?: 'standard' | 'budget-conversion';
    confirmLabel: string;
    requireFullPayment?: boolean;
    formatError?: (reason: unknown) => CheckoutError;
    onClose: () => void;
    onConfirm: (payments: POSPayment[]) => Promise<void>;
}

let rowCounter = 0;
const createRow = (): PaymentRow => ({
    id: `payment-row-${++rowCounter}`,
    store_payment_method_id: null,
    amount: null,
    reference: '',
});
const parseInputNumber = (value: string | undefined): number => {
    if (!value) return 0;
    const raw = value.replace(/[^0-9,.-]/g, '');
    if (!raw) return 0;
    const normalized = raw.includes(',')
        ? raw.replace(/\./g, '').replace(',', '.')
        : raw.split('.').length === 2 && raw.split('.')[1].length <= 2
          ? raw
          : raw.replace(/\./g, '');
    return Number(normalized) || 0;
};
const formatInputNumber = (value: number | string | undefined): string =>
    value == null || Number(value) === 0
        ? ''
        : `$ ${Number(value).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

export const POSPaymentCheckout: React.FC<POSPaymentCheckoutProps> = ({
    open,
    title,
    total,
    subtotal,
    discount,
    tax = 0,
    itemCount,
    summary,
    notice,
    presentation = 'standard',
    confirmLabel,
    requireFullPayment = true,
    formatError,
    onClose,
    onConfirm,
}) => {
    const isBudgetConversion = presentation === 'budget-conversion';
    const screens = Grid.useBreakpoint();
    const isMobile = !screens.md;
    const [methods, setMethods] = useState<CommercialPaymentMethod[]>([]);
    const [rows, setRows] = useState<PaymentRow[]>([createRow()]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<CheckoutError | null>(null);
    const findMethod = useCallback(
        (id: string | null) => (id ? methods.find((method) => method.id === id) : undefined),
        [methods]
    );

    useEffect(() => {
        if (!open) return;
        setRows([createRow()]);
        setError(null);
        setLoading(true);
        SalesService.getPaymentMethods()
            .then(setMethods)
            .catch(() => setError('No se pudieron cargar los medios de pago.'))
            .finally(() => setLoading(false));
    }, [open]);

    const amounts = useMemo(
        () =>
            calculatePOSPaymentAmounts(
                rows.map((row) => ({
                    id: row.id,
                    amount: row.store_payment_method_id ? row.amount : null,
                    isCash: findMethod(row.store_payment_method_id)?.code === 'cash',
                })),
                total
            ),
        [rows, findMethod, total]
    );
    const applied = useMemo(
        () => new Map(amounts.payments.map((payment) => [payment.id, payment.appliedAmount])),
        [amounts]
    );
    const exceeds = rows.some((row) => {
        const method = findMethod(row.store_payment_method_id);
        if (!row.store_payment_method_id || !row.amount || method?.code === 'cash') return false;
        const others = rows
            .filter(
                (candidate) =>
                    candidate.id !== row.id &&
                    findMethod(candidate.store_payment_method_id)?.code !== 'cash'
            )
            .reduce((sum, candidate) => sum + (candidate.amount ?? 0), 0);
        return moneyToCents(row.amount) > Math.max(0, moneyToCents(total) - moneyToCents(others));
    });
    const hasMissingRequiredReference = rows.some((row) => {
        const method = findMethod(row.store_payment_method_id);
        return Boolean(
            method?.requires_reference && (applied.get(row.id) ?? 0) > 0 && !row.reference.trim()
        );
    });
    const valid =
        amounts.appliedTotal > 0 &&
        (!requireFullPayment || amounts.remaining === 0) &&
        !exceeds &&
        !hasMissingRequiredReference;
    const update = (id: string, patch: Partial<PaymentRow>) =>
        setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    const submit = async () => {
        if (!valid || submitting) return;
        setSubmitting(true);
        setError(null);
        try {
            await onConfirm(
                rows.flatMap((row) => {
                    const amount = applied.get(row.id) ?? 0;
                    return row.store_payment_method_id && amount > 0
                        ? [
                              {
                                  store_payment_method_id: row.store_payment_method_id,
                                  amount,
                                  ...(row.reference ? { reference: row.reference } : {}),
                              },
                          ]
                        : [];
                })
            );
        } catch (reason) {
            setError(
                formatError?.(reason) ??
                    (reason as { message?: string }).message ??
                    'No se pudo registrar la venta.'
            );
        } finally {
            setSubmitting(false);
        }
    };
    const body = (
        <div className="space-y-3">
            {summary}
            {error && (
                <Alert
                    className={
                        isErrorPresentation(error) && error.kind === 'stock'
                            ? 'pos-payment-checkout-stock-error'
                            : undefined
                    }
                    type="error"
                    message={
                        isErrorPresentation(error) ? (
                            <div className="flex items-center gap-2">
                                <ExclamationCircleFilled
                                    aria-hidden="true"
                                    className="shrink-0 text-base"
                                />
                                <strong className="min-w-0 flex-1">{error.title}</strong>
                                <Button
                                    aria-label="Cerrar error"
                                    type="text"
                                    size="small"
                                    icon={<CloseOutlined aria-hidden="true" />}
                                    onClick={() => setError(null)}
                                />
                            </div>
                        ) : (
                            error
                        )
                    }
                    description={isErrorPresentation(error) ? error.description : undefined}
                    showIcon={!isErrorPresentation(error)}
                    closable={!isErrorPresentation(error)}
                    onClose={() => setError(null)}
                />
            )}
            {notice && !(isErrorPresentation(error) && error.kind === 'stock') && notice}
            {!isBudgetConversion && (
                <div className="text-sm text-gray-500">
                    <span>
                        {itemCount} producto{itemCount !== 1 && 's'}
                    </span>
                    <div className="mt-1 text-xs font-semibold uppercase tracking-wide">
                        Total a cobrar
                    </div>
                    <strong>{formatCurrencyWithCents(total)}</strong>
                </div>
            )}
            <h2 className="m-0 text-sm font-semibold text-gray-700">Medios de pago</h2>
            {rows.map((row) => {
                const method = findMethod(row.store_payment_method_id);
                const cash = method?.code === 'cash';
                return (
                    <div key={row.id} className="flex items-start gap-2 rounded bg-gray-50 p-2">
                        <div className="flex-1 space-y-1">
                            <Select
                                placeholder="Medio de pago"
                                value={row.store_payment_method_id}
                                loading={loading}
                                style={{ width: '100%' }}
                                onChange={(id) =>
                                    update(row.id, {
                                        store_payment_method_id: id,
                                        amount: null,
                                        reference: '',
                                    })
                                }
                                options={methods
                                    .filter(
                                        (method) =>
                                            !rows.some(
                                                (candidate) =>
                                                    candidate.id !== row.id &&
                                                    candidate.store_payment_method_id === method.id
                                            )
                                    )
                                    .map((method) => ({ label: method.name, value: method.id }))}
                            />
                            <div className="flex gap-2">
                                <InputNumber
                                    aria-label={cash ? 'Efectivo recibido' : 'Importe aplicado'}
                                    placeholder={cash ? 'Efectivo recibido' : 'Importe aplicado'}
                                    inputMode="decimal"
                                    min={0.01}
                                    value={row.amount ?? undefined}
                                    formatter={formatInputNumber}
                                    parser={parseInputNumber}
                                    onChange={(amount) =>
                                        update(row.id, {
                                            amount: amount && amount > 0 ? amount : null,
                                        })
                                    }
                                    style={{ width: '100%' }}
                                />
                                {method?.requires_reference && (
                                    <div className="w-[140px]">
                                        <Input
                                            aria-label="Referencia"
                                            placeholder="Referencia"
                                            value={row.reference}
                                            status={
                                                (applied.get(row.id) ?? 0) > 0 &&
                                                !row.reference.trim()
                                                    ? 'error'
                                                    : undefined
                                            }
                                            onChange={(event) =>
                                                update(row.id, { reference: event.target.value })
                                            }
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                        {rows.length > 1 && row.id !== rows[0].id && (
                            <Button
                                type="text"
                                danger
                                size="small"
                                icon={<Trash2 size={14} />}
                                onClick={() =>
                                    setRows((current) =>
                                        current.filter((candidate) => candidate.id !== row.id)
                                    )
                                }
                            />
                        )}
                    </div>
                );
            })}
            <Button
                type="dashed"
                icon={<Plus size={14} />}
                block
                disabled={methods.length === 0 || amounts.remaining <= 0}
                onClick={() => setRows((current) => [...current, createRow()])}
            >
                Agregar otro medio de pago
            </Button>
            <section
                className="space-y-1.5 rounded-lg bg-gray-50 p-3 text-sm"
                aria-label="Resumen del pago"
            >
                {!isBudgetConversion && (
                    <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatCurrencyWithCents(subtotal)}</span>
                    </div>
                )}
                {discount > 0 && (
                    <div className="flex justify-between">
                        <span>Descuentos</span>
                        <span>-{formatCurrencyWithCents(discount)}</span>
                    </div>
                )}
                {isBudgetConversion && tax > 0 && (
                    <div className="flex justify-between">
                        <span>Impuestos</span>
                        <span>{formatCurrencyWithCents(tax)}</span>
                    </div>
                )}
                {!isBudgetConversion && (
                    <div className="flex justify-between border-t pt-2 font-bold">
                        <span>Total</span>
                        <span>{formatCurrencyWithCents(total)}</span>
                    </div>
                )}
                <div className="flex justify-between">
                    <span>Importe aplicado</span>
                    <span>{formatCurrencyWithCents(amounts.appliedTotal)}</span>
                </div>
                {amounts.cashReceived > 0 && (
                    <div className="flex justify-between">
                        <span>Efectivo recibido</span>
                        <span>{formatCurrencyWithCents(amounts.cashReceived)}</span>
                    </div>
                )}
                {amounts.cashReceived > 0 && (
                    <div className="flex justify-between text-green-600">
                        <span>Vuelto</span>
                        <span>{formatCurrencyWithCents(amounts.change)}</span>
                    </div>
                )}
                <div className={amounts.remaining > 0 ? 'text-red-500' : 'text-green-600'}>
                    {amounts.remaining > 0
                        ? `Falta ${formatCurrencyWithCents(amounts.remaining)}`
                        : 'Total cubierto'}
                </div>
                {hasMissingRequiredReference && (
                    <div className="text-red-500">Completá las referencias requeridas.</div>
                )}
            </section>
        </div>
    );
    const footer = (
        <div className="flex justify-end gap-2">
            <Button onClick={onClose} disabled={submitting}>
                Cancelar
            </Button>
            <Button type="primary" loading={submitting} disabled={!valid} onClick={submit}>
                {confirmLabel}
            </Button>
        </div>
    );
    return isMobile ? (
        <Drawer
            title={title}
            placement="bottom"
            size="min(88dvh, 720px)"
            rootClassName="pos-payment-checkout-drawer"
            open={open}
            onClose={onClose}
            closable={!submitting}
            maskClosable={!submitting}
            keyboard={!submitting}
            footer={footer}
            styles={{ body: { minHeight: 0, overflowY: 'auto' } }}
        >
            {body}
        </Drawer>
    ) : (
        <Modal
            open={open}
            title={title}
            width={560}
            rootClassName="pos-payment-checkout-modal"
            onCancel={onClose}
            closable={!submitting}
            maskClosable={!submitting}
            keyboard={!submitting}
            footer={footer}
            styles={{ body: { minHeight: 0, overflowY: 'auto' } }}
        >
            {body}
        </Modal>
    );
};
