import type { DecimalString } from '@/types/decimal';
import type { HistoricalMeasurementUnit } from '@/types/measurement-unit';

export interface OrderCustomer {
    id: string;
    name: string;
    phone: string | null;
    email?: string | null;
}

export interface OrderDeliveryAddress {
    locality: string | null;
    street?: string;
    full_address?: string;
    id?: string;
    number?: string;
    province?: string;
    notes?: string | null;
}

export interface OrderListItem {
    id: string;
    operation_number: string;
    type: 'order';
    status: OrderStatus;
    requested_delivery_date: string | null;
    delivery_time_from: string | null;
    delivery_time_to: string | null;
    total: number;
    paid_amount: number;
    pending_amount: number;
    items_count: number;
    customer: OrderCustomer;
    delivery_address: Pick<OrderDeliveryAddress, 'locality' | 'street' | 'full_address'> | null;
    branch_id: string | null;
    route_ids: string[];
    has_pending_route_collection?: boolean;
    has_pending_delivery: boolean;
    pending_delivery_items_count: number;
}

export interface DeliverySummaryItem {
    product_id: string;
    product_name: string | null;
    sku?: string | null;
    ordered_quantity: DecimalString;
    delivered_quantity: DecimalString;
    pending_quantity: DecimalString;
    planned_active_quantity: DecimalString;
    unassigned_pending_quantity: DecimalString;
    stock_measurement_unit: HistoricalMeasurementUnit | null;
    sale_quantity_step: DecimalString | null;
}

export interface DeliverySummary {
    has_pending_delivery: boolean;
    pending_delivery_quantity: DecimalString;
    items: DeliverySummaryItem[];
}

export interface OrderItem {
    id: string;
    product_id: string;
    product_name: string;
    quantity: DecimalString;
    price: number;
    subtotal: number;
    tax_amount: number;
    discount_amount: number;
    price_list_id?: string | null;
    price_list_name?: string | null;
    discount_percentage?: number;
    stock_measurement_unit: HistoricalMeasurementUnit | null;
    sale_quantity_step: DecimalString | null;
}

export interface OrderPayment {
    id: string;
    amount: number;
    status?: 'active' | 'reversed';
    reference: string | null;
    payment_details: unknown | null;
    created_at: string | null;
    origin: string | null;
    registered_by: { id: string; name: string } | null;
    cash_session: { id: string; status: 'open' | 'pending_reconciliation' | 'closed' } | null;
    store_payment_method: {
        id: string;
        name: string;
        code: string;
    };
}

export interface OrderEvent {
    id: string;
    event_type: string;
    previous_date: string | null;
    new_date: string | null;
    previous_status: string | null;
    new_status: string | null;
    reason: string | null;
    reason_code: string | null;
    reason_note: string | null;
    observation: string | null;
    old_values: { status: string | null; date: string | null } | null;
    new_values: { status: string | null; date: string | null } | null;
    user: { id: string; name: string };
    created_at: string;
}

export type OrderStatus =
    | 'open'
    | 'confirmed'
    | 'partially_delivered'
    | 'delivered'
    | 'cancelled'
    | 'closed';

export type OrderHistoryStatus = 'provisional' | 'confirmed';

export interface OrderHistoryUser {
    id: string;
    name: string;
}

export interface OrderHistoryRoute {
    id: string;
    label: string;
    status: string;
    operational_date: string | null;
}

export interface OrderHistoryDiscrepancy {
    id: string;
    quantity: DecimalString;
    resolution_type: string | null;
    status: 'pending' | 'resolved';
    notes: string | null;
    resolved_by: OrderHistoryUser | null;
    resolved_at: string | null;
}

export interface OrderHistoryItem {
    id: string;
    product_id: string;
    product_name: string | null;
    quantity_planned: DecimalString;
    quantity_loaded: DecimalString;
    quantity_delivered: DecimalString;
    stock_measurement_unit: HistoricalMeasurementUnit | null;
    discrepancies: OrderHistoryDiscrepancy[];
    pending_quantity?: DecimalString;
}

export interface OrderHistoryCommercialSnapshot {
    operation_item_id: string;
    product_id: string;
    product_name: string | null;
    measurement_unit_code: string | null;
    measurement_unit_symbol: string | null;
    price_list_id: string | null;
    price_list_name: string | null;
    quantity: DecimalString;
    unit_price: DecimalString;
    discount_percentage: DecimalString;
    discount_amount: DecimalString;
    tax_amount: DecimalString;
    subtotal: DecimalString;
    total: DecimalString;
}

export interface OrderHistoryItemChange {
    previous: OrderHistoryCommercialSnapshot | null;
    new: OrderHistoryCommercialSnapshot | null;
    created_line_id?: string | null;
    merged_into_line_id?: string | null;
}

