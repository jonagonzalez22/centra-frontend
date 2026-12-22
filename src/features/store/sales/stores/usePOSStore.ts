import { create } from 'zustand';
import {
  addDecimalStrings,
  compareDecimalStrings,
  isMultipleOfDecimalStrings,
  isPositiveDecimal,
  normalizeDecimalString,
} from '@/utils/quantity';
import type { POSItem, POSPayment, AddItemPayload, POSStore } from '../interfaces/sale.interface';
import type { PriceList } from '@/features/store/price-lists/types/priceList.types';
import { calculateLineDiscount, calculateLineSubtotal } from '../utils/posTotals';
import { calculatePOSPhysicalStockAvailability } from '../utils/posPhysicalStockAvailability';
import type { POSStockSourceAvailability } from '../interfaces/sale.interface';

const initialItems: POSItem[] = [];
const initialPayments: POSPayment[] = [];

export const usePOSStore = create<POSStore>()((set, get) => ({
  items: initialItems,
  type: 'sale',
  customer: null,
  customer_display_name: null,
  requested_delivery_date: null,
  payments: initialPayments,
  selected_price_list_id: null,
  selected_price_list_name: null,
  selected_discount_percentage: 0,
  available_price_lists: [],
  invalid_quantity_drafts: {},
  stock_source_availability: {},

  addItem: (payload: AddItemPayload) => {
    const { items } = get();
    if (
      !payload.stock_source_id ||
      !payload.stock_source_available_stock ||
      !payload.stock_consumption_quantity
    ) {
      return false;
    }
    const step = normalizeDecimalString(payload.sale_quantity_step ?? '1.0000');
    const commercialMaximum = normalizeDecimalString(
      payload.commercial_available_quantity ?? payload.available_stock ?? '0.0000',
    );

    const priceListId = get().selected_price_list_id;
    const lineKey = `${payload.id}:${priceListId ?? 'common'}`;
    const existing = items.find((item) => item.line_key === lineKey);
    const currentAvailability = get().stock_source_availability;
    const incomingSequence = payload.stock_source_response_sequence ?? 0;
    const knownSource = currentAvailability[payload.stock_source_id];
    const sourceAvailability: Record<string, POSStockSourceAvailability> =
      !knownSource || incomingSequence >= knownSource.response_sequence
        ? {
            ...currentAvailability,
            [payload.stock_source_id]: {
              available_stock: normalizeDecimalString(payload.stock_source_available_stock),
              response_sequence: incomingSequence,
            },
          }
        : currentAvailability;
    // A newer catalogue response is authoritative even when the requested
    // addition cannot be accepted; it may reveal an already-exceeded cart.
    if (sourceAvailability !== currentAvailability) {
      set({ stock_source_availability: sourceAvailability });
    }

    if (existing) {
      const newQuantity = addDecimalStrings(existing.quantity, existing.sale_quantity_step);
      if (compareDecimalStrings(newQuantity, existing.commercial_available_quantity) > 0) {
        return false;
      }
      const nextItems = items.map((item) => item.line_key === lineKey ? {
        ...item,
        quantity: newQuantity,
        subtotal: calculateLineSubtotal(newQuantity, item.price),
        discount_amount: calculateLineDiscount(calculateLineSubtotal(newQuantity, item.price), item.discount_percentage),
      } : item);
      if (calculatePOSPhysicalStockAvailability(nextItems, sourceAvailability).is_sufficient !== true) return false;
      set({
        items: nextItems,
        stock_source_availability: sourceAvailability,
      });
    } else {
      if (!isPositiveDecimal(commercialMaximum) || compareDecimalStrings(commercialMaximum, step) < 0) {
        return false;
      }
      const nextItem: POSItem = {
        line_key: lineKey,
        product_id: payload.id,
        name: payload.name,
        sku: payload.sku,
        barcode: payload.barcode,
        quantity: step,
        price: payload.price,
        price_list_id: priceListId,
        price_list_name: get().selected_price_list_name,
        discount_percentage: get().selected_discount_percentage,
        discount_amount: calculateLineDiscount(calculateLineSubtotal(step, payload.price), get().selected_discount_percentage),
        subtotal: calculateLineSubtotal(step, payload.price),
        sale_quantity_step: step,
        commercial_available_quantity: commercialMaximum,
        stock_measurement_unit_symbol: payload.stock_measurement_unit_symbol ?? null,
        stock_source_id: payload.stock_source_id,
        stock_source_measurement_unit_symbol: payload.stock_source_measurement_unit_symbol ?? null,
        stock_consumption_quantity: normalizeDecimalString(payload.stock_consumption_quantity),
      };
      if (calculatePOSPhysicalStockAvailability([...items, nextItem], sourceAvailability).is_sufficient !== true) return false;
      set({
        items: [...items, nextItem],
        stock_source_availability: sourceAvailability,
      });
    }
    return true;
  },

  updateQuantity: (line_key: string, quantity) => {
    const normalizedQuantity = normalizeDecimalString(quantity);
    const item = get().items.find((candidate) => candidate.line_key === line_key);
    if (!item || !isPositiveDecimal(normalizedQuantity) ||
        !isMultipleOfDecimalStrings(normalizedQuantity, item.sale_quantity_step) ||
        compareDecimalStrings(normalizedQuantity, item.commercial_available_quantity) > 0) {
      return false;
    }
    const nextItems = get().items.map((candidate) => candidate.line_key === line_key ? {
      ...candidate,
      quantity: normalizedQuantity,
      subtotal: calculateLineSubtotal(normalizedQuantity, candidate.price),
      discount_amount: calculateLineDiscount(calculateLineSubtotal(normalizedQuantity, candidate.price), candidate.discount_percentage),
    } : candidate);
    const changingUp = compareDecimalStrings(normalizedQuantity, item.quantity) > 0;
    if (changingUp && calculatePOSPhysicalStockAvailability(nextItems, get().stock_source_availability).is_sufficient !== true) return false;
    set({
      items: nextItems,
    });
    return true;
  },

  removeItem: (line_key: string) => {
    set((state) => {
      const invalid_quantity_drafts = { ...state.invalid_quantity_drafts };
      delete invalid_quantity_drafts[line_key];
      return {
        items: state.items.filter((item) => item.line_key !== line_key),
        invalid_quantity_drafts,
        stock_source_availability: Object.fromEntries(Object.entries(state.stock_source_availability).filter(([sourceId]) =>
          state.items.some((item) => item.line_key !== line_key && item.stock_source_id === sourceId),
        )),
      };
    });
  },

  setSelectedPriceListId: (selected_price_list_id, selected_price_list_name = null, selected_discount_percentage = 0) => set({ selected_price_list_id, selected_price_list_name, selected_discount_percentage }),
  setAvailablePriceLists: (available_price_lists: PriceList[]) => set({ available_price_lists }),
  setQuantityDraftError: (line_key, error) => set((state) => {
    const next = { ...state.invalid_quantity_drafts };
    if (error) next[line_key] = error;
    else delete next[line_key];
    return { invalid_quantity_drafts: next };
  }),
  changeItemPriceList: (line_key, price_list_id, price_list_name, discount_percentage) => {
    const source = get().items.find((item) => item.line_key === line_key);
    if (!source) return;
    const nextKey = `${source.product_id}:${price_list_id ?? 'common'}`;
    const collision = get().items.find((item) => item.line_key === nextKey && item.line_key !== line_key);
    if (collision) {
      const quantity = addDecimalStrings(collision.quantity, source.quantity);
      const subtotal = calculateLineSubtotal(quantity, collision.price);
      set({ items: get().items.filter((item) => item.line_key !== line_key).map((item) => item.line_key === nextKey ? {
        ...item,
        quantity,
        price_list_id,
        price_list_name,
        discount_percentage,
        subtotal,
        discount_amount: calculateLineDiscount(subtotal, discount_percentage),
      } : item) });
      return;
    }
    const subtotal = calculateLineSubtotal(source.quantity, source.price);
    set({ items: get().items.map((item) => item.line_key === line_key ? {
      ...item,
      line_key: nextKey,
      price_list_id,
      price_list_name,
      discount_percentage,
      subtotal,
      discount_amount: calculateLineDiscount(subtotal, discount_percentage),
    } : item) });
  },

  setType: (type) => {
    set({
      type,
      customer: type === 'sale' ? get().customer : get().customer,
      customer_display_name: type === 'sale' ? get().customer_display_name : null,
      requested_delivery_date: type === 'sale' ? null : get().requested_delivery_date,
    });
  },

  setCustomer: (customer) =>
    set({
      customer,
      customer_display_name: customer ? null : get().customer_display_name,
    }),

  setCustomerDisplayName: (customer_display_name) =>
    set({
      customer_display_name,
      customer: customer_display_name ? null : get().customer,
    }),

  setRequestedDeliveryDate: (date) => set({ requested_delivery_date: date }),

  setPayments: (payments) => set({ payments }),

  resetPOS: () =>
    set({
      items: [],
      type: 'sale',
      customer: null,
      customer_display_name: null,
      requested_delivery_date: null,
      payments: [],
      selected_price_list_id: null,
      selected_price_list_name: null,
      selected_discount_percentage: 0,
      available_price_lists: [],
      invalid_quantity_drafts: {},
      stock_source_availability: {},
    }),
}));
