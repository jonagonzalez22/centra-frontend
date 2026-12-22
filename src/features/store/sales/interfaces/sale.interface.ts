import type { Customer } from '@features/store/customers/types/customer.types';
import type { DecimalString } from '@/types/decimal';
import type { HistoricalMeasurementUnit } from '@/types/measurement-unit';
import type { PriceList } from '@/features/store/price-lists/types/priceList.types';

export interface POSItem {
  line_key: string;
  product_id: string;
  name: string;
  sku: string;
  barcode: string | null;
  quantity: DecimalString;
  price: number;
  price_list_id: string | null;
  price_list_name: string | null;
  discount_percentage: number;
  discount_amount: number;
  subtotal: number;
  sale_quantity_step: DecimalString;
  commercial_available_quantity: DecimalString;
  stock_measurement_unit_symbol: string | null;
  stock_source_id: string | null;
  stock_source_measurement_unit_symbol: string | null;
  stock_consumption_quantity: DecimalString;
}

export interface POSStockSourceAvailability {
  available_stock: DecimalString;
  response_sequence: number;
}

export interface POSPayment {
  store_payment_method_id: string;
  amount: number;
  reference?: string;
}

export interface CreateOperationDTO {
  type: 'sale' | 'order';
  customer_id?: string | null;
  customer_display_name?: string | null;
  requested_delivery_date?: string | null;
  items: Array<{
    product_id: string;
    quantity: DecimalString;
    price?: number;
    price_list_id: string | null;
  }>;
  payments: POSPayment[];
}

export interface AddItemPayload {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  price: number;
  commercial_available_quantity?: DecimalString;
  sale_quantity_step?: DecimalString;
  stock_measurement_unit_symbol?: string | null;
  stock_source_id?: string | null;
  stock_source_available_stock?: DecimalString;
  stock_source_measurement_unit_symbol?: string | null;
  stock_consumption_quantity?: DecimalString;
  /** Monotonic sequence assigned when the catalogue request starts. */
  stock_source_response_sequence?: number;
  /** Compatibility with existing callers; commercial availability takes precedence. */
  available_stock?: DecimalString;
}

export interface OperationResponse {
  id: string;
  operation_number: string;
  type: 'sale' | 'order';
  status: string;
  total: number;
  paid_amount?: number;
  pending_amount?: number;
  customer_display_name: string | null;
  created_at: string;
}

export interface SaleListItem extends OperationResponse {
  status: string;
  subtotal: number;
  tax: number;
  discount: number;
  created_by?: { id: string; name: string | null };
  customer?: { id: string; name: string | null } | null;
}

export interface SaleDetail extends SaleListItem {
  items: Array<{
    id: string;
    product_name: string;
    quantity: DecimalString;
    price: number;
    price_list_id?: string | null;
    price_list_name?: string | null;
    discount_percentage?: DecimalString | number | null;
    subtotal: number;
    tax_amount: number;
    discount_amount: number;
    stock_measurement_unit?: HistoricalMeasurementUnit | null;
    sale_quantity_step?: DecimalString | null;
  }>;
  payments: Array<{ id: string; amount: number; status?: 'active' | 'reversed'; store_payment_method?: { name: string | null } | null }>;
  history: SaleHistoryEvent[];
}

export interface SaleHistoryEvent {
  id: string;
  event_type: string;
  previous_status: string | null;
  new_status: string | null;
  reason_code: string | null;
  reason_note: string | null;
  user?: { id: string; name: string | null } | null;
  created_at: string;
}

export interface SalesFilters {
  operation_number?: string;
  status?: 'confirmed' | 'cancelled';
  date_from?: string;
  date_to?: string;
  sort_by?: 'created_at';
  sort_direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface CancelSaleDTO {
  reason_code: 'payment_failed' | 'pricing_error' | 'duplicate_order' | 'customer_cancelled' | 'other';
  reason_note?: string;
}

export interface PaginatedSales {
  items: SaleListItem[];
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
}

export interface ReceiptStore {
  name: string | null;
  cuit: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  timezone: string;
}

export interface ReceiptCashier {
  id: string;
  name: string;
}

export interface ReceiptOperation {
  id: string;
  operation_number: string;
  type: 'sale';
  status: string;
  occurred_at: string | null;
  cashier: ReceiptCashier | null;
}

export interface ReceiptCustomer {
  display_name: string;
}

export interface ReceiptItem {
  product_name: string;
  quantity: DecimalString;
  unit_price: number;
  subtotal: number;
  price_list_id?: string | null;
  price_list_name?: string | null;
  discount_percentage?: number;
  discount_amount: number;
  tax_amount: number;
  measurement_unit?: HistoricalMeasurementUnit | null;
  sale_quantity_step?: DecimalString | null;
}

export interface ReceiptTotals {
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  paid_amount: number;
  pending_amount: number;
}

export interface ReceiptPayment {
  method_name: string | null;
  amount: number;
  status?: 'active' | 'reversed';
}

export interface ReceiptData {
  store: ReceiptStore;
  operation: ReceiptOperation;
  customer: ReceiptCustomer | null;
  items: ReceiptItem[];
  totals: ReceiptTotals;
  payments: ReceiptPayment[];
}

export interface POSState {
  items: POSItem[];
  type: 'sale' | 'order';
  customer: Customer | null;
  customer_display_name: string | null;
  requested_delivery_date: string | null;
  payments: POSPayment[];
  selected_price_list_id: string | null;
  selected_price_list_name: string | null;
  selected_discount_percentage: number;
  available_price_lists: PriceList[];
  invalid_quantity_drafts: Record<string, string>;
  stock_source_availability: Record<string, POSStockSourceAvailability>;
}

export interface POSActions {
  addItem: (payload: AddItemPayload) => boolean;
  updateQuantity: (line_key: string, quantity: DecimalString) => boolean;
  removeItem: (line_key: string) => void;
  setSelectedPriceListId: (id: string | null, name?: string | null, percentage?: number) => void;
  setAvailablePriceLists: (price_lists: PriceList[]) => void;
  setQuantityDraftError: (line_key: string, error: string | null) => void;
  changeItemPriceList: (line_key: string, id: string | null, name: string | null, percentage: number) => void;
  setType: (type: 'sale' | 'order') => void;
  setCustomer: (customer: Customer | null) => void;
  setCustomerDisplayName: (name: string | null) => void;
  setRequestedDeliveryDate: (date: string | null) => void;
  setPayments: (payments: POSPayment[]) => void;
  resetPOS: () => void;
}

export type POSStore = POSState & POSActions;
