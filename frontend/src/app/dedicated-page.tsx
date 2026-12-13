import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router";
import { navigation } from "./navigation";

export function DedicatedPage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <section>
      <header className="mb-5 flex items-center gap-3">
        <button
          aria-label="Back"
          className="-ml-2 rounded-full p-2 hover:bg-current/10 md:hidden"
          onClick={() =>
            window.history.state?.idx > 0
              ? navigate(-1)
              : navigate(navigation.home.path, { replace: true })
          }
        >
          <ArrowLeft />
        </button>
        <h1 className="text-3xl">{title}</h1>
      </header>
      {children}
    </section>
  );
}
