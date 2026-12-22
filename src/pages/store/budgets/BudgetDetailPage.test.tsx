import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { message, Modal } from 'antd';
import { BudgetDetailPage } from './BudgetDetailPage';
import { saleConversionError } from '@/features/store/budgets/utils/saleConversionErrorPresentation';
import { CashService } from '@/features/store/cash/services/cash.service';
import type {
    Budget,
    BudgetConversionResponse,
    BudgetRevision,
} from '@/features/store/budgets/types/budget.types';

const mocks = vi.hoisted(() => ({
    can: true,
    canOrdersView: true,
    canOrdersEdit: true,
    canPrint: true,
    canCashView: true,
    conversionFeatures: false,
    cashFeature: true,
    mutate: vi.fn(),
    mutateAsync: vi.fn(),
    setQueryData: vi.fn(),
    invalidateQueries: vi.fn(),
    historyData: undefined as unknown,
    historyDetail: undefined as unknown,
    mutationOptions: undefined as
        | {
              onError?: (error: unknown, action: 'issue' | 'revise' | 'abandon' | 'cancel') => void;
          }
        | undefined,
    conversionMutationOptions: undefined as
        | {
              onSuccess?: (response: BudgetConversionResponse) => void;
              onError?: (error: unknown) => void;
          }
        | undefined,
    saleConversionMutationOptions: undefined as
        | {
              onSuccess?: (response: {
                  budget: Budget;
                  sale_id: string;
                  sale_number: string;
                  already_converted: boolean;
              }) => void;
          }
        | undefined,
    mutationCalls: 0,
    createBudgetPdf: vi.fn(),
    downloadBudgetPdf: vi.fn(),
    navigate: vi.fn(),
}));
vi.mock('@tanstack/react-query', () => ({
    useQuery: ({ queryKey }: { queryKey: string[] }) => ({
        data:
            queryKey[0] === 'budget'
                ? budget
                : queryKey[0] === 'budgetRevisions'
                  ? mocks.historyData
                  : mocks.historyDetail,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
    }),
    useMutation: (
        options: typeof mocks.mutationOptions | typeof mocks.conversionMutationOptions
    ) => {
        mocks.mutationCalls += 1;
        if (mocks.mutationCalls === 1) mocks.mutationOptions = options;
        if (mocks.mutationCalls === 2)
            mocks.conversionMutationOptions = options as typeof mocks.conversionMutationOptions;
        if (mocks.mutationCalls === 3)
            mocks.saleConversionMutationOptions =
                options as typeof mocks.saleConversionMutationOptions;
        return { mutate: mocks.mutate, mutateAsync: mocks.mutateAsync, isPending: false };
    },
    useQueryClient: () => ({
        setQueryData: mocks.setQueryData,
        invalidateQueries: mocks.invalidateQueries,
    }),
}));
vi.mock('react-router-dom', () => ({
    useParams: () => ({ id: 'budget-1' }),
    useNavigate: () => mocks.navigate,
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
        <a href={to}>{children}</a>
    ),
}));
vi.mock('@/hooks/usePermissions', () => ({
    usePermissions: () => ({
        can: (permission: string) => {
            if (permission === 'budgets.print') return mocks.canPrint;
            if (permission === 'orders.view') return mocks.canOrdersView;
            if (permission === 'orders.edit') return mocks.canOrdersEdit;
            if (permission === 'cash.view') return mocks.canCashView;
            return mocks.can;
        },
    }),
}));
vi.mock('@/features/store/customers/services/customers.service', () => ({
    CustomersService: { getAll: vi.fn() },
}));
vi.mock('@/store/useAuthStore.store', () => ({
    useAuthStore: (
        selector: (state: { user: { store: { name: string }; features: unknown[] } }) => unknown
    ) =>
        selector({
            user: {
                store: { name: 'Comercio de prueba' },
                features: mocks.conversionFeatures
                    ? [
                          { code: 'budgets' },
                          { code: 'orders' },
                          { code: 'pos' },
                          ...(mocks.cashFeature ? [{ code: 'cash' }] : []),
                      ]
                    : [],
            },
        }),
}));
vi.mock('@/features/store/budgets/documents/budgetPdf.service', () => ({
    createBudgetPdf: mocks.createBudgetPdf,
    downloadBudgetPdf: mocks.downloadBudgetPdf,
}));
vi.mock('@/features/store/cash/services/cash.service', () => ({
    CashService: { getCurrent: vi.fn().mockResolvedValue({ id: 'cash-1', status: 'open' }) },
}));
vi.mock('@/features/store/sales/services/sales.service', () => ({
    SalesService: { getPaymentMethods: vi.fn().mockResolvedValue([]) },
}));

