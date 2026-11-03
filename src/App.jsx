import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import PageNotFound from './lib/PageNotFound';
import PatientProfile from './pages/PatientProfile';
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
import Compras from './pages/Compras';
import FinanciacionExterna from './pages/FinanciacionExterna';
import TransaccionesProducto from './pages/TransaccionesProducto';
import Formularios from './pages/Formularios';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import { TenantProvider } from '@/lib/TenantContext.jsx';
import { RegionalProvider } from '@/lib/RegionalContext';
import SuperAdmin from './pages/SuperAdmin';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import PatientPortalLayout from '@/components/patient-portal/PatientPortalLayout';
import PatientDashboard from './pages/patient-portal/PatientDashboard';
import PatientProfilePage from './pages/patient-portal/PatientProfilePage';
import PatientCitas from './pages/patient-portal/PatientCitas';
import PatientEvolucion from './pages/patient-portal/PatientEvolucion';
import PatientChat from './pages/patient-portal/PatientChat';
import PatientMas from './pages/patient-portal/PatientMas';
import PatientNotificaciones from './pages/patient-portal/PatientNotificaciones';
import PatientCuenta from './pages/patient-portal/PatientCuenta';
import PatientRecomendaciones from './pages/patient-portal/PatientRecomendaciones';
import PatientCiclo from './pages/patient-portal/PatientCiclo';
import PatientHistoria from './pages/patient-portal/PatientHistoria';
import PatientFidelizacion from './pages/patient-portal/PatientFidelizacion';
import PatientDocumentos from './pages/patient-portal/PatientDocumentos';
import PortalAdmin from './pages/PortalAdmin';
import PortalInvitacion from './pages/PortalInvitacion';
import PortalGuard from '@/components/PortalGuard';
import Onboarding from './pages/Onboarding';
import { useTenant } from '@/lib/TenantContext';
import { PortalPatientProvider } from '@/lib/PortalPatientContext';
import PortalAuthGuard from '@/components/patient-portal/PortalAuthGuard';
import PortalLogin from './pages/patient-portal/PortalLogin';
import Registro from './pages/Registro';
import { PermisosProvider } from '@/lib/PermisosContext';
import OAuthConsent from './pages/OAuthConsent';
import CRM from './pages/CRM';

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
  if (loading) return null;
  if (membershipError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-slate-800">Acceso bloqueado</h1>
          <p className="mt-2 text-sm text-slate-600">{membershipError}</p>
        </div>
      </div>
    );
  }
  return children;
};

