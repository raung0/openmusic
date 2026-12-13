import { BrowserRouter, Route, Routes, useLocation } from "react-router";
import Layout from "./app/layout";
import { navigation, pages } from "./app/navigation";
import { DedicatedPage } from "./app/dedicated-page";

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
      <Route path="*" element={<Page title={navigation.home.title} />} />
    </Routes>
  );

  return <Layout renderPage={renderPage} />;
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

export default App;