const item = {
    id: 'item-1',
    product_id: 'product-1',
    product_name: 'Cloro histórico',
    product_sku: 'CL-01',
    quantity: '1.2500',
    measurement_unit: { code: 'lt', symbol: 'L' },
    sale_quantity_step: '0.2500',
    unit_price: '1000.00',
    price_list_id: null,
    price_list_name: null,
    discount_percentage: '12.50',
    discount_amount: '156.25',
    subtotal: '1250.00',
    tax_amount: '0.00',
    line_total: '1093.75',
};
const revision: BudgetRevision = {
    id: 'r1',
    revision_number: 1,
    status: 'issued',
    is_current: true,
    lock_version: 3,
    is_expired: false,
    is_convertible: false,
    issued_at: '2026-11-26T10:00:00Z',
    valid_until: '2026-12-01' as string | null,
    updated_at: null,
    recipient: {
        customer_id: null,
        display_name_snapshot: null,
        occasional_name: 'Mostrador',
        occasional_phone: null,
    },
    notes: 'Precio histórico',
    terms: null,
    subtotal: '1250.00',
    tax: '0.00',
    discount: '156.25',
    total: '1093.75',
    items: [item],
};
const budget: Budget = {
    id: 'budget-1',
    budget_number: 'PRES-000001',
    status: 'issued',
    converted_at: null,
    current_revision: revision,
    draft_revision: { ...revision, id: 'r2', revision_number: 2, status: 'draft' },
    available_actions: {
        update_draft: true,
        issue: false,
        revise: false,
        abandon_revision: true,
        cancel: true,
    },
    created_at: '',
    updated_at: '',
};

const resetBudget = () => {
    budget.status = 'issued';
    budget.converted_at = null;
    budget.converted_operation_id = null;
    budget.converted_revision_id = null;
    budget.conversion_type = null;
    budget.converted_order = null;
    budget.converted_sale = null;
    budget.converted_revision = null;
    revision.recipient = {
        customer_id: null,
        display_name_snapshot: null,
        occasional_name: 'Mostrador',
        occasional_phone: null,
    };
    (budget as { current_revision: typeof revision | null }).current_revision = revision;
    budget.draft_revision = { ...revision, id: 'r2', revision_number: 2, status: 'draft' };
    budget.available_actions = {
        update_draft: true,
        issue: false,
        revise: false,
        abandon_revision: true,
        cancel: true,
        convert: false,
    };
};

beforeEach(() => {
    resetBudget();
    mocks.can = true;
    mocks.canOrdersView = true;
    mocks.canOrdersEdit = true;
    mocks.canPrint = true;
    mocks.canCashView = true;
    mocks.conversionFeatures = false;
    mocks.cashFeature = true;
    mocks.historyData = undefined;
    mocks.historyDetail = undefined;
    mocks.mutationOptions = undefined;
    mocks.conversionMutationOptions = undefined;
    mocks.saleConversionMutationOptions = undefined;
    mocks.mutationCalls = 0;
    vi.clearAllMocks();
    vi.mocked(CashService.getCurrent).mockResolvedValue({ id: 'cash-1', status: 'open' } as never);
    mocks.mutateAsync.mockResolvedValue(budget);
    mocks.createBudgetPdf.mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
});

const chooseConversion = (label: 'A venta' | 'A pedido') => {
    fireEvent.click(screen.getByRole('button', { name: /Convertir/ }));
    fireEvent.click(screen.getByText(label));
};

test('downloads the selected issued revision only when print permission is available', async () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    render(<BudgetDetailPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));

    await waitFor(() => expect(mocks.createBudgetPdf).toHaveBeenCalledOnce());
    expect(mocks.createBudgetPdf).toHaveBeenCalledWith(
        expect.objectContaining({
            budget: expect.objectContaining({ budget_number: 'PRES-000001' }),
            revision: expect.objectContaining({ id: 'r1', status: 'issued' }),
        })
    );
    expect(mocks.downloadBudgetPdf).toHaveBeenCalledWith(expect.any(Blob), 'PRES-000001', 1);
});

test('does not expose PDF download to a user without budgets.print', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.canPrint = false;

    render(<BudgetDetailPage />);

    expect(screen.queryByRole('button', { name: 'Descargar PDF' })).not.toBeInTheDocument();
});

