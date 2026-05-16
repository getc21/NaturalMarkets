import express from 'express';
import * as roleController from '../controllers/role.controller';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { validateBrandAccess } from '../middleware/brandPermission';

const router = express.Router();

router.use(authenticateToken);
router.use(validateBrandAccess);
router.use(authorizeRoles('superadmin', 'admin'));

router.get('/', roleController.getAllRoles);
router.get('/:id', roleController.getRole);
router.post('/', roleController.createRole);
router.patch('/:id', roleController.updateRole);
router.delete('/:id', roleController.deleteRole);

export default router;
