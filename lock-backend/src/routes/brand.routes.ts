import express from 'express';
import * as brandController from '../controllers/brand.controller';
import { authenticateToken, authorizeRoles } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { processImageUpload } from '../services/image.service';
import { Request, Response, NextFunction } from 'express';

const router = express.Router();

/**
 * Middleware que mapea req.body.foto → req.body.logo
 * processImageUpload guarda la URL en req.body.foto,
 * pero para brands necesitamos que esté en req.body.logo
 */
const mapFotoToLogo = (req: Request, _res: Response, next: NextFunction) => {
  if (req.body.foto) {
    req.body.logo = req.body.foto;
    delete req.body.foto;
  }
  next();
};

/**
 * Middleware que parsea el JSON anidado de los campos 'brand' y 'admin'
 * que vienen como strings cuando se envían vía multipart/form-data
 */
const parseMultipartBrandData = (req: Request, _res: Response, next: NextFunction) => {
  if (typeof req.body.brand === 'string') {
    try { req.body.brand = JSON.parse(req.body.brand); } catch (_) {}
  }
  if (typeof req.body.admin === 'string') {
    try { req.body.admin = JSON.parse(req.body.admin); } catch (_) {}
  }
  // Si hay logo (de la imagen subida), inyectarlo en brand data
  if (req.body.logo && req.body.brand) {
    req.body.brand.logo = req.body.logo;
  }
  next();
};

// Todas las rutas requieren autenticación
router.use(authenticateToken);

// CRUD de marcas
router.get('/', brandController.getAllBrands);
router.get('/:id', brandController.getBrand);
router.get('/:id/stats', brandController.getBrandStats);

// Solo superadmin puede crear y eliminar marcas
// Acepta multipart con campo 'logo' para imagen
router.post('/',
  authorizeRoles('superadmin'),
  upload.single('logo'),
  processImageUpload('brands'),
  mapFotoToLogo,
  parseMultipartBrandData,
  brandController.createBrand
);
router.delete('/:id', authorizeRoles('superadmin'), brandController.deleteBrand);

// SuperAdmin puede actualizar cualquier marca, Admin solo la suya
router.patch('/:id',
  authorizeRoles('superadmin', 'admin'),
  upload.single('logo'),
  processImageUpload('brands'),
  mapFotoToLogo,
  brandController.updateBrand
);

export default router;
