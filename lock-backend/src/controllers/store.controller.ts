import { Response, NextFunction } from 'express';
import { Store } from '../models/Store';
import { Brand } from '../models/Brand';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';

export const getAllStores = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, page, limit } = req.query;
    const filter: any = {};

    if (status) filter.status = status;

    // Filtrar por marca: admin/manager/cashier solo ven tiendas de su marca
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      filter.brandId = req.user.brandId;
    }

    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [stores, total] = await Promise.all([
      Store.find(filter).populate('brandId', 'name slug').skip(skip).limit(limitNum).lean(),
      Store.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      results: stores.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      },
      data: { stores }
    });
  } catch (error) {
    next(error);
  }
};

export const getStore = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const store = await Store.findById(req.params.id);

    if (!store) {
      return next(new AppError('Store not found', 404));
    }

    // Verificar que la tienda pertenece a la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Store not found', 404));
      }
    }

    res.json({
      status: 'success',
      data: { store }
    });
  } catch (error) {
    next(error);
  }
};

export const createStore = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Si no es superadmin, forzar brandId del usuario
    if (req.user?.role !== 'superadmin') {
      req.body.brandId = req.user?.brandId;
    }

    if (!req.body.brandId) {
      return next(new AppError('Brand ID is required to create a store', 400));
    }

    // Verificar límite de sucursales de la marca
    const brand = await Brand.findById(req.body.brandId);
    if (!brand) {
      return next(new AppError('Brand not found', 404));
    }
    const currentStoreCount = await Store.countDocuments({ brandId: req.body.brandId });
    if (currentStoreCount >= brand.maxStores) {
      return next(new AppError(`Has alcanzado el límite de ${brand.maxStores} sucursal(es) para esta marca. Contacta al administrador de la plataforma.`, 403));
    }

    const store = await Store.create(req.body);

    res.status(201).json({
      status: 'success',
      data: { store }
    });
  } catch (error) {
    next(error);
  }
};

export const updateStore = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Primero verificar pertenencia a la marca
    const existing = await Store.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Store not found', 404));
    }

    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (existing.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Store not found', 404));
      }
      // No permitir cambiar brandId
      delete req.body.brandId;
    }

    const store = await Store.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    res.json({
      status: 'success',
      data: { store }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteStore = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const store = await Store.findById(req.params.id);

    if (!store) {
      return next(new AppError('Store not found', 404));
    }

    // Verificar que la tienda pertenece a la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Store not found', 404));
      }
    }

    await Store.findByIdAndDelete(req.params.id);

    res.status(204).json({
      status: 'success',
      data: null
    });
  } catch (error) {
    next(error);
  }
};
