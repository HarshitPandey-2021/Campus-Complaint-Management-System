// Complaint logic

const { ObjectId } = require("mongodb");
const { uploadToCloudinary } = require("../utils/cloudinaryUpload");
const {
  createPrivateAsset,
  getImageAttachmentId,
  getPdfAsset,
} = require("../utils/attachmentAssets");
const { toObjectId } = require("../utils/toObjectId");
const { validateComplaintUploads } = require("../utils/complaintUploadValidation");
const {
  LIST_PROJECTION,
  ComplaintListQueryError,
  parseComplaintListOptions,
  buildComplaintListFilter,
} = require("../utils/complaintPagination");
const {
  buildAnalyticsPipeline,
  buildPublicStatsPipeline,
} = require("../utils/complaintStatsPipelines");
const {
  EMAIL_NOTIFY_STATUSES,
  notifyComplaintStatusChange,
} = require("../utils/emailService");

function getCollections(req) {
  return req.app.locals.collections;
}

function getUnreadAdminFilter(adminId) {
  return {
    $and: [
      {
        $or: [
          { readByAdminIds: { $exists: false } },
          { readByAdminIds: { $nin: [adminId] } },
        ],
      },
      { readByAdmin: { $ne: true } },
    ],
  };
}

function isReadByAdmin(complaint, adminId) {
  if (Array.isArray(complaint.readByAdminIds)) {
    return complaint.readByAdminIds.includes(adminId);
  }
  return complaint.readByAdmin === true;
}

function serializeComplaint(complaint, requester, req) {
  const result = {
    ...complaint,
    title: complaint.title || complaint.subject,
    createdAt: complaint.createdAt || complaint.submittedAt,
  };
  const complaintId = result._id?.toString();
  result.images = (complaint.images || []).map((image, index) =>
    complaintId
      ? `/api/files/image/${complaintId}/${getImageAttachmentId(image, index)}`
      : null
  );
  result.pdfDocument =
    complaintId && (complaint.pdfAttachment || complaint.pdfPublicId || complaint.pdfDocument)
      ? `/api/files/pdf/${complaintId}`
      : null;
  delete result.pdfPublicId;
  delete result.pdfAccessMode;
  delete result.pdfAttachment;
  delete result.legacyAttachments;
  delete result.readByAdminIds;
  if (["admin", "super-admin"].includes(requester?.role)) {
    result.readByAdmin = isReadByAdmin(complaint, requester.userId);
  }
  if (complaint.isAnonymous && requester?.role !== "student") {
    for (const field of [
      "userId",
      "submittedBy",
      "email",
      "name",
      "roll",
      "studentId",
      "user",
      "complainant",
      "complainantName",
      "complainantEmail",
    ]) {
      delete result[field];
    }
  }
  return result;
}

function serializeComplaintListItem(complaint, requester) {
  const id = complaint._id?.toString();
  const sourceImages = Array.isArray(complaint.images) ? complaint.images : [];
  const timeline = Array.isArray(complaint.timeline) ? complaint.timeline : [];
  const latestTimelineItem = timeline[timeline.length - 1];
  const isAdmin = ["admin", "super-admin"].includes(requester?.role);
  const isAnonymous = complaint.isAnonymous === true;
  const hasPdf = Boolean(
    complaint.pdfAttachment || complaint.pdfPublicId || complaint.pdfDocument
  );
  const imagePreview =
    id && sourceImages.length > 0
      ? `/api/files/image/${id}/${getImageAttachmentId(sourceImages[0], 0)}`
      : null;

  const item = {
    _id: complaint._id,
    id,
    complaintId: complaint.complaintId,
    title: complaint.title || complaint.subject || "Untitled",
    subject: complaint.subject || complaint.title || "Untitled",
    category: complaint.category || complaint.department || "General",
    department: complaint.department,
    location: complaint.location || "",
    priority: complaint.priority || "Medium",
    status: complaint.status || "Pending",
    submittedAt: complaint.submittedAt || complaint.createdAt || null,
    createdAt: complaint.createdAt || complaint.submittedAt || null,
    updatedAt: complaint.updatedAt || null,
    assignedTo:
      typeof complaint.assignedTo === "object"
        ? complaint.assignedTo?.name || null
        : complaint.assignedTo || null,
    isAnonymous,
    images: imagePreview ? [imagePreview] : [],
    imageCount: sourceImages.length,
    hasPdf,
    pdfDocument: id && hasPdf ? `/api/files/pdf/${id}` : null,
    timeline: {
      count: timeline.length,
      latestStatus: latestTimelineItem?.status || null,
      latestAt: latestTimelineItem?.timestamp || null,
    },
  };

  if (isAdmin && !isAnonymous && typeof complaint.submittedBy === "string") {
    item.submittedBy = complaint.submittedBy;
  }
  if (typeof complaint.adminRemarks === "string" && complaint.adminRemarks) {
    item.adminRemarks = complaint.adminRemarks.slice(0, 500);
  }

  return item;
}

