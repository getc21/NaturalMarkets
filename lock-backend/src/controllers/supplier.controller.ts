import { Request, Response, NextFunction } from 'express';
import { Supplier } from '../models/Supplier';
import { AppError } from '../middleware/errorHandler';
import { ImageService } from '../services/image.service';
import { AuthRequest } from '../middleware/auth';

export const getAllSuppliers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { page = 1, limit = 100 } = req.query;
    const filter: any = {};

    // Filtrar por marca: no-superadmin solo ve proveedores de su marca (o sin marca para legacy)
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      filter.$or = [
        { brandId: req.user.brandId },
        { brandId: null },
        { brandId: { $exists: false } }
      ];
    }

    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit as string) || 100));
    const skip = (pageNum - 1) * limitNum;

    const [suppliers, total] = await Promise.all([
      Supplier.find(filter)
        .skip(skip)
        .limit(limitNum)
        .lean(), // ✅ .lean() para mejor rendimiento
      Supplier.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      results: suppliers.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      },
      data: { suppliers }
    });
  } catch (error) {
    next(error);
  }
};

export const getSupplier = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return next(new AppError('Supplier not found', 404));
    }

    // Verificar que el proveedor pertenece a la marca del usuario (o es legacy sin marca)
    if (req.user?.role !== 'superadmin' && req.user?.brandId && supplier.brandId) {
      if (supplier.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Supplier not found', 404));
      }
    }

    res.json({
      status: 'success',
      data: { supplier }
    });
  } catch (error) {
    next(error);
  }
};

export const createSupplier = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Inyectar brandId del usuario autenticado
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      req.body.brandId = req.user.brandId;
    }

    const supplier = await Supplier.create(req.body);

    res.status(201).json({
      status: 'success',
      data: { supplier }
    });
  } catch (error) {
    next(error);
  }
};

export const updateSupplier = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const oldSupplier = await Supplier.findById(req.params.id);
    
    if (!oldSupplier) {
      return next(new AppError('Supplier not found', 404));
    }

    // Verificar que el proveedor pertenece a la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId && oldSupplier.brandId) {
      if (oldSupplier.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Supplier not found', 404));
      }
    }

    // No permitir cambiar brandId
    delete req.body.brandId;

    // Si hay una nueva imagen y existía una anterior, eliminar la anterior
    if (req.body.foto && oldSupplier.foto && oldSupplier.foto !== req.body.foto) {
      await ImageService.deleteImage(oldSupplier.foto);
    }

    const supplier = await Supplier.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });

    res.json({
      status: 'success',
      data: { supplier }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSupplier = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const supplier = await Supplier.findById(req.params.id);

    if (!supplier) {
      return next(new AppError('Supplier not found', 404));
    }

    // Verificar que el proveedor pertenece a la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId && supplier.brandId) {
      if (supplier.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Supplier not found', 404));
      }
    }

    // Eliminar imagen si existe
    if (supplier.foto) {
      await ImageService.deleteImage(supplier.foto);
    }

    await Supplier.findByIdAndDelete(req.params.id);

    res.status(204).json({
      status: 'success',
      data: null
    });
  } catch (error) {
    next(error);
  }
};
