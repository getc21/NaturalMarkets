import { Response, NextFunction } from 'express';
import { User } from '../models/User';
import { Store } from '../models/Store';
import { Brand } from '../models/Brand';
import { AppError } from './errorHandler';
import { AuthRequest } from './auth';

/**
 * Middleware que valida que el usuario pertenece a la marca correcta.
 * - SuperAdmin: puede acceder a cualquier marca
 * - Admin/Manager/Cashier: solo puede acceder a datos de su propia marca
 */
export const validateBrandAccess = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userRole = req.user?.role;
    const userBrandId = req.user?.brandId;

    // SuperAdmin puede acceder a todo
    if (userRole === 'superadmin') {
      return next();
    }

    // Para otros roles, brandId es obligatorio en el token
    if (!userBrandId) {
      return next(new AppError('Brand access not configured for this user', 403));
    }

    // Verificar que la marca existe y está activa
    const brand = await Brand.findById(userBrandId);
    if (!brand || !brand.isActive) {
      return next(new AppError('Brand is inactive or does not exist', 403));
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Middleware que valida que el storeId proporcionado pertenece a la marca del usuario.
 * Reemplaza/extiende el validateStoreAccess original.
 */
export const validateStoreInBrand = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const userRole = req.user?.role;
    const userBrandId = req.user?.brandId;

    // SuperAdmin puede acceder a cualquier tienda
    if (userRole === 'superadmin') {
      return next();
    }

    const storeId = req.query.storeId || req.params.storeId || req.body.storeId;

    if (!storeId) {
      return next();
    }

    // Verificar que la tienda pertenece a la marca del usuario
    const store = await Store.findById(storeId);
    if (!store) {
      return next(new AppError('Store not found', 404));
    }

    if (store.brandId.toString() !== userBrandId) {
      return next(new AppError('You do not have access to this store', 403));
    }

    next();
  } catch (error) {
    next(error);
  }
};
