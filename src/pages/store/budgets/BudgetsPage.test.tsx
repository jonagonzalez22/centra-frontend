import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { BudgetsPage } from './BudgetsPage';

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), useQuery: vi.fn(), canCreate: true }));

vi.mock('@tanstack/react-query', () => ({ useQuery: mocks.useQuery }));
vi.mock('react-router-dom', () => ({
    useNavigate: () => mocks.navigate,
    Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}));
vi.mock('@/hooks/usePermissions', () => ({
    usePermissions: () => ({ can: () => mocks.canCreate }),
}));
vi.mock('@/features/store/customers/services/customers.service', () => ({
    CustomersService: { getAll: vi.fn() },
}));

const revision = {
    recipient: { display_name_snapshot: 'Cliente Uno', occasional_name: null },
    total: '1234.50',
    valid_until: '2026-12-01',
    is_expired: false,
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.canCreate = true;
    mocks.useQuery.mockImplementation((options: { queryKey: unknown[] }) =>
        options.queryKey[0] === 'budgets'
            ? {
                  data: {
                      items: [
                          {
                              id: 'budget-1',
                              budget_number: 'PRES-000001',
                              status: 'draft',
                              current_revision: revision,
                              draft_revision: revision,
                          },
                      ],
                      total: 16,
                      per_page: 15,
                      current_page: 1,
                  },
                  isLoading: false,
                  isError: false,
              }
            : { data: { items: [{ id: 'customer-1', display_name: 'Cliente Uno' }] } }
    );
});

test('lists budgets and sends supported filters with the first page', () => {
    render(<BudgetsPage />);
    expect(screen.getByText('Ventas')).toBeInTheDocument();
    expect(screen.getAllByText('Presupuestos')).toHaveLength(2);
    expect(screen.getByText('PRES-000001')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Número de presupuesto'), {
        target: { value: 'PRES-9' },
    });
    const budgetQueries = mocks.useQuery.mock.calls.map(
        ([options]) => options as { queryKey: [string, { search?: string; page?: number }] }
    );
    expect(
        budgetQueries.some(
            ({ queryKey: [, filters] }) => filters?.search === 'PRES-9' && filters.page === 1
        )
    ).toBe(true);
    fireEvent.click(screen.getByText('PRES-000001'));
    expect(mocks.navigate).toHaveBeenCalledWith('/tienda/ventas/presupuestos/budget-1');
});

test('hides the new-budget action without create permission', () => {
    mocks.canCreate = false;
    render(<BudgetsPage />);
    expect(screen.queryByRole('button', { name: 'Nuevo presupuesto' })).not.toBeInTheDocument();
});

test('keeps the issued state and identifies its expired condition from the API', () => {
    mocks.useQuery.mockImplementation((options: { queryKey: unknown[] }) =>
        options.queryKey[0] === 'budgets'
            ? {
                  data: {
                      items: [
                          {
                              id: 'budget-1',
                              budget_number: 'PRES-000001',
                              status: 'issued',
                              current_revision: { ...revision, is_expired: true },
                              draft_revision: null,
                          },
                      ],
                      total: 1,
                      per_page: 15,
                      current_page: 1,
                  },
                  isLoading: false,
                  isError: false,
              }
            : { data: { items: [] } }
    );

    render(<BudgetsPage />);

    expect(screen.getByText('Emitido')).toBeInTheDocument();
    expect(screen.getByText('Vencido')).toBeInTheDocument();
});
