import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    CheckCircleOutlined,
    ExclamationCircleOutlined,
    InfoCircleOutlined,
} from '@ant-design/icons';
import {
    Alert,
    Breadcrumb,
    Button as AntButton,
    Card,
    Collapse,
    Descriptions,
    Dropdown,
    Empty,
    Form,
    Modal as AntModal,
    Pagination,
    Spin,
    Table,
    Tag,
    Tooltip,
    message,
} from 'antd';
import { ChevronDown, MoreHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import dayjs, { type Dayjs } from 'dayjs';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/Button';
import CentraModal from '@/components/Modal/Modal';
import DatePickerField from '@/components/DatePickerField/DatePickerField';
import { CENTRA_TOKENS } from '@/design-system/tokens';
import { BudgetsService } from '@/features/store/budgets/services/budgets.service';
import { POSPaymentCheckout } from '@/features/store/sales/components/POSPaymentModal/POSPaymentCheckout';
import { CashService } from '@/features/store/cash/services/cash.service';
import type { ApiError } from '@/interfaces/ApiErrors.interface';
import type {
    BudgetRevision,
    BudgetRevisionSummary,
} from '@/features/store/budgets/types/budget.types';
import {
    budgetStatusLabel,
    priceListSnapshotLabel,
    revisionStatusLabel,
} from '@/features/store/budgets/utils/budgetPresentation';
import { saleConversionError } from '@/features/store/budgets/utils/saleConversionErrorPresentation';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/useAuthStore.store';
import { formatCurrencyWithCents, formatDate, formatDateShort } from '@/utils/formatters';
import { formatQuantityWithUnit } from '@/utils/quantity';
import {
    createBudgetPdf,
    downloadBudgetPdf,
} from '@/features/store/budgets/documents/budgetPdf.service';
import './BudgetDetailPage.css';

const money = (value: string) => formatCurrencyWithCents(Number(value));
const recipient = (revision: Pick<BudgetRevision, 'recipient'>) =>
    revision.recipient.display_name_snapshot ??
    revision.recipient.occasional_name ??
    'Sin destinatario';
const versionLabel = (
    version: Pick<BudgetRevision, 'revision_number' | 'status' | 'is_current'>,
    converted = false
) =>
    `Versión ${version.revision_number} · ${
        converted
            ? 'Convertida'
            : version.status === 'issued' && version.is_current
              ? 'Vigente'
              : revisionStatusLabel(version.status)
    }`;
const versionTagColor = (version: Pick<BudgetRevision, 'status' | 'is_current'>) =>
    version.status === 'issued' && version.is_current
        ? 'green'
        : version.status === 'draft'
          ? 'blue'
          : version.status === 'abandoned'
            ? 'red'
            : 'default';
const SelectedVersionIndicator = () => (
    <span
        aria-current="true"
        aria-label="Versión seleccionada: viendo"
        className="inline-flex items-center gap-1 text-sm text-gray-600"
    >
        <CheckCircleOutlined aria-hidden="true" style={{ color: CENTRA_TOKENS.colorSuccess }} />
        <span>Viendo</span>
    </span>
);
const historyDate = (version: BudgetRevisionSummary) => {
    if (version.status === 'draft') return `Creada: ${formatDateShort(version.created_at)}`;
    if (version.status === 'abandoned') {
        return `Última actualización: ${formatDateShort(version.updated_at)}`;
    }
    return `Emitida: ${formatDateShort(version.issued_at ?? version.created_at)}`;
};
const missingValidUntilIssueMessage =
    'No podés emitir este presupuesto porque no tiene una fecha de validez. Completá la fecha para continuar.';
const expiredValidUntilIssueMessage =
    'No podés emitir este presupuesto porque su fecha de validez venció. Modificá la fecha para continuar.';

const hasIssueValidationMessage = (error: Partial<ApiError>, message: string) =>
    error.status === 422 && error.errors?.valid_until?.includes(message) === true;

const issueErrorMessage = (error: unknown, draft: BudgetRevision | null) => {
    const apiError = error as Partial<ApiError>;
    if (hasIssueValidationMessage(apiError, missingValidUntilIssueMessage)) {
        return 'No se puede emitir el presupuesto. Este presupuesto no tiene una fecha de validez. Completá la fecha para poder emitirlo.';
    }
    if (
        hasIssueValidationMessage(apiError, expiredValidUntilIssueMessage) &&
        draft?.is_expired &&
        draft.valid_until
    ) {
        return `No se puede emitir el presupuesto. La fecha de validez venció el ${formatDateShort(draft.valid_until)}. Modificá la fecha para poder emitirlo.`;
    }

    return 'No fue posible completar la acción.';
};

type ConversionForm = { requested_delivery_date: Dayjs };

const conversionErrorMessage = (error: unknown) => {
    const apiError = error as ApiError;
    if (apiError.errors?.stock_sources?.length) {
        return 'No hay stock suficiente para convertir este presupuesto.';
    }
    if (apiError.errors?.revision) {
        return 'Hay una versión en preparación. Emitila o descartala antes de convertir.';
    }
    if (apiError.errors?.customer_id) {
        return 'Este presupuesto tiene un destinatario ocasional y no puede convertirse en pedido. Registrá al cliente desde el módulo de Clientes y prepará un presupuesto asociado a él.';
    }
    return apiError.message || 'No fue posible convertir el presupuesto. Intentá nuevamente.';
};

export const BudgetDetailPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const client = useQueryClient();
    const { can } = usePermissions();
    const user = useAuthStore((state) => state.user);
    const store = user?.store;
    const [historyPage, setHistoryPage] = useState(1);
    const [selectedVersionId, setSelectedVersionId] = useState<string>();
    const [downloadingPdf, setDownloadingPdf] = useState(false);
    const [conversionOpen, setConversionOpen] = useState(false);
    const [conversionError, setConversionError] = useState<string>();
    const [conversionResult, setConversionResult] = useState<{
        orderId: string;
        orderNumber: string;
        alreadyConverted: boolean;
    }>();
    const [conversionRevisionId, setConversionRevisionId] = useState<string>();
    const [saleConversionOpen, setSaleConversionOpen] = useState(false);
    const [saleConversionResult, setSaleConversionResult] = useState<{
        id: string;
        number: string;
        alreadyConverted: boolean;
    }>();
    const [checkingCash, setCheckingCash] = useState(false);
    const [cashClosedOpen, setCashClosedOpen] = useState(false);
    const [occasionalCustomerOpen, setOccasionalCustomerOpen] = useState(false);
    const [conversionForm] = Form.useForm<ConversionForm>();
    const pdfDownloadInProgress = useRef(false);
    const versionHeadingRef = useRef<HTMLDivElement>(null);
    const [confirmationModal, confirmationModalContextHolder] = AntModal.useModal();
    useEffect(() => {
        setHistoryPage(1);
        setSelectedVersionId(undefined);
    }, [id]);
    const query = useQuery({ queryKey: ['budget', id], queryFn: () => BudgetsService.get(id!) });
    const historyQuery = useQuery({
        queryKey: ['budgetRevisions', id, historyPage],
        queryFn: () => BudgetsService.revisions(id!, historyPage),
        enabled: Boolean(id),
    });
    const budget = query.data;
    const issued = budget?.current_revision?.status === 'issued' ? budget.current_revision : null;
    const draft = budget?.draft_revision ?? null;
    const operationalVersions = [draft, issued].filter(
        (version, index, all): version is BudgetRevision =>
            Boolean(version) &&
            all.findIndex((candidate) => candidate?.id === version?.id) === index
    );
    const selectedOperational = operationalVersions.find(
        (version) => version.id === selectedVersionId
    );
    const isHistoricalSelection = Boolean(selectedVersionId && !selectedOperational);
    const historicalDetailQuery = useQuery({
        queryKey: ['budgetRevision', id, selectedVersionId],
        queryFn: () => BudgetsService.revision(id!, selectedVersionId!),
        enabled: Boolean(id && selectedVersionId && isHistoricalSelection),
    });
    const mutate = useMutation({
        mutationFn: (action: 'issue' | 'revise' | 'abandon' | 'cancel') =>
            BudgetsService[action](id!),
        onSuccess: (nextBudget) => {
            client.setQueryData(['budget', id], nextBudget);
            client.invalidateQueries({ queryKey: ['budgets'] });
            client.invalidateQueries({ queryKey: ['budgetRevisions', id] });
            client.invalidateQueries({ queryKey: ['budgetRevision', id] });
            setSelectedVersionId(undefined);
            message.success('Presupuesto actualizado.');
        },
        onError: (error, action) =>
            message.error(
                action === 'issue'
                    ? issueErrorMessage(error, draft)
                    : 'No fue posible completar la acción.'
            ),
    });
    useEffect(() => {
        if (!isHistoricalSelection || !historicalDetailQuery.data) return;
        const heading = versionHeadingRef.current;
        if (!heading) return;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const frame = requestAnimationFrame(() => {
            heading.focus({ preventScroll: true });
            heading.scrollIntoView?.({
                behavior: reducedMotion ? 'auto' : 'smooth',
                block: 'start',
            });
        });
        return () => cancelAnimationFrame(frame);
    }, [historicalDetailQuery.data, isHistoricalSelection]);
    const conversion = useMutation({
        mutationFn: async (requestedDeliveryDate: string) => {
            const refreshed = await query.refetch();
            const current = refreshed.data?.current_revision;
            if (
                !refreshed.data?.available_actions.convert ||
                current?.id !== conversionRevisionId ||
                current?.status !== 'issued'
            ) {
                client.setQueryData(['budget', id], refreshed.data);
                throw new Error(
                    'El presupuesto cambió mientras preparabas la conversión. Revisalo e intentá nuevamente.'
                );
            }
            return BudgetsService.convert(id!, requestedDeliveryDate);
        },
        onSuccess: (response) => {
            client.setQueryData(['budget', id], response.budget);
            client.invalidateQueries({ queryKey: ['budgets'] });
            setConversionError(undefined);
            setConversionResult({
                orderId: response.order_id,
                orderNumber: response.order_number,
                alreadyConverted: response.already_converted,
            });
        },
        onError: (error) => setConversionError(conversionErrorMessage(error)),
    });
    const saleConversion = useMutation({
        mutationFn: (
            payments: Array<{ store_payment_method_id: string; amount: number; reference?: string }>
        ) => BudgetsService.convertToSale(id!, payments),
        onSuccess: (response) => {
            client.setQueryData(['budget', id], response.budget);
            client.invalidateQueries({ queryKey: ['budgets'] });
            setSaleConversionResult({
                id: response.sale_id,
                number: response.sale_number,
                alreadyConverted: response.already_converted,
            });
        },
    });
    if (query.isLoading) return <Spin />;
    if (!budget) return <Alert type="error" message="Presupuesto no encontrado." />;
    const displayed = isHistoricalSelection
        ? historicalDetailQuery.data
        : (selectedOperational ?? draft ?? issued ?? budget.current_revision);
    const isConvertedDisplayedRevision = Boolean(
        budget.status === 'converted' && displayed?.id === budget.converted_revision?.id
    );
    const isNewVersion = Boolean(draft && draft.revision_number > 1);
    const canDownloadPdf =
        Boolean(displayed) &&
        (displayed?.status === 'issued' || displayed?.status === 'superseded') &&
        can('budgets.view') &&
        can('budgets.print');
    const canDiscoverConversion =
        budget.status === 'issued' &&
        !draft &&
        !isHistoricalSelection &&
        can('budgets.convert') &&
        can('orders.create') &&
        (user?.features?.some((feature) => feature.code === 'budgets') ?? false) &&
        (user?.features?.some((feature) => feature.code === 'orders') ?? false);
    const canDiscoverSaleConversion =
        budget.status === 'issued' &&
        !draft &&
        !isHistoricalSelection &&
        !issued?.is_expired &&
        can('budgets.convert') &&
        can('pos.create') &&
        (user?.features?.some((feature) => feature.code === 'budgets') ?? false) &&
        (user?.features?.some((feature) => feature.code === 'pos') ?? false);
    const convertedOrder =
        budget.status === 'converted' && budget.conversion_type === 'order'
            ? (budget.converted_order ?? null)
            : null;
    const canOpenConvertedOrder =
        Boolean(convertedOrder) &&
        can('orders.view') &&
        can('orders.edit') &&
        (user?.features?.some((feature) => feature.code === 'orders') ?? false);
    const convertedSale =
        budget.status === 'converted' && budget.conversion_type === 'sale'
            ? (budget.converted_sale ?? null)
            : null;
    const canOpenConvertedSale =
        Boolean(convertedSale) &&
        can('sales_history.view') &&
        (user?.features?.some((feature) => feature.code === 'pos') ?? false);
    const canOpenCash =
        can('cash.view') && (user?.features?.some((feature) => feature.code === 'cash') ?? false);
    const conversionImpediment = draft
        ? 'draft'
        : issued?.is_expired
          ? 'expired'
          : !issued?.recipient.customer_id
            ? 'customer'
            : null;
    const openConversion = () => {
        if (conversionImpediment === 'customer') {
            setOccasionalCustomerOpen(true);
            return;
        }
        if (conversionImpediment === 'expired') {
            const canRevise = Boolean(budget.available_actions.revise) && can('budgets.update');
            AntModal.confirm({
                title: 'El presupuesto está vencido',
                content:
                    'Para convertirlo en un pedido, necesitás crear y emitir una nueva versión con una fecha de validez vigente.' +
                    (!issued?.recipient.customer_id
                        ? ' Además, esa nueva versión debe tener un cliente registrado asociado.'
                        : ''),
                okText: canRevise ? 'Crear nueva versión' : 'Cerrar',
                cancelText: canRevise ? 'Cerrar' : undefined,
                onOk: canRevise
                    ? async () => {
                          await mutate.mutateAsync('revise');
                          navigate(`/tienda/ventas/presupuestos/${id}/editar`);
                      }
                    : undefined,
            });
            return;
        }
        if (conversionImpediment === 'draft') {
            const canEditDraft =
                Boolean(budget.available_actions.update_draft) && can('budgets.update');
            AntModal.confirm({
                title: 'Hay una versión en preparación',
                content:
                    'Antes de convertir este presupuesto, tenés que emitir o descartar la nueva versión.' +
                    (issued?.is_expired
                        ? ' La versión emitida anterior también está vencida.'
                        : '') +
                    (!issued?.recipient.customer_id
                        ? ' También necesitás registrar al cliente desde el módulo de Clientes y preparar un presupuesto asociado a él.'
                        : ''),
                okText: canEditDraft ? 'Ver versión en preparación' : 'Cerrar',
                cancelText: canEditDraft ? 'Cerrar' : undefined,
                onOk: canEditDraft
                    ? () => navigate(`/tienda/ventas/presupuestos/${id}/editar`)
                    : undefined,
            });
            return;
        }
        setConversionError(undefined);
        setConversionResult(undefined);
        setConversionRevisionId(issued?.id);
        conversionForm.resetFields();
        setConversionOpen(true);
    };
    const openSaleConversion = async () => {
        setCheckingCash(true);
        try {
            const session = await CashService.getCurrent();
            if (!session || session.status !== 'open') {
                setCashClosedOpen(true);
                return;
            }
            setSaleConversionResult(undefined);
            setSaleConversionOpen(true);
        } catch (error) {
            message.error((error as ApiError).message || 'No se pudo validar la caja actual.');
        } finally {
            setCheckingCash(false);
        }
    };
    const downloadPdf = async () => {
        if (!displayed || !canDownloadPdf || pdfDownloadInProgress.current) return;

        pdfDownloadInProgress.current = true;
        setDownloadingPdf(true);
        try {
            const pdf = await createBudgetPdf({
                budget: { budget_number: budget.budget_number, status: budget.status },
                revision: displayed,
                store: { name: store?.name ?? null },
            });
            downloadBudgetPdf(pdf, budget.budget_number, displayed.revision_number);
        } catch {
            message.error('No se pudo generar el PDF del presupuesto. Intentá nuevamente.');
        } finally {
            pdfDownloadInProgress.current = false;
            setDownloadingPdf(false);
        }
    };
    const confirm = (action: 'issue' | 'abandon' | 'cancel', title: string, content: string) =>
        (action === 'cancel' ? AntModal : confirmationModal).confirm({
            title,
            content,
            icon: <ExclamationCircleOutlined />,
            okText:
                action === 'cancel'
                    ? 'Cancelar presupuesto'
                    : action === 'abandon'
                      ? 'Descartar versión'
                      : isNewVersion
                        ? 'Emitir nueva versión'
                        : 'Emitir presupuesto',
            okButtonProps:
                action === 'cancel' || action === 'abandon' ? { danger: true } : undefined,
            cancelText: 'Volver',
            onOk: async () => {
                try {
                    await mutate.mutateAsync(action);
                } catch {
                    // React Query already reports the controlled failure through onError.
                }
            },
        });
    const conversionActions = [
        ...(canDiscoverSaleConversion
            ? [
                  {
                      key: 'sale',
                      label: 'A venta',
                      onClick: () => void openSaleConversion(),
                  },
              ]
            : []),
        ...(canDiscoverConversion
            ? [{ key: 'order', label: 'A pedido', onClick: openConversion }]
            : []),
    ];
    const moreActions = [
        ...(budget.available_actions.revise && can('budgets.update')
            ? [
                  {
                      key: 'revise',
                      label: 'Crear nueva versión',
                      onClick: () =>
                          mutate.mutate('revise', {
                              onSuccess: () => navigate(`/tienda/ventas/presupuestos/${id}/editar`),
                          }),
                  },
              ]
            : []),
        ...(budget.available_actions.abandon_revision && can('budgets.update')
            ? [
                  {
                      key: 'abandon',
                      label: 'Descartar nueva versión',
                      onClick: () =>
                          confirm(
                              'abandon',
                              '¿Descartar nueva versión?',
                              draft
                                  ? `Se descartarán los cambios de la versión ${draft.revision_number} en preparación.\n\nLa versión anterior seguirá vigente y el presupuesto no se cancelará.`
                                  : 'Se descartarán los cambios de la versión en preparación.\n\nLa versión anterior seguirá vigente y el presupuesto no se cancelará.'
                          ),
                  },
              ]
            : []),
        ...(budget.available_actions.cancel && can('budgets.cancel')
            ? [
                  {
                      key: 'cancel',
                      label: 'Cancelar presupuesto',
                      danger: true,
                      onClick: () =>
                          confirm(
                              'cancel',
                              '¿Cancelar presupuesto?',
                              `Se cancelará el presupuesto ${budget.budget_number}. Esta acción no se puede deshacer y su historial permanecerá disponible para consulta.`
                          ),
                  },
              ]
            : []),
    ];
    const historyVisible =
        historyQuery.isLoading || historyQuery.isError || (historyQuery.data?.total ?? 0) > 1;
    const activeVersionId = selectedVersionId ?? draft?.id ?? issued?.id;
    return (
        <div className="flex flex-col gap-5">
            {confirmationModalContextHolder}
            <POSPaymentCheckout
                open={saleConversionOpen && !saleConversionResult}
                title="Convertir presupuesto a venta"
                total={Number(issued?.total ?? 0)}
                subtotal={Number(issued?.subtotal ?? 0)}
                discount={Number(issued?.discount ?? 0)}
                tax={Number(issued?.tax ?? 0)}
                itemCount={issued?.items.length ?? 0}
                confirmLabel="Confirmar venta"
                presentation="budget-conversion"
                formatError={saleConversionError}
                notice={
                    <p className="m-0 flex items-start gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs leading-5 text-gray-700">
                        <span className="flex h-5 w-4 shrink-0 items-center justify-center">
                            <InfoCircleOutlined
                                aria-hidden="true"
                                style={{ color: CENTRA_TOKENS.colorPrimary }}
                            />
                        </span>
                        <span>
                            Se mantendrán los importes presupuestados. El stock se verificará al
                            confirmar.
                        </span>
                    </p>
                }
                onClose={() => !saleConversion.isPending && setSaleConversionOpen(false)}
                onConfirm={async (payments) => {
                    await saleConversion.mutateAsync(payments);
                }}
                summary={
                    issued ? (
                        <div className="space-y-3">
                            <div>
                                <div className="text-xs font-medium text-gray-500">Presupuesto</div>
                                <p className="m-0 text-sm text-gray-700">
                                    {budget.budget_number} · Versión {issued.revision_number}
                                </p>
                            </div>
                            <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                                <div>
                                    <dt className="text-xs font-medium text-gray-500">
                                        {issued.recipient.customer_id ? 'Cliente' : 'Destinatario'}
                                    </dt>
                                    <dd className="m-0 text-gray-700">{recipient(issued)}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium text-gray-500">Productos</dt>
                                    <dd className="m-0 text-gray-700">
                                        {issued.items.length} producto
                                        {issued.items.length !== 1 && 's'}
                                    </dd>
                                </div>
                            </dl>
                            <div className="flex items-baseline justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2">
                                <span className="text-sm font-medium text-gray-700">
                                    Total a cobrar
                                </span>
                                <strong className="text-base tabular-nums text-centra-primary">
                                    {money(issued.total)}
                                </strong>
                            </div>
                        </div>
                    ) : null
                }
            />
            <CentraModal
                open={Boolean(saleConversionResult)}
                onClose={() => setSaleConversionOpen(false)}
                title={
                    saleConversionResult?.alreadyConverted
                        ? 'Este presupuesto ya fue convertido en venta'
                        : 'Venta generada'
                }
                width={500}
                footer={
                    <div className="flex justify-end gap-2">
                        {saleConversionResult && can('sales_history.view') && (
                            <Button
                                variant="primary"
                                label="Ver venta"
                                action={() =>
                                    navigate(
                                        `/tienda/ventas/historial?operation_number=${saleConversionResult.number}`
                                    )
                                }
                            />
                        )}
                        <Button
                            variant="default"
                            label="Volver al presupuesto"
                            action={() => setSaleConversionOpen(false)}
                        />
                    </div>
                }
            >
                {saleConversionResult && (
                    <p className="m-0 text-base">
                        Venta <strong>{saleConversionResult.number}</strong>
                    </p>
                )}
            </CentraModal>
            <CentraModal
                open={cashClosedOpen}
                onClose={() => setCashClosedOpen(false)}
                title={
                    <span className="flex min-w-0 items-start gap-2 leading-6">
                        <span className="flex h-6 w-4 shrink-0 items-center justify-center">
                            <InfoCircleOutlined
                                aria-hidden="true"
                                style={{ color: CENTRA_TOKENS.colorPrimary }}
                            />
                        </span>
                        <span>Caja cerrada</span>
                    </span>
                }
                width={460}
                footer={
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button
                            variant="default"
                            label="Cerrar"
                            action={() => setCashClosedOpen(false)}
                        />
                        {canOpenCash && (
                            <Button
                                variant="primary"
                                label="Ir a Caja"
                                action={() => {
                                    setCashClosedOpen(false);
                                    navigate('/tienda/caja');
                                }}
                            />
                        )}
                    </div>
                }
            >
                <div className="flex flex-col gap-3 text-sm leading-5 text-gray-600">
                    <p className="m-0">
                        Necesitás abrir una caja antes de convertir este presupuesto en una venta.
                    </p>
                    {!canOpenCash && (
                        <p className="m-0">
                            No tenés acceso al módulo Caja. Contactá a una persona autorizada para
                            abrirla.
                        </p>
                    )}
                </div>
            </CentraModal>
            <CentraModal
                open={occasionalCustomerOpen}
                onClose={() => setOccasionalCustomerOpen(false)}
                title={
                    <span className="flex min-w-0 items-start gap-2 leading-6">
                        <span className="flex h-6 w-4 shrink-0 items-center justify-center">
                            <InfoCircleOutlined
                                aria-hidden="true"
                                style={{ color: CENTRA_TOKENS.colorPrimary }}
                            />
                        </span>
                        <span>Se requiere un cliente registrado</span>
                    </span>
                }
                width={500}
                footer={
                    <div className="flex justify-end">
                        <Button
                            variant="primary"
                            label="Cerrar"
                            action={() => setOccasionalCustomerOpen(false)}
                        />
                    </div>
                }
            >
                <div className="flex flex-col gap-3 text-sm leading-5 text-gray-600">
                    <p className="m-0">
                        Este presupuesto tiene un destinatario ocasional y no puede convertirse en
                        pedido.
                    </p>
                    <p className="m-0">
                        Para continuar, registrá al cliente desde el módulo de Clientes y prepará un
                        presupuesto asociado a él.
                    </p>
                </div>
            </CentraModal>
            <AntModal
                open={conversionOpen}
                title={
                    conversionResult
                        ? conversionResult.alreadyConverted
                            ? 'Este presupuesto ya fue convertido a pedido'
                            : 'Pedido creado correctamente'
                        : 'Convertir a pedido'
                }
                width={560}
                destroyOnHidden
                mask={{ closable: !conversion.isPending }}
                keyboard={!conversion.isPending}
                closable={!conversion.isPending}
                onCancel={() => !conversion.isPending && setConversionOpen(false)}
                footer={
                    conversionResult ? (
                        <div className="flex flex-wrap justify-end gap-2">
                            {can('orders.view') && can('orders.edit') && (
                                <Button
                                    variant="primary"
                                    label="Abrir pedido"
                                    action={() =>
                                        navigate(
                                            `/tienda/ventas/pedidos/${conversionResult.orderId}/editar`
                                        )
                                    }
                                />
                            )}
                            <Button
                                variant="default"
                                label="Volver al presupuesto"
                                action={() => setConversionOpen(false)}
                            />
                        </div>
                    ) : (
                        <div className="flex flex-wrap justify-end gap-2">
                            <Button
                                variant="default"
                                label="Cancelar"
                                disabled={conversion.isPending}
                                action={() => setConversionOpen(false)}
                            />
                            <Button
                                variant="primary"
                                label="Confirmar conversión"
                                loading={conversion.isPending}
                                disabled={conversion.isPending}
                                action={() => conversionForm.submit()}
                            />
                        </div>
                    )
                }
            >
                {conversionOpen && conversionResult ? (
                    <p className="m-0 text-base">
                        Pedido <strong>{conversionResult.orderNumber}</strong>
                    </p>
                ) : conversionOpen ? (
                    <>
                        <p className="mb-4 text-sm text-gray-500">
                            {budget.budget_number} · Versión {issued?.revision_number}
                        </p>
                        <Descriptions column={1} size="small" className="mb-4">
                            <Descriptions.Item label="Cliente">
                                {recipient(issued!)}
                            </Descriptions.Item>
                            <Descriptions.Item label="Productos">
                                {issued?.items.length}
                            </Descriptions.Item>
                            <Descriptions.Item label="Total presupuestado">
                                <span className="text-base font-semibold tabular-nums text-centra-primary">
                                    {issued ? money(issued.total) : '—'}
                                </span>
                            </Descriptions.Item>
                        </Descriptions>
                        {conversionError && (
                            <Alert className="mb-4" type="error" showIcon title={conversionError} />
                        )}
                        <Form
                            form={conversionForm}
                            layout="vertical"
                            onFinish={({ requested_delivery_date }) =>
                                conversion.mutate(requested_delivery_date.format('YYYY-MM-DD'))
                            }
                        >
                            <DatePickerField
                                name="requested_delivery_date"
                                label="Fecha de entrega solicitada"
                                placeholder="Seleccioná una fecha"
                                format="DD/MM/YYYY"
                                disabled={conversion.isPending}
                                disabledDate={(date) => date.isBefore(dayjs().startOf('day'))}
                                rules={[
                                    {
                                        required: true,
                                        message: 'Seleccioná una fecha de entrega.',
                                    },
                                ]}
                            />
                        </Form>
                        <div
                            role="note"
                            className="flex items-start gap-2 px-3 py-2 text-sm leading-5 text-gray-600"
                            style={{
                                backgroundColor: CENTRA_TOKENS.colorSurface,
                                borderRadius: CENTRA_TOKENS.borderRadius,
                            }}
                        >
                            <InfoCircleOutlined
                                aria-hidden="true"
                                className="mt-0.5 shrink-0"
                                style={{ color: CENTRA_TOKENS.colorPrimary }}
                            />
                            <span>
                                Se mantendrán los importes acordados. El stock se verificará al
                                confirmar.
                            </span>
                        </div>
                    </>
                ) : null}
            </AntModal>
            <div className="flex flex-wrap justify-between gap-3">
                <div>
                    <Breadcrumb
                        className="mb-2"
                        items={[
                            { title: <Link to="/tienda/ventas/pos">Ventas</Link> },
                            { title: <Link to="/tienda/ventas/presupuestos">Presupuestos</Link> },
                            { title: budget.budget_number },
                        ]}
                    />
                    <h1 className="m-0 text-2xl font-bold">{budget.budget_number}</h1>
                    <p className="mt-1 text-gray-500">
                        Estado:{' '}
                        <Tag
                            color={
                                budget.status === 'issued'
                                    ? 'green'
                                    : budget.status === 'cancelled'
                                      ? 'red'
                                      : 'blue'
                            }
                        >
                            {budgetStatusLabel(budget.status)}
                        </Tag>
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {!isHistoricalSelection && (
                        <>
                            {conversionActions.length === 1 && (
                                <Button
                                    variant="primary"
                                    label={
                                        conversionActions[0].key === 'sale'
                                            ? 'Convertir a venta'
                                            : 'Convertir a pedido'
                                    }
                                    loading={checkingCash}
                                    disabled={checkingCash}
                                    action={conversionActions[0].onClick}
                                />
                            )}
                            {conversionActions.length > 1 && (
                                <Dropdown menu={{ items: conversionActions }} trigger={['click']}>
                                    <Button
                                        variant="primary"
                                        loading={checkingCash}
                                        disabled={checkingCash}
                                    >
                                        <span className="inline-flex items-center gap-1.5">
                                            <span>Convertir</span>
                                            <ChevronDown size={16} aria-hidden="true" />
                                        </span>
                                    </Button>
                                </Dropdown>
                            )}
                            {budget.available_actions.update_draft && can('budgets.update') && (
                                <Button
                                    variant="default"
                                    label={
                                        isNewVersion ? 'Editar nueva versión' : 'Editar borrador'
                                    }
                                    action={() =>
                                        navigate(`/tienda/ventas/presupuestos/${id}/editar`)
                                    }
                                />
                            )}
                            {budget.available_actions.issue && can('budgets.issue') && (
                                <Button
                                    variant="primary"
                                    loading={mutate.isPending}
                                    action={() =>
                                        confirm(
                                            'issue',
                                            isNewVersion
                                                ? '¿Emitir nueva versión?'
                                                : '¿Emitir presupuesto?',
                                            isNewVersion
                                                ? `Se emitirá una nueva versión del presupuesto ${budget.budget_number}. Esta nueva versión reemplazará comercialmente a la anterior. La versión anterior permanecerá registrada para trazabilidad.`
                                                : `Se emitirá el presupuesto ${budget.budget_number}. Una vez emitido, no podrás editar esta versión directamente. Si necesitás realizar cambios, podrás crear una nueva versión.`
                                        )
                                    }
                                    label={
                                        isNewVersion ? 'Emitir nueva versión' : 'Emitir presupuesto'
                                    }
                                />
                            )}
                            {canDownloadPdf && (
                                <Button
                                    variant="default"
                                    label="Descargar PDF"
                                    loading={downloadingPdf}
                                    disabled={downloadingPdf}
                                    action={() => void downloadPdf()}
                                />
                            )}
                            {moreActions.length > 0 && (
                                <Dropdown
                                    menu={{
                                        items: moreActions,
                                        className: 'budget-detail-actions-menu',
                                    }}
                                    trigger={['click']}
                                >
                                    <Tooltip title="Más acciones">
                                        <AntButton
                                            aria-label="Más acciones"
                                            icon={<MoreHorizontal size={18} />}
                                            className="budget-detail-more-actions !h-8 !w-8 !rounded-md !border-gray-200 !bg-white !p-0 !shadow-sm hover:!border-gray-300 hover:!bg-gray-50"
                                        />
                                    </Tooltip>
                                </Dropdown>
                            )}
                        </>
                    )}
                    {isHistoricalSelection && canDownloadPdf && (
                        <Button
                            variant="primary"
                            label="Descargar PDF"
                            loading={downloadingPdf}
                            disabled={downloadingPdf}
                            action={() => void downloadPdf()}
                        />
                    )}
                </div>
            </div>
            {convertedOrder && (
                <Card size="small">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900">Pedido generado</div>
                            <div className="mt-1 text-base font-semibold text-centra-primary">
                                {convertedOrder.operation_number}
                            </div>
                            {budget.converted_revision && (
                                <div className="mt-0.5 text-sm text-gray-600">
                                    Desde la versión {budget.converted_revision.revision_number} del
                                    presupuesto
                                </div>
                            )}
                        </div>
                        {canOpenConvertedOrder && (
                            <Button
                                variant="default"
                                label="Abrir pedido"
                                action={() =>
                                    navigate(`/tienda/ventas/pedidos/${convertedOrder.id}/editar`)
                                }
                            />
                        )}
                    </div>
                </Card>
            )}
            {convertedSale && (
                <Card size="small">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                            <div className="text-sm font-medium text-gray-900">Venta generada</div>
                            <div className="mt-1 text-base font-semibold text-centra-primary">
                                {convertedSale.operation_number}
                            </div>
                            {budget.converted_revision && (
                                <div className="mt-0.5 text-sm text-gray-600">
                                    Desde la versión {budget.converted_revision.revision_number} del
                                    presupuesto
                                </div>
                            )}
                        </div>
                        {canOpenConvertedSale && (
                            <Button
                                variant="default"
                                label="Ver venta"
                                action={() =>
                                    navigate(
                                        `/tienda/ventas/historial?operation_number=${convertedSale.operation_number}`
                                    )
                                }
                            />
                        )}
                    </div>
                </Card>
            )}
            {historyQuery.data?.current_page === -1 && historyVisible && (
                <Card size="small">
                    <Collapse
                        defaultActiveKey={[]}
                        items={[
                            {
                                key: 'history',
                                label: `Historial de versiones (${historyQuery.data?.total ?? 0})`,
                                children: (
                                    <>
                                        {historyQuery.isLoading ? (
                                            <div className="flex justify-center py-5">
                                                <Spin size="small" />
                                            </div>
                                        ) : historyQuery.isError ? (
                                            <Alert
                                                type="error"
                                                showIcon
                                                message="No se pudo cargar el historial de versiones."
                                                action={
                                                    <Button
                                                        variant="default"
                                                        label="Reintentar"
                                                        action={() => void historyQuery.refetch()}
                                                    />
                                                }
                                            />
                                        ) : (
                                            <>
                                                <Table<BudgetRevisionSummary>
                                                    rowKey="id"
                                                    size="small"
                                                    pagination={false}
                                                    dataSource={historyQuery.data?.items ?? []}
                                                    locale={{
                                                        emptyText: (
                                                            <Empty
                                                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                                                                description="No hay versiones para mostrar."
                                                            />
                                                        ),
                                                    }}
                                                    columns={[
                                                        {
                                                            title: 'Versión',
                                                            key: 'version',
                                                            render: (_, version) => (
                                                                <div>
                                                                    <div className="font-medium">
                                                                        Versión{' '}
                                                                        {version.revision_number}
                                                                    </div>
                                                                    <Tag
                                                                        className="md:hidden"
                                                                        color={versionTagColor(
                                                                            version
                                                                        )}
                                                                    >
                                                                        {
                                                                            versionLabel(
                                                                                version
                                                                            ).split(' · ')[1]
                                                                        }
                                                                    </Tag>
                                                                    <div className="text-xs text-gray-500 md:hidden">
                                                                        {historyDate(version)}
                                                                    </div>
                                                                </div>
                                                            ),
                                                        },
                                                        {
                                                            title: 'Estado',
                                                            key: 'status',
                                                            responsive: ['md'],
                                                            render: (_, version) => (
                                                                <Tag
                                                                    color={versionTagColor(version)}
                                                                >
                                                                    {
                                                                        versionLabel(version).split(
                                                                            ' · '
                                                                        )[1]
                                                                    }
                                                                </Tag>
                                                            ),
                                                        },
                                                        {
                                                            title: 'Fecha',
                                                            key: 'date',
                                                            responsive: ['md'],
                                                            render: (_, version) =>
                                                                historyDate(version),
                                                        },
                                                        {
                                                            title: 'Destinatario',
                                                            key: 'recipient',
                                                            responsive: ['lg'],
                                                            render: (_, version) =>
                                                                recipient(version),
                                                        },
                                                        {
                                                            title: 'Total',
                                                            key: 'total',
                                                            align: 'right',
                                                            render: (_, version) =>
                                                                money(version.total),
                                                        },
                                                        {
                                                            title: '',
                                                            key: 'view',
                                                            align: 'right',
                                                            render: (_, version) =>
                                                                version.id === activeVersionId ? (
                                                                    <SelectedVersionIndicator />
                                                                ) : (
                                                                    <Button
                                                                        variant="default"
                                                                        label="Ver"
                                                                        action={() =>
                                                                            setSelectedVersionId(
                                                                                version.id
                                                                            )
                                                                        }
                                                                    />
                                                                ),
                                                        },
                                                    ]}
                                                />
                                                {(historyQuery.data?.total ?? 0) >
                                                    (historyQuery.data?.per_page ?? 15) && (
                                                    <div className="mt-3 flex justify-center">
                                                        <Pagination
                                                            current={
                                                                historyQuery.data?.current_page
                                                            }
                                                            total={historyQuery.data?.total}
                                                            pageSize={historyQuery.data?.per_page}
                                                            showSizeChanger={false}
                                                            onChange={setHistoryPage}
                                                        />
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </>
                                ),
                            },
                        ]}
                    />
                </Card>
            )}
            {isHistoricalSelection && (
                <div
                    className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600"
                    role="status"
                >
                    <span>
                        Estás consultando una versión histórica. Para convertir este presupuesto en
                        pedido, utilizá la versión vigente.
                    </span>
                    <Button
                        variant="default"
                        label="Volver a versión vigente"
                        action={() => setSelectedVersionId(issued?.id)}
                    />
                </div>
            )}
            {isHistoricalSelection && historicalDetailQuery.isLoading && (
                <Card>
                    <div className="flex justify-center py-12">
                        <Spin />
                    </div>
                </Card>
            )}
            {isHistoricalSelection && historicalDetailQuery.isError && (
                <Alert
                    type="error"
                    showIcon
                    message="No se pudo cargar la versión seleccionada."
                    action={
                        <Button
                            variant="default"
                            label="Reintentar"
                            action={() => void historicalDetailQuery.refetch()}
                        />
                    }
                />
            )}
            {displayed && (
                <>
                    <Card
                        title={
                            <div ref={versionHeadingRef} tabIndex={-1}>
                                {versionLabel(displayed, isConvertedDisplayedRevision)}
                            </div>
                        }
                    >
                        <Descriptions
                            column={{ xs: 1, md: 2 }}
                            size="small"
                            items={[
                                {
                                    key: 'recipient',
                                    label: 'Destinatario',
                                    children: recipient(displayed),
                                },
                                {
                                    key: 'valid',
                                    label: 'Válido hasta',
                                    children: formatDateShort(displayed.valid_until),
                                },
                                {
                                    key: 'issued',
                                    label: 'Emitido',
                                    children: formatDate(displayed.issued_at),
                                },
                                ...(displayed.is_expired
                                    ? [
                                          {
                                              key: 'condition',
                                              label: 'Condición',
                                              children: <Tag color="volcano">Vencido</Tag>,
                                          },
                                      ]
                                    : []),
                            ]}
                        />
                    </Card>
                    <Card title="Productos">
                        <Table
                            rowKey="id"
                            dataSource={displayed.items}
                            pagination={false}
                            size="small"
                            scroll={{ x: 'max-content' }}
                            columns={[
                                {
                                    title: 'Producto',
                                    key: 'product',
                                    render: (_, item) => (
                                        <div>
                                            <div className="text-sm font-medium">
                                                {item.product_name}
                                            </div>
                                            <div className="text-xs text-gray-400">
                                                {item.product_sku}
                                            </div>
                                        </div>
                                    ),
                                },
                                {
                                    title: 'Cantidad',
                                    key: 'quantity',
                                    render: (_, item) =>
                                        formatQuantityWithUnit(
                                            item.quantity,
                                            item.measurement_unit.symbol
                                        ),
                                },
                                {
                                    title: 'Lista / desc.',
                                    key: 'price',
                                    responsive: ['md'],
                                    render: (_, item) =>
                                        priceListSnapshotLabel(
                                            item.price_list_name,
                                            item.discount_percentage,
                                            item.price_list_id
                                        ),
                                },
                                {
                                    title: 'Unitario',
                                    key: 'unit',
                                    align: 'right',
                                    render: (_, item) => money(item.unit_price),
                                },
                                {
                                    title: 'Total',
                                    key: 'total',
                                    align: 'right',
                                    render: (_, item) => money(item.line_total),
                                },
                            ]}
                        />
                    </Card>
                    <Card>
                        <div className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm md:grid-cols-4">
                            <div>
                                <div className="text-gray-500">Subtotal</div>
                                <div className="whitespace-nowrap font-medium">
                                    {money(displayed.subtotal)}
                                </div>
                            </div>
                            <div>
                                <div className="text-gray-500">Descuentos</div>
                                <div className="whitespace-nowrap font-medium">
                                    -{money(displayed.discount)}
                                </div>
                            </div>
                            <div>
                                <div className="text-gray-500">Impuestos</div>
                                <div className="whitespace-nowrap font-medium">
                                    {money(displayed.tax)}
                                </div>
                            </div>
                            <div className="border-t border-gray-200 pt-2 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                                <div className="font-medium">Total</div>
                                <div className="whitespace-nowrap text-base font-bold">
                                    {money(displayed.total)}
                                </div>
                            </div>
                        </div>
                        {displayed.notes && (
                            <p className="mt-4 whitespace-pre-wrap">
                                <strong>Observaciones:</strong> {displayed.notes}
                            </p>
                        )}
                        {displayed.terms && (
                            <p className="whitespace-pre-wrap">
                                <strong>Condiciones:</strong> {displayed.terms}
                            </p>
                        )}
                    </Card>
                </>
            )}
            {historyVisible && (
                <Collapse
                    items={[
                        {
                            key: 'history',
                            label: `Historial de versiones (${historyQuery.data?.total ?? 0})`,
                            children: historyQuery.isLoading ? (
                                <div className="flex justify-center py-5">
                                    <Spin size="small" />
                                </div>
                            ) : historyQuery.isError ? (
                                <Alert
                                    type="error"
                                    showIcon
                                    message="No se pudo cargar el historial de versiones."
                                    action={
                                        <Button
                                            variant="default"
                                            label="Reintentar"
                                            action={() => void historyQuery.refetch()}
                                        />
                                    }
                                />
                            ) : (
                                <>
                                    <Table<BudgetRevisionSummary>
                                        rowKey="id"
                                        size="small"
                                        pagination={false}
                                        dataSource={historyQuery.data?.items ?? []}
                                        locale={{
                                            emptyText: (
                                                <Empty
                                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                                    description="No hay versiones para mostrar."
                                                />
                                            ),
                                        }}
                                        columns={[
                                            {
                                                title: 'Versión',
                                                key: 'version',
                                                render: (_, version) => (
                                                    <div>
                                                        <div className="font-medium">
                                                            Versión {version.revision_number}
                                                        </div>
                                                        <Tag
                                                            className="md:hidden"
                                                            color={versionTagColor(version)}
                                                        >
                                                            {versionLabel(version).split(' · ')[1]}
                                                        </Tag>
                                                        <div className="text-xs text-gray-500 md:hidden">
                                                            {historyDate(version)}
                                                        </div>
                                                    </div>
                                                ),
                                            },
                                            {
                                                title: 'Estado',
                                                key: 'status',
                                                responsive: ['md'],
                                                render: (_, version) => (
                                                    <Tag color={versionTagColor(version)}>
                                                        {versionLabel(version).split(' · ')[1]}
                                                    </Tag>
                                                ),
                                            },
                                            {
                                                title: 'Fecha',
                                                key: 'date',
                                                responsive: ['md'],
                                                render: (_, version) => historyDate(version),
                                            },
                                            {
                                                title: 'Destinatario',
                                                key: 'recipient',
                                                responsive: ['lg'],
                                                render: (_, version) => recipient(version),
                                            },
                                            {
                                                title: 'Total',
                                                key: 'total',
                                                align: 'right',
                                                render: (_, version) => money(version.total),
                                            },
                                            {
                                                title: '',
                                                key: 'view',
                                                align: 'right',
                                                render: (_, version) =>
                                                    version.id === activeVersionId ? (
                                                        <SelectedVersionIndicator />
                                                    ) : (
                                                        <Button
                                                            variant="default"
                                                            label="Ver"
                                                            action={() =>
                                                                setSelectedVersionId(version.id)
                                                            }
                                                        />
                                                    ),
                                            },
                                        ]}
                                    />
                                    {(historyQuery.data?.total ?? 0) >
                                        (historyQuery.data?.per_page ?? 15) && (
                                        <div className="mt-3 flex justify-center">
                                            <Pagination
                                                current={historyQuery.data?.current_page}
                                                total={historyQuery.data?.total}
                                                pageSize={historyQuery.data?.per_page}
                                                showSizeChanger={false}
                                                onChange={setHistoryPage}
                                            />
                                        </div>
                                    )}
                                </>
                            ),
                        },
                    ]}
                />
            )}
        </div>
    );
};
