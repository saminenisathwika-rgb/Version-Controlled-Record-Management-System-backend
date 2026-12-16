const mongoose = require('mongoose');
const Record = require('../models/Record');
const RecordVersion = require('../models/RecordVersion');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const FIELDS = ['title', 'description', 'category'];

const checkId = (id) => {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Invalid record id', 400);
};

// Shape a version for API output, flagging latest vs historical
const formatVersion = (v, latestVersion, extra = {}) => ({
  recordId: v.record,
  versionNumber: v.versionNumber,
  title: v.title,
  description: v.description,
  category: v.category,
  changeNote: v.changeNote,
  createdBy: v.createdBy,
  timestamp: v.createdAt,
  isLatest: v.versionNumber === latestVersion,
  editable: v.versionNumber === latestVersion, // only latest is editable
  ...extra,
});

const getRecordOr404 = async (id) => {
  checkId(id);
  const record = await Record.findById(id);
  if (!record) throw new AppError('Record not found', 404);
  return record;
};

/* POST /api/records  (EDITOR) -> creates record + version 1 */
exports.createRecord = asyncHandler(async (req, res) => {
  const { title, description, category, changeNote } = req.body;
  if (!title || !title.toString().trim()) throw new AppError('title is required', 400);

  const record = await Record.create({ latestVersion: 1, createdBy: req.user._id });
  try {
    const v1 = await RecordVersion.create({
      record: record._id,
      versionNumber: 1,
      title,
      description,
      category,
      changeNote: changeNote || 'Initial version',
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, record: formatVersion(v1, 1, { totalVersions: 1 }) });
  } catch (err) {
    await Record.deleteOne({ _id: record._id }); // roll back orphan record
    throw err;
  }
});

/* GET /api/records  (EDITOR, VIEWER) -> list with latest version of each record */
exports.listRecords = asyncHandler(async (req, res) => {
  const records = await Record.find().sort({ updatedAt: -1 });
  if (!records.length) return res.json({ success: true, count: 0, records: [] });

  const versions = await RecordVersion.find({
    $or: records.map((r) => ({ record: r._id, versionNumber: r.latestVersion })),
  });
  const map = new Map(versions.map((v) => [v.record.toString(), v]));

  const data = records
    .map((r) => {
      const v = map.get(r._id.toString());
      return v ? formatVersion(v, r.latestVersion, { totalVersions: r.latestVersion }) : null;
    })
    .filter(Boolean);

  res.json({ success: true, count: data.length, records: data });
});

/* GET /api/records/:id  -> latest version */
exports.getRecord = asyncHandler(async (req, res) => {
  const record = await getRecordOr404(req.params.id);
  const latest = await RecordVersion.findOne({ record: record._id, versionNumber: record.latestVersion });
  if (!latest) throw new AppError('Latest version missing in database', 500);
  res.json({ success: true, record: formatVersion(latest, record.latestVersion, { totalVersions: record.latestVersion }) });
});

/* PUT /api/records/:id  (EDITOR) -> creates a NEW version (never edits an old one) */
exports.updateRecord = asyncHandler(async (req, res) => {
  const record = await getRecordOr404(req.params.id);

  // Optional optimistic check: client says which version it was editing
  if (req.body.baseVersion !== undefined && Number(req.body.baseVersion) !== record.latestVersion) {
    throw new AppError(
      `Version ${req.body.baseVersion} is not the latest (latest is ${record.latestVersion}). Only the latest version can be edited.`,
      409
    );
  }

  const latest = await RecordVersion.findOne({ record: record._id, versionNumber: record.latestVersion });
  if (!latest) throw new AppError('Latest version missing in database', 500);

  const next = {};
  let changed = false;
  FIELDS.forEach((f) => {
    const incoming = req.body[f];
    if (incoming !== undefined && incoming.toString().trim() !== (latest[f] || '')) changed = true;
    next[f] = incoming !== undefined ? incoming : latest[f];
  });
  if (!next.title || !next.title.toString().trim()) throw new AppError('title cannot be empty', 400);
  if (!changed) throw new AppError('No changes detected. A new version is created only when data changes.', 400);

  const newNumber = record.latestVersion + 1;
  let created;
  try {
    // unique index (record + versionNumber) makes concurrent updates safe
    created = await RecordVersion.create({
      record: record._id,
      versionNumber: newNumber,
      ...next,
      changeNote: req.body.changeNote || '',
      createdBy: req.user._id,
    });
  } catch (err) {
    if (err.code === 11000) throw new AppError('Record was updated by someone else. Please reload and retry.', 409);
    throw err;
  }

  const moved = await Record.findOneAndUpdate(
    { _id: record._id, latestVersion: record.latestVersion },
    { latestVersion: newNumber },
    { new: true }
  );
  if (!moved) throw new AppError('Record was updated by someone else. Please reload and retry.', 409);

  res.json({
    success: true,
    message: `Version ${newNumber} created. Version ${newNumber - 1} is now read-only.`,
    record: formatVersion(created, newNumber, { totalVersions: newNumber }),
  });
});

/* GET /api/records/:id/versions  -> full history, ordered oldest -> newest */
exports.getVersionHistory = asyncHandler(async (req, res) => {
  const record = await getRecordOr404(req.params.id);
  const versions = await RecordVersion.find({ record: record._id }).sort({ versionNumber: 1 });
  res.json({
    success: true,
    recordId: record._id,
    latestVersion: record.latestVersion,
    count: versions.length,
    versions: versions.map((v) => formatVersion(v, record.latestVersion)),
  });
});

/* GET /api/records/:id/versions/:versionNumber  -> one specific version */
exports.getVersion = asyncHandler(async (req, res) => {
  const record = await getRecordOr404(req.params.id);
  const num = Number(req.params.versionNumber);
  if (!Number.isInteger(num) || num < 1) throw new AppError('Invalid version number', 400);

  const v = await RecordVersion.findOne({ record: record._id, versionNumber: num });
  if (!v) throw new AppError('Version not found', 404);
  res.json({ success: true, version: formatVersion(v, record.latestVersion) });
});

/* PUT/PATCH/DELETE /api/records/:id/versions/:versionNumber (EDITOR)
 * Direct modification of a stored version is never allowed.
 * Old version -> 403 read-only. Latest version -> told to use PUT /api/records/:id
 * (which creates a new version instead of overwriting). */
exports.rejectVersionMutation = asyncHandler(async (req, res) => {
  const record = await getRecordOr404(req.params.id);
  const num = Number(req.params.versionNumber);

  if (num === record.latestVersion && req.method !== 'DELETE') {
    throw new AppError(
      'Stored versions cannot be overwritten. Use PUT /api/records/:id to create a new version.',
      405
    );
  }
  throw new AppError(
    num === record.latestVersion
      ? 'Versions cannot be deleted.'
      : `Version ${num} is read-only. Only the latest version (v${record.latestVersion}) can be edited.`,
    403
  );
});
