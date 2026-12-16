export type BudgetStatus = 'draft' | 'issued' | 'cancelled' | 'converted';

export interface BudgetItem {
    id: string;
    product_id: string;
    product_name: string;
    product_sku: string;
    quantity: string;
    measurement_unit: { code: string; symbol: string };
    sale_quantity_step: string;
    unit_price: string;
    price_list_id: string | null;
    price_list_name: string | null;
    discount_percentage: string;
    discount_amount: string;
    subtotal: string;
    tax_amount: string;
    line_total: string;
}

export interface BudgetRevision {
    id: string;
    revision_number: number;
    status: 'draft' | 'issued' | 'superseded' | 'abandoned';
    is_current: boolean;
    lock_version: number;
    is_expired: boolean;
    is_convertible: boolean;
    issued_at: string | null;
    valid_until: string | null;
    updated_at: string | null;
    recipient: {
        customer_id: string | null;
        display_name_snapshot: string | null;
        occasional_name: string | null;
        occasional_phone: string | null;
    };
    notes: string | null;
    terms: string | null;
    subtotal: string;
    tax: string;
    discount: string;
    total: string;
    items: BudgetItem[];
}

export interface BudgetRevisionSummary {
    id: string;
    revision_number: number;
    status: BudgetRevision['status'];
    is_current: boolean;
    created_at: string | null;
    updated_at: string | null;
    issued_at: string | null;
    valid_until: string | null;
    recipient: BudgetRevision['recipient'];
    total: string;
}

export interface Budget {
    id: string;
    budget_number: string;
    status: BudgetStatus;
    converted_at: string | null;
    converted_operation_id?: string | null;
    converted_revision_id?: string | null;
    conversion_type?: 'order' | 'sale' | null;
    converted_order?: { id: string; operation_number: string } | null;
    converted_sale?: { id: string; operation_number: string } | null;
    converted_revision?: { id: string; revision_number: number } | null;
    current_revision: BudgetRevision | null;
    draft_revision: BudgetRevision | null;
    available_actions: {
        update_draft: boolean;
        issue: boolean;
        revise: boolean;
        abandon_revision: boolean;
        cancel: boolean;
        convert?: boolean;
    };
    created_at: string;
    updated_at: string;
}

export interface BudgetConversionResponse {
    budget: Budget;
    operation: { id: string; operation_number: string };
    order_id: string;
    order_number: string;
    already_converted: boolean;
}

export interface BudgetSaleConversionResponse {
    budget: Budget;
    operation: { id: string; operation_number: string };
    sale_id: string;
    sale_number: string;
    already_converted: boolean;
}

export interface BudgetListResponse {
    items: Budget[];
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
}
export interface BudgetRevisionListResponse {
    items: BudgetRevisionSummary[];
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
}
export interface BudgetFilters {
    search?: string;
    status?: string;
    customer_id?: string;
    date_from?: string;
    date_to?: string;
    page?: number;
    per_page?: number;
}
export interface BudgetItemInput {
    id?: string;
    product_id: string;
    quantity: string;
    price_list_id?: string | null;
    price_list_changed?: boolean;
}
export interface BudgetInput {
    customer_id?: string | null;
    occasional_customer_name?: string | null;
    occasional_customer_phone?: string | null;
    valid_until?: string | null;
    notes?: string | null;
    terms?: string | null;
    items: BudgetItemInput[];
    revision_lock_version?: number;
}

/** Server-calculated, non-persistent economic preview. */
export interface BudgetPreview {
    subtotal: string;
    tax: string;
    discount: string;
    total: string;
    items: BudgetItem[];
}