test('shows conversion to an authorized user with a neutral informational stock notice', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions.convert = true;
    revision.recipient = {
        customer_id: 'customer-1',
        display_name_snapshot: 'Ana Pérez',
        occasional_name: null,
        occasional_phone: null,
    };

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');

    expect(screen.getByText('Fecha de entrega solicitada')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Seleccioná una fecha')).toBeInTheDocument();
    expect(screen.getAllByText('Ana Pérez')).not.toHaveLength(0);
    const notice = screen.getByText(
        'Se mantendrán los importes acordados. El stock se verificará al confirmar.'
    );
    expect(notice).toBeInTheDocument();
    expect(notice.closest('[role="note"]')).not.toBeNull();
    expect(notice.closest('.ant-alert')).toBeNull();
});

test('opens the institutional occasional-customer modal without submitting a conversion', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Se requiere un cliente registrado')).toBeInTheDocument();
    const modalTitle = dialog.querySelector('.ant-modal-title');
    expect(modalTitle?.firstElementChild).toHaveClass('items-start', 'gap-2');
    const titleIcon = modalTitle?.querySelector('.anticon-info-circle');
    expect(titleIcon).toBeInTheDocument();
    expect(titleIcon?.parentElement).toHaveClass(
        'h-6',
        'w-4',
        'shrink-0',
        'items-center',
        'justify-center'
    );
    expect(
        within(dialog).getByText(
            'Este presupuesto tiene un destinatario ocasional y no puede convertirse en pedido.'
        )
    ).toBeInTheDocument();
    expect(
        within(dialog).getByText(
            'Para continuar, registrá al cliente desde el módulo de Clientes y prepará un presupuesto asociado a él.'
        )
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toHaveClass('ant-btn-primary');
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.queryByText(/CENTRA/i)).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: /asociar|registrar cliente/i })
    ).not.toBeInTheDocument();
});

test('closes the occasional-customer modal with its primary action', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(dialog).toHaveClass('ant-zoom-leave');
    expect(mocks.mutate).not.toHaveBeenCalled();
});

test('closes the occasional-customer modal with its close icon', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(dialog).toHaveClass('ant-zoom-leave');
    expect(mocks.mutate).not.toHaveBeenCalled();
});

test('does not expose conversion without both commercial features', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    revision.recipient = {
        customer_id: 'customer-1',
        display_name_snapshot: 'Ana Pérez',
        occasional_name: null,
        occasional_phone: null,
    };

    render(<BudgetDetailPage />);

    expect(screen.queryByRole('button', { name: 'Convertir' })).not.toBeInTheDocument();
});

test('does not expose either conversion while a new version is in preparation', () => {
    mocks.conversionFeatures = true;
    revision.recipient = {
        customer_id: 'customer-1',
        display_name_snapshot: 'Ana Pérez',
        occasional_name: null,
        occasional_phone: null,
    };
    budget.available_actions = {
        update_draft: true,
        issue: true,
        revise: false,
        abandon_revision: true,
        cancel: true,
        convert: false,
    };

    render(<BudgetDetailPage />);

    expect(screen.queryByRole('button', { name: 'Convertir' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar nueva versión' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Emitir nueva versión' })).toBeInTheDocument();
});

test('offers direct sale conversion only when the POS feature and creation permission are available', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.conversionFeatures = true;

    render(<BudgetDetailPage />);

    expect(screen.getByRole('button', { name: 'Convertir' })).toBeInTheDocument();
});

test('keeps the stock error brief when one physical source is insufficient', () => {
    const content = saleConversionError({
        status: 422,
        message: 'The given data was invalid.',
        errors: {
            items: ['Stock insuficiente para los productos que consumen Lavandina Ala.'],
            stock_sources: ['Lavandina Ala'],
        },
    });

    if (typeof content === 'string') throw new Error('Se esperaba una presentación de stock.');

    expect(content.title).toBe(
        'Stock insuficiente de Lavandina Ala. Revisá las cantidades ingresadas.'
    );
    expect(content.description).toBeUndefined();
});

test('presents two insufficient physical sources as an accessible vertical list', () => {
    const content = saleConversionError({
        status: 422,
        message: 'The given data was invalid.',
        errors: {
            items: ['Stock insuficiente para los productos que consumen Lavandina Ala y Esponja cocina.'],
            stock_sources: ['Lavandina Ala', 'Esponja cocina'],
        },
    });
    if (typeof content === 'string') throw new Error('Se esperaba una presentación estructurada.');
    render(<>{content.description}</>);

    expect(content.title).toBe('Stock insuficiente');
    expect(
        screen.getByText('No hay stock suficiente para completar la operación. Revisá la disponibilidad de:')
    ).toBeInTheDocument();
    const sources = screen.getByLabelText('Fuentes de stock insuficiente');
    expect(within(sources).getAllByRole('listitem')).toHaveLength(2);
    expect(sources).toHaveTextContent('Lavandina Ala');
    expect(sources).toHaveTextContent('Esponja cocina');
});