async function getPaginatedComplaints(req, res, { mine = false } = {}) {
  try {
    const { Complaints } = getCollections(req);
    const options = parseComplaintListOptions(req.query || {});
    const query = buildComplaintListFilter(options.filters, req.user, { mine });
    const total = await Complaints.countDocuments(query);
    const totalPages = Math.max(1, Math.ceil(total / options.limit));
    const page = Math.min(options.requestedPage, totalPages);
    const items = await Complaints.find(query, { projection: LIST_PROJECTION })
      .sort(options.sort)
      .skip((page - 1) * options.limit)
      .limit(options.limit)
      .toArray();
    const serializedItems = items.map((complaint) =>
      serializeComplaintListItem(complaint, req.user)
    );

    res.json({
      items: serializedItems,
      page,
      limit: options.limit,
      timeline: serializedItems.map(({ id, timeline }) => ({ id, ...timeline })),
      images: serializedItems.map(({ id, imageCount }) => ({
        id,
        count: imageCount,
      })),
      total,
    });
  } catch (error) {
    if (error instanceof ComplaintListQueryError) {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error fetching complaints:", error.name || "Error");
    return res.status(500).json({ message: "Internal server error" });
  }
}

function getSubmittedImageId(value, complaintId) {
  if (typeof value !== "string") return null;
  let pathname;
  try {
    pathname = new URL(value, "http://ccms.invalid").pathname;
  } catch {
    return null;
  }
  const prefix = `/api/files/image/${complaintId}/`;
  if (!pathname.startsWith(prefix)) return null;
  const attachmentId = pathname.slice(prefix.length);
  return /^[\w-]{1,80}$/.test(attachmentId) ? attachmentId : null;
}

function getPdfReference(complaint) {
  return (
    complaint.pdfAttachment ||
    (complaint.pdfDocument || complaint.pdfPublicId
      ? {
          pdfDocument: complaint.pdfDocument || null,
          pdfPublicId: complaint.pdfPublicId || null,
          pdfAccessMode: complaint.pdfAccessMode || null,
        }
      : null)
  );
}

function isValidImageBuffer(buffer) {
  if (!Buffer.isBuffer(buffer)) return false;
  return (
    (buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
    (buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff) ||
    (buffer.length >= 6 &&
      ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))) ||
    (buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP")
  );
}

function isValidPdfBuffer(buffer) {
  return Buffer.isBuffer(buffer) && buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

async function nextComplaintId(Counters) {
  const result = await Counters.findOneAndUpdate(
    { _id: "complaintId" },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after" }
  );
  const counter =
    result?.value && typeof result.value === "object" ? result.value : result;
  return `CMP${String(counter.value).padStart(5, "0")}`;
}

// Create complaint
async function createComplaint(req, res) {
  try {
    const uploadError = validateComplaintUploads(req.files, 0, true);
    if (uploadError) return res.status(400).json({ message: uploadError });

    const { subject, description, category, location, priority, isAnonymous } =
      req.body || {};

    if (
      typeof subject !== "string" ||
      typeof description !== "string" ||
      typeof category !== "string" ||
      typeof location !== "string" ||
      subject.trim().length < 5 ||
      subject.length > 200 ||
      description.trim().length < 20 ||
      description.length > 10000 ||
      !category.trim() ||
      category.length > 100 ||
      location.trim().length < 3 ||
      location.length > 200 ||
      (typeof priority !== "undefined" &&
        !["Low", "Medium", "High"].includes(priority)) ||
      (typeof isAnonymous !== "undefined" &&
        ![true, false, "true", "false"].includes(isAnonymous))
    ) {
      return res
        .status(400)
        .json({ message: "Invalid complaint fields" });
    }

    const { Users, Complaints, Counters } = getCollections(req);
    const userId = req.user.userId;
    const user = await Users.findOne({ _id: toObjectId(ObjectId, userId) });
    if (!user) return res.status(404).json({ message: "User not found" });

    const images = [];
    if (req.files && req.files["images"]) {
      for (const file of req.files["images"]) {
        if (!isValidImageBuffer(file.buffer)) {
          return res.status(400).json({ message: "Invalid image file content" });
        }
        const result = await uploadToCloudinary(file.buffer, {
          folder: "campus-complaints/images",
          resource_type: "image",
          type: "authenticated",
          access_mode: "authenticated",
          transformation: {
            width: 1200,
            quality: "auto",
            crop: "limit",
          },
        });
        images.push(createPrivateAsset(result, "image"));
      }
    }

    let pdfAttachment = null;

    if (req.files && req.files["pdfDocument"] && req.files["pdfDocument"][0]) {
      const pdfFile = req.files["pdfDocument"][0];
      if (!isValidPdfBuffer(pdfFile.buffer)) {
        return res.status(400).json({ message: "Invalid PDF file content" });
      }
      const result = await uploadToCloudinary(pdfFile.buffer, {
        folder: "campus-complaints/documents",
        resource_type: "raw",
        format: "pdf",
        type: "authenticated",
        access_mode: "authenticated",
      });

      pdfAttachment = createPrivateAsset(result, "raw");
    }

    const complaintId = await nextComplaintId(Counters);

    const now = new Date();
    const complaint = {
      complaintId,
      userId,
      submittedBy: user.name,
      email: user.email,
      subject,
      title: subject,
      description,
      category,
      location,
      priority: priority || "Medium",
      images,
      pdfDocument: null,
      pdfAttachment,
      status: "Pending",
      assignedTo: null,
      adminRemarks: "",
      isAnonymous:
        isAnonymous === "true" || isAnonymous === true ? true : false,
      submittedAt: now,
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
      readByAdmin: false,
      readByAdminIds: [],
      readAt: null,
      timeline: [
        {
          status: "Pending",
          timestamp: now,
          message: "Complaint submitted",
        },
      ],
    };

    const r = await Complaints.insertOne(complaint);

    res.status(201).json({
      id: r.insertedId,
      complaintId: complaint.complaintId,
      message: "Complaint submitted successfully",
      complaint: serializeComplaint(
        { ...complaint, _id: r.insertedId, id: r.insertedId },
        req.user,
        req
      ),
    });
  } catch (e) {
    console.error("Error submitting complaint:", e.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// Get my complaints
async function getUserComplaints(req, res) {
  return getPaginatedComplaints(req, res, { mine: true });
}

// Get complaint by id
async function getComplaintById(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid complaint ID" });
    }

    const complaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
    });
    if (!complaint) {
      return res.status(404).json({ message: "Not found" });
    }

    const isAdmin = ["admin", "super-admin"].includes(req.user.role);
    if (!isAdmin && String(complaint.userId) !== req.user.userId) {
      return res.status(403).json({ message: "Access denied" });
    }

    let effectiveComplaint = complaint;
    if (isAdmin && !isReadByAdmin(complaint, req.user.userId)) {
      const now = new Date();
      await Complaints.updateOne(
        {
          _id: toObjectId(ObjectId, id),
          ...getUnreadAdminFilter(req.user.userId),
        },
        {
          $addToSet: { readByAdminIds: req.user.userId },
          $set: { readAt: now },
        }
      );
      effectiveComplaint = {
        ...complaint,
        readByAdminIds: [...(complaint.readByAdminIds || []), req.user.userId],
        readByAdmin: true,
        readAt: now,
      };
    }

    res.json(serializeComplaint(effectiveComplaint, req.user, req));
  } catch {
    res.status(500).json({ message: "Internal server error" });
  }
}

// Update complaint
async function updateComplaint(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid ID" });
    }

    const complaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
    });
    if (!complaint) {
      return res.status(404).json({ message: "Not found" });
    }

    const isAdmin = ["admin", "super-admin"].includes(req.user.role);
    if (!isAdmin) {
      if (String(complaint.userId) !== req.user.userId) {
        return res.status(403).json({ message: "Not allowed to edit" });
      }

      if (complaint.status !== "Pending") {
        return res
          .status(403)
          .json({ message: "Cannot edit non-pending complaint" });
      }

      if (complaint.assignedTo) {
        return res
          .status(403)
          .json({ message: "Cannot edit assigned complaint" });
      }
    }

    const updateFields = { updatedAt: new Date() };
    const body = req.body || {};
    const hasField = (field) =>
      Object.prototype.hasOwnProperty.call(body, field);
    const { subject, description, category, priority, location, isAnonymous } =
      body;

    if (hasField("subject")) {
      if (typeof subject !== "string" || !subject.trim() || subject.length > 200) {
        return res.status(400).json({ message: "Invalid subject" });
      }
      updateFields.subject = subject.trim();
      updateFields.title = subject.trim();
    }
    if (hasField("description")) {
      if (
        typeof description !== "string" ||
        !description.trim() ||
        description.length > 10000
      ) {
        return res.status(400).json({ message: "Invalid description" });
      }
      updateFields.description = description.trim();
    }
    if (hasField("category")) {
      if (typeof category !== "string" || !category.trim() || category.length > 100) {
        return res.status(400).json({ message: "Invalid category" });
      }
      updateFields.category = category.trim();
    }
    if (hasField("priority")) {
      if (!["Low", "Medium", "High"].includes(priority)) {
        return res.status(400).json({ message: "Invalid priority" });
      }
      updateFields.priority = priority;
    }
    if (hasField("location")) {
      if (typeof location !== "string" || !location.trim() || location.length > 200) {
        return res.status(400).json({ message: "Invalid location" });
      }
      updateFields.location = location.trim();
    }
    if (hasField("isAnonymous")) {
      if (![true, false, "true", "false"].includes(isAnonymous)) {
        return res.status(400).json({ message: "Invalid anonymity setting" });
      }
      updateFields.isAnonymous = isAnonymous === "true" || isAnonymous === true;
    }

    const imagesField = hasField("existingImages[]")
      ? "existingImages[]"
      : "existingImages";
    const hasExistingImages = hasField(imagesField);
    const currentImages = Array.isArray(complaint.images)
      ? [...complaint.images]
      : [];
    let retainedImages = currentImages;
    if (hasExistingImages) {
      const submittedImages = body[imagesField];
      let requestedImages;
      if (Array.isArray(submittedImages)) {
        requestedImages = submittedImages;
      } else if (typeof submittedImages === "string") {
        try {
          const parsed = JSON.parse(submittedImages);
          requestedImages = Array.isArray(parsed) ? parsed : [submittedImages];
        } catch {
          requestedImages = submittedImages ? [submittedImages] : [];
        }
      } else {
        return res.status(400).json({ message: "Invalid attachment list" });
      }
      const currentImagesById = new Map(
        currentImages.map((image, index) => [
          getImageAttachmentId(image, index),
          image,
        ])
      );
      const requestedIds = requestedImages.map((value) =>
        getSubmittedImageId(value, id)
      );
      if (
        requestedIds.some(
          (imageId) => !imageId || !currentImagesById.has(imageId)
        ) ||
        new Set(requestedIds).size !== requestedIds.length
      ) {
        return res.status(400).json({ message: "Invalid attachment reference" });
      }
      retainedImages = requestedIds.map((imageId) => currentImagesById.get(imageId));
    }

    const uploadError = validateComplaintUploads(
      req.files,
      retainedImages.length,
      hasExistingImages || Boolean(req.files?.images?.length)
    );
    if (uploadError) return res.status(400).json({ message: uploadError });

    const newImages = [];
    if (req.files && req.files["images"]) {
      for (const file of req.files["images"]) {
        if (!isValidImageBuffer(file.buffer)) {
          return res.status(400).json({ message: "Invalid image file content" });
        }
        const result = await uploadToCloudinary(file.buffer, {
          folder: "campus-complaints/images",
          resource_type: "image",
          type: "authenticated",
          access_mode: "authenticated",
          transformation: {
            width: 1200,
            quality: "auto",
            crop: "limit",
          },
        });
        newImages.push(createPrivateAsset(result, "image"));
      }
    }
    if (hasExistingImages || newImages.length) {
      updateFields.images = [...retainedImages, ...newImages];
    }

    const archivedAttachments = [];
    if (hasExistingImages) {
      const retainedIds = new Set(
        retainedImages.map((image, index) => getImageAttachmentId(image, index))
      );
      currentImages.forEach((image, index) => {
        if (!retainedIds.has(getImageAttachmentId(image, index))) {
          archivedAttachments.push({
            kind: "image",
            reference: image,
            archivedAt: new Date(),
          });
        }
      });
    }

    const newPdf = req.files?.["pdfDocument"]?.[0];
    if (newPdf) {
      if (!isValidPdfBuffer(newPdf.buffer)) {
        return res.status(400).json({ message: "Invalid PDF file content" });
      }
      const result = await uploadToCloudinary(newPdf.buffer, {
        folder: "campus-complaints/documents",
        resource_type: "raw",
        format: "pdf",
        type: "authenticated",
        access_mode: "authenticated",
      });
      archivedAttachments.push(
        ...(getPdfReference(complaint)
          ? [{ kind: "pdf", reference: getPdfReference(complaint), archivedAt: new Date() }]
          : [])
      );
      updateFields.pdfDocument = null;
      updateFields.pdfPublicId = null;
      updateFields.pdfAccessMode = null;
      updateFields.pdfAttachment = createPrivateAsset(result, "raw");
    } else if (body.removePdf === "true" || body.removePdf === true) {
      archivedAttachments.push(
        ...(getPdfReference(complaint)
          ? [{ kind: "pdf", reference: getPdfReference(complaint), archivedAt: new Date() }]
          : [])
      );
      updateFields.pdfDocument = null;
      updateFields.pdfPublicId = null;
      updateFields.pdfAccessMode = null;
      updateFields.pdfAttachment = null;
    }

    const updateOperation = { $set: updateFields };
    if (archivedAttachments.length) {
      updateOperation.$push = {
        legacyAttachments: { $each: archivedAttachments },
      };
    }
    const update = await Complaints.updateOne(
      { _id: toObjectId(ObjectId, id) },
      updateOperation,
    );

    if (!update.matchedCount) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    const updatedComplaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
    });

    res.json({
      message: "Complaint updated successfully",
      complaint: serializeComplaint(updatedComplaint, req.user, req),
    });
  } catch (e) {
    console.error("Update error:", e.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// List complaints
async function listComplaints(req, res) {
  return getPaginatedComplaints(req, res);
}

// Admin list all
async function getAllComplaints(req, res) {
  return getPaginatedComplaints(req, res);
}

// Admin unread list
async function getUnreadComplaints(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const unread = await Complaints.find(getUnreadAdminFilter(req.user.userId))
      .sort({ submittedAt: -1 })
      .limit(10)
      .toArray();

    const transformed = unread.map((c) => serializeComplaint(c, req.user, req));

    res.json(transformed);
  } catch (error) {
    console.error("Unread complaints error:", error.name);
    res.status(500).json({ message: "Failed to fetch unread complaints" });
  }
}

async function getAdminNotifications(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const unreadFilter = getUnreadAdminFilter(req.user.userId);
    const [notifications, unreadCount] = await Promise.all([
      Complaints.find()
        .sort({ submittedAt: -1 })
        .limit(10)
        .toArray(),
      Complaints.countDocuments(unreadFilter),
    ]);

    res.json({
      notifications: notifications.map((complaint) =>
        serializeComplaint(complaint, req.user, req)
      ),
      unreadCount,
    });
  } catch (error) {
    console.error("Admin notifications error:", error.name);
    res.status(500).json({ message: "Failed to fetch notifications" });
  }
}

