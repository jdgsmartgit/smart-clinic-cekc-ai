import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import PatientProfile from './pages/PatientProfile';
import Services from './pages/Services';
import Agenda from './pages/Agenda';
import Inventarios from './pages/Inventarios';
import ActivosFijos from './pages/ActivosFijos';
import Personal from './pages/Personal.jsx';
import Reportes from './pages/Reportes';
import Configuracion from './pages/Configuracion';
import Ventas from './pages/Ventas';
import Gastos from './pages/Gastos';
import Compras from './pages/Compras';
import Landing from './pages/Landing';
import TransaccionesProducto from './pages/TransaccionesProducto';
import Formularios from './pages/Formularios';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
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

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/PatientProfile" element={<PatientProfile />} />
      <Route path="/Services" element={<LayoutWrapper currentPageName="Services"><Services /></LayoutWrapper>} />
      <Route path="/Agenda" element={<LayoutWrapper currentPageName="Agenda"><Agenda /></LayoutWrapper>} />
      <Route path="/Inventarios" element={<LayoutWrapper currentPageName="Inventarios"><Inventarios /></LayoutWrapper>} />
      <Route path="/ActivosFijos" element={<LayoutWrapper currentPageName="ActivosFijos"><ActivosFijos /></LayoutWrapper>} />
      <Route path="/Personal" element={<LayoutWrapper currentPageName="Personal"><Personal /></LayoutWrapper>} />
      <Route path="/Reportes" element={<LayoutWrapper currentPageName="Reportes"><Reportes /></LayoutWrapper>} />
      <Route path="/Configuracion" element={<LayoutWrapper currentPageName="Configuracion"><Configuracion /></LayoutWrapper>} />
      <Route path="/Ventas" element={<LayoutWrapper currentPageName="Ventas"><Ventas /></LayoutWrapper>} />
      <Route path="/Gastos" element={<LayoutWrapper currentPageName="Gastos"><Gastos /></LayoutWrapper>} />
      <Route path="/Compras" element={<LayoutWrapper currentPageName="Compras"><Compras /></LayoutWrapper>} />
      <Route path="/Landing" element={<Landing />} />
      <Route path="/TransaccionesProducto" element={<TransaccionesProducto />} />
      <Route path="/Formularios" element={<LayoutWrapper currentPageName="Formularios"><Formularios /></LayoutWrapper>} />
      <Route path="/PortalAdmin" element={<LayoutWrapper currentPageName="PortalAdmin"><PortalAdmin /></LayoutWrapper>} />
      <Route path="/Services" element={
        <LayoutWrapper currentPageName="Services">
          <Services />
        </LayoutWrapper>
      } />
      <Route path="/" element={<LayoutWrapper currentPageName="Dashboard"><Pages.Dashboard /></LayoutWrapper>} />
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
      {/* Portal Paciente */}
      <Route path="/portal" element={<PatientPortalLayout />}>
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

      <Route path="/portal/invitacion" element={<PortalInvitacion />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <NavigationTracker />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App