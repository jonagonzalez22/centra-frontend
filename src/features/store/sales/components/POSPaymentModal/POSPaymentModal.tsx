import { useCallback } from 'react';
import { SalesService } from '../../services/sales.service';
import { usePOSStore } from '../../stores/usePOSStore';
import { calculatePOSTotals } from '../../utils/posTotals';
import type { POSPayment, OperationResponse } from '../../interfaces/sale.interface';
import { POSPaymentCheckout } from './POSPaymentCheckout';
import { getCurrentSessionGeneration, isCurrentSession } from '@/security/sessionContext';

interface POSPaymentModalProps {
    open: boolean;
    onClose: () => void;
    onSuccess: (operation: OperationResponse) => void;
}

/** POS-specific persistence wrapper around the store-independent payment checkout. */
export const POSPaymentModal: React.FC<POSPaymentModalProps> = ({ open, onClose, onSuccess }) => {
    const items = usePOSStore((state) => state.items);
    const type = usePOSStore((state) => state.type);
    const customer = usePOSStore((state) => state.customer);
    const customerDisplayName = usePOSStore((state) => state.customer_display_name);
    const requestedDeliveryDate = usePOSStore((state) => state.requested_delivery_date);
    const resetPOS = usePOSStore((state) => state.resetPOS);
    const { total, subtotal, discount } = calculatePOSTotals(items);

    const confirm = useCallback(
        async (payments: POSPayment[]) => {
            const generation = getCurrentSessionGeneration();
            const operation = await SalesService.createOperation({
                type,
                customer_id: customer?.id ?? null,
                ...(type === 'sale' && customerDisplayName?.trim()
                    ? { customer_display_name: customerDisplayName.trim() }
                    : {}),
                requested_delivery_date: type === 'order' ? requestedDeliveryDate : null,
                items: items.map((item) => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                    price: item.price,
                    price_list_id: item.price_list_id,
                })),
                payments,
            });
            if (!isCurrentSession(generation)) return;
            resetPOS();
            onSuccess(operation);
        },
        [customer, customerDisplayName, items, onSuccess, requestedDeliveryDate, resetPOS, type]
    );

    return (
        <POSPaymentCheckout
            open={open}
            title={type === 'order' ? 'Registrar seña' : 'Registrar pago'}
            total={total}
            subtotal={subtotal}
            discount={discount}
            itemCount={items.length}
            confirmLabel={type === 'order' ? 'Registrar seña' : 'Cobrar'}
            requireFullPayment={type !== 'order'}
            onClose={onClose}
            onConfirm={confirm}
        />
    );
};
