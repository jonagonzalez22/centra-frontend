export const API_ENDPOINTS = {
    DRIVER: {
        ACTIVE_ROUTE: { URL: '/v1/driver/active-route' },
        ROUTE_STOPS: (routeId: string) => `/v1/driver/routes/${routeId}/stops`,
        ROUTE_SURPLUS: (routeId: string) => `/v1/driver/routes/${routeId}/available-surplus`,
        STOP_DETAIL: (stopId: string) => `/v1/driver/stops/${stopId}`,
        STOP_COLLECTION_PREVIEW: (stopId: string) =>
            `/v1/driver/stops/${stopId}/collection-preview`,
        STOP_ARRIVE: (stopId: string) => `/v1/driver/stops/${stopId}/arrive`,
        STOP_COMPLETE: (stopId: string) => `/v1/driver/stops/${stopId}/complete`,
        STOP_EXTRA_SALES: (stopId: string) => `/v1/driver/stops/${stopId}/extra-sales`,
        STOP_NOTIFY: (stopId: string) => `/v1/driver/route-stops/${stopId}/notified`,
        STOP_PAYMENT_METHODS: { URL: `/v1/driver/payment-methods` },
        STOP_REJECTION_REASONS: { URL: `/v1/driver/rejection-reasons` },
    },
    STORE: {
        CATEGORIES: {
            URL: '/v1/store/categories',
            OPERATIONAL_OPTIONS: '/v1/store/products/category-options',
        },
        BRANDS: {
            URL: '/v1/store/brands',
            OPERATIONAL_OPTIONS: '/v1/store/products/brand-options',
        },
        SUPPLIERS: {
            URL: '/v1/store/suppliers',
            OPERATIONAL_OPTIONS: '/v1/store/purchases/supplier-options',
        },
        MEASUREMENT_UNITS: {
            URL: '/v1/store/measurement-units',
        },
        PRODUCTS: {
            URL: '/v1/store/products',
            PURCHASE_PRICE_HISTORY: (productId: string) =>
                `/v1/store/products/${productId}/purchase-price-history`,
        },
        USERS: {
            URL: '/v1/store/users',
            FILTER_OPTIONS: '/v1/store/users/filter-options',
            PERMISSION_CATALOG: '/v1/store/permissions/catalog',
        },
        STOCK_ADJUST: {
            URL: '/v1/store/inventory/adjust',
        },
        STOCK_MOVEMENTS: {
            URL: '/v1/store/inventory/movements',
        },
        PRODUCTS_SEARCH: {
            URL: '/v1/store/products/search',
        },
        PRICE_LISTS: {
            URL: '/v1/store/price-lists',
            ACTIVE: '/v1/store/price-lists/active',
            EXPORT_DATA: '/v1/store/price-lists/export-data',
        },
        CUSTOMERS: {
            URL: '/v1/store/customers',
        },
        CUSTOMER_CONTACTS: {
            URL: '/v1/store/customers/:customerId/contacts',
        },
        CUSTOMER_ADDRESSES: {
            URL: '/v1/store/customers/:customerId/addresses',
        },
        DOCUMENT_TYPES: {
            URL: '/v1/catalogs/document-types',
        },
        GEOGRAPHY: {
            PROVINCES: '/v1/catalogs/provinces',
            PROVINCE_LOCALITIES: (provinceId: string) =>
                `/v1/catalogs/provinces/${provinceId}/localities`,
        },
        CASH: {
            CURRENT: { URL: '/v1/store/cash/current' },
            OVERVIEW: { URL: '/v1/store/cash/overview' },
            PENDING_RECONCILIATION: { URL: '/v1/store/cash/pending-reconciliation' },
            OPEN: { URL: '/v1/store/cash/open' },
            SUBMIT: (cashSessionId: string) => `/v1/store/cash/${cashSessionId}/submit`,
            RECONCILIATION: (cashSessionId: string) =>
                `/v1/store/cash/${cashSessionId}/reconciliation`,
            RECONCILIATION_PAYMENTS: (cashSessionId: string, storePaymentMethodId: string) =>
                `/v1/store/cash/${cashSessionId}/reconciliation/payment-methods/${storePaymentMethodId}/payments`,
            CLOSE: (cashSessionId: string) => `/v1/store/cash/${cashSessionId}/close`,
        },
        PAYMENT_METHODS: {
            LIST: { URL: '/v1/store/payment-methods' },
            UPDATE: (paymentMethodId: string) => `/v1/store/payment-methods/${paymentMethodId}`,
        },
        RECEIVED_PAYMENTS: {
            URL: '/v1/store/received-payments',
            FILTER_OPTIONS: '/v1/store/received-payments/filter-options',
            REVERSE: (paymentId: string) => `/v1/store/received-payments/${paymentId}/reverse`,
        },
        REPORTS: {
            SUMMARY: { URL: '/v1/store/reports/summary' },
            ANALYTICS: { URL: '/v1/store/reports/analytics' },
        },
        FINANCIAL_INCIDENTS: {
            URL: '/v1/store/financial-incidents',
            COUNTERS: '/v1/store/financial-incidents/counters',
            ASSIGNEES: '/v1/store/financial-incidents/assignees',
            DETAIL: (type: string, id: string) => `/v1/store/financial-incidents/${type}/${id}`,
            HISTORY: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/history`,
            START_REVIEW: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/start-review`,
            ASSIGN: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/assign`,
            COMMENTS: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/comments`,
            RESOLVE: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/resolve`,
            DISMISS: (type: string, id: string) =>
                `/v1/store/financial-incidents/${type}/${id}/dismiss`,
        },
        OPERATIONS: {
            URL: '/v1/store/operations',
            RECEIPT: (id: string) => `/v1/store/operations/${id}/receipt`,
            PAYMENT_METHODS: '/v1/store/operations/payment-methods',
            PRODUCTS: {
                SEARCH: '/v1/store/operations/products/search',
                DETAIL: (id: string) => '/v1/store/operations/products/' + id,
            },
            CUSTOMERS: {
                SEARCH: '/v1/store/operations/customers/search',
            },
        },
        SALES: {
            URL: '/v1/store/sales',
            DETAIL: (id: string) => `/v1/store/sales/${id}`,
            RECEIPT: (id: string) => `/v1/store/sales/${id}/receipt`,
            CANCEL: (id: string) => `/v1/store/sales/${id}/cancel`,
        },
        ORDERS: {
            URL: '/v1/store/orders',
            SHARE_MESSAGE: (id: string) => `/v1/store/orders/${id}/share-message`,
            EDITABILITY: (id: string) => `/v1/store/orders/${id}/editability`,
            PAYMENTS: (id: string) => `/v1/store/orders/${id}/payments`,
            ITEMS: (id: string) => `/v1/store/orders/${id}/items`,
            ITEM: (id: string, itemId: string) => `/v1/store/orders/${id}/items/${itemId}`,
            ITEM_PRICE_LIST: (id: string, itemId: string) =>
                `/v1/store/orders/${id}/items/${itemId}/price-list`,
            RESCHEDULE: (id: string) => `/v1/store/operations/${id}/reschedule`,
            CANCEL: (id: string) => `/v1/store/operations/${id}/cancel`,
            CANCEL_PENDING_DELIVERY: (id: string) =>
                `/v1/store/operations/${id}/cancel-pending-delivery`,
        },
        BUDGETS: {
            URL: '/v1/store/budgets',
            PREVIEW: '/v1/store/budgets/preview',
            DETAIL: (id: string) => `/v1/store/budgets/${id}`,
            REVISIONS: (id: string) => `/v1/store/budgets/${id}/revisions`,
            REVISION: (id: string, revisionId: string) =>
                `/v1/store/budgets/${id}/revisions/${revisionId}`,
            ISSUE: (id: string) => `/v1/store/budgets/${id}/issue`,
            REVISE: (id: string) => `/v1/store/budgets/${id}/revise`,
            ABANDON: (id: string) => `/v1/store/budgets/${id}/abandon`,
            CANCEL: (id: string) => `/v1/store/budgets/${id}/cancel`,
            CUSTOMER: (id: string) => `/v1/store/budgets/${id}/customer`,
            CONVERT: (id: string) => `/v1/store/budgets/${id}/convert`,
            CONVERT_TO_SALE: (id: string) => `/v1/store/budgets/${id}/convert-to-sale`,
        },
        LOGISTICS: {
            ROUTES: {
                URL: '/v1/store/routes',
                DETAIL: (id: string) => `/v1/store/routes/${id}`,
                MAP_GEOMETRY: (id: string) => `/v1/store/routes/${id}/map-geometry`,
                STOPS: (routeId: string) => `/v1/store/routes/${routeId}/stops`,
                ELIGIBLE_ORDERS: {
                    URL: '/v1/store/routes/eligible-orders',
                    LOCALITIES: '/v1/store/routes/eligible-orders/localities',
                },
                PLAN: (routeId: string) => `/v1/store/routes/${routeId}/plan`,
                REORDER: (routeId: string) => `/v1/store/routes/${routeId}/stops/reorder`,
                RECALCULATE: (routeId: string) => `/v1/store/routes/${routeId}/recalculate`,
                OPTIMIZE: (routeId: string) => `/v1/store/routes/${routeId}/optimize`,
                LOAD_SHEET: (routeId: string) => `/v1/store/routes/${routeId}/load-sheet`,
                CONFIRM_LOAD: (routeId: string) => `/v1/store/routes/${routeId}/confirm-load`,
                BULK_LOAD: (routeId: string) => `/v1/store/routes/${routeId}/bulk-load`,
                ADJUST_ITEMS: (routeId: string) => `/v1/store/routes/${routeId}/adjust-items`,
                REVERT: (routeId: string) => `/v1/store/routes/${routeId}/revert`,
                DISPATCH: (routeId: string) => `/v1/store/routes/${routeId}/dispatch`,
                RECONCILIATION: {
                    SUMMARY: (routeId: string) => `/v1/store/routes/${routeId}/reconciliation`,
                    VERIFY_COLLECTION: (routeId: string, collectionId: string) =>
                        `/v1/store/routes/${routeId}/collections/${collectionId}/verify`,
                    VERIFY_COLLECTION_GROUP: (routeId: string, paymentMethodId: string) =>
                        `/v1/store/routes/${routeId}/collection-groups/${paymentMethodId}/verify`,
                    REJECT_COLLECTION: (routeId: string, collectionId: string) =>
                        `/v1/store/routes/${routeId}/collections/${collectionId}/reject`,
                    RESOLVE_DISCREPANCIES: (routeId: string) =>
                        `/v1/store/routes/${routeId}/discrepancies`,
                    RESOLVE_DISCREPANCIES_BATCH: (routeId: string) =>
                        `/v1/store/routes/${routeId}/reconciliation/batch`,
                    FINALIZE: (routeId: string) =>
                        `/v1/store/routes/${routeId}/finalize-reconciliation`,
                },
            },
            STOPS: {
                DELETE: (routeId: string, stopId: string) =>
                    `/v1/store/routes/${routeId}/stops/${stopId}`,
                NOTIFY: (stopId: string) => `/v1/store/route-stops/${stopId}/notified`,
            },
            VEHICLES: {
                URL: '/v1/store/vehicles',
                DETAIL: (id: string) => `/v1/store/vehicles/${id}`,
                TOGGLE_ACTIVE: (id: string) => `/v1/store/vehicles/${id}/toggle-active`,
                CATALOGS: {
                    TYPES: '/v1/store/vehicles/catalogs/types',
                    REASONS: '/v1/store/vehicles/catalogs/reasons',
                },
            },
            DRIVERS: {
                URL: '/v1/store/drivers',
            },
            REJECTION_REASONS: {
                URL: '/v1/store/logistics/rejection-reasons',
            },
        },
    },
    GEOCODING: {
        SEARCH: '/v1/geocoding/search',
    },
    ADMIN: {
        STORES: {
            URL: '/v1/admin/stores',
            FILTER_OPTIONS: '/v1/admin/stores/filter-options',
        },
        USERS: {
            URL: '/v1/admin/users',
            FILTER_OPTIONS: '/v1/admin/users/filter-options',
        },
        BUSINESS_TYPES: {
            URL: '/v1/admin/business-types',
        },
        FEATURES: {
            URL: '/v1/admin/features',
        },
        PLANS: {
            URL: '/v1/admin/plans',
        },
        ROLES: {
            URL: '/v1/admin/roles',
        },
        PERMISSIONS: {
            URL: '/v1/admin/permissions',
        },
        DASHBOARD: {
            URL: '/v1/admin/dashboard',
        },
        PAYMENT_METHODS: {
            URL: '/v1/admin/payment-methods',
        },
    },
} as const;
