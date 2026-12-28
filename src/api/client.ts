import axios from "axios";
import { API_URL } from "@/config/env";
import type { QuotaExhaustedEventDetail } from "@/components/ui/QuotaExhaustedModal";

export const QUOTA_EXHAUSTED_EVENT = "nuvvi:quota-exhausted";
export const PASSWORD_CHANGE_REQUIRED_EVENT = "nuvvi:password-change-required";

export function dispatchQuotaExhausted(detail: QuotaExhaustedEventDetail) {
  window.dispatchEvent(new CustomEvent<QuotaExhaustedEventDetail>(QUOTA_EXHAUSTED_EVENT, { detail }));
}

function extractQuotaDetail(data: any): QuotaExhaustedEventDetail {
  return {
    message: typeof data?.detail === "string" ? data.detail : Array.isArray(data?.blocking) ? data.blocking[0] : undefined,
    code: typeof data?.code === "string" ? data.code : typeof data?.quota_code === "string" ? data.quota_code : "quota_exhausted",
    quota_info: data?.quota_info,
  };
}

const apiClient = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  // Axios convierte FormData a JSON si hereda el Content-Type global; se quita para enviar multipart.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    const data = response?.data;
    if (data && typeof data === "object" && data.quota_exhausted === true) {
      dispatchQuotaExhausted(extractQuotaDetail(data));
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem("refresh_token");

      if (refreshToken) {
        try {
          const { data } = await axios.post(`${API_URL}/auth/token/refresh/`, {
            refresh: refreshToken,
          });
          localStorage.setItem("access_token", data.access);
          if (data.refresh) {
            localStorage.setItem("refresh_token", data.refresh);
          }
          originalRequest.headers.Authorization = `Bearer ${data.access}`;
          return apiClient(originalRequest);
        } catch {
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          window.dispatchEvent(new Event("nuvvi:session-expired"));
        }
      } else if (sessionStorage.getItem("nuvvi_admin_impersonation_backup")) {
        window.dispatchEvent(new Event("nuvvi:impersonation-expired"));
      }
    }

    const res = error.response;
    const errData = res?.data;
    const errCode = errData?.code;
    if (res?.status === 403 && errCode === "password_change_required") {
      window.dispatchEvent(new Event(PASSWORD_CHANGE_REQUIRED_EVENT));
    }

    if (
      res &&
      (res.status === 402 ||
        errData?.quota_exhausted === true ||
        errCode === "quota_exhausted" ||
        errCode === "quota_missing")
    ) {
      dispatchQuotaExhausted(extractQuotaDetail(errData));
    }

    return Promise.reject(error);
  }
);

export { apiClient };
export default apiClient;
