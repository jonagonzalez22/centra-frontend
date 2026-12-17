import { act, renderHook, waitFor } from '@testing-library/react';
import type { User } from '@/entities/User';
import { useAuthStore } from '@/store/useAuthStore.store';
import { ReceivedPaymentsService } from '../services/received-payments.service';
import type { ReceivedPayment, ReceivedPaymentsResponse } from '../interfaces/received-payment.interface';
import { useReceivedPayments } from './useReceivedPayments';

vi.mock('../services/received-payments.service', () => ({
    ReceivedPaymentsService: { getAll: vi.fn(), getFilterOptions: vi.fn() },
}));

const user = (id: number, role: User['roles'][number]): User => ({
    id,
    name: `Usuario ${id}`,
    email: `usuario-${id}@example.test`,
    store_id: 'store-1',
    store: { id: 'store-1', name: 'Tienda 1', business_type: 'retail' },
    roles: [role],
    is_active: true,
    permissions: ['payments.view'],
    features: [],
});

const payment = (id: string): ReceivedPayment => ({
    id,
    amount: 100,
    reference: null,
    status: 'active',
    created_at: null,
    reversed_at: null,
    store_payment_method_id: 'method-1',
    payment_method: null,
    operation: null,
    customer: { id: null, display_name: null },
    origin: 'manual_collection',
    reversal: { allowed: false, reason: 'already_reversed' },
    registered_by: null,
    reversed_by: null,
    route: null,
});

const response = (items: ReceivedPayment[]): ReceivedPaymentsResponse => ({
    items,
    total: items.length,
    per_page: 20,
    current_page: 1,
    last_page: 1,
});

beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ user: user(1, 'STORE_ADMIN'), token: 'admin-token', isAuthenticated: true });
});

afterEach(() => {
    useAuthStore.setState({ user: null, token: null, isAuthenticated: false });
    useAuthStore.persist.clearStorage();
});

test('clears admin data and drops a pending admin response when switching to an operator', async () => {
    let resolveAdmin: ((value: ReceivedPaymentsResponse) => void) | undefined;
    const lateAdminResponse = new Promise<ReceivedPaymentsResponse>((resolve) => {
        resolveAdmin = resolve;
    });
    const operatorResponse = response([payment('operator-payment')]);
    vi.mocked(ReceivedPaymentsService.getAll)
        .mockReturnValueOnce(lateAdminResponse)
        .mockResolvedValueOnce(operatorResponse);

    const hook = renderHook(() => useReceivedPayments());
    await waitFor(() => expect(ReceivedPaymentsService.getAll).toHaveBeenCalledTimes(1));

    act(() => useAuthStore.setState({ user: user(2, 'STORE_USER'), token: 'operator-token' }));
    await waitFor(() => expect(ReceivedPaymentsService.getAll).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(hook.result.current.payments).toEqual([payment('operator-payment')]));

    await act(async () => resolveAdmin?.(response([payment('admin-payment')])));

    expect(hook.result.current.payments).toEqual([payment('operator-payment')]);
    expect(vi.mocked(ReceivedPaymentsService.getAll).mock.calls[1][0]).not.toHaveProperty('collected_by');
});

test('removes a residual collected_by filter when an administrator becomes an operator', async () => {
    vi.mocked(ReceivedPaymentsService.getAll).mockResolvedValue(response([]));
    const hook = renderHook(() => useReceivedPayments());
    await waitFor(() => expect(ReceivedPaymentsService.getAll).toHaveBeenCalled());

    act(() => hook.result.current.setFilters({ collected_by: 'another-user' }));
    await waitFor(() => expect(hook.result.current.filters.collected_by).toBe('another-user'));

    act(() => useAuthStore.setState({ user: user(2, 'STORE_USER'), token: 'operator-token' }));

    await waitFor(() => expect(hook.result.current.filters.collected_by).toBeUndefined());
    expect(hook.result.current.pagination).toEqual({ current: 1, total: 0, perPage: 20 });
});
