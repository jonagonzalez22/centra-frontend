import api from '@/api/api.config';
import { API_ENDPOINTS } from '@/constants/api/endpoints';
import type { ApiListResponse } from '@/interfaces/ApiListResponse.interface';
import type {
    Budget,
    BudgetConversionResponse,
    BudgetFilters,
    BudgetInput,
    BudgetListResponse,
    BudgetPreview,
    BudgetRevision,
    BudgetRevisionListResponse,
    BudgetSaleConversionResponse,
} from '../types/budget.types';

const unwrap = <T>(response: { data: ApiListResponse<T> }): T => response.data.data;

export const BudgetsService = {
    list: async (filters: BudgetFilters = {}): Promise<BudgetListResponse> =>
        unwrap(await api.get(API_ENDPOINTS.STORE.BUDGETS.URL, { params: filters })),
    get: async (id: string): Promise<Budget> =>
        unwrap(await api.get(API_ENDPOINTS.STORE.BUDGETS.DETAIL(id))),
    revisions: async (id: string, page = 1, per_page = 15): Promise<BudgetRevisionListResponse> =>
        unwrap(
            await api.get(API_ENDPOINTS.STORE.BUDGETS.REVISIONS(id), { params: { page, per_page } })
        ),
    revision: async (id: string, revisionId: string): Promise<BudgetRevision> =>
        unwrap(await api.get(API_ENDPOINTS.STORE.BUDGETS.REVISION(id, revisionId))),
    create: async (payload: BudgetInput): Promise<Budget> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.URL, payload)),
    preview: async (payload: BudgetInput, id?: string): Promise<BudgetPreview> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.PREVIEW, { ...payload, budget_id: id })),
    update: async (id: string, payload: BudgetInput): Promise<Budget> =>
        unwrap(await api.put(API_ENDPOINTS.STORE.BUDGETS.DETAIL(id), payload)),
    issue: async (id: string): Promise<Budget> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.ISSUE(id))),
    revise: async (id: string): Promise<Budget> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.REVISE(id))),
    abandon: async (id: string): Promise<Budget> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.ABANDON(id))),
    cancel: async (id: string): Promise<Budget> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.CANCEL(id))),
    associateCustomer: async (id: string, customer_id: string): Promise<Budget> =>
        unwrap(await api.patch(API_ENDPOINTS.STORE.BUDGETS.CUSTOMER(id), { customer_id })),
    convert: async (
        id: string,
        requested_delivery_date: string
    ): Promise<BudgetConversionResponse> =>
        unwrap(
            await api.post(API_ENDPOINTS.STORE.BUDGETS.CONVERT(id), { requested_delivery_date })
        ),
    convertToSale: async (
        id: string,
        payments: Array<{ store_payment_method_id: string; amount: number; reference?: string }>
    ): Promise<BudgetSaleConversionResponse> =>
        unwrap(await api.post(API_ENDPOINTS.STORE.BUDGETS.CONVERT_TO_SALE(id), { payments })),
};
