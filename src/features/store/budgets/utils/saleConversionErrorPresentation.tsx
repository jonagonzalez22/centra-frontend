import type { ApiError } from '@/interfaces/ApiErrors.interface';
import { commercialStockErrorPresentation } from '@/features/store/sales/utils/stockErrorPresentation';

export const saleConversionError = (error: unknown) => {
    const apiError = error as ApiError;
    return commercialStockErrorPresentation(error) ?? apiError.message ?? 'No se pudo registrar la venta.';
};