test('keeps three insufficient physical sources inside a scrollable list', () => {
    const content = saleConversionError({
        status: 422,
        message: 'The given data was invalid.',
        errors: {
            items: ['Stock insuficiente para los productos que consumen Lavandina Ala y Esponja cocina y Esponja Lisa Mortimer.'],
            stock_sources: ['Lavandina Ala', 'Esponja cocina', 'Esponja Lisa Mortimer'],
        },
    });
    if (typeof content === 'string') throw new Error('Se esperaba una presentación estructurada.');
    render(<>{content.description}</>);

    const sources = screen.getByLabelText('Fuentes de stock insuficiente');
    expect(within(sources).getAllByRole('listitem')).toHaveLength(3);
    expect(sources).not.toHaveClass('max-h-36', 'overflow-y-auto');
});

test('opens one direct-sale checkout for an occasional recipient and cancels without converting', async () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.conversionFeatures = true;

    render(<BudgetDetailPage />);
    chooseConversion('A venta');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Convertir presupuesto a venta')).toBeInTheDocument();
    expect(within(dialog).getByText(/PRES-000001 · Versión 1/)).toBeInTheDocument();
    expect(within(dialog).getByText('Presupuesto')).toBeInTheDocument();
    expect(within(dialog).getByText('Destinatario')).toBeInTheDocument();
    expect(within(dialog).getByText('Mostrador')).toBeInTheDocument();
    expect(within(dialog).getByText('Productos')).toBeInTheDocument();
    expect(within(dialog).getByText('1 producto')).toBeInTheDocument();
    expect(within(dialog).getByText('Total a cobrar')).toBeInTheDocument();
    expect(
        within(dialog).getByText(
            'Se mantendrán los importes presupuestados. El stock se verificará al confirmar.'
        )
    ).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
});

