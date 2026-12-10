import { BrowserRouter, Route, Routes, useLocation } from "react-router"
import Layout from "./app/layout"
import { navigation } from "./app/navigation"

function Page({ title }: { title: string }) {
  return <h1 className="text-3xl font-semibold">{title}</h1>
}

function AppRoutes() {
  const location = useLocation()

  const renderPage = (path?: string) => (
      <Routes location={path ?? location}>
        {Object.values(navigation).map(({ path, title }) => (
          <Route key={path} path={path} element={<Page title={title} />} />
        ))}
        <Route path="*" element={<Page title={navigation.home.title} />} />
      </Routes>
  )

  return <Layout renderPage={renderPage} />
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
