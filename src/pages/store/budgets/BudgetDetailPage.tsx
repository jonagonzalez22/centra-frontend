import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircleOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import {
    Alert,
    Breadcrumb,
    Button as AntButton,
    Card,
    Collapse,
    Descriptions,
    Dropdown,
    Empty,
    Modal,
    Pagination,
    Spin,
    Table,
    Tag,
    Tooltip,
    message,
} from 'antd';
import { MoreHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/Button';
import { CENTRA_TOKENS } from '@/design-system/tokens';
import { BudgetsService } from '@/features/store/budgets/services/budgets.service';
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
import { usePermissions } from '@/hooks/usePermissions';
import { formatCurrencyWithCents, formatDate, formatDateShort } from '@/utils/formatters';
import { formatQuantityWithUnit } from '@/utils/quantity';
import './BudgetDetailPage.css';

const money = (value: string) => formatCurrencyWithCents(Number(value));
const recipient = (revision: Pick<BudgetRevision, 'recipient'>) =>
    revision.recipient.display_name_snapshot ??
    revision.recipient.occasional_name ??
    'Sin destinatario';
const versionLabel = (version: Pick<BudgetRevision, 'revision_number' | 'status' | 'is_current'>) =>
    `Versión ${version.revision_number} · ${version.status === 'issued' && version.is_current ? 'Vigente' : revisionStatusLabel(version.status)}`;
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

export const BudgetDetailPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const client = useQueryClient();
    const { can } = usePermissions();
    const [historyPage, setHistoryPage] = useState(1);
    const [selectedVersionId, setSelectedVersionId] = useState<string>();
    const versionHeadingRef = useRef<HTMLDivElement>(null);
    const [issueModal, issueModalContextHolder] = Modal.useModal();
    const [discardModal, discardModalContextHolder] = Modal.useModal();
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- a route change must discard local version context.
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
    if (query.isLoading) return <Spin />;
    if (!budget) return <Alert type="error" message="Presupuesto no encontrado." />;
    const displayed = isHistoricalSelection
        ? historicalDetailQuery.data
        : (selectedOperational ?? draft ?? issued ?? budget.current_revision);
    const isNewVersion = Boolean(draft && draft.revision_number > 1);
    const confirm = (action: 'issue' | 'abandon' | 'cancel', title: string, content: string) =>
        (action === 'issue' ? issueModal : action === 'abandon' ? discardModal : Modal).confirm({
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
    const moreActions =
        budget.available_actions.cancel && can('budgets.cancel') && !isHistoricalSelection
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
            : [];
    const historyVisible =
        historyQuery.isLoading || historyQuery.isError || (historyQuery.data?.total ?? 0) > 1;
    const activeVersionId = selectedVersionId ?? draft?.id ?? issued?.id;
    return (
        <div className="flex flex-col gap-5">
            {issueModalContextHolder}
            {discardModalContextHolder}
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
                {!isHistoricalSelection && (
                    <div className="flex flex-wrap gap-2">
                        {budget.available_actions.update_draft && can('budgets.update') && (
                            <Button
                                variant="default"
                                label={isNewVersion ? 'Editar nueva versión' : 'Editar borrador'}
                                action={() => navigate(`/tienda/ventas/presupuestos/${id}/editar`)}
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
                                label={isNewVersion ? 'Emitir nueva versión' : 'Emitir presupuesto'}
                            />
                        )}
                        {budget.available_actions.revise && can('budgets.update') && (
                            <Button
                                variant="default"
                                label="Crear nueva versión"
                                loading={mutate.isPending}
                                disabled={mutate.isPending}
                                action={() =>
                                    mutate.mutate('revise', {
                                        onSuccess: () =>
                                            navigate(`/tienda/ventas/presupuestos/${id}/editar`),
                                    })
                                }
                            />
                        )}
                        {budget.available_actions.abandon_revision && can('budgets.update') && (
                            <Button
                                variant="default"
                                label="Descartar nueva versión"
                                action={() =>
                                    confirm(
                                        'abandon',
                                        '¿Descartar nueva versión?',
                                        draft
                                            ? `Se descartarán los cambios de la versión ${draft.revision_number} en preparación.\n\nLa versión anterior seguirá vigente y el presupuesto no se cancelará.`
                                            : 'Se descartarán los cambios de la versión en preparación.\n\nLa versión anterior seguirá vigente y el presupuesto no se cancelará.'
                                    )
                                }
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
                    </div>
                )}
            </div>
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
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                    role="status"
                >
                    <span>Estás consultando una versión histórica. Sólo lectura.</span>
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
                                {versionLabel(displayed)}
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
