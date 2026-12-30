import { Routes, Route, Navigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { PortalLayout } from "@/components/layout/PortalLayout";
import { isInternalAdmin, requiresFirstLoginPasswordChange, useCurrentUser } from "@/hooks/use-auth";
import { HomePage } from "@/pages/HomePage";
import { GetStartedPage } from "@/pages/GetStartedPage";
import { CheckoutPage } from "@/pages/CheckoutPage";
import { CheckoutResultPage } from "@/pages/CheckoutResultPage";
import { LoginPage } from "@/pages/LoginPage";
import { TenantsPage } from "@/pages/TenantsPage";
import { PlansPage } from "@/pages/PlansPage";
import { SubscriptionsPage } from "@/pages/SubscriptionsPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import { AdminProspectsPage } from "@/pages/admin/AdminProspectsPage";
import { AdminInvoicingPage } from "@/pages/admin/AdminInvoicingPage";
import { ClientsPage } from "@/pages/admin/ClientsPage";
import { AdminUsersPage } from "@/pages/admin/AdminUsersPage";
import { AdminProfilePage } from "@/pages/admin/AdminProfilePage";
import { AdminActivityPage } from "@/pages/admin/AdminActivityPage";
import { ProviderConnectionPage } from "@/pages/admin/ProviderConnectionPage";
import { AdminPlansPage } from "@/pages/admin/AdminPlansPage";
import { AdminSubscriptionsPage } from "@/pages/admin/AdminSubscriptionsPage";
import { AdminConfigPage } from "@/pages/admin/AdminConfigPage";
import { PortalDashboardPage } from "@/pages/portal/PortalDashboardPage";
import { PortalSubscriptionPage } from "@/pages/portal/PortalSubscriptionPage";
import { PortalActivityPage } from "@/pages/portal/PortalActivityPage";
import { PortalClientsPage } from "@/pages/portal/PortalClientsPage";
import { InventorySettingsPage } from "@/pages/portal/InventorySettingsPage";
import { StockPage } from "@/pages/portal/StockPage";
import { TransfersPage } from "@/pages/portal/TransfersPage";
import { KardexPage } from "@/pages/portal/KardexPage";
import { ProductsPage } from "@/pages/portal/products/ProductsPage";
import { CompanyConfigPage } from "@/pages/portal/CompanyConfigPage";
import { BillingPage } from "@/pages/portal/BillingPage";
import { NotesPage } from "@/pages/portal/NotesPage";
import { ContingenciesPage } from "@/pages/portal/ContingenciesPage";
import RadianPage from "@/pages/portal/RadianPage";
import SuppliersPage from "@/pages/portal/SuppliersPage";
import SupportDocumentsPage from "@/pages/portal/SupportDocumentsPage";
import AdjustmentNotesPage from "@/pages/portal/AdjustmentNotesPage";
import CarteraPage from "@/pages/portal/CarteraPage";
import PosReportsPage from "@/pages/portal/PosReportsPage";
import PosReturnsPage from "@/pages/portal/PosReturnsPage";
import PosSalesHistoryPage from "@/pages/portal/PosSalesHistoryPage";
import PosSetupPage from "@/pages/portal/PosSetupPage";
import PosTerminalPage from "@/pages/portal/PosTerminalPage";
import { InvoiceCreatePage } from "@/pages/portal/billing/InvoiceCreatePage";
import { NuvviPayConfigPage } from "@/pages/portal/NuvviPayConfigPage";
import { NuvviPayMovementsPage } from "@/pages/portal/NuvviPayMovementsPage";
import { CreatePasswordPage } from "@/pages/CreatePasswordPage";
import { ForcePasswordChangePage } from "@/pages/ForcePasswordChangePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { LegalPlaceholderPage } from "@/pages/LegalPlaceholderPage";
import { ApiDocsPage } from "@/pages/ApiDocsPage";
import { PublicClientRegistrationPage } from "@/pages/PublicClientRegistrationPage";

const legalRoutes = [
  "terminos-y-condiciones",
  "politica-de-privacidad",
  "politica-de-tratamiento-de-datos",
  "politica-de-cookies",
  "politica-de-uso-de-ia",
  "seguridad",
];

function ForcePasswordChangeRoute({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem("access_token");
  const { data: user, isLoading, isError } = useCurrentUser();
  if (!token) return <Navigate to="/login" replace />;
  if (isLoading) return null;
  if (isError || !user || !user.is_active) return <Navigate to="/login" replace />;
  if (!requiresFirstLoginPasswordChange(user)) {
    return <Navigate to={isInternalAdmin(user) ? "/admin/dashboard" : "/app/dashboard"} replace />;
  }
  return <>{children}</>;
}

function ScopedRoute({ children, scope }: { children: React.ReactNode; scope: "admin" | "portal" }) {
  const token = localStorage.getItem("access_token");
  const { data: user, isLoading, isError } = useCurrentUser();
  if (!token) return <Navigate to="/login" replace />;
  if (isLoading) return null;
  if (isError || !user || !user.is_active) return <Navigate to="/login" replace />;
  if (requiresFirstLoginPasswordChange(user)) return <Navigate to="/cambiar-contrasena" replace />;
  const internal = isInternalAdmin(user);
  if (scope === "admin" && !internal) return <Navigate to="/app/dashboard" replace />;
  if (scope === "portal" && internal) return <Navigate to="/admin/dashboard" replace />;
  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/comenzar" element={<GetStartedPage />} />
      <Route path="/registro" element={<PublicClientRegistrationPage />} />
      <Route path="/pago" element={<CheckoutPage />} />
      <Route path="/pago/resultado" element={<CheckoutResultPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/cambiar-contrasena"
        element={
          <ForcePasswordChangeRoute>
            <ForcePasswordChangePage />
          </ForcePasswordChangeRoute>
        }
      />
      <Route path="/facturacion/api/documentacion" element={<ApiDocsPage />} />
      <Route path="/crear-contrasena/:token" element={<CreatePasswordPage />} />
      {legalRoutes.map((path) => (
        <Route key={path} path={`/${path}`} element={<LegalPlaceholderPage />} />
      ))}
      <Route
        element={
          <ScopedRoute scope="admin">
            <AdminLayout />
          </ScopedRoute>
        }
      >
        <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
        <Route path="/admin/prospectos" element={<AdminProspectsPage />} />
        <Route path="/admin/clientes" element={<ClientsPage />} />
        <Route path="/admin/empresas" element={<Navigate to="/admin/clientes" replace />} />
        <Route path="/admin/usuarios" element={<AdminUsersPage />} />
        <Route path="/admin/planes" element={<AdminPlansPage />} />
        <Route path="/admin/suscripciones" element={<AdminSubscriptionsPage />} />
        <Route path="/admin/facturacion" element={<AdminInvoicingPage section="invoices" />} />
        <Route path="/admin/facturacion/nueva" element={<AdminInvoicingPage section="new" />} />
        <Route path="/admin/facturacion/notas-credito" element={<AdminInvoicingPage section="credit_notes" />} />
        <Route path="/admin/facturacion/notas-debito" element={<AdminInvoicingPage section="debit_notes" />} />
        <Route path="/admin/facturacion/radian" element={<AdminInvoicingPage section="radian" />} />
        <Route path="/admin/facturacion/emisor" element={<AdminInvoicingPage section="issuer" />} />
        <Route path="/admin/configuracion" element={<AdminConfigPage />} />
        <Route path="/admin/cobros-pagos" element={<Navigate to="/admin/suscripciones?tab=cobros" replace />} />
        <Route path="/admin/perfil" element={<AdminProfilePage />} />
        <Route path="/admin/conexion-proveedor" element={<ProviderConnectionPage />} />
        <Route path="/admin/marca-facturacion" element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="/admin/actividad" element={<AdminActivityPage />} />
      </Route>
      <Route
        path="/app"
        element={
          <ScopedRoute scope="portal">
            <PortalLayout />
          </ScopedRoute>
        }
      >
        <Route index element={<Navigate to="/app/dashboard" replace />} />
        <Route path="dashboard" element={<PortalDashboardPage />} />
        <Route path="facturacion" element={<BillingPage />} />
        <Route path="facturacion/notas-credito" element={<NotesPage noteType="credit" />} />
        <Route path="facturacion/notas-debito" element={<NotesPage noteType="debit" />} />
        <Route path="facturacion/borradores" element={<BillingPage mode="drafts" />} />
        <Route path="facturacion/contingencias" element={<ContingenciesPage />} />
        <Route path="radian" element={<RadianPage />} />
        <Route path="proveedores" element={<SuppliersPage />} />
        <Route path="compras/documento-soporte" element={<SupportDocumentsPage />} />
        <Route path="compras/notas-ajuste" element={<AdjustmentNotesPage />} />
        <Route path="pos/nueva" element={<PosTerminalPage />} />
        <Route path="pos/ventas" element={<PosSalesHistoryPage />} />
        <Route path="pos/devoluciones" element={<PosReturnsPage />} />
        <Route path="pos/cajas" element={<PosSetupPage />} />
        <Route path="pos/reportes" element={<PosReportsPage />} />
        <Route path="facturacion/nueva" element={<InvoiceCreatePage />} />
        <Route path="facturas" element={<Navigate to="/app/facturacion" replace />} />
        <Route path="clientes" element={<PortalClientsPage />} />
        <Route path="cartera" element={<CarteraPage />} />
        <Route path="inventario/configuracion" element={<InventorySettingsPage />} />
        <Route path="inventario/existencias" element={<StockPage section="existencias" />} />
        <Route path="inventario/movimientos" element={<StockPage section="movimientos" />} />
        <Route path="inventario/traslados" element={<TransfersPage />} />
        <Route path="inventario/kardex" element={<KardexPage />} />
        <Route path="inventario/productos" element={<ProductsPage />} />
        <Route path="productos" element={<Navigate to="/app/inventario/productos" replace />} />
        <Route path="nuvvipay" element={<Navigate to="/app/nuvvipay/configuracion" replace />} />
        <Route path="nuvvipay/configuracion" element={<NuvviPayConfigPage />} />
        <Route path="nuvvipay/movimientos" element={<NuvviPayMovementsPage />} />
        <Route path="suscripcion" element={<PortalSubscriptionPage />} />
        <Route path="actividad" element={<PortalActivityPage />} />
        <Route path="perfil" element={<AdminProfilePage />} />
        <Route
          path="configuracion"
          element={<CompanyConfigPage />}
        />
      </Route>
      <Route path="/dashboard" element={<Navigate to="/app/dashboard" replace />} />
      <Route
        element={
          <ScopedRoute scope="admin">
            <AppLayout />
          </ScopedRoute>
        }
      >
        <Route path="/tenants" element={<TenantsPage />} />
        <Route path="/plans" element={<PlansPage />} />
        <Route path="/subscriptions" element={<SubscriptionsPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
