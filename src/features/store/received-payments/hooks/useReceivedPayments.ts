import { message } from 'antd';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ReceivedPaymentsService } from '../services/received-payments.service';
import { useAuthStore } from '@/store/useAuthStore.store';
import type {
    ReceivedPayment,
    ReceivedPaymentsFilters,
} from '../interfaces/received-payment.interface';

const INITIAL_FILTERS: ReceivedPaymentsFilters = { page: 1, per_page: 20 };

export const useReceivedPayments = () => {
    const user = useAuthStore((state) => state.user);
    const token = useAuthStore((state) => state.token);
    const isStoreAdmin = user?.roles?.includes('STORE_ADMIN') ?? false;
    const sessionKey = `${token ?? ''}:${user?.id ?? ''}:${user?.store_id ?? user?.store?.id ?? ''}:${isStoreAdmin}`;
    const activeSessionKey = useRef(sessionKey);
    const [dataSessionKey, setDataSessionKey] = useState(sessionKey);
    const [payments, setPayments] = useState<ReceivedPayment[]>([]);
    const [filters, setFiltersState] = useState<ReceivedPaymentsFilters>(INITIAL_FILTERS);
    const [loading, setLoading] = useState(true);
    const [pagination, setPagination] = useState({ current: 1, total: 0, perPage: 20 });
    const requestId = useRef(0);
    const authorizedFilters = useMemo(
        () => (!isStoreAdmin && filters.collected_by ? { ...filters, collected_by: undefined, page: 1 } : filters),
        [filters, isStoreAdmin]
    );

    useLayoutEffect(() => {
        if (activeSessionKey.current === sessionKey) return;
        activeSessionKey.current = sessionKey;
        setDataSessionKey(sessionKey);
        requestId.current += 1;
        setPayments([]);
        setFiltersState(INITIAL_FILTERS);
        setPagination({ current: 1, total: 0, perPage: 20 });
        setLoading(true);
    }, [sessionKey]);

    const fetchPayments = useCallback(async (nextFilters: ReceivedPaymentsFilters) => {
        const currentRequest = ++requestId.current;
        const requestSessionKey = sessionKey;
        setLoading(true);
        try {
            const result = await ReceivedPaymentsService.getAll(nextFilters);
            if (currentRequest !== requestId.current || activeSessionKey.current !== requestSessionKey) return;
            setPayments(result.items);
            setPagination({
                current: result.current_page,
                total: result.total,
                perPage: result.per_page,
            });
            return result;
        } catch (error) {
            if (currentRequest !== requestId.current || activeSessionKey.current !== requestSessionKey) return;
            message.error(
                (error as { message?: string }).message || 'No se pudieron cargar los pagos.'
            );
        } finally {
            if (currentRequest === requestId.current && activeSessionKey.current === requestSessionKey) {
                setLoading(false);
            }
        }
    }, [sessionKey]);

    useEffect(() => {
        fetchPayments(authorizedFilters);
    }, [authorizedFilters, fetchPayments]);

    const setFilters = useCallback((changes: Partial<ReceivedPaymentsFilters>) => {
        setFiltersState((current) => ({ ...current, ...changes, page: changes.page ?? 1 }));
    }, []);
    const resetFilters = useCallback(() => setFiltersState(INITIAL_FILTERS), []);
    const refreshPayments = useCallback(() => fetchPayments(authorizedFilters), [authorizedFilters, fetchPayments]);

    return {
        payments: dataSessionKey === sessionKey ? payments : [],
        filters: authorizedFilters,
        loading,
        pagination: dataSessionKey === sessionKey ? pagination : { current: 1, total: 0, perPage: 20 },
        setFilters,
        resetFilters,
        refreshPayments,
        sessionKey,
    };
};
