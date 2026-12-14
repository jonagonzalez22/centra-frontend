import api from '@/api/api.config';
import { BudgetsService } from './budgets.service';

vi.mock('@/api/api.config', () => ({
    default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn() },
}));

const mockApi = vi.mocked(api) as unknown as {
    get: ReturnType<typeof vi.fn>;
    post: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    patch: ReturnType<typeof vi.fn>;
};

test('uses the real budgets endpoints and preserves the optimistic lock payload', async () => {
    mockApi.put.mockResolvedValue({ data: { status: 'success', data: { id: 'budget-1' } } });
    await BudgetsService.update('budget-1', { revision_lock_version: 4, items: [] });
    expect(mockApi.put).toHaveBeenCalledWith('/v1/store/budgets/budget-1', {
        revision_lock_version: 4,
        items: [],
    });
});

test('requests paginated revision summaries and a selected revision snapshot', async () => {
    mockApi.get.mockResolvedValue({ data: { status: 'success', data: { items: [] } } });
    await BudgetsService.revisions('budget-1', 2, 15);
    await BudgetsService.revision('budget-1', 'revision-4');

    expect(mockApi.get).toHaveBeenNthCalledWith(1, '/v1/store/budgets/budget-1/revisions', {
        params: { page: 2, per_page: 15 },
    });
    expect(mockApi.get).toHaveBeenNthCalledWith(
        2,
        '/v1/store/budgets/budget-1/revisions/revision-4'
    );
});

test('uses dedicated lifecycle endpoints', async () => {
    mockApi.post.mockResolvedValue({ data: { status: 'success', data: { id: 'budget-1' } } });
    await BudgetsService.issue('budget-1');
    await BudgetsService.revise('budget-1');
    await BudgetsService.abandon('budget-1');
    await BudgetsService.cancel('budget-1');
    expect(mockApi.post).toHaveBeenNthCalledWith(1, '/v1/store/budgets/budget-1/issue');
    expect(mockApi.post).toHaveBeenNthCalledWith(2, '/v1/store/budgets/budget-1/revise');
    expect(mockApi.post).toHaveBeenNthCalledWith(3, '/v1/store/budgets/budget-1/abandon');
    expect(mockApi.post).toHaveBeenNthCalledWith(4, '/v1/store/budgets/budget-1/cancel');
});

test('requests a non-persistent economic preview with the editor payload', async () => {
    mockApi.post.mockResolvedValue({ data: { status: 'success', data: { total: '125.00' } } });
    await BudgetsService.preview(
        { items: [{ product_id: 'product-1', quantity: '1.2500' }] },
        'budget-1'
    );
    expect(mockApi.post).toHaveBeenCalledWith('/v1/store/budgets/preview', {
        budget_id: 'budget-1',
        items: [{ product_id: 'product-1', quantity: '1.2500' }],
    });
});

test('converts a budget with delivery date only', async () => {
    mockApi.post.mockResolvedValue({
        data: { status: 'success', data: { order_id: 'order-1', already_converted: false } },
    });

    await BudgetsService.convert('budget-1', '2026-12-31');

    expect(mockApi.post).toHaveBeenCalledWith('/v1/store/budgets/budget-1/convert', {
        requested_delivery_date: '2026-12-31',
    });
});
