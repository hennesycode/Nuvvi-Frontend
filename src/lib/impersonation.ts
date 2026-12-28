import type { QueryClient } from "@tanstack/react-query";
import apiClient from "@/api/client";
import type { ImpersonationInfo, User } from "@/types";

const ADMIN_BACKUP_KEY = "nuvvi_admin_impersonation_backup";

interface AdminBackup {
  access: string;
  refresh: string;
  portalCompany: string | null;
}

export interface ImpersonateResponse {
  access: string;
  expires_in: number;
  company: {
    id: string;
    legal_name: string;
    nit: string;
    email: string;
  };
  target_user: User;
  impersonation: ImpersonationInfo;
}

export function hasAdminBackup(): boolean {
  try {
    return Boolean(sessionStorage.getItem(ADMIN_BACKUP_KEY));
  } catch {
    return false;
  }
}

export function clearAdminBackup(): void {
  try {
    sessionStorage.removeItem(ADMIN_BACKUP_KEY);
  } catch {
    // ignore storage errors
  }
}

function readAdminBackup(): AdminBackup | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminBackup>;
    if (typeof parsed.access === "string" && parsed.access) {
      return {
        access: parsed.access,
        refresh: typeof parsed.refresh === "string" ? parsed.refresh : "",
        portalCompany: typeof parsed.portalCompany === "string" ? parsed.portalCompany : null,
      };
    }
  } catch {
    // ignore malformed backup
  }
  return null;
}

export async function startClientImpersonation(
  companyId: string,
  queryClient: QueryClient,
): Promise<ImpersonateResponse> {
  const currentAccess = localStorage.getItem("access_token") || "";
  const currentRefresh = localStorage.getItem("refresh_token") || "";
  const currentPortalCompany = localStorage.getItem("nuvvi_portal_company");

  const { data } = await apiClient.post<ImpersonateResponse>(
    `/admin/companies/${companyId}/impersonate/`,
  );

  const backup: AdminBackup = {
    access: currentAccess,
    refresh: currentRefresh,
    portalCompany: currentPortalCompany,
  };
  sessionStorage.setItem(ADMIN_BACKUP_KEY, JSON.stringify(backup));

  await queryClient.cancelQueries();
  queryClient.clear();

  localStorage.setItem("access_token", data.access);
  localStorage.removeItem("refresh_token");
  localStorage.setItem("nuvvi_portal_company", data.company.id);

  if (data.target_user) {
    queryClient.setQueryData(["auth", "me"], data.target_user);
  }
  return data;
}

export async function restoreAdminBackup(queryClient: QueryClient): Promise<boolean> {
  const backup = readAdminBackup();
  clearAdminBackup();

  await queryClient.cancelQueries();
  queryClient.clear();

  if (!backup?.access) {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("nuvvi_portal_company");
    return false;
  }

  localStorage.setItem("access_token", backup.access);
  if (backup.refresh) {
    localStorage.setItem("refresh_token", backup.refresh);
  } else {
    localStorage.removeItem("refresh_token");
  }
  if (backup.portalCompany) {
    localStorage.setItem("nuvvi_portal_company", backup.portalCompany);
  } else {
    localStorage.removeItem("nuvvi_portal_company");
  }
  await queryClient.invalidateQueries({ queryKey: ["auth"] });
  return true;
}

export async function exitClientImpersonation(queryClient: QueryClient): Promise<boolean> {
  try {
    await apiClient.post("/auth/impersonate/exit/");
  } catch {
    // Always allow returning to admin even if the temporary view token expired.
  }
  return restoreAdminBackup(queryClient);
}