async function getUnreadNotificationCount(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const count = await Complaints.countDocuments(
      getUnreadAdminFilter(req.user.userId)
    );
    res.json({ count });
  } catch (error) {
    console.error("Unread notification count error:", {
      name: error.name || "Error",
      code: error.code || null,
      codeName: error.codeName || null,
    });
    res.status(500).json({ message: "Failed to fetch notification count" });
  }
}

// Admin mark read
async function markComplaintRead(req, res) {
  try {
    const { Complaints, AdminLogs } = getCollections(req);
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid complaint ID" });
    }

    const result = await Complaints.updateOne(
      {
        _id: toObjectId(ObjectId, id),
        ...getUnreadAdminFilter(req.user.userId),
      },
      {
        $addToSet: { readByAdminIds: req.user.userId },
        $set: {
          readAt: new Date(),
        },
      },
    );

    if (!result.matchedCount) {
      const complaint = await Complaints.findOne({
        _id: toObjectId(ObjectId, id),
      });
      if (!complaint) return res.status(404).json({ message: "Complaint not found" });
      return res.json({ message: "Marked as read" });
    }

    await AdminLogs.insertOne({
      adminId: req.user.userId,
      action: "MARK_COMPLAINT_READ",
      complaintId: id,
      timestamp: new Date(),
    });

    res.json({ message: "Marked as read" });
  } catch (error) {
    console.error("Error marking as read:", error.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

async function markAllNotificationsRead(req, res) {
  try {
    const { Complaints, AdminLogs } = getCollections(req);
    const result = await Complaints.updateMany(
      getUnreadAdminFilter(req.user.userId),
      {
        $addToSet: { readByAdminIds: req.user.userId },
        $set: { readAt: new Date() },
      }
    );

    if (result.modifiedCount > 0) {
      await AdminLogs.insertOne({
        adminId: req.user.userId,
        action: "MARK_ALL_COMPLAINTS_READ",
        count: result.modifiedCount,
        timestamp: new Date(),
      });
    }

    res.json({ updatedCount: result.modifiedCount });
  } catch (error) {
    console.error("Error marking notifications as read:", error.name);
    res.status(500).json({ message: "Unable to mark notifications as read" });
  }
}

async function unmaskAnonymousIdentity(req, res) {
  try {
    const { Complaints, AdminLogs } = getCollections(req);
    const { id } = req.params;
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid complaint ID" });
    }
    if (reason.length < 10 || reason.length > 500) {
      return res
        .status(400)
        .json({ message: "Reason must be between 10 and 500 characters" });
    }

    const complaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
      isAnonymous: true,
    });
    if (!complaint) {
      return res.status(404).json({ message: "Anonymous complaint not found" });
    }

    await AdminLogs.insertOne({
      adminId: req.user.userId,
      action: "UNMASK_ANONYMOUS_COMPLAINT",
      complaintId: complaint.complaintId,
      reason,
      timestamp: new Date(),
    });

    return res.json({
      complaintId: complaint.complaintId,
      identity: {
        name: complaint.submittedBy,
        email: complaint.email,
        userId: complaint.userId,
      },
    });
  } catch (error) {
    console.error("Anonymous identity unmask failed:", error.name);
    return res.status(500).json({ message: "Unable to retrieve identity" });
  }
}

