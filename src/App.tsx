import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { AppRoutes } from "@/routes";
import { QUOTA_EXHAUSTED_EVENT } from "@/api/client";
import { QuotaExhaustedModal, type QuotaExhaustedEventDetail } from "@/components/ui/QuotaExhaustedModal";

function SessionGuard() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handler = () => {
      if (location.pathname !== "/login") {
        navigate("/login", { replace: true });
      }
    };
    window.addEventListener("nuvvi:session-expired", handler);
    return () => window.removeEventListener("nuvvi:session-expired", handler);
  }, [navigate, location.pathname]);

  return null;
}

function QuotaGuard() {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<QuotaExhaustedEventDetail | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const custom = event as CustomEvent<QuotaExhaustedEventDetail>;
      setDetail(custom.detail ?? null);
      setOpen(true);
    };
    window.addEventListener(QUOTA_EXHAUSTED_EVENT, handler);
    return () => window.removeEventListener(QUOTA_EXHAUSTED_EVENT, handler);
  }, []);

  return <QuotaExhaustedModal open={open} detail={detail} onClose={() => setOpen(false)} />;
}

export default function App() {
  return (
    <>
      <SessionGuard />
      <QuotaGuard />
      <AppRoutes />
    </>
  );
}
