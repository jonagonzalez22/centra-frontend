import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { AppLayout } from '@/layouts/AppLayout';

import { RootRedirect } from './RootRedirect';
import LoginPage from '@/pages/auth/LoginPage';
import { StoresPage } from '@/pages/admin/stores/StoresPage';
import { StoreShowPage } from '@/pages/admin/stores/StoreShowPage';
import { UsersPage } from '@/pages/admin/users/UsersPage';
import { DashboardPage } from '@/pages/admin/dashboard/DashboardPage';
import { PermissionRoute } from './PermissionRoute';
import { FeatureRoute } from './FeatureRoute';
import { DriverAccessRoute } from './DriverAccessRoute';
import { OperationalCheckoutRoute } from './OperationalCheckoutRoute';
import { NotFoundPage } from '@/pages/not-found';
import { BusinessTypePage } from '@/pages/admin/settings/BusinessType/BusinessTypePage';
import { PaymentMethodsPage } from '@/pages/admin/payment-methods/PaymentMethodsPage';
import { FeaturesPage } from '@/pages/admin/settings/Feature/FeaturesPage';
import { RolesPage } from '@/pages/admin/settings/Roles/RolesPage';
import { PlansPage } from '@/pages/admin/plans/PlansPage';
import { CategoriesPage } from '@/features/store/categories/CategoriesPage';
import { BrandsPage } from '@/features/store/brands/BrandsPage';
import { SuppliersPage } from '@/features/store/suppliers/SuppliersPage';
import { PurchasesPage } from '@/pages/store/purchases/PurchasesPage';
import { PurchaseDetailPage } from '@/pages/store/purchases/PurchaseDetailPage';
import { PurchaseFormPage } from '@/pages/store/purchases/PurchaseFormPage';
import { PurchaseReceiptPage } from '@/pages/store/purchases/PurchaseReceiptPage';
import { CustomersPage } from '@/pages/store/customers/CustomersPage';
import { CustomerShowPage } from '@/pages/store/customers/CustomerShowPage';
import { CustomersCreatePage } from '@/pages/store/customers/CustomersCreatePage';
import { ProductsPage } from '@/pages/store/products/ProductsPage';
import { InventoryMovementsPage } from '@/pages/store/inventory/InventoryMovementsPage';
import { StoreUsersPage } from '@/pages/store/users/StoreUsersPage';
import { CashPage } from '@/pages/store/cash';
import { POSPage } from '@/pages/store/sales';
import { SalesHistoryPage } from '@/pages/store/sales/SalesHistoryPage';
import { OrdersPage } from '@/pages/store/orders';
import { OrderEditPage } from '@/pages/store/orders/OrderEditPage';
import { StorePaymentMethodsPage } from '@/pages/store/payment-methods/StorePaymentMethodsPage';
import { PriceListsPage } from '@/pages/store/price-lists/PriceListsPage';
import { GeneratePriceListPage } from '@/pages/store/price-lists/GeneratePriceListPage';
import { StoreDashboardPage } from '@/pages/store/dashboard';
import { RoutesPage } from '@/pages/store/logistics/RoutesPage';
import { RouteDetailPage } from '@/pages/store/logistics/RouteDetailPage';
import { RouteReconciliationPage } from '@/pages/store/logistics/RouteReconciliationPage';
import { DriverRoutesPage } from '@/pages/driver/routes/DriverRoutesPage';
import { RouteSheetPage } from '@/pages/driver/route-sheet/RouteSheetPage';
import { StopDetailPage } from '@/pages/driver/stop-detail/StopDetailPage';
import { ReceivedPaymentsPage } from '@/pages/store/received-payments/ReceivedPaymentsPage';
import { ReportsSummaryPage } from '@/pages/store/reports/ReportsSummaryPage';
import { FinancialIncidentsPage } from '@/pages/store/reports/FinancialIncidentsPage';
import { VehiclesPage } from '@/pages/store/logistics/vehicles/VehiclesPage';
import { BudgetsPage } from '@/pages/store/budgets/BudgetsPage';
import { BudgetEditorPage } from '@/pages/store/budgets/BudgetEditorPage';
import { BudgetDetailPage } from '@/pages/store/budgets/BudgetDetailPage';

