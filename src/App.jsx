import { Toaster } from "@/components/ui/sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import PageNotFound from './lib/PageNotFound';
import PatientProfile from './pages/PatientProfile';
import ConsolidacionPacientes from './pages/ConsolidacionPacientes';
import Services from './pages/Services';
import CostosCabina from './pages/CostosCabina';
import ConfiguracionCosteoGastos from './pages/ConfiguracionCosteoGastos';
import Agenda from './pages/Agenda';
import Inventarios from './pages/Inventarios';
import ActivosFijos from './pages/ActivosFijos';
import ActivoDetalle from './pages/ActivoDetalle';
import Personal from './pages/Personal.jsx';
import Reportes from './pages/Reportes';
import Configuracion from './pages/Configuracion';
import Ventas from './pages/Ventas';
import Gastos from './pages/Gastos';
import Tesoreria from './pages/Tesoreria';
import Compras from './pages/Compras';
import FinanciacionExterna from './pages/FinanciacionExterna';
import TransaccionesProducto from './pages/TransaccionesProducto';
import Formularios from './pages/Formularios';
import Promociones from './pages/Promociones';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { SupabaseAuthProvider } from '@/lib/SupabaseAuthContext';
import SupabaseStagingApp from '@/SupabaseStagingApp';
import { TenantProvider } from '@/lib/TenantContext.jsx';
import { RegionalProvider } from '@/lib/RegionalContext';
import SuperAdmin from './pages/SuperAdmin';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Onboarding from './pages/Onboarding';
import { useTenant } from '@/lib/TenantContext';
import Registro from './pages/Registro';
import RegistroLead from './pages/RegistroLead';
import { PermisosProvider } from '@/lib/PermisosContext';
import OAuthConsent from './pages/OAuthConsent';
import CRM from './pages/CRM';
import Notificaciones from './pages/Notificaciones';
import DiagnosticoRLS from './pages/DiagnosticoRLS';
import DiagnosticoIdentidad from '@/pages/DiagnosticoIdentidad';
import { DIAGNOSTIC_PATH } from '@/lib/diagnosticoIdentidad';
import SuperAdminLayout from "@/components/super-admin/SuperAdminLayout";
import SuperAdminGuard from "@/components/super-admin/SuperAdminGuard";
import SuperAdminDashboard from "./pages/super-admin/SuperAdminDashboard";
import SuperAdminClinicsCEKC from "./pages/super-admin/SuperAdminClinicsCEKC";
import SuperAdminSubscriptions from "./pages/super-admin/SuperAdminSubscriptions";
import SuperAdminPlans from "./pages/super-admin/SuperAdminPlans";
import SuperAdminMemberships from "./pages/super-admin/SuperAdminMemberships";
import SuperAdminRevenue from "./pages/super-admin/SuperAdminRevenue";
import SuperAdminReports from "./pages/super-admin/SuperAdminReports";
import SuperAdminActivity from "./pages/super-admin/SuperAdminActivity";
import SuperAdminSettings from "./pages/super-admin/SuperAdminSettings";
import SuperAdminPccPlaceholder from "./pages/super-admin/SuperAdminPccPlaceholder";

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const OnboardingGuard = ({ children }) => {
  const { needsOnboarding, loading } = useTenant();
  if (loading) return null;
  if (needsOnboarding) return <Onboarding />;
  return children;
};

const TenantMembershipGuard = ({ children }) => {
  const { membershipError, loading } = useTenant();
  const { logout } = useAuth();
  if (loading) return null;
  if (membershipError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-800">Acceso bloqueado</h1>
          <p className="mt-2 text-sm text-slate-600">{membershipError}</p>
          <button
            type="button"
            onClick={() => logout(true)}
            className="mt-5 w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-700"
          >
            Cerrar sesión y cambiar de cuenta
          </button>
        </div>
      </div>
    );
  }
  return children;
};

