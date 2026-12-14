import { ArrowLeft, ChevronRight } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { navigation } from "./navigation";
import { settingsTitles } from "@/settings/settings-sections";

export function DedicatedPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const section = pathname.match(/^\/settings\/([^/]+)\/?$/)?.[1];
  const sectionTitle = section ? settingsTitles[section] : undefined;
  return (
    <section>
      <header className="mb-5 flex items-center gap-3">
        <button
          aria-label="Up"
          className={`-ml-2 rounded-full p-2 hover:bg-current/10 ${sectionTitle ? "" : "md:hidden"}`}
          onClick={() =>
            navigate(sectionTitle ? "/settings" : navigation.home.path, {
              replace: true,
            })
          }
        >
          <ArrowLeft />
        </button>
        <h1 className="flex min-w-0 flex-wrap items-center gap-2 text-3xl">
          {sectionTitle ? (
            <>
              <span className="md:hidden">{sectionTitle}</span>
              <Link
                to="/settings"
                className="hidden rounded hover:underline md:inline"
              >
                {title}
              </Link>
              <ChevronRight size={24} aria-hidden className="hidden md:block" />
              <Link
                to={`/settings/${section}`}
                aria-current="page"
                className="hidden rounded hover:underline md:inline"
              >
                {sectionTitle}
              </Link>
            </>
          ) : (
            title
          )}
        </h1>
      </header>
      {children}
    </section>
  );
}
