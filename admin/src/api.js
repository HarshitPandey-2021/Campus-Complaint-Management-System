import {
  API_BASE,
  apiFetch,
  logoutSession,
} from "./utils/apiClient.js";

export { API_BASE, apiFetch };

async function handleResponse(response) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    throw new Error(data?.message || `Request failed with status ${response.status}`);
  }
  return data;
}

async function apiCall(url, options = {}) {
  return apiFetch(url, options);
}

function buildComplaintListUrl(path, options) {
  const query = new URLSearchParams();
  for (const key of [
    "page",
    "limit",
    "status",
    "priority",
    "category",
    "search",
    "dateRange",
    "sortBy",
    "direction",
  ]) {
    if (options[key] !== undefined && options[key] !== "") {
      query.set(key, String(options[key]));
    }
  }
  return `${API_BASE}${path}?${query.toString()}`;
}

export async function getAllComplaints(options = {}) {
  const path = "/complaints/admin/all";
  const requestOptions = options.signal ? { signal: options.signal } : {};
  let response = await apiCall(
    buildComplaintListUrl(path, options),
    requestOptions
  );
  if (response.status === 404) {
    response = await apiCall(
      buildComplaintListUrl("/complaints", options),
      requestOptions
    );
  }
  const data = await handleResponse(response);
  if (!data || !Array.isArray(data.items)) {
    throw new Error("Invalid complaints list response");
  }
  return {
    ...data,
    items: data.items.map((complaint) => ({
      ...complaint,
      title: complaint.title || complaint.subject || "Untitled",
      createdAt: complaint.createdAt || complaint.submittedAt,
    })),
  };
}

export async function getAllComplaintsForExport(options = {}) {
  const limit = 50;
  const firstPage = await getAllComplaints({ ...options, page: 1, limit });
  const items = [...firstPage.items];
  const pageCount = Math.ceil(firstPage.total / limit);

  for (let page = 2; page <= pageCount; page += 1) {
    const result = await getAllComplaints({ ...options, page, limit });
    items.push(...result.items);
  }
  return items;
}

export async function getUnreadComplaints() {
  const response = await apiCall(`${API_BASE}/complaints/admin/unread`);
  return handleResponse(response);
}

export async function getAdminNotifications() {
  const response = await apiCall(`${API_BASE}/complaints/admin/notifications`);
  return handleResponse(response);
}

export async function getUnreadNotificationCount() {
  const response = await apiCall(
    `${API_BASE}/complaints/admin/notifications/count`
  );
  return handleResponse(response);
}

export async function markAllNotificationsRead() {
  const response = await apiCall(
    `${API_BASE}/complaints/admin/notifications/read-all`,
    { method: "PATCH" }
  );
  return handleResponse(response);
}

export async function getStats() {
  const response = await apiCall(`${API_BASE}/complaints/admin/analytics`);
  return handleResponse(response);
}

export async function getComplaintById(id) {
  const routes = [
    `${API_BASE}/complaints/admin/${id}`,
    `${API_BASE}/complaints/${id}`,
    `${API_BASE}/admin/complaints/${id}`,
    `${API_BASE}/complaints/details/${id}`,
  ];
  for (const route of routes) {
    try {
      return await handleResponse(await apiCall(route));
    } catch {
      continue;
    }
  }
  throw new Error("Complaint not found");
}

export async function updateComplaintStatus(id, status, adminRemarks, assignedTo = null) {
  const body = { status };
  if (adminRemarks) body.adminRemarks = adminRemarks;
  if (assignedTo) body.assignedTo = assignedTo;
  const routes = [
    `${API_BASE}/complaints/admin/${id}/status`,
    `${API_BASE}/admin/complaints/${id}/status`,
  ];
  for (const route of routes) {
    try {
      return await handleResponse(
        await apiCall(route, { method: "PUT", body: JSON.stringify(body) })
      );
    } catch {
      continue;
    }
  }
  throw new Error("Failed to update status");
}

export async function updateComplaint(id, updates) {
  if (updates && Object.keys(updates).length === 1 && updates.status) {
    return updateComplaintStatus(id, updates.status);
  }
  const routes = [
    `${API_BASE}/complaints/admin/${id}`,
    `${API_BASE}/admin/complaints/${id}`,
    `${API_BASE}/complaints/${id}`,
  ];
  for (const route of routes) {
    try {
      return await handleResponse(
        await apiCall(route, { method: "PUT", body: JSON.stringify(updates) })
      );
    } catch {
      continue;
    }
  }
  throw new Error("Failed to update complaint");
}

export async function markComplaintAsRead(id) {
  const response = await apiCall(`${API_BASE}/complaints/admin/${id}/read`, {
    method: "PATCH",
  });
  return handleResponse(response);
}

export async function getProfile() {
  return handleResponse(await apiCall(`${API_BASE}/profile`));
}

export async function updateProfile(data) {
  return handleResponse(
    await apiCall(`${API_BASE}/profile`, {
      method: "PUT",
      body: JSON.stringify(data),
    })
  );
}

export async function changePassword(currentPassword, newPassword) {
  return handleResponse(
    await apiCall(`${API_BASE}/auth/change-password`, {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword }),
    })
  );
}

export async function getDepartments() {
  try {
    return await handleResponse(await apiCall(`${API_BASE}/departments`));
  } catch {
    return [];
  }
}

export async function getAllLogs() {
  return handleResponse(await apiCall(`${API_BASE}/admin/logs`));
}

export async function fetchAttachment(path) {
  const response = await apiFetch(new URL(path, window.location.origin));
  if (!response.ok) throw new Error("Unable to fetch attachment");
  return response.blob();
}

export async function logout() {
  return logoutSession();
}

const api = {
  getAllComplaints,
  getUnreadComplaints,
  getStats,
  getComplaintById,
  updateComplaintStatus,
  updateComplaint,
  markComplaintAsRead,
  getProfile,
  updateProfile,
  changePassword,
  getDepartments,
  getAllLogs,
  logout,
};

export default api;
