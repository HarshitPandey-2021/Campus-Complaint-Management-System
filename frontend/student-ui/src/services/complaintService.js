// src/services/complaintService.js
import api from "./api";

export const getAllComplaints = async (options = {}) => {
  const { data } = await api.get("/complaints", {
    params: {
      page: options.page || 1,
      limit: options.limit || 20,
    },
  });
  return data;
};

export const getComplaintById = async (id) => {
  const { data } = await api.get(`/complaints/${id}`);
  return data;
};

export const createComplaint = async (complaintData) => {
  const { data } = await api.post("/complaints", complaintData);
  return data;
};

export const updateComplaintStatus = async (id, status) => {
  const { data } = await api.patch(`/complaints/${id}`, { status });
  return data;
};