const AppRoutes = () => (
  <Routes>
    <Route path="/Onboarding" element={<Onboarding />} />
    <Route path="/PatientProfile" element={<PatientProfile />} />
    <Route path="/ConsolidacionPacientes" element={<LayoutWrapper currentPageName="ConsolidacionPacientes"><ConsolidacionPacientes /></LayoutWrapper>} />
    <Route path="/Services" element={<LayoutWrapper currentPageName="Services"><Services /></LayoutWrapper>} />
    <Route path="/CostosCabina" element={<LayoutWrapper currentPageName="CostosCabina"><CostosCabina /></LayoutWrapper>} />
    <Route path="/ConfiguracionCosteoGastos" element={<LayoutWrapper currentPageName="ConfiguracionCosteoGastos"><ConfiguracionCosteoGastos /></LayoutWrapper>} />
    <Route path="/Agenda" element={<LayoutWrapper currentPageName="Agenda"><Agenda /></LayoutWrapper>} />
    <Route path="/CRM" element={<LayoutWrapper currentPageName="CRM"><CRM /></LayoutWrapper>} />
    <Route path="/Notificaciones" element={<LayoutWrapper currentPageName="Notificaciones"><Notificaciones /></LayoutWrapper>} />
    <Route path="/Inventarios" element={<LayoutWrapper currentPageName="Inventarios"><Inventarios /></LayoutWrapper>} />
    <Route path="/ActivosFijos" element={<LayoutWrapper currentPageName="ActivosFijos"><ActivosFijos /></LayoutWrapper>} />
    <Route path="/ActivoDetalle" element={<ActivoDetalle />} />
    <Route path="/Personal" element={<LayoutWrapper currentPageName="Personal"><Personal /></LayoutWrapper>} />
    <Route path="/Reportes" element={<LayoutWrapper currentPageName="Reportes"><Reportes /></LayoutWrapper>} />
    <Route path="/Configuracion" element={<LayoutWrapper currentPageName="Configuracion"><Configuracion /></LayoutWrapper>} />
    <Route path="/Ventas" element={<LayoutWrapper currentPageName="Ventas"><Ventas /></LayoutWrapper>} />
    <Route path="/Gastos" element={<LayoutWrapper currentPageName="Gastos"><Gastos /></LayoutWrapper>} />
    <Route path="/Tesoreria" element={<LayoutWrapper currentPageName="Tesoreria"><Tesoreria /></LayoutWrapper>} />
    <Route path="/Compras" element={<LayoutWrapper currentPageName="Compras"><Compras /></LayoutWrapper>} />
    <Route path="/FinanciacionExterna" element={<LayoutWrapper currentPageName="FinanciacionExterna"><FinanciacionExterna /></LayoutWrapper>} />
    <Route path="/TransaccionesProducto" element={<TransaccionesProducto />} />
    <Route path="/Formularios" element={<LayoutWrapper currentPageName="Formularios"><Formularios /></LayoutWrapper>} />
    <Route path="/Promociones" element={<LayoutWrapper currentPageName="Promociones"><Promociones /></LayoutWrapper>} />
    <Route path="/super-admin/dashboard" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminDashboard /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/clinics" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminClinicsCEKC /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/subscriptions" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminSubscriptions /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/plans" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminPlans /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/users" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminMemberships /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/revenue" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminRevenue /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/reports" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminReports /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/activity" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminActivity /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/settings" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminSettings /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin/pcc" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminPccPlaceholder /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/super-admin" element={<SuperAdminGuard><SuperAdminLayout><SuperAdminDashboard /></SuperAdminLayout></SuperAdminGuard>} />
    <Route path="/SuperAdmin" element={<LayoutWrapper currentPageName="SuperAdmin"><SuperAdmin /></LayoutWrapper>} />
    <Route path="/DiagnosticoRLS" element={<LayoutWrapper currentPageName="DiagnosticoRLS"><DiagnosticoRLS /></LayoutWrapper>} />
    <Route path="/" element={<OnboardingGuard><LayoutWrapper currentPageName="Dashboard"><Pages.Dashboard /></LayoutWrapper></OnboardingGuard>} />
    {Object.entries(Pages).map(([path, Page]) => (
      <Route
        key={path}
        path={`/${path}`}
        element={
          
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          
        }
      />
    ))}
    <Route path="*" element={<PageNotFound />} />
  </Routes>
);

const AuthenticatedApp = ({ diagnosticOnly = false }) => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin, user } = useAuth();

  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      navigateToLogin();
      return null;
    }
  }

  // El diagnóstico no monta proveedores que puedan vincular membresías o actualizar claims.
  if (diagnosticOnly) return <DiagnosticoIdentidad />;

  return (
    <TenantProvider authenticatedUser={user}>
      <PermisosProvider>
        <TenantMembershipGuard>
          <NavigationTracker />
          <AppRoutes />
        </TenantMembershipGuard>
      </PermisosProvider>
    </TenantProvider>
  );
};



const LoginRedirect = () => {
  useEffect(() => {
    base44.auth.redirectToLogin(window.location.origin + '/');
  }, []);
  return (
    <div className="fixed inset-0 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-slate-200 border-t-teal-500 rounded-full animate-spin" />
    </div>
  );
};

// Preview puede servir la misma vista bajo distintos prefijos, incluido /apps/{appId}/editor/preview.
// La detección compara el último segmento de la ruta, sin depender del prefijo.
const DIAGNOSTIC_SEGMENT = DIAGNOSTIC_PATH.replace(/^\//, '').toLowerCase();

const lastSegment = (pathname) => {
  const segments = String(pathname || '').split(/[?#]/)[0].split('/').filter(Boolean);
  return (segments[segments.length - 1] || '').toLowerCase();
};

const isDiagnosticPath = (location) => {
  if (lastSegment(location?.pathname) === DIAGNOSTIC_SEGMENT) return true;
  const search = new URLSearchParams(location?.search || '');
  return (search.get('page') || '').toLowerCase() === DIAGNOSTIC_SEGMENT
    || search.get('diagnostico') === '1';
};

const RootRouter = () => {
  const location = useLocation();
  // Ruta diagnóstica aislada: fuera de RegionalProvider, TenantProvider,
  // PermisosProvider, Layout y NavigationTracker.
  if (isDiagnosticPath(location)) {
    return (
      <Routes>
        <Route path="*" element={
          <AuthProvider><AuthenticatedApp diagnosticOnly /></AuthProvider>
        } />
      </Routes>
    );
  }
  return (
    <RegionalProvider>
      <Routes>
    <Route path="/RegistroLead" element={<RegistroLead />} />
    <Route path="/Registro" element={<Registro />} />
    <Route path="/registro" element={<Registro />} />
    <Route path="/login" element={<LoginRedirect />} />
    <Route path="/Login" element={<LoginRedirect />} />
    <Route path="/oauth/consent" element={<OAuthConsent />} />
    <Route path="/*" element={
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    } />
      </Routes>
    </RegionalProvider>
  );
};

function App() {
  if (import.meta.env.VITE_SUPABASE_STAGING_MODE === "true") {
    return <SupabaseStagingApp />;
  }

  return (
    <SupabaseAuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <RootRouter />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </SupabaseAuthProvider>
  );
}

export default App