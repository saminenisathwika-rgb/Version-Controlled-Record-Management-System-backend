const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

const versionSchema = new mongoose.Schema(
  {
    record: { type: mongoose.Schema.Types.ObjectId, ref: 'Record', required: true, index: true },
    versionNumber: { type: Number, required: true, min: 1 },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    category: { type: String, default: 'General', trim: true },
    changeNote: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } } // version timestamp = createdAt
);

// One version number per record - also protects against concurrent updates
versionSchema.index({ record: 1, versionNumber: 1 }, { unique: true });

/* ---------------- IMMUTABILITY (enforced at the model level) ----------------
 * A version document can only be inserted. Any attempt to modify or delete it
 * is rejected, regardless of which API / code path tries to do so.
 */
const IMMUTABLE_MSG = 'Record versions are immutable and cannot be modified or deleted';

versionSchema.pre('save', function (next) {
  if (!this.isNew) return next(new AppError(IMMUTABLE_MSG, 403));
  next();
});

versionSchema.pre(
  [
    'updateOne',
    'updateMany',
    'findOneAndUpdate',
    'findOneAndReplace',
    'replaceOne',
    'deleteOne',
    'deleteMany',
    'findOneAndDelete',
  ],
  { document: false, query: true },
  function (next) {
    next(new AppError(IMMUTABLE_MSG, 403));
  }
);

versionSchema.pre('deleteOne', { document: true, query: false }, function (next) {
  next(new AppError(IMMUTABLE_MSG, 403));
});

module.exports = mongoose.model('RecordVersion', versionSchema);
