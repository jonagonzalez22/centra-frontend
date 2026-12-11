import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { message, Modal } from 'antd';
import { BudgetDetailPage } from './BudgetDetailPage';

const mocks = vi.hoisted(() => ({
    can: true,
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
    useMutation: (options: typeof mocks.mutationOptions) => {
        mocks.mutationOptions = options;
        return { mutate: mocks.mutate, mutateAsync: mocks.mutateAsync, isPending: false };
    },
    useQueryClient: () => ({
        setQueryData: mocks.setQueryData,
        invalidateQueries: mocks.invalidateQueries,
    }),
}));
vi.mock('react-router-dom', () => ({
    useParams: () => ({ id: 'budget-1' }),
    useNavigate: () => vi.fn(),
    Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
        <a href={to}>{children}</a>
    ),
}));
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ can: () => mocks.can }) }));
vi.mock('@/features/store/customers/services/customers.service', () => ({
    CustomersService: { getAll: vi.fn() },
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
const revision = {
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
const budget = {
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
    (budget as { current_revision: typeof revision | null }).current_revision = revision;
    budget.draft_revision = { ...revision, id: 'r2', revision_number: 2, status: 'draft' };
    budget.available_actions = {
        update_draft: true,
        issue: false,
        revise: false,
        abandon_revision: true,
        cancel: true,
    };
};

beforeEach(() => {
    resetBudget();
    mocks.can = true;
    mocks.historyData = undefined;
    mocks.historyDetail = undefined;
    mocks.mutationOptions = undefined;
    vi.clearAllMocks();
    mocks.mutateAsync.mockResolvedValue(budget);
});

test('consults a historical version under demand and hides commercial actions', () => {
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
        screen.getByText('Estás consultando una versión histórica. Sólo lectura.')
    ).toBeInTheDocument();
    expect(screen.getByText('Cloro V1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar nueva versión' })).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: 'Descartar nueva versión' })
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Versión seleccionada: viendo')).toHaveAttribute(
        'aria-current',
        'true'
    );
    expect(screen.queryByRole('button', { name: 'Viendo' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver a versión vigente' })).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: 'Descartar nueva versión' })).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: 'Crear nueva versión' }));
    expect(mocks.mutate).toHaveBeenCalledWith('revise', expect.any(Object));
});

test('uses the themed destructive confirmation when discarding a new version', async () => {
    const issueConfirm = vi.fn();
    const discardConfirm = vi.fn();
    const useModal = vi
        .spyOn(Modal, 'useModal')
        .mockReturnValueOnce([{ confirm: issueConfirm } as never, <div />])
        .mockReturnValueOnce([
            { confirm: discardConfirm } as never,
            <div data-testid="discard-modal-context-holder" />,
        ]);
    render(<BudgetDetailPage />);
    expect(screen.getByTestId('discard-modal-context-holder')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar nueva versión' }));
    const options = discardConfirm.mock.calls[0][0];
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
