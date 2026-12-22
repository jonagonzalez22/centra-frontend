import type { ReactNode } from 'react';
import type { ApiError } from '@/interfaces/ApiErrors.interface';

export type CommercialStockErrorPresentation = {
    kind: 'stock';
    title: ReactNode;
    description?: ReactNode;
};

const uniqueSources = (sources: string[]) => [...new Set(sources.filter(Boolean))];

/**
 * Interprets the structured stock contract returned by commercial operations.
 * `items` and `stock_sources` describe the same stock rejection; Laravel's
 * summary message may combine them, so it is intentionally not used here.
 */
export const commercialStockErrorPresentation = (
    error: unknown
): CommercialStockErrorPresentation | undefined => {
    const apiError = error as ApiError;
    const stockSources = uniqueSources(apiError.errors?.stock_sources ?? []);

    if (stockSources.length === 0) return undefined;

    const independentMessages = Object.entries(apiError.errors ?? {})
        .filter(([field]) => field !== 'items' && field !== 'stock_sources')
        .flatMap(([, messages]) => messages);
    const independentErrors =
        independentMessages.length > 0 ? (
            <div>
                <p className="m-0">Además, revisá:</p>
                <ul aria-label="Otros errores de la operación" className="m-0 list-disc pl-5">
                    {independentMessages.map((message, index) => (
                        <li key={`${index}-${message}`}>{message}</li>
                    ))}
                </ul>
            </div>
        ) : undefined;

    if (stockSources.length === 1) {
        return {
            kind: 'stock',
            title: `Stock insuficiente de ${stockSources[0]}. Revisá las cantidades ingresadas.`,
            ...(independentErrors ? { description: independentErrors } : {}),
        };
    }

    return {
        kind: 'stock',
        title: 'Stock insuficiente',
        description: (
            <div className="space-y-1.5">
                <p className="m-0">
                    No hay stock suficiente para completar la operación. Revisá la disponibilidad de:
                </p>
                <ul
                    aria-label="Fuentes de stock insuficiente"
                    className={`m-0 list-disc pl-5 ${stockSources.length > 4 ? 'max-h-36 overflow-y-auto pr-1' : ''}`}
                >
                    {stockSources.map((source) => (
                        <li key={source}>{source}</li>
                    ))}
                </ul>
                {independentErrors}
            </div>
        ),
    };
};