// Admin update status
async function updateComplaintStatus(req, res) {
  try {
    const { Complaints, AdminLogs } = getCollections(req);
    const { id } = req.params;
    const { status, adminRemarks, assignedTo } = req.body || {};

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid ID" });
    }

    const existingComplaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
    });

    if (!existingComplaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    const allowedStatuses = ["Pending", "In Progress", "Resolved", "Rejected"];
    if (
      typeof status !== "undefined" &&
      status !== existingComplaint.status &&
      !allowedStatuses.includes(status)
    ) {
      return res.status(400).json({ message: "Invalid complaint status" });
    }
    if (
      typeof adminRemarks !== "undefined" &&
      (typeof adminRemarks !== "string" || adminRemarks.length > 2000)
    ) {
      return res.status(400).json({ message: "Invalid admin remarks" });
    }
    if (
      typeof assignedTo !== "undefined" &&
      assignedTo !== null &&
      (typeof assignedTo !== "string" || assignedTo.length > 200)
    ) {
      return res.status(400).json({ message: "Invalid assignee" });
    }

    const updateFields = { updatedAt: new Date() };
    const updateOperation = { $set: updateFields };

    if (status && status !== existingComplaint.status) {
      updateFields.status = status;
      if (status === "Resolved") {
        updateFields.resolvedAt = new Date();
      } else {
        updateFields.resolvedAt = null;
      }
      updateOperation.$push = {
        timeline: {
          status,
          timestamp: new Date(),
          message: `Status changed to ${status}`,
        },
      };
    }

    if (typeof adminRemarks !== "undefined") {
      updateFields.adminRemarks = adminRemarks;
    }
    if (typeof assignedTo !== "undefined") {
      updateFields.assignedTo = assignedTo;
    }

    const result = await Complaints.updateOne(
      { _id: toObjectId(ObjectId, id) },
      updateOperation
    );

    if (!result.matchedCount) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    await AdminLogs.insertOne({
      adminId: req.user.userId,
      action: "UPDATE_COMPLAINT_STATUS",
      complaintId: id,
      details: { status, adminRemarks, assignedTo },
      timestamp: new Date(),
    });

    const nextStatus = status || existingComplaint.status;
    const statusChanged = status && status !== existingComplaint.status;

    if (statusChanged && EMAIL_NOTIFY_STATUSES.includes(nextStatus)) {
      notifyComplaintStatusChange(
        { ...existingComplaint, ...updateFields, status: nextStatus },
        nextStatus
      );
    }

    res.json({ message: "Complaint status updated" });
  } catch (e) {
    console.error("Complaint status update failed:", e.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// Admin assign
async function assignComplaint(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const { id } = req.params;
    const { assignedTo } = req.body || {};

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid ID" });
    }
    if (typeof assignedTo !== "string" || !assignedTo.trim()) {
      return res.status(400).json({ message: "Assignee is required" });
    }

    const existingComplaint = await Complaints.findOne({
      _id: toObjectId(ObjectId, id),
    });
    if (!existingComplaint) {
      return res.status(404).json({ message: "Complaint not found" });
    }

    const now = new Date();
    const nextStatus = "In Progress";
    await Complaints.updateOne(
      { _id: toObjectId(ObjectId, id) },
      {
        $set: {
          assignedTo: assignedTo.trim(),
          status: nextStatus,
          updatedAt: now,
        },
        $push: {
          timeline: {
            status: nextStatus,
            timestamp: now,
            message: `Assigned to ${assignedTo.trim()}`,
          },
        },
      }
    );

    if (existingComplaint.status !== nextStatus) {
      notifyComplaintStatusChange(
        {
          ...existingComplaint,
          assignedTo: assignedTo.trim(),
          status: nextStatus,
          updatedAt: now,
          adminRemarks: existingComplaint.adminRemarks || `Assigned to ${assignedTo.trim()}`,
        },
        nextStatus
      );
    }

    res.json({ message: "Complaint assigned successfully" });
  } catch (error) {
    console.error("Complaint assignment failed:", error.name);
    res.status(500).json({ message: "Internal server error" });
  }
}

