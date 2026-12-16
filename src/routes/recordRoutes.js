const router = require('express').Router();
const c = require('../controllers/recordController');
const { protect, authorize } = require('../middleware/auth');

// every record API needs a valid JWT
router.use(protect);

router.post('/', authorize('EDITOR'), c.createRecord);
router.get('/', authorize('EDITOR', 'VIEWER'), c.listRecords);
router.get('/:id', authorize('EDITOR', 'VIEWER'), c.getRecord);
router.put('/:id', authorize('EDITOR'), c.updateRecord);

router.get('/:id/versions', authorize('EDITOR', 'VIEWER'), c.getVersionHistory);
router.get('/:id/versions/:versionNumber', authorize('EDITOR', 'VIEWER'), c.getVersion);
router.put('/:id/versions/:versionNumber', authorize('EDITOR'), c.rejectVersionMutation);
router.patch('/:id/versions/:versionNumber', authorize('EDITOR'), c.rejectVersionMutation);
router.delete('/:id/versions/:versionNumber', authorize('EDITOR'), c.rejectVersionMutation);

module.exports = router;
