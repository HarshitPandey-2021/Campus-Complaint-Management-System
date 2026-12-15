// src/hooks/useComplaints.js
import { useState, useEffect } from "react";
import {
  getAllComplaints,
  createComplaint,
} from "../services/complaintService";

export const useComplaints = () => {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchComplaints = async () => {
    setLoading(true);
    try {
      const response = await getAllComplaints({ page: 1, limit: 20 });
      setComplaints(Array.isArray(response?.items) ? response.items : []);
    } catch (err) {
      console.error("Error fetching complaints:", err);
    } finally {
      setLoading(false);
    }
  };

  const addComplaint = async (complaintData) => {
    try {
      await createComplaint(complaintData);
      // Reload from backend so the section auto-refreshes with correct ordering
      await fetchComplaints();
    } catch (err) {
      console.error("Error creating complaint:", err);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  return { complaints, loading, fetchComplaints, addComplaint };
};
