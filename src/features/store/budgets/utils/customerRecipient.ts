import type { Customer } from '@/features/store/customers/types/customer.types';

export type BudgetRecipientMode = 'registered' | 'occasional';

export interface BudgetCustomerOption {
    value: string;
    label: string;
}

const unresolvedCustomerLabel = 'Cliente registrado (nombre no disponible)';

/**
 * Keeps the persisted recipient available to Ant Design even when it is not
 * part of the current active-customer search page.
 */
export const buildBudgetCustomerOptions = (
    customerId: string | undefined,
    selectedCustomerName: string | null | undefined,
    searchedCustomers: Customer[] | undefined
): BudgetCustomerOption[] => {
    const searchOptions = (searchedCustomers ?? [])
        .filter((customer) => customer.id !== customerId)
        .map((customer) => ({ value: customer.id, label: customer.display_name }));

    if (!customerId) return searchOptions;

    return [
        {
            value: customerId,
            label: selectedCustomerName?.trim() || unresolvedCustomerLabel,
        },
        ...searchOptions,
    ];
};

export const buildBudgetRecipientPayload = (
    mode: BudgetRecipientMode,
    customerId: string | undefined,
    name: string
) => ({
    customer_id: mode === 'registered' ? (customerId ?? null) : null,
    occasional_customer_name: mode === 'occasional' ? name || null : null,
});

export { unresolvedCustomerLabel };
