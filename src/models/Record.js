const mongoose = require('mongoose');

/**
 * Record = the "parent" document. It only tracks which version is the latest.
 * The actual content of every version lives in the RecordVersion collection.
 */
const recordSchema = new mongoose.Schema(
  {
    latestVersion: { type: Number, required: true, default: 1, min: 1 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Record', recordSchema);
