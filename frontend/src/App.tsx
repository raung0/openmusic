import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import Layout from "./app/layout";
import { navigation, pages } from "./app/navigation";
import { DedicatedPage } from "./app/dedicated-page";
import { useSession } from "./auth/session";
import { SessionProvider } from "./auth/session-provider";
import { Welcome } from "./auth/welcome";

function Page({ title }: { title: string }) {
  return <h1 className="text-3xl font-semibold">{title}</h1>;
}

function AppRoutes() {
  const location = useLocation();

  const renderPage = (path?: string) => (
    <Routes location={path ?? location}>
      {pages.map((page) => (
        <Route
          key={page.path}
          path={page.path}
          element={
            page.kind === "dedicated" ? (
              <DedicatedPage title={page.title}>
                <page.content />
              </DedicatedPage>
            ) : (
              <Page title={page.title} />
            )
          }
        />
      ))}
      <Route
        path="/settings/:section"
        element={
          <DedicatedPage title="Settings">
            <navigation.settings.content />
          </DedicatedPage>
        }
      />
      <Route path="*" element={<Page title={navigation.home.title} />} />
    </Routes>
  );

  return <Layout renderPage={renderPage} />;
}

function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <AuthenticatedApp />
      </SessionProvider>
    </BrowserRouter>
  );
}

function AuthenticatedApp() {
  const { session } = useSession();
  return session ? <AppRoutes /> : <Welcome />;
}

export default App;
