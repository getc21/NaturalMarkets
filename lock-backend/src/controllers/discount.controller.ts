import { Request, Response, NextFunction } from 'express';
import { Discount } from '../models/Discount';
import { Store } from '../models/Store';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';

export const getAllDiscounts = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    
    const { isActive, storeId, page = 1, limit = 50 } = req.query;
    const filter: any = {};

    if (isActive !== undefined) filter.isActive = isActive === 'true';
    
    // Filtrar por tienda si se proporciona
    if (storeId) {
      filter.storeId = storeId;
    } else if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      // Si no se especifica tienda, limitar a tiendas de la marca
      const brandStores = await Store.find({ brandId: req.user.brandId }).select('_id').lean();
      filter.storeId = { $in: brandStores.map(s => s._id) };
    }

    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [discounts, total] = await Promise.all([
      Discount.find(filter)
        .populate('storeId', 'name')
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Discount.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      results: discounts.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      },
      data: { discounts }
    });
  } catch (error) {
    console.error('DiscountController.getAllDiscounts - Error:', error);
    next(error);
  }
};

export const getDiscount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    
    const discount = await Discount.findById(req.params.id).populate('storeId', 'name');

    if (!discount) {
      return next(new AppError('Discount not found', 404));
    }

    // Verificar que el descuento pertenece a una tienda de la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId && discount.storeId) {
      const store = await Store.findById(discount.storeId);
      if (!store || store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Discount not found', 404));
      }
    }

    res.json({
      status: 'success',
      data: { discount }
    });
  } catch (error) {
    console.error('DiscountController.getDiscount - Error:', error);
    next(error);
  }
};

export const createDiscount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    
    let discountData = { ...req.body };
    
    // Si no se proporciona storeId en el body, usar el de la query o header
    if (!discountData.storeId) {
      const storeIdFromQuery = req.query.storeId || req.headers['x-store-id'];
      if (storeIdFromQuery) {
        discountData.storeId = storeIdFromQuery;
      } else if (req.user?.brandId) {
        // Fallback seguro: usar la primera tienda de la marca del usuario
        const firstStore = await Store.findOne({ brandId: req.user.brandId });
        if (firstStore) {
          discountData.storeId = firstStore._id;
        }
      }
    }

    // Verificar que la tienda pertenece a la marca del usuario
    if (req.user?.role !== 'superadmin' && req.user?.brandId && discountData.storeId) {
      const store = await Store.findById(discountData.storeId);
      if (!store || store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('You do not have access to this store', 403));
      }
    }

    const discount = await Discount.create(discountData);
    
    await discount.populate('storeId', 'name');

    res.status(201).json({
      status: 'success',
      data: { discount }
    });
  } catch (error) {
    console.error('DiscountController.createDiscount - Error:', error);
    next(error);
  }
};

export const updateDiscount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    
    // No permitir cambiar la tienda en actualizaciones
    const updateData = { ...req.body };
    delete updateData.storeId;

    // Verificar pertenencia a la marca antes de actualizar
    const existing = await Discount.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Discount not found', 404));
    }
    if (req.user?.role !== 'superadmin' && req.user?.brandId && existing.storeId) {
      const store = await Store.findById(existing.storeId);
      if (!store || store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Discount not found', 404));
      }
    }
    
    const discount = await Discount.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true
    }).populate('storeId', 'name');

    if (!discount) {
      return next(new AppError('Discount not found', 404));
    }

    res.json({
      status: 'success',
      data: { discount }
    });
  } catch (error) {
    console.error('DiscountController.updateDiscount - Error:', error);
    next(error);
  }
};

export const deleteDiscount = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Verificar pertenencia a la marca antes de eliminar
    const existing = await Discount.findById(req.params.id);
    if (!existing) {
      return next(new AppError('Discount not found', 404));
    }
    if (req.user?.role !== 'superadmin' && req.user?.brandId && existing.storeId) {
      const store = await Store.findById(existing.storeId);
      if (!store || store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Discount not found', 404));
      }
    }

    await Discount.findByIdAndDelete(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'Descuento eliminado exitosamente',
      data: { deletedDiscount: { id: existing._id, name: existing.name } }
    });
  } catch (error) {
    console.error('DiscountController.deleteDiscount - Error:', error);
    next(error);
  }
};

export const getActiveDiscounts = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    
    const now = new Date();
    const { storeId } = req.query;
    
    const filter: any = {
      isActive: true,
      $or: [
        { startDate: { $lte: now }, endDate: { $gte: now } },
        { startDate: null, endDate: null }
      ]
    };

    // Filtrar por tienda
    if (storeId) {
      filter.storeId = storeId;
    } else if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      const brandStores = await Store.find({ brandId: req.user.brandId }).select('_id').lean();
      filter.storeId = { $in: brandStores.map(s => s._id) };
    }

    const discounts = await Discount.find(filter).populate('storeId', 'name');

    res.json({
      status: 'success',
      results: discounts.length,
      data: { discounts }
    });
  } catch (error) {
    console.error('DiscountController.getActiveDiscounts - Error:', error);
    next(error);
  }
};