const AppRoutes = () => (
  <Routes>
    <Route path="/Onboarding" element={<Onboarding />} />
    <Route path="/PatientProfile" element={<PortalGuard><PatientProfile /></PortalGuard>} />
    <Route path="/Services" element={<PortalGuard><LayoutWrapper currentPageName="Services"><Services /></LayoutWrapper></PortalGuard>} />
    <Route path="/CostosCabina" element={<PortalGuard><LayoutWrapper currentPageName="CostosCabina"><CostosCabina /></LayoutWrapper></PortalGuard>} />
    <Route path="/ConfiguracionCosteoGastos" element={<PortalGuard><LayoutWrapper currentPageName="ConfiguracionCosteoGastos"><ConfiguracionCosteoGastos /></LayoutWrapper></PortalGuard>} />
    <Route path="/Agenda" element={<PortalGuard><LayoutWrapper currentPageName="Agenda"><Agenda /></LayoutWrapper></PortalGuard>} />
    <Route path="/CRM" element={<PortalGuard><LayoutWrapper currentPageName="CRM"><CRM /></LayoutWrapper></PortalGuard>} />
    <Route path="/Inventarios" element={<PortalGuard><LayoutWrapper currentPageName="Inventarios"><Inventarios /></LayoutWrapper></PortalGuard>} />
    <Route path="/ActivosFijos" element={<PortalGuard><LayoutWrapper currentPageName="ActivosFijos"><ActivosFijos /></LayoutWrapper></PortalGuard>} />
    <Route path="/ActivoDetalle" element={<PortalGuard><ActivoDetalle /></PortalGuard>} />
    <Route path="/Personal" element={<PortalGuard><LayoutWrapper currentPageName="Personal"><Personal /></LayoutWrapper></PortalGuard>} />
    <Route path="/Reportes" element={<PortalGuard><LayoutWrapper currentPageName="Reportes"><Reportes /></LayoutWrapper></PortalGuard>} />
    <Route path="/Configuracion" element={<PortalGuard><LayoutWrapper currentPageName="Configuracion"><Configuracion /></LayoutWrapper></PortalGuard>} />
    <Route path="/Ventas" element={<PortalGuard><LayoutWrapper currentPageName="Ventas"><Ventas /></LayoutWrapper></PortalGuard>} />
    <Route path="/Gastos" element={<PortalGuard><LayoutWrapper currentPageName="Gastos"><Gastos /></LayoutWrapper></PortalGuard>} />
    <Route path="/Compras" element={<PortalGuard><LayoutWrapper currentPageName="Compras"><Compras /></LayoutWrapper></PortalGuard>} />
    <Route path="/FinanciacionExterna" element={<PortalGuard><LayoutWrapper currentPageName="FinanciacionExterna"><FinanciacionExterna /></LayoutWrapper></PortalGuard>} />
    <Route path="/TransaccionesProducto" element={<PortalGuard><TransaccionesProducto /></PortalGuard>} />
    <Route path="/Formularios" element={<PortalGuard><LayoutWrapper currentPageName="Formularios"><Formularios /></LayoutWrapper></PortalGuard>} />
    <Route path="/PortalAdmin" element={<PortalGuard><LayoutWrapper currentPageName="PortalAdmin"><PortalAdmin /></LayoutWrapper></PortalGuard>} />
    <Route path="/SuperAdmin" element={<PortalGuard><LayoutWrapper currentPageName="SuperAdmin"><SuperAdmin /></LayoutWrapper></PortalGuard>} />
    <Route path="/" element={<PortalGuard><OnboardingGuard><LayoutWrapper currentPageName="Dashboard"><Pages.Dashboard /></LayoutWrapper></OnboardingGuard></PortalGuard>} />
    {Object.entries(Pages).map(([path, Page]) => (
      <Route
        key={path}
        path={`/${path}`}
        element={
          <PortalGuard>
            <LayoutWrapper currentPageName={path}>
              <Page />
            </LayoutWrapper>
          </PortalGuard>
        }
      />
    ))}
    <Route path="*" element={<PageNotFound />} />
  </Routes>
);

const AuthenticatedApp = () => {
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

const RootRouter = () => (
  <Routes>
    <Route path="/Registro" element={<Registro />} />
    <Route path="/registro" element={<Registro />} />
    <Route path="/login" element={<LoginRedirect />} />
    <Route path="/Login" element={<LoginRedirect />} />
    <Route path="/oauth/consent" element={<OAuthConsent />} />
    <Route path="/portal/login" element={<PortalLogin />} />
    <Route path="/portal/invitacion" element={<PortalInvitacion />} />
    <Route path="/portal" element={<PortalAuthGuard><PatientPortalLayout /></PortalAuthGuard>}>
      <Route index element={<PatientDashboard />} />
      <Route path="citas" element={<PatientCitas />} />
      <Route path="evolucion" element={<PatientEvolucion />} />
      <Route path="chat" element={<PatientChat />} />
      <Route path="mas" element={<PatientMas />} />
      <Route path="perfil" element={<PatientProfilePage />} />
      <Route path="notificaciones" element={<PatientNotificaciones />} />
      <Route path="cuenta" element={<PatientCuenta />} />
      <Route path="recomendaciones" element={<PatientRecomendaciones />} />
      <Route path="ciclo" element={<PatientCiclo />} />
      <Route path="historia" element={<PatientHistoria />} />
      <Route path="fidelizacion" element={<PatientFidelizacion />} />
      <Route path="documentos" element={<PatientDocumentos />} />
    </Route>
    <Route path="/*" element={
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    } />
  </Routes>
);

function App() {
  return (
    <QueryClientProvider client={queryClientInstance}>
      <RegionalProvider>
        <PortalPatientProvider>
          <Router>
            <RootRouter />
          </Router>
          <Toaster />
        </PortalPatientProvider>
      </RegionalProvider>
    </QueryClientProvider>
  );
}

export default App