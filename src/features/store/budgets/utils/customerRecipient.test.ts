import type { Customer } from '@/features/store/customers/types/customer.types';
import {
    buildBudgetCustomerOptions,
    buildBudgetRecipientPayload,
    unresolvedCustomerLabel,
} from './customerRecipient';

const customer = (id: string, display_name: string, status: 'active' | 'inactive' = 'active') =>
    ({ id, display_name, status } as Customer);

describe('budget customer recipient hydration', () => {
    test('hydrates the persisted registered customer with its real snapshot name', () => {
        expect(buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [])).toEqual([
            { value: 'customer-javier', label: 'Javier Costamagna' },
        ]);
    });

    test('keeps a selected customer that is outside the first remote page', () => {
        const remoteCustomers = Array.from({ length: 20 }, (_, index) =>
            customer(`customer-${index}`, `Cliente ${index}`)
        );
        const options = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', remoteCustomers);

        expect(options).toHaveLength(21);
        expect(options[0]).toEqual({ value: 'customer-javier', label: 'Javier Costamagna' });
    });

    test('preserves the selected customer when a remote search returns different options', () => {
        const options = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [
            customer('customer-ana', 'Ana Pérez'),
        ]);

        expect(options).toEqual([
            { value: 'customer-javier', label: 'Javier Costamagna' },
            { value: 'customer-ana', label: 'Ana Pérez' },
        ]);
    });

    test('keeps the selected customer while the user continues searching', () => {
        const firstSearch = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [
            customer('customer-ana', 'Ana Pérez'),
        ]);
        const secondSearch = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [
            customer('customer-mario', 'Mario Díaz'),
        ]);

        expect(firstSearch[0]).toEqual(secondSearch[0]);
    });

    test('does not duplicate the selected customer when it occurs in a remote response', () => {
        const options = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [
            customer('customer-javier', 'Javier Costamagna actualizado'),
            customer('customer-ana', 'Ana Pérez'),
        ]);

        expect(options).toEqual([
            { value: 'customer-javier', label: 'Javier Costamagna' },
            { value: 'customer-ana', label: 'Ana Pérez' },
        ]);
    });

    test('does not let a late remote result overwrite the hydrated selected label', () => {
        const options = buildBudgetCustomerOptions('customer-javier', 'Javier Costamagna', [
            customer('customer-javier', 'Otro nombre'),
        ]);

        expect(options).toEqual([{ value: 'customer-javier', label: 'Javier Costamagna' }]);
    });

    test('uses a comprehensible fallback, never the UUID, while a name cannot be resolved', () => {
        const options = buildBudgetCustomerOptions('customer-uuid', null, []);

        expect(options).toEqual([
            { value: 'customer-uuid', label: unresolvedCustomerLabel },
        ]);
        expect(options[0].label).not.toContain('customer-uuid');
    });

    test('returns normal remote options when no registered customer has been selected', () => {
        expect(buildBudgetCustomerOptions(undefined, undefined, [customer('customer-ana', 'Ana Pérez')])).toEqual([
            { value: 'customer-ana', label: 'Ana Pérez' },
        ]);
    });

    test('keeps an existing registered customer id when saving unrelated changes', () => {
        expect(buildBudgetRecipientPayload('registered', 'customer-javier', '')).toEqual({
            customer_id: 'customer-javier',
            occasional_customer_name: null,
        });
    });

    test('sends the explicitly chosen registered customer id', () => {
        expect(buildBudgetRecipientPayload('registered', 'customer-ana', '')).toEqual({
            customer_id: 'customer-ana',
            occasional_customer_name: null,
        });
    });

    test('keeps the occasional-recipient payload isolated from registered customer hydration', () => {
        expect(buildBudgetRecipientPayload('occasional', 'customer-javier', 'Mostrador')).toEqual({
            customer_id: null,
            occasional_customer_name: 'Mostrador',
        });
    });
});
