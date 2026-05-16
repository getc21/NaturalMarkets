import express from 'express';
import * as userController from '../controllers/user.controller';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { validateBrandAccess } from '../middleware/brandPermission';

const router = express.Router();

router.use(authenticateToken);
router.use(validateBrandAccess);

router.get('/', authorizeRoles('superadmin', 'admin'), userController.getAllUsers);
router.get('/:id', userController.getUser);
router.post('/', authorizeRoles('superadmin', 'admin'), userController.createUser);
router.patch('/:id', authorizeRoles('superadmin', 'admin'), userController.updateUser);
router.delete('/:id', authorizeRoles('superadmin', 'admin'), userController.deleteUser);
router.post('/assign-store', authorizeRoles('superadmin', 'admin'), userController.assignStoreToUser);

export default router;

