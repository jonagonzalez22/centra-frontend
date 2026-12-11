import { formatDiscountPercentage } from '@/features/store/price-lists/types/priceList.types';
import type { BudgetStatus } from '../types/budget.types';

const budgetStatusLabels: Record<BudgetStatus, string> = {
    draft: 'Borrador',
    issued: 'Emitido',
    converted: 'Convertido',
    cancelled: 'Cancelado',
};

const revisionStatusLabels: Record<'draft' | 'issued' | 'superseded' | 'abandoned', string> = {
    draft: 'En preparación',
    issued: 'Emitida',
    superseded: 'Reemplazada',
    abandoned: 'Descartada',
};

export const budgetStatusLabel = (status: BudgetStatus) => budgetStatusLabels[status];
export const revisionStatusLabel = (status: keyof typeof revisionStatusLabels) =>
    revisionStatusLabels[status];

export const priceListSnapshotLabel = (
    name: string | null,
    discountPercentage: string,
    priceListId: string | null
) => {
    if (!priceListId || (name === 'General' && /^0(?:[.,]0+)?$/.test(discountPercentage))) {
        return 'Común';
    }
    return `${name ?? 'Común'} · ${formatDiscountPercentage(discountPercentage)}`;
};
