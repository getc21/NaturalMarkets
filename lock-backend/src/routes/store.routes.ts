import express from 'express';
import * as storeController from '../controllers/store.controller';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { validateBrandAccess } from '../middleware/brandPermission';

const router = express.Router();

router.use(authenticateToken);
router.use(validateBrandAccess);

router.get('/', storeController.getAllStores);
router.get('/:id', storeController.getStore);
router.post('/', authorizeRoles('superadmin', 'admin'), storeController.createStore);
router.patch('/:id', authorizeRoles('superadmin', 'admin'), storeController.updateStore);
router.delete('/:id', authorizeRoles('superadmin', 'admin'), storeController.deleteStore);

export default router;
