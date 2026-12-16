import type { ApiError } from '@/interfaces/ApiErrors.interface';

export const saleConversionError = (error: unknown) => {
    const apiError = error as ApiError;
    const stockSources = apiError.errors?.stock_sources ?? [];

    if (stockSources.length <= 1) {
        return {
            kind: 'stock',
            title:
                apiError.errors?.items?.[0] ??
                apiError.message ??
                'No se pudo registrar la venta.',
        };
    }

    return {
        kind: 'stock',
        title: 'Stock insuficiente',
        description: (
            <div className="space-y-1.5">
                <p className="m-0">No hay stock suficiente en las siguientes fuentes:</p>
                <ul
                    aria-label="Fuentes de stock insuficiente"
                    className={`m-0 list-disc pl-5 ${stockSources.length > 4 ? 'max-h-36 overflow-y-auto pr-1' : ''}`}
                >
                    {stockSources.map((source) => (
                        <li key={source}>{source}</li>
                    ))}
                </ul>
            </div>
        ),
    };
};
