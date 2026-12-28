import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AppRoutes } from "@/routes";
import { PASSWORD_CHANGE_REQUIRED_EVENT, QUOTA_EXHAUSTED_EVENT } from "@/api/client";
import { QuotaExhaustedModal, type QuotaExhaustedEventDetail } from "@/components/ui/QuotaExhaustedModal";
import { restoreAdminBackup } from "@/lib/impersonation";
import { toast } from "@/lib/notify";

function SessionGuard() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handler = () => {
      if (location.pathname !== "/login") {
        navigate("/login", { replace: true });
      }
    };
    const handleImpersonationExpired = async () => {
      const restored = await restoreAdminBackup(queryClient);
      if (restored) {
        toast.warning("Vista de cliente finalizada", "La sesión temporal expiró y regresaste a tu panel de administrador.");
        navigate("/admin/clientes", { replace: true });
      } else {
        navigate("/login", { replace: true });
      }
    };
    const handlePasswordChangeRequired = () => {
      queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      if (location.pathname !== "/cambiar-contrasena") {
        navigate("/cambiar-contrasena", { replace: true });
      }
    };
    window.addEventListener("nuvvi:session-expired", handler);
    window.addEventListener("nuvvi:impersonation-expired", handleImpersonationExpired);
    window.addEventListener(PASSWORD_CHANGE_REQUIRED_EVENT, handlePasswordChangeRequired);
    return () => {
      window.removeEventListener("nuvvi:session-expired", handler);
      window.removeEventListener("nuvvi:impersonation-expired", handleImpersonationExpired);
      window.removeEventListener(PASSWORD_CHANGE_REQUIRED_EVENT, handlePasswordChangeRequired);
    };
  }, [navigate, location.pathname, queryClient]);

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
