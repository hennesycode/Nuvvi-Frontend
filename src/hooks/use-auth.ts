import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/api/client";
import type { User } from "@/types";

// Global platform roles are distinct from tenant roles (including "company").
export function isInternalAdmin(user: User | null | undefined): boolean {
  if (!user || !user.is_active || user.admin_role === "company") return false;
  return Boolean(user.is_superuser || user.admin_role === "superadmin" ||
    user.admin_role === "finance" || user.admin_role === "support");
}

export function isSuperAdmin(user: User | null | undefined): boolean {
  if (!user || !user.is_active || user.impersonation?.active) return false;
  return Boolean(user.is_superuser || user.admin_role === "superadmin");
}

export function requiresFirstLoginPasswordChange(user: User | null | undefined): boolean {
  if (!user || !user.is_active) return false;
  if (user.impersonation?.active) return false;
  if (isInternalAdmin(user)) return false;
  return user.must_change_password === true;
}

export function useCurrentUser() {
  return useQuery<User>({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const { data } = await apiClient.get<User>("/auth/me/");
      return data;
    },
    retry: false,
    enabled: !!localStorage.getItem("access_token"),
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const { data } = await apiClient.post("/auth/token/", credentials);
      return data as { access: string; refresh: string; user: User };
    },
    onSuccess: async (data) => {
      await queryClient.cancelQueries();
      queryClient.clear();
      localStorage.removeItem("nuvvi_portal_company");
      localStorage.setItem("access_token", data.access);
      localStorage.setItem("refresh_token", data.refresh);
      if (data.user) {
        queryClient.setQueryData(["auth", "me"], data.user);
      }
      queryClient.invalidateQueries({ queryKey: ["auth"] });
    },
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: async (userData: {
      nombres: string;
      apellidos: string;
      email: string;
      tipo_identificacion: string;
      password: string;
    }) => {
      const { data } = await apiClient.post("/auth/register/", userData);
      return data;
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();

  return {
    logout: () => {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("nuvvi_portal_company");
      queryClient.clear();
    },
  };
}