export const router = createBrowserRouter([
    // ── Raíz ─────────────────────────────────────────
    {
        path: '/',
        element: <RootRedirect />,
    },

    // ── Auth ──────────────────────────────────────────
    {
        path: 'login',
        element: <LoginPage />,
    },

    // ── Admin ─────────────────────────────────────────
    {
        path: 'admin',
        element: <ProtectedRoute allowedRoles={['SUPER_ADMIN', 'BACKOFFICE_USER']} />,
        children: [
            {
                element: <AppLayout title="Backoffice Admin" />,
                children: [
                    { index: true, element: <Navigate to="dashboard" replace /> },
                    { path: 'dashboard', element: <DashboardPage /> },

                    {
                        element: <PermissionRoute permission="stores.view" />,
                        children: [
                            { path: 'tiendas', element: <StoresPage /> },
                            { path: 'tiendas/:id', element: <StoreShowPage /> },
                        ],
                    },

                    {
                        element: <PermissionRoute permission="users.view" />,
                        children: [{ path: 'usuarios', element: <UsersPage /> }],
                    },

                    {
                        element: <PermissionRoute permission="plans.view" />,
                        children: [{ path: 'planes', element: <PlansPage /> }],
                    },

                    {
                        element: <PermissionRoute permission="settings.view" />,
                        children: [
                            {
                                path: 'configuraciones/tipos-de-negocio',
                                element: <BusinessTypePage />,
                            },
                            {
                                path: 'configuraciones/funcionalidades',
                                element: <FeaturesPage />,
                            },
                            {
                                path: 'configuraciones/roles',
                                element: <RolesPage />,
                            },
                            {
                                path: 'configuraciones/metodos-de-pago',
                                element: <PaymentMethodsPage />,
                            },
                        ],
                    },
                ],
            },
        ],
    },

    // ── Tienda ────────────────────────────────────────
    {
        path: 'tienda',
        element: <ProtectedRoute allowedRoles={['STORE_ADMIN', 'STORE_USER', 'STORE_DRIVER']} />,
        children: [
            {
                element: <AppLayout title="Mi Tienda" showStoreName />,
                children: [
                    { index: true, element: <Navigate to="dashboard" replace /> },
                    { path: 'dashboard', element: <StoreDashboardPage /> },

                    {
                        element: <FeatureRoute feature="inventory" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="inventory.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [{ path: 'productos', element: <ProductsPage /> }],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="inventory.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'inventario/movimientos',
                                        element: <InventoryMovementsPage />,
                                    },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="categories.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [{ path: 'categorias', element: <CategoriesPage /> }],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="brands.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [{ path: 'marcas', element: <BrandsPage /> }],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="purchases" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="purchases.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'compras', element: <PurchasesPage /> },
                                    { path: 'compras/:id', element: <PurchaseDetailPage /> },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="purchases.create"
                                        redirectTo="/tienda/compras"
                                    />
                                ),
                                children: [
                                    { path: 'compras/nueva', element: <PurchaseFormPage /> },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="purchases.edit"
                                        redirectTo="/tienda/compras"
                                    />
                                ),
                                children: [
                                    { path: 'compras/:id/editar', element: <PurchaseFormPage /> },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="purchases.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        element: (
                                            <PermissionRoute
                                                permission="purchases.receive"
                                                redirectTo="/tienda/compras"
                                            />
                                        ),
                                        children: [
                                            {
                                                path: 'compras/:id/recibir',
                                                element: <PurchaseReceiptPage />,
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="suppliers.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [{ path: 'proveedores', element: <SuppliersPage /> }],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="multi_user" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="store_users.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [{ path: 'usuarios', element: <StoreUsersPage /> }],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="customers" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="customers.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { index: true, element: <Navigate to="clientes" replace /> },
                                    { path: 'clientes', element: <CustomersPage /> },
                                    { path: 'clientes/:id', element: <CustomerShowPage /> },
                                    {
                                        element: (
                                            <PermissionRoute
                                                permission="customers.create"
                                                redirectTo="/tienda/clientes"
                                            />
                                        ),
                                        children: [
                                            {
                                                path: 'clientes/nuevo',
                                                element: <CustomersCreatePage />,
                                            },
                                        ],
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="cash" />,
                        children: [
                            {
                                element: <PermissionRoute permission="cash.view" />,
                                children: [{ path: 'caja', element: <CashPage /> }],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="reports" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="reports.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'informes',
                                        element: <Navigate to="resumen" replace />,
                                    },
                                    { path: 'informes/resumen', element: <ReportsSummaryPage /> },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="financial_incidents" />,
                        children: [
                            {
                                element: <PermissionRoute permission="financial_incidents.view" />,
                                children: [
                                    {
                                        path: 'informes/incidencias-financieras',
                                        element: <FinancialIncidentsPage />,
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <OperationalCheckoutRoute />,
                        children: [
                            { path: 'ventas/pos', element: <POSPage operationMode="auto" /> },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="pos" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="sales_history.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'ventas/historial', element: <SalesHistoryPage /> },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="orders" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="orders.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'ventas/pedidos', element: <OrdersPage /> },
                                    {
                                        element: (
                                            <PermissionRoute
                                                permission="orders.edit"
                                                redirectTo="/tienda/ventas/pedidos"
                                            />
                                        ),
                                        children: [
                                            {
                                                path: 'ventas/pedidos/:id/editar',
                                                element: <OrderEditPage />,
                                            },
                                        ],
                                    },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="orders.create"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'ventas/pedidos/nuevo',
                                        element: <POSPage operationMode="orders" />,
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="budgets" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="budgets.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'ventas/presupuestos', element: <BudgetsPage /> },
                                    {
                                        path: 'ventas/presupuestos/:id',
                                        element: <BudgetDetailPage />,
                                    },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="budgets.create"
                                        redirectTo="/tienda/ventas/presupuestos"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'ventas/presupuestos/nuevo',
                                        element: <BudgetEditorPage />,
                                    },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="budgets.update"
                                        redirectTo="/tienda/ventas/presupuestos"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'ventas/presupuestos/:id/editar',
                                        element: <BudgetEditorPage />,
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="pos" redirectTo="/tienda/dashboard" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="payments.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'ventas/pagos-recibidos',
                                        element: <ReceivedPaymentsPage />,
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="deliveries" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="vehicles.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'logistica/vehiculos', element: <VehiclesPage /> },
                                ],
                            },
                            {
                                element: (
                                    <PermissionRoute
                                        permission="logistics.routes.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    { path: 'logistica/rutas', element: <RoutesPage /> },
                                    { path: 'logistica/rutas/:id', element: <RouteDetailPage /> },
                                    {
                                        path: 'logistica/rutas/:id/rendicion',
                                        element: <RouteReconciliationPage />,
                                    },
                                ],
                            },
                        ],
                    },

                    {
                        element: <FeatureRoute feature="store_settings" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute permission="store_payment_methods.view" />
                                ),
                                children: [
                                    {
                                        path: 'configuraciones/medios-de-pago',
                                        element: <StorePaymentMethodsPage />,
                                    },
                                ],
                            },
                        ],
                    },
                    {
                        element: <FeatureRoute feature="pos" />,
                        children: [
                            {
                                element: (
                                    <PermissionRoute
                                        permission="price_lists.view"
                                        redirectTo="/tienda/dashboard"
                                    />
                                ),
                                children: [
                                    {
                                        path: 'configuraciones/listas-de-precios',
                                        element: <PriceListsPage />,
                                    },
                                    {
                                        element: (
                                            <PermissionRoute
                                                permission="price_lists.export"
                                                redirectTo="/tienda/configuraciones/listas-de-precios"
                                            />
                                        ),
                                        children: [
                                            {
                                                path: 'configuraciones/listas-de-precios/generar',
                                                element: <GeneratePriceListPage />,
                                            },
                                        ],
                                    },
                                ],
                            },
                        ],
                    },

                    // ── Conductor (Driver App) ─────────────
                    {
                        element: <DriverAccessRoute />,
                        children: [
                            {
                                path: 'conductor/rutas',
                                element: <DriverRoutesPage />,
                            },
                            {
                                path: 'conductor/ruta/:routeId',
                                element: <RouteSheetPage />,
                            },
                            {
                                path: 'conductor/parada/:routeId/:stopId',
                                element: <StopDetailPage />,
                            },
                        ],
                    },
                ],
            },
        ],
    },

    // ── Catch-all 404 ─────────────────────────────────
    {
        path: '*',
        element: <NotFoundPage />,
    },
]);
