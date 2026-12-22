import type { POSItem, POSStockSourceAvailability } from '../interfaces/sale.interface';
import {
    calculatePhysicalStockAvailability,
    type PhysicalStockAvailabilityResult,
} from './physicalStockAvailability';

/** Maps the editable POS cart to the standalone physical-stock domain calculation. */
export function calculatePOSPhysicalStockAvailability(
    items: readonly POSItem[],
    stockSourceAvailability: Record<string, POSStockSourceAvailability>,
): PhysicalStockAvailabilityResult {
    return calculatePhysicalStockAvailability(
        items.map((item) => ({
            line_id: item.line_key,
            commercial_product_id: item.product_id,
            stock_source_id: item.stock_source_id,
            commercial_quantity: item.quantity,
            sale_quantity_step: item.sale_quantity_step,
            stock_consumption_quantity: item.stock_consumption_quantity,
        })),
        Object.fromEntries(
            Object.entries(stockSourceAvailability).map(([sourceId, source]) => [sourceId, source.available_stock]),
        ),
    );
}