test('shows a compact cash impediment with explicit close and authorized navigation', async () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.conversionFeatures = true;
    vi.mocked(CashService.getCurrent).mockResolvedValue(null);

    render(<BudgetDetailPage />);
    const convertButton = screen.getByRole('button', { name: /Convertir/ });
    chooseConversion('A venta');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Caja cerrada')).toBeInTheDocument();
    expect(
        within(dialog).getByText(
            'Necesitás abrir una caja antes de convertir este presupuesto en una venta.'
        )
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    await waitFor(() => expect(convertButton).not.toBeDisabled());
    fireEvent.click(convertButton);
    fireEvent.click(screen.getByText('A venta'));
    const reopened = await screen.findByRole('dialog');
    fireEvent.click(within(reopened).getByRole('button', { name: 'Ir a Caja' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/tienda/caja');
});

test('keeps a visible close action and hides cash navigation without access', async () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.conversionFeatures = true;
    mocks.canCashView = false;
    vi.mocked(CashService.getCurrent).mockResolvedValue(null);

    render(<BudgetDetailPage />);
    chooseConversion('A venta');

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Ir a Caja' })).not.toBeInTheDocument();
    expect(within(dialog).getByText(/No tenés acceso al módulo Caja/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(mocks.navigate).not.toHaveBeenCalled();
});

test('shows the generated sale after an idempotent direct conversion', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.conversionFeatures = true;
    render(<BudgetDetailPage />);

    act(() =>
        mocks.saleConversionMutationOptions?.onSuccess?.({
            budget,
            sale_id: 'sale-1',
            sale_number: 'V-000001',
            already_converted: true,
        })
    );

    expect(screen.getByText('Este presupuesto ya fue convertido en venta')).toBeInTheDocument();
    expect(screen.getByText('V-000001')).toBeInTheDocument();
});

test('shows the created order and keeps the idempotent retry as a successful outcome', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions.convert = true;
    revision.recipient = {
        customer_id: 'customer-1',
        display_name_snapshot: 'Ana Pérez',
        occasional_name: null,
        occasional_phone: null,
    };

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');
    act(() =>
        mocks.conversionMutationOptions?.onSuccess?.({
            budget,
            operation: { id: 'order-1', operation_number: 'P-000001' },
            order_id: 'order-1',
            order_number: 'P-000001',
            already_converted: true,
        })
    );

    expect(screen.getByText('Este presupuesto ya fue convertido a pedido')).toBeInTheDocument();
    expect(screen.getByText('P-000001')).toBeInTheDocument();
});

test('shows the generated order and converted version for a converted budget', () => {
    budget.status = 'converted';
    budget.converted_operation_id = 'order-55';
    budget.converted_revision_id = 'revision-4';
    budget.conversion_type = 'order';
    budget.converted_order = { id: 'order-55', operation_number: 'P-000055' };
    budget.converted_revision = { id: 'revision-4', revision_number: 4 };
    budget.current_revision = { ...revision, id: 'revision-4', revision_number: 4 };
    budget.draft_revision = null;

    render(<BudgetDetailPage />);

    expect(screen.getByText('Pedido generado')).toBeInTheDocument();
    expect(screen.getByText('P-000055')).toBeInTheDocument();
    expect(screen.getByText('Desde la versión 4 del presupuesto')).toBeInTheDocument();
    expect(screen.getByText('Versión 4 · Convertida')).toBeInTheDocument();
    expect(
        screen.getByText('Pedido generado').closest('.ant-card')?.querySelector('.ant-card-head')
    ).toBeNull();
    expect(screen.getByText('Pedido generado').parentElement?.parentElement).toHaveClass(
        'flex-col',
        'sm:flex-row'
    );
});

test('does not show a generated-order block for an unconverted budget', () => {
    render(<BudgetDetailPage />);

    expect(screen.queryByText('Pedido generado')).not.toBeInTheDocument();
});

test('does not offer the order action without both view and edit access', () => {
    budget.status = 'converted';
    budget.conversion_type = 'order';
    budget.converted_order = { id: 'order-55', operation_number: 'P-000055' };
    budget.converted_revision = { id: 'revision-4', revision_number: 4 };
    mocks.conversionFeatures = true;
    mocks.canOrdersEdit = false;

    render(<BudgetDetailPage />);

    expect(screen.getByText('P-000055')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir pedido' })).not.toBeInTheDocument();
});

test('shows the order reference but no action to a user without Orders access', () => {
    budget.status = 'converted';
    budget.conversion_type = 'order';
    budget.converted_order = { id: 'order-55', operation_number: 'P-000055' };
    budget.converted_revision = { id: 'revision-4', revision_number: 4 };
    mocks.conversionFeatures = true;
    mocks.canOrdersView = false;
    mocks.canOrdersEdit = false;

    render(<BudgetDetailPage />);

    expect(screen.getByText('P-000055')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abrir pedido' })).not.toBeInTheDocument();
});

test('opens the generated order only with both view and edit access', () => {
    budget.status = 'converted';
    budget.conversion_type = 'order';
    budget.converted_order = { id: 'order-55', operation_number: 'P-000055' };
    budget.converted_revision = { id: 'revision-4', revision_number: 4 };
    mocks.conversionFeatures = true;

    render(<BudgetDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir pedido' }));

    expect(mocks.navigate).toHaveBeenCalledWith('/tienda/ventas/pedidos/order-55/editar');
});

test('shows the occasional-recipient error without a temporary project name or customer shortcut', () => {
    mocks.conversionFeatures = true;
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions.convert = true;
    revision.recipient = {
        customer_id: 'customer-1',
        display_name_snapshot: 'Ana Pérez',
        occasional_name: null,
        occasional_phone: null,
    };

    render(<BudgetDetailPage />);
    chooseConversion('A pedido');
    act(() =>
        mocks.conversionMutationOptions?.onError?.({
            errors: {
                customer_id: ['El presupuesto debe estar asociado a un cliente registrado.'],
            },
        })
    );

    expect(
        screen.getByText(
            'Este presupuesto tiene un destinatario ocasional y no puede convertirse en pedido. Registrá al cliente desde el módulo de Clientes y prepará un presupuesto asociado a él.'
        )
    ).toBeInTheDocument();
    expect(screen.queryByText(/CENTRA/i)).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: /asociar|registrar cliente/i })
    ).not.toBeInTheDocument();
});

test('keeps one primary conversion action, the PDF visible and secondary actions in Más acciones', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions.revise = true;
    mocks.conversionFeatures = true;

    render(<BudgetDetailPage />);

    const convert = screen.getByRole('button', { name: 'Convertir' });
    const download = screen.getByRole('button', { name: 'Descargar PDF' });
    const more = screen.getByRole('button', { name: 'Más acciones' });

    expect(convert).toHaveClass('ant-btn-primary');
    expect(convert.querySelector('span.inline-flex')?.lastElementChild).toHaveClass(
        'lucide-chevron-down'
    );
    expect(download).not.toHaveClass('ant-btn-primary');
    expect(
        convert.compareDocumentPosition(download) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(download.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(more);
    expect(screen.getByText('Crear nueva versión')).toBeInTheDocument();
});

test('prevents duplicate PDF generation while the selected revision is being prepared', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    mocks.createBudgetPdf.mockReturnValue(new Promise(() => undefined));

    render(<BudgetDetailPage />);
    const download = screen.getByRole('button', { name: 'Descargar PDF' });

    fireEvent.click(download);
    fireEvent.click(download);

    expect(mocks.createBudgetPdf).toHaveBeenCalledOnce();
});

test('consults a historical version under demand and hides commercial actions', async () => {
    const historical = {
        ...revision,
        id: 'r1-history',
        revision_number: 1,
        status: 'superseded',
        is_current: false,
        total: '1093.75',
        items: [{ ...item, product_name: 'Cloro V1', unit_price: '875.00' }],
    };
    mocks.historyData = {
        items: [
            { ...historical, created_at: '2026-11-20T10:00:00Z' },
            { ...revision, id: 'r4', revision_number: 4, created_at: '2026-11-26T10:00:00Z' },
        ],
        total: 4,
        per_page: 15,
        current_page: 1,
        last_page: 1,
    };
    mocks.historyDetail = historical;

    render(<BudgetDetailPage />);
    const historyControl = screen.getByRole('button', { name: /Historial de versiones/ });
    expect(historyControl).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(historyControl);
    expect(historyControl).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Reemplazada')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Ver' })[0]);

    expect(
        screen.getByText(
            'Estás consultando una versión histórica. Para convertir este presupuesto en pedido, utilizá la versión vigente.'
        )
    ).toBeInTheDocument();
    expect(screen.getByText('Cloro V1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar nueva versión' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Convertir' })).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: 'Descartar nueva versión' })
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Versión seleccionada: viendo')).toHaveAttribute(
        'aria-current',
        'true'
    );
    expect(screen.queryByRole('button', { name: 'Viendo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver a versión vigente' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Descargar PDF' }));
    await waitFor(() =>
        expect(mocks.createBudgetPdf).toHaveBeenCalledWith(
            expect.objectContaining({ revision: expect.objectContaining({ id: 'r1-history' }) })
        )
    );
});

test('explains an expired validity date when issuing is rejected', () => {
    const error = vi.spyOn(message, 'error').mockImplementation(() => vi.fn() as never);
    (budget as { current_revision: typeof revision | null }).current_revision = {
        ...revision,
        is_expired: true,
    };
    budget.draft_revision = {
        ...revision,
        id: 'r2',
        revision_number: 2,
        status: 'draft',
        is_expired: true,
        valid_until: '2026-12-09',
    };

    render(<BudgetDetailPage />);

    mocks.mutationOptions?.onError?.(
        {
            status: 422,
            message: 'The given data was invalid.',
            errors: {
                valid_until: [
                    'No podés emitir este presupuesto porque su fecha de validez venció. Modificá la fecha para continuar.',
                ],
            },
        },
        'issue'
    );

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
        'No se puede emitir el presupuesto. La fecha de validez venció el 09/12/2026. Modificá la fecha para poder emitirlo.'
    );
    error.mockRestore();
});

test('explains a missing validity date from the structured issue validation error', () => {
    const error = vi.spyOn(message, 'error').mockImplementation(() => vi.fn() as never);
    budget.status = 'draft';
    (budget as { current_revision: typeof revision | null }).current_revision = null;
    budget.draft_revision = {
        ...revision,
        id: 'r2',
        revision_number: 2,
        status: 'draft',
        valid_until: null,
        is_expired: false,
    };

    render(<BudgetDetailPage />);

    mocks.mutationOptions?.onError?.(
        {
            status: 422,
            message: 'The given data was invalid.',
            errors: {
                valid_until: [
                    'No podés emitir este presupuesto porque no tiene una fecha de validez. Completá la fecha para continuar.',
                ],
            },
        },
        'issue'
    );

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
        'No se puede emitir el presupuesto. Este presupuesto no tiene una fecha de validez. Completá la fecha para poder emitirlo.'
    );
    error.mockRestore();
});

test('does not misclassify another 422 issue error as a validity-date error', () => {
    const error = vi.spyOn(message, 'error').mockImplementation(() => vi.fn() as never);
    render(<BudgetDetailPage />);

    mocks.mutationOptions?.onError?.(
        {
            status: 422,
            message: 'The given data was invalid.',
            errors: { items: ['El presupuesto debe tener al menos un producto.'] },
        },
        'issue'
    );

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('No fue posible completar la acción.');
    error.mockRestore();
});

test('uses the generic fallback for an unknown issue error', () => {
    const error = vi.spyOn(message, 'error').mockImplementation(() => vi.fn() as never);
    render(<BudgetDetailPage />);

    mocks.mutationOptions?.onError?.(new Error('Network failure'), 'issue');

    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith('No fue posible completar la acción.');
    error.mockRestore();
});

test('shows historical snapshots and distinguishes the issued version from the pending draft', async () => {
    budget.draft_revision = {
        ...revision,
        id: 'r2',
        revision_number: 2,
        status: 'draft',
        subtotal: '4000.00',
        discount: '0.00',
        total: '4000.00',
        items: [
            {
                ...item,
                product_name: 'Cloro versión nueva',
                quantity: '2.0000',
                unit_price: '2000.00',
                subtotal: '4000.00',
                discount_amount: '0.00',
                line_total: '4000.00',
            },
        ],
    };
    render(<BudgetDetailPage />);
    expect(screen.getByText('CL-01')).toBeInTheDocument();
    expect(screen.getByText('Cloro versión nueva')).toBeInTheDocument();
    expect(screen.getByText('2 L')).toBeInTheDocument();
    expect(screen.getAllByText(/\$\s*4\.000,00/)).toHaveLength(3);
    expect(screen.getAllByText('Emitido')).toHaveLength(2);
    expect(screen.queryByText('Estado de versión')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Más acciones' })).toBeInTheDocument();
    expect(screen.queryByText('Vincular cliente registrado')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Versión a consultar' })).not.toBeInTheDocument();
});

test('shows a breadcrumb back to the budgets list', () => {
    render(<BudgetDetailPage />);

    expect(screen.getByRole('link', { name: 'Presupuestos' })).toHaveAttribute(
        'href',
        '/tienda/ventas/presupuestos'
    );
    expect(screen.getAllByText('PRES-000001').length).toBeGreaterThan(1);
});

test('keeps the issued state and shows an expired condition supplied by the API', () => {
    (budget as { current_revision: typeof revision | null }).current_revision = {
        ...revision,
        is_expired: true,
    };
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions = {
        update_draft: false,
        issue: false,
        revise: true,
        abandon_revision: false,
        cancel: true,
    };

    render(<BudgetDetailPage />);

    expect(screen.getAllByText('Emitido')).not.toHaveLength(0);
    expect(screen.getByText('Condición')).toBeInTheDocument();
    expect(screen.getByText('Vencido')).toBeInTheDocument();
});

test('does not expose mutation actions without their permissions', () => {
    mocks.can = false;
    render(<BudgetDetailPage />);
    expect(screen.queryByRole('button', { name: 'Editar borrador' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancelar presupuesto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Descargar PDF' })).not.toBeInTheDocument();
});

test('confirms cancellation with a destructive, contextual confirmation', async () => {
    render(<BudgetDetailPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }));
    fireEvent.click(await screen.findByText('Cancelar presupuesto'));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByText('¿Cancelar presupuesto?')).not.toHaveLength(0);
    expect(
        within(dialog).getByText(
            'Se cancelará el presupuesto PRES-000001. Esta acción no se puede deshacer y su historial permanecerá disponible para consulta.'
        )
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Volver' })).toBeInTheDocument();
    expect(within(dialog).getByRole('img', { name: 'exclamation-circle' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar presupuesto' }));
    await waitFor(() => expect(mocks.mutateAsync).toHaveBeenCalledWith('cancel'));
});

test('confirms issuance with CENTRA primary wording and only emits after explicit confirmation', async () => {
    const confirm = vi.fn();
    const useModal = vi
        .spyOn(Modal, 'useModal')
        .mockReturnValue([{ confirm } as never, <div data-testid="issue-modal-context-holder" />]);
    budget.status = 'draft';
    (budget as { current_revision: typeof revision | null }).current_revision = null;
    budget.draft_revision = { ...revision, status: 'draft' };
    budget.available_actions = {
        update_draft: true,
        issue: true,
        revise: false,
        abandon_revision: false,
        cancel: true,
    };

    render(<BudgetDetailPage />);

    expect(screen.getAllByTestId('issue-modal-context-holder')).not.toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Emitir presupuesto' }));
    const options = confirm.mock.calls[0][0];
    expect(options).toMatchObject({
        title: '¿Emitir presupuesto?',
        content:
            'Se emitirá el presupuesto PRES-000001. Una vez emitido, no podrás editar esta versión directamente. Si necesitás realizar cambios, podrás crear una nueva versión.',
        cancelText: 'Volver',
        okText: 'Emitir presupuesto',
    });
    expect(options.okButtonProps).toBeUndefined();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();

    await options.onOk?.();
    expect(mocks.mutateAsync).toHaveBeenCalledWith('issue');
    useModal.mockRestore();
});

test('settles the issue confirmation after a rejected request', async () => {
    const confirm = vi.fn();
    const useModal = vi.spyOn(Modal, 'useModal').mockReturnValue([{ confirm } as never, <div />]);
    budget.status = 'draft';
    (budget as { current_revision: typeof revision | null }).current_revision = null;
    budget.draft_revision = { ...revision, status: 'draft', is_expired: true };
    budget.available_actions = {
        update_draft: true,
        issue: true,
        revise: false,
        abandon_revision: false,
        cancel: true,
    };
    mocks.mutateAsync.mockRejectedValueOnce(new Error('Expired budget'));

    render(<BudgetDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Emitir presupuesto' }));

    await confirm.mock.calls[0][0].onOk();

    expect(mocks.mutateAsync).toHaveBeenCalledWith('issue');
    useModal.mockRestore();
});

test('does not claim an issued version exists for an initial draft', () => {
    budget.status = 'draft';
    (budget as { current_revision: typeof revision | null }).current_revision = null;
    budget.draft_revision = { ...revision, status: 'draft' };

    render(<BudgetDetailPage />);

    expect(screen.getByText('Versión 1 · En preparación')).toBeInTheDocument();
    expect(screen.getAllByText('Borrador')).not.toHaveLength(0);
    expect(screen.queryByRole('combobox', { name: 'Versión a consultar' })).not.toBeInTheDocument();
});

test('creates a new version directly without an intermediate confirmation', () => {
    (budget as { draft_revision: typeof revision | null }).draft_revision = null;
    budget.available_actions = {
        update_draft: false,
        issue: false,
        revise: true,
        abandon_revision: false,
        cancel: true,
    };

    render(<BudgetDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }));
    fireEvent.click(screen.getByText('Crear nueva versión'));
    expect(mocks.mutate).toHaveBeenCalledWith('revise', expect.any(Object));
});

test('uses the themed destructive confirmation when discarding a new version', async () => {
    const confirm = vi.fn();
    const useModal = vi
        .spyOn(Modal, 'useModal')
        .mockReturnValue([{ confirm } as never, <div data-testid="confirmation-modal-context-holder" />]);
    render(<BudgetDetailPage />);
    expect(screen.getByTestId('confirmation-modal-context-holder')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Más acciones' }));
    fireEvent.click(screen.getByText('Descartar nueva versión'));
    const options = confirm.mock.calls[0][0];
    expect(options).toMatchObject({
        title: '¿Descartar nueva versión?',
        content:
            'Se descartarán los cambios de la versión 2 en preparación.\n\nLa versión anterior seguirá vigente y el presupuesto no se cancelará.',
        cancelText: 'Volver',
        okText: 'Descartar versión',
        okButtonProps: { danger: true },
    });
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
    await options.onOk?.();
    expect(mocks.mutateAsync).toHaveBeenCalledWith('abandon');
    useModal.mockRestore();
});

test('identifies issuance of a later version without changing the initial emission label', () => {
    const confirm = vi.fn();
    const useModal = vi.spyOn(Modal, 'useModal').mockReturnValue([{ confirm } as never, <div />]);
    budget.available_actions = {
        update_draft: true,
        issue: true,
        revise: false,
        abandon_revision: true,
        cancel: true,
    };

    render(<BudgetDetailPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Emitir nueva versión' }));
    expect(confirm).toHaveBeenCalledWith(
        expect.objectContaining({
            title: '¿Emitir nueva versión?',
            okText: 'Emitir nueva versión',
            content:
                'Se emitirá una nueva versión del presupuesto PRES-000001. Esta nueva versión reemplazará comercialmente a la anterior. La versión anterior permanecerá registrada para trazabilidad.',
        })
    );
    useModal.mockRestore();
});
