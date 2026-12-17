import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { ToastProvider } from "./components/ToastProvider";
import { HomePage } from "./pages/public/HomePage";
import { AboutPage, ContactPage, FeaturesPage, PricingPage, SolutionsPage } from "./pages/public/PublicPages";
import {
  CustomerLoginPage,
  CustomerSignupPage,
  ForgotPasswordPage,
  RegisterPharmacyPage,
  StaffLoginPage,
} from "./pages/public/AuthPages";
import { PharmacyStorefrontPage, StoreDirectoryPage } from "./pages/storefront/StorefrontPages";
import { CustomerPortalPage } from "./pages/portal/CustomerPortalPage";
import { SuperAdminPage } from "./pages/superadmin/SuperAdminPage";
import { PharmacyWorkspaceLayout } from "./pages/app/PharmacyWorkspaceLayout";
import { PosTerminalPage } from "./pages/app/PosTerminalPage";
import { DashboardPage, ReportsPage } from "./pages/app/DashboardAndReportsPages";
import { InventoryPage, MedicinesPage } from "./pages/app/InventoryAndMedicinesPages";
import {
  PurchasesPage,
  ReturnsPage,
  SalesInvoicesPage,
  SuppliersPage,
} from "./pages/app/SalesReturnsPurchasesSuppliersPages";
import { OnlineOrdersPage, PrescriptionsPage } from "./pages/app/OrdersAndPrescriptionsPages";
import {
  AiAssistantPage,
  AiRestockAutomationPage,
  AiSemanticSearchPage,
  IntegrationsPage,
} from "./pages/app/AiAndIntegrationsPages";
import {
  CustomersDirectoryPage,
  SettingsPage,
  StaffBranchesPage,
} from "./pages/app/StaffBranchesCustomersSettingsPages";

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; message: string }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }
  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--surface-2)] p-6">
          <div className="panel-card max-w-md space-y-3">
            <h1 className="panel-title">Something went wrong</h1>
            <p className="text-xs">{this.state.message}</p>
            <button type="button" className="saas-btn saas-btn-tomato" onClick={() => window.location.assign("/")}>
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const RequireStaff: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm">Loading session...</div>;
  if (!user || user.actorType !== "USER" || user.role === "PLATFORM_SUPER_ADMIN") {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

const AppIndexRedirect: React.FC = () => {
  const { hasPermission } = useAuth();
  return <Navigate to={hasPermission("POS") ? "/app/pos" : "/app/inventory"} replace />;
};

const RequireCustomer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm">Loading session...</div>;
  if (!user || user.actorType !== "CUSTOMER") {
    return <Navigate to="/customer/login" replace />;
  }
  return <>{children}</>;
};

const RequireSuperAdmin: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="p-8 text-sm">Loading session...</div>;
  if (!user || user.role !== "PLATFORM_SUPER_ADMIN") {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <BrowserRouter>
            <Routes>
              {/* Public Marketing & Auth */}
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/features" element={<FeaturesPage />} />
              <Route path="/solutions" element={<SolutionsPage />} />
              <Route path="/pricing" element={<PricingPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/login" element={<StaffLoginPage />} />
              <Route path="/register-pharmacy" element={<RegisterPharmacyPage />} />
              <Route path="/customer/login" element={<CustomerLoginPage />} />
              <Route path="/customer/signup" element={<CustomerSignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* Storefronts */}
              <Route path="/stores" element={<StoreDirectoryPage />} />
              <Route path="/store/:slug" element={<PharmacyStorefrontPage />} />

              {/* Customer Portal */}
              <Route
                path="/portal"
                element={
                  <RequireCustomer>
                    <CustomerPortalPage />
                  </RequireCustomer>
                }
              />

              {/* Platform Super Admin */}
              <Route
                path="/super-admin"
                element={
                  <RequireSuperAdmin>
                    <SuperAdminPage />
                  </RequireSuperAdmin>
                }
              />

              {/* Pharmacy Administration & POS */}
              <Route
                path="/app"
                element={
                  <RequireStaff>
                    <PharmacyWorkspaceLayout />
                  </RequireStaff>
                }
              >
                <Route index element={<AppIndexRedirect />} />
                <Route path="pos" element={<PosTerminalPage />} />
                <Route path="dashboard" element={<DashboardPage />} />
                <Route path="medicines" element={<MedicinesPage />} />
                <Route path="inventory" element={<InventoryPage />} />
                <Route path="batches" element={<Navigate to="/app/inventory" replace />} />
                <Route path="expiry" element={<Navigate to="/app/inventory" replace />} />
                <Route path="orders" element={<OnlineOrdersPage />} />
                <Route path="prescriptions" element={<PrescriptionsPage />} />
                <Route path="sales" element={<SalesInvoicesPage />} />
                <Route path="returns" element={<ReturnsPage />} />
                <Route path="purchases" element={<PurchasesPage />} />
                <Route path="suppliers" element={<SuppliersPage />} />
                <Route path="customers" element={<CustomersDirectoryPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="ai-search" element={<AiSemanticSearchPage />} />
                <Route path="ai-assistant" element={<AiAssistantPage />} />
                <Route path="automation" element={<AiRestockAutomationPage />} />
                <Route path="integrations" element={<IntegrationsPage />} />
                <Route path="staff" element={<StaffBranchesPage />} />
                <Route path="branches" element={<Navigate to="/app/staff" replace />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