// Admin analytics
async function getAnalytics(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const [result = {}] = await Complaints.aggregate(
      buildAnalyticsPipeline()
    ).toArray();
    const [stats = {}] = result.stats || [];
    const statsSummary = {
      total: stats.total || 0,
      pending: stats.pending || 0,
      inProgress: stats.inProgress || 0,
      resolved: stats.resolved || 0,
      rejected: stats.rejected || 0,
    };
    const categoryStats = result.categories || [];
    const priorityStats = result.priorities || [];

    const byPriority = {};
    priorityStats.forEach((p) => {
      const key = p._id || "UNKNOWN";
      byPriority[key] = p.count || 0;
    });

    const [resolution = { avgHours: 0, count: 0 }] = result.resolution || [];

    res.json({
      stats: statsSummary,
      categories: categoryStats,
      byCategory: null,
      categoryStats,
      byPriority,
      priorities: priorityStats,
      avgResolutionTime: resolution.avgHours || 0,
      resolutionCount: resolution.count || 0,
    });
  } catch (e) {
    console.error("Analytics error:", e.name || "Error");
    res.status(500).json({ message: "Failed to fetch analytics" });
  }
}

// Public stats
async function getPublicStats(req, res) {
  try {
    const { Complaints } = getCollections(req);
    const [stats = {}] = await Complaints.aggregate(
      buildPublicStatsPipeline()
    ).toArray();
    const totalResolved = stats.totalResolved || 0;
    const totalComplaints = stats.totalComplaints || 0;
    const avgResponseHours = stats.resolutionCount
      ? Math.max(1, Math.round(stats.avgResolutionHours || 0))
      : 0;
    const satisfactionRate = totalComplaints
      ? Math.round((totalResolved / totalComplaints) * 100)
      : 0;

    if (process.env.NODE_ENV !== "production") {
      console.log("Landing stats:", {
        totalResolved,
        avgResponseHours,
        satisfactionRate,
      });
    }

    res.status(200).json({
      totalResolved,
      avgResponseTime: `${avgResponseHours} Hrs`,
      satisfactionRate,
    });
  } catch (error) {
    console.error("Error fetching landing stats:", error.name || "Error");
    res.status(500).json({
      message: "Failed to fetch stats",
    });
  }
}

module.exports = {
  createComplaint,
  getUserComplaints,
  getComplaintById,
  updateComplaint,
  listComplaints,
  getAllComplaints,
  getUnreadComplaints,
  getAdminNotifications,
  getUnreadNotificationCount,
  markComplaintRead,
  markAllNotificationsRead,
  unmaskAnonymousIdentity,
  updateComplaintStatus,
  assignComplaint,
  getAnalytics,
  getPublicStats,
};
