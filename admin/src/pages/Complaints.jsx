// src/pages/Complaints.jsx - CLEAN VERSION (Excel spacing + print ready)

import React, {
  lazy,
  Suspense,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { useLocation } from "react-router-dom";
import ComplaintFilters from "../components/ComplaintFilters";
import ComplaintTable from "../components/ComplaintTable";
import Loading from "../components/Loading";
import EmptyState from "../components/EmptyState";
import { useToast } from "../hooks/useToast";
import {
  getAllComplaints,
  getAllComplaintsForExport,
  updateComplaintStatus,
  getComplaintById,
} from "../api";
import {
  RiDownloadLine,
  RiPrinterLine,
  RiCloseLine,
  RiFileList3Line,
  RiRefreshLine,
} from "react-icons/ri";
import { exportToExcel, exportToPrint } from "../utils/exportUtils";
import { logActivity, ACTIVITY_TYPES } from "../services/activityLogger";
import PaginationControls from "../components/PaginationControls";

const ComplaintDetails = lazy(() => import("../components/ComplaintDetails"));

const Complaints = () => {
  const location = useLocation();
  const { success, error } = useToast();

  const initialFilters = useMemo(() => {
    if (location.state?.filterStatus) {
      const filterValue = location.state.filterStatus;
      window.history.replaceState({}, document.title);
      return {
        status: filterValue === "all" ? "" : filterValue,
        search: "",
        dateRange: "all",
        priority: "",
      };
    }
    return { status: "", search: "", dateRange: "all", priority: "" };
  }, [location.state]);

  const [complaints, setComplaints] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [listMeta, setListMeta] = useState({
    page: 1,
    limit: 20,
    total: 0,
  });
  const [sortConfig, setSortConfig] = useState({
    key: "submittedAt",
    direction: "desc",
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [filterHighlight, setFilterHighlight] = useState(
    !!location.state?.filterStatus
  );
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const hasLoadedRef = useRef(false);
  const filteredComplaints = complaints;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const fetchComplaints = async () => {
      try {
        if (!hasLoadedRef.current) setIsLoading(true);
        setIsFetching(true);
        const response = await getAllComplaints({
          ...filters,
          page,
          limit: 20,
          sortBy: sortConfig.key,
          direction: sortConfig.direction,
          signal: controller.signal,
        });
        if (!active) return;
        setComplaints(response.items);
        setListMeta(response);
        hasLoadedRef.current = true;
        if (response.page !== page) setPage(response.page);
        setLastUpdated(new Date());
      } catch (err) {
        if (err.name !== "AbortError") {
          console.error("Error fetching complaints:", err);
          error("Failed to fetch complaints from the server.");
          setComplaints([]);
          setListMeta({ page: 1, limit: 20, total: 0 });
        }
      } finally {
        if (active) {
          hasLoadedRef.current = true;
          setIsLoading(false);
          setIsFetching(false);
          setIsRefreshing(false);
        }
      }
    };

    fetchComplaints();
    return () => {
      active = false;
      controller.abort();
    };
  }, [error, filters, page, refreshKey, sortConfig]);

  useEffect(() => {
    const interval = setInterval(() => {
      setRefreshKey((current) => current + 1);
    }, 60000);

    return () => clearInterval(interval);
  }, []);

  const handleFilterChange = useCallback((newFilters) => {
    setFilters((prev) => ({ ...prev, ...newFilters }));
    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    const cleared = { status: "", search: "", dateRange: "all", priority: "" };
    setFilters(cleared);
    setPage(1);
    setFilterHighlight(false);
    success("🔄 Filters cleared!");
  }, [success]);

  const handleSortChange = useCallback((updated) => {
    setSortConfig(updated);
    setPage(1);
  }, []);

  const refreshComplaints = useCallback((showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    setRefreshKey((current) => current + 1);
  }, []);

  const openComplaintDetails = useCallback(
    async (complaintId, editMode = false) => {
      try {
        if (!complaintId) {
          error("⚠️ Invalid complaint ID");
          return;
        }

        const complaintDetails = await getComplaintById(complaintId);

        setSelectedComplaint(complaintDetails);
        setIsEditMode(editMode);
        setIsModalOpen(true);

        logActivity(ACTIVITY_TYPES.COMPLAINT_VIEW, {
          page: "Complaints",
          complaintId,
          complaintTitle:
            complaintDetails?.title || complaintDetails?.subject || "Unknown",
          action: editMode ? "Editing complaint" : "Viewed complaint details",
        });
      } catch (err) {
        console.error("Error loading complaint:", err);
        error("⚠️ Failed to load complaint details.");
      }
    },
    [error]
  );

  const openedDetailsId = useRef(null);
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const complaintId = urlParams.get("id");

    if (!complaintId || openedDetailsId.current === complaintId) return;
    openedDetailsId.current = complaintId;
    openComplaintDetails(complaintId, false);
    urlParams.delete("id");
    const query = urlParams.toString();
    window.history.replaceState(
      {},
      "",
      `${location.pathname}${query ? `?${query}` : ""}`
    );
  }, [location.pathname, location.search, openComplaintDetails]);

  const handleRowClick = useCallback(
    (complaintId) => {
      openComplaintDetails(complaintId, false);
    },
    [openComplaintDetails]
  );

  const handleActionClick = useCallback(
    (action, complaint) => {
      if (!complaint?._id) return;

      if (action === "view") {
        openComplaintDetails(complaint._id, false);
      } else if (action === "edit") {
        openComplaintDetails(complaint._id, true);
      }
    },
    [openComplaintDetails]
  );

  const handleStatusUpdate = useCallback(
    async (complaintId, newStatus, remarks) => {
      try {
        const updateSuccess = await updateComplaintStatus(
          complaintId,
          newStatus,
          remarks
        );

        if (updateSuccess) {
          logActivity(ACTIVITY_TYPES.STATUS_CHANGE, {
            complaintId,
            complaintSubject:
              selectedComplaint?.title ||
              selectedComplaint?.subject ||
              "Unknown",
            previousStatus: selectedComplaint?.status || "Unknown",
            newStatus,
            remarks: remarks || "No remarks provided",
          });

          success(`✅ Complaint updated to ${newStatus}`);
          setIsModalOpen(false);
          setSelectedComplaint(null);
          setIsEditMode(false);

          setRefreshKey((current) => current + 1);
          return true;
        } else {
          error("❌ Failed to update complaint");
          return false;
        }
      } catch (err) {
        console.error("Error updating complaint:", err);
        error("⚠️ Error while updating complaint status.");
        return false;
      }
    },
    [selectedComplaint, success, error]
  );

  const handleComplaintUpdate = useCallback(async () => {
    try {
      setIsModalOpen(false);
      setSelectedComplaint(null);
      setIsEditMode(false);

      setRefreshKey((current) => current + 1);
      success("✅ Complaint updated successfully!");
    } catch (err) {
      console.error("Error refreshing complaints:", err);
      error("⚠️ Failed to refresh complaints list.");
    }
  }, [success, error]);

  const handleCloseModal = useCallback(() => {
    setIsModalOpen(false);
    setSelectedComplaint(null);
    setIsEditMode(false);
  }, []);

  const handleExportExcel = useCallback(async () => {
    try {
      if (!listMeta.total) {
        error("⚠️ No complaints to export");
        return;
      }

      const exportComplaints = await getAllComplaintsForExport({
        ...filters,
        sortBy: sortConfig.key,
        direction: sortConfig.direction,
      });
      const filename = `complaints_${new Date()
        .toISOString()
        .split("T")[0]}.xlsx`;

      await exportToExcel(exportComplaints, filename);

      logActivity(ACTIVITY_TYPES.COMPLAINT_EXPORT, {
        action: "Exported complaints to Excel",
        filename,
        complaintCount: exportComplaints.length,
        filters,
      });

      success(
        `✅ Exported ${exportComplaints.length} complaint${
          exportComplaints.length !== 1 ? "s" : ""
        } to Excel!`
      );
    } catch (err) {
      console.error("Export error:", err);
      error("❌ Failed to export complaints");
    }
  }, [filters, sortConfig, listMeta.total, success, error]);

  const handlePrint = useCallback(async () => {
    try {
      if (!listMeta.total) {
        error("⚠️ No complaints to print");
        return;
      }

      const exportComplaints = await getAllComplaintsForExport({
        ...filters,
        sortBy: sortConfig.key,
        direction: sortConfig.direction,
      });
      exportToPrint(exportComplaints);

      logActivity(ACTIVITY_TYPES.COMPLAINT_EXPORT, {
        action: "Printed complaints",
        complaintCount: exportComplaints.length,
        filters,
      });

      success("📄 Print preview opened");
    } catch (err) {
      console.error("Print error:", err);
      error("❌ Failed to print complaints");
    }
  }, [filters, sortConfig, listMeta.total, success, error]);

  const getEmptyStateType = () => {
    if (filters.search) return "search";
    if (
      filters.status ||
      filters.dateRange !== "all" ||
      (filters.priority && filters.priority !== "")
    )
      return "filter";
    return "complaints";
  };

  const formatLastUpdated = () => {
    if (!lastUpdated) return "Just now";
    const diffMs = Date.now() - lastUpdated.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    if (diffSecs < 60) return `${diffSecs}s ago`;
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  if (isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gray-50 dark:bg-gray-950 p-4">
        <Loading type="table" />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-gray-50 dark:bg-gray-950">
      {/* Main scrollable area */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-6">
          {/* Page Header */}
          <div className="mb-4 sm:mb-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-xl">
                  <RiFileList3Line className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-900 dark:text-white">
                    Manage Complaints
                  </h1>
                  <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                    {listMeta.total} total complaints in the system
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] sm:text-xs text-gray-500 dark:text-gray-400">
                <span>
                  Last updated:{" "}
                  <span className="font-medium text-gray-700 dark:text-gray-300">
                    {formatLastUpdated()}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => refreshComplaints(true)}
                  disabled={isRefreshing || isFetching}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-[11px] sm:text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RiRefreshLine
                    className={`h-3.5 w-3.5 ${
                      isRefreshing ? "animate-spin" : ""
                    }`}
                  />
                  <span>{isRefreshing ? "Refreshing..." : "Refresh now"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="mb-4">
            <ComplaintFilters
              onFilterChange={handleFilterChange}
              initialFilters={filters}
            />
          </div>

          {/* Filter Banner */}
          {filterHighlight && filters.status && (
            <div
              className={`mb-4 border-l-4 p-3 rounded-r-lg ${
                filters.status === "Resolved"
                  ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20"
                  : filters.status === "Pending"
                  ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                  : filters.status === "In Progress"
                  ? "border-amber-500 bg-amber-50 dark:bg-amber-900/20"
                  : "border-red-500 bg-red-50 dark:bg-red-900/20"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-lg flex-shrink-0">
                    {filters.status === "Resolved"
                      ? "✅"
                      : filters.status === "Pending"
                      ? "⏳"
                      : filters.status === "In Progress"
                      ? "🔧"
                      : "❌"}
                  </span>
                  <p className="font-semibold text-sm text-gray-900 dark:text-white">
                    Showing {listMeta.total} {filters.status} complaint
                    {listMeta.total !== 1 ? "s" : ""}
                  </p>
                </div>
                <button
                  onClick={() => setFilterHighlight(false)}
                  className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors flex-shrink-0"
                >
                  <RiCloseLine className="h-4 w-4 text-gray-500" />
                </button>
              </div>
            </div>
          )}

          {/* Table Container */}
          <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
            {/* Table Header */}
            <div className="px-3 sm:px-4 py-3 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white">
                    {filteredComplaints.length}
                  </span>
                  <span className="text-sm text-gray-500 dark:text-gray-400">
                    on this page · {listMeta.total} total
                  </span>
                  {(filters.status ||
                    filters.priority ||
                    filters.search ||
                    filters.dateRange !== "all") && (
                    <span className="text-xs text-gray-400 dark:text-gray-500">
                      (filtered)
                    </span>
                  )}
                </div>
                {filteredComplaints.length > 0 && (
                  <div className="flex gap-2">
                    <button
                      onClick={handleExportExcel}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium text-xs transition-all shadow-sm"
                    >
                      <RiDownloadLine className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Export</span>
                      <span>Excel</span>
                    </button>
                    <button
                      onClick={handlePrint}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-medium text-xs transition-all shadow-sm"
                    >
                      <RiPrinterLine className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Print</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Table Content */}
            {filteredComplaints.length === 0 ? (
              <div className="p-6 sm:p-8">
                <EmptyState
                  type={getEmptyStateType()}
                  searchTerm={filters.search}
                  onAction={handleClearFilters}
                  actionLabel="Clear All Filters"
                />
              </div>
            ) : (
              <ComplaintTable
                complaints={filteredComplaints}
                onRowClick={handleRowClick}
                onActionClick={handleActionClick}
                sortConfig={sortConfig}
                onSortChange={handleSortChange}
              />
            )}
          </div>
          <PaginationControls
            page={listMeta.page}
            limit={listMeta.limit}
            total={listMeta.total}
            onPageChange={setPage}
            disabled={isFetching}
          />
        </div>
      </div>

      {/* Modal */}
      {selectedComplaint && isModalOpen && (
        <Suspense fallback={<Loading />}>
          <ComplaintDetails
            complaint={selectedComplaint}
            isOpen={isModalOpen}
            onClose={handleCloseModal}
            onStatusUpdate={handleStatusUpdate}
            onComplaintUpdate={handleComplaintUpdate}
            isEditMode={isEditMode}
          />
        </Suspense>
      )}
    </div>
  );
};

export default Complaints;