export interface OrderHistoryDetails {
    driver?: OrderHistoryUser | null;
    reconciled_by?: OrderHistoryUser | null;
    stop?: {
        id: string;
        status: string;
        completed_at: string | null;
    };
    items?: OrderHistoryItem[];
    item_changes?: OrderHistoryItemChange[] | null;
    previous_date?: string | null;
    new_date?: string | null;
    previous_status?: string | null;
    new_status?: string | null;
    reason?: string | null;
    reason_code?: string | null;
    reason_note?: string | null;
    observation?: string | null;
    payment?: {
        payment_id: string;
        amount: number;
        payment_method_name: string;
        reference?: string | null;
        origin: string;
    } | null;
}

export interface OrderHistoryEntry {
    id: string;
    type: string;
    occurred_at: string;
    title: string;
    description: string | null;
    status: OrderHistoryStatus;
    user: OrderHistoryUser | null;
    route: OrderHistoryRoute | null;
    details: OrderHistoryDetails | null;
}

export interface OrderDetail {
    id: string;
    operation_number: string;
    type: 'order';
    status: OrderStatus;
    requested_delivery_date: string | null;
    delivery_time_from: string | null;
    delivery_time_to: string | null;
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
    paid_amount: number;
    pending_amount: number;
    completed_at: string | null;
    created_at: string;
    updated_at: string;
    branch_id: string | null;
    created_by: { id: string; name: string };
    customer: OrderCustomer;
    delivery_address: OrderDeliveryAddress | null;
    items: OrderItem[];
    payments: OrderPayment[];
    events: OrderEvent[];
    history: OrderHistoryEntry[];
    route_ids: string[];
    has_pending_route_collection?: boolean;
    delivery_summary: DeliverySummary;
}

export type OrderEditabilityBlockReason = 'terminal_status' | 'active_extra_sale' | null;

export type DeliveryDateBlockReason =
    | 'terminal_status'
    | 'active_extra_sale'
    | 'active_route_commitment'
    | null;

export interface OrderEditabilityItem {
    product_id: string;
    product_name: string | null;
    current_quantity: DecimalString;
    delivered_quantity: DecimalString;
    active_committed_quantity: DecimalString;
    minimum_quantity: DecimalString;
    editable_quantity: DecimalString;
    sale_quantity_step: DecimalString;
    commercial_available_quantity: DecimalString;
    maximum_editable_quantity: DecimalString;
    stock_measurement_unit: {
        code: string;
        name: string;
        symbol: string;
    } | null;
}

export interface OrderEditability {
    order_id: string;
    status: OrderStatus;
    editable: boolean;
    block_reason: OrderEditabilityBlockReason;
    block_message: string | null;
    paid_amount: number;
    delivery_date_editable: boolean;
    delivery_date_block_reason: DeliveryDateBlockReason;
    delivery_date_block_message: string | null;
    items: OrderEditabilityItem[];
}

export type DeliveryDateChangeReason =
    | 'customer_requested_reschedule'
    | 'customer_absent'
    | 'address_closed'
    | 'weather_conditions'
    | 'operational_issue'
    | 'other';

export interface UpdateOrderPayload {
    items?: Array<{
        product_id: string;
        quantity: DecimalString;
    }>;
    requested_delivery_date?: string;
    reason?: DeliveryDateChangeReason;
    observation?: string;
}

export interface OrderFilters {
    date?: string | null;
    date_from?: string;
    date_to?: string;
    operation_number?: string;
    customer_name?: string;
    locality?: string;
    status?: string;
    has_pending_balance?: boolean;
    page?: number;
    per_page?: number;
}

export interface PaginatedResponse<T> {
    items: T[];
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
}

export interface OrdersState {
    orders: OrderListItem[];
    selectedOrder: OrderDetail | null;
    filters: OrderFilters;
    pagination: { current: number; total: number; perPage: number };
    loading: boolean;
    loadingDetail: boolean;
    drawerOpen: boolean;
    fetchOrders: () => Promise<void>;
    fetchOrderDetail: (id: string) => Promise<void>;
    setFilters: (filters: Partial<OrderFilters>) => void;
    resetFilters: () => void;
    openDrawer: (id: string) => Promise<void>;
    closeDrawer: () => void;
    resetOrders: () => void;
    rescheduleOrder: (
        id: string,
        payload: { new_date: string; reason: string; observation?: string }
    ) => Promise<void>;
    cancelOrder: (
        id: string,
        payload: { reason_code: string; reason_note?: string }
    ) => Promise<void>;
    cancelPendingDelivery: (id: string, payload: { reason: string }) => Promise<void>;
    registerPayment: (
        id: string,
        payload: { store_payment_method_id: string; amount: number; reference?: string }
    ) => Promise<void>;
}
