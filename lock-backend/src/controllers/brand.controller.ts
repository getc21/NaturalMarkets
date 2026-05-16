import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { Brand } from '../models/Brand';
import { User } from '../models/User';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';

/**
 * GET /api/brands
 * SuperAdmin: ve todas las marcas
 * Admin: solo ve su propia marca
 */
export const getAllBrands = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { isActive, plan, page = 1, limit = 50 } = req.query;
    const filter: any = {};

    // Admin solo ve su marca
    if (req.user?.role !== 'superadmin') {
      filter._id = req.user?.brandId;
    }

    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (plan) filter.plan = plan;

    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [brands, total] = await Promise.all([
      Brand.find(filter)
        .skip(skip)
        .limit(limitNum)
        .sort({ createdAt: -1 })
        .lean(),
      Brand.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      results: brands.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      },
      data: { brands }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/brands/:id
 */
export const getBrand = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const brand = await Brand.findById(req.params.id);

    if (!brand) {
      return next(new AppError('Brand not found', 404));
    }

    // Admin solo puede ver su propia marca
    if (req.user?.role !== 'superadmin' && brand._id.toString() !== req.user?.brandId) {
      return next(new AppError('You do not have access to this brand', 403));
    }

    res.json({
      status: 'success',
      data: { brand }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/brands
 * Crea una marca + su usuario admin en una transacción atómica.
 * Solo SuperAdmin puede crear marcas.
 * 
 * Body: {
 *   brand: { name, slug, contactEmail, phone?, address?, plan? },
 *   admin: { username, email, password, firstName, lastName }
 * }
 */
export const createBrand = async (req: AuthRequest, res: Response, next: NextFunction) => {
  let createdBrandId: any = null;

  try {
    const { brand: brandData, admin: adminData } = req.body;

    if (!brandData || !adminData) {
      return next(new AppError('Brand data and admin data are required', 400));
    }

    // Validar campos requeridos de la marca
    if (!brandData.name || !brandData.slug || !brandData.contactEmail) {
      return next(new AppError('Brand name, slug, and contact email are required', 400));
    }

    // Validar campos requeridos del admin
    if (!adminData.username || !adminData.email || !adminData.password || !adminData.firstName || !adminData.lastName) {
      return next(new AppError('Admin username, email, password, firstName, and lastName are required', 400));
    }

    // Verificar que el slug no exista
    const existingBrand = await Brand.findOne({ slug: brandData.slug });
    if (existingBrand) {
      return next(new AppError('A brand with this slug already exists', 400));
    }

    // Verificar que el username/email del admin no existan
    const existingUser = await User.findOne({
      $or: [{ email: adminData.email }, { username: adminData.username }]
    });
    if (existingUser) {
      return next(new AppError('Admin email or username already registered', 400));
    }

    // Crear la marca
    const brand = await Brand.create({
      name: brandData.name,
      slug: brandData.slug,
      logo: brandData.logo,
      contactEmail: brandData.contactEmail,
      phone: brandData.phone,
      address: brandData.address,
      maxStores: brandData.maxStores || 3,
      plan: brandData.plan || 'basic',
      settings: brandData.settings || {}
    });
    createdBrandId = brand._id;

    // Crear el admin de la marca
    const passwordHash = await bcrypt.hash(adminData.password, 10);
    const admin = await User.create({
      username: adminData.username,
      email: adminData.email,
      firstName: adminData.firstName,
      lastName: adminData.lastName,
      passwordHash,
      role: 'admin',
      brandId: brand._id,
      stores: []
    });

    res.status(201).json({
      status: 'success',
      data: {
        brand,
        admin: {
          id: admin._id,
          username: admin.username,
          email: admin.email,
          firstName: admin.firstName,
          lastName: admin.lastName,
          role: admin.role,
          brandId: admin.brandId
        }
      }
    });
  } catch (error) {
    // Rollback manual: si se creó la marca pero falló el admin, eliminarla
    if (createdBrandId) {
      try { await Brand.findByIdAndDelete(createdBrandId); } catch (_) {}
    }
    next(error);
  }
};

/**
 * PATCH /api/brands/:id
 * SuperAdmin puede actualizar cualquier marca.
 * Admin puede actualizar solo su propia marca (campos limitados).
 */
export const updateBrand = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const brandId = req.params.id;

    // Admin solo puede editar su marca
    if (req.user?.role !== 'superadmin' && brandId !== req.user?.brandId) {
      return next(new AppError('You can only update your own brand', 403));
    }

    // Si es admin, restringir los campos que puede actualizar
    let updateData = req.body;
    if (req.user?.role !== 'superadmin') {
      const { name, logo, contactEmail, phone, address, settings } = req.body;
      updateData = { name, logo, contactEmail, phone, address, settings };
      // Limpiar undefined
      Object.keys(updateData).forEach(key => updateData[key] === undefined && delete updateData[key]);
    }

    const brand = await Brand.findByIdAndUpdate(brandId, updateData, {
      new: true,
      runValidators: true
    });

    if (!brand) {
      return next(new AppError('Brand not found', 404));
    }

    res.json({
      status: 'success',
      data: { brand }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * DELETE /api/brands/:id
 * Solo SuperAdmin. Desactiva la marca (soft delete).
 */
export const deleteBrand = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const brand = await Brand.findByIdAndUpdate(
      req.params.id,
      { isActive: false },
      { new: true }
    );

    if (!brand) {
      return next(new AppError('Brand not found', 404));
    }

    // Desactivar también todos los usuarios de la marca
    await User.updateMany(
      { brandId: brand._id },
      { isActive: false }
    );

    res.json({
      status: 'success',
      message: 'Brand deactivated successfully',
      data: { brand }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/brands/:id/stats
 * Estadísticas de una marca (tiendas, usuarios, productos, etc.)
 */
export const getBrandStats = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const brandId = req.params.id;

    // Admin solo puede ver stats de su marca
    if (req.user?.role !== 'superadmin' && brandId !== req.user?.brandId) {
      return next(new AppError('You do not have access to this brand', 403));
    }

    const brand = await Brand.findById(brandId);
    if (!brand) {
      return next(new AppError('Brand not found', 404));
    }

    // Importar modelos dinámicamente para evitar dependencias circulares
    const { Store } = await import('../models/Store');

    const [storeCount, userCount, activeUserCount] = await Promise.all([
      Store.countDocuments({ brandId }),
      User.countDocuments({ brandId }),
      User.countDocuments({ brandId, isActive: true })
    ]);

    res.json({
      status: 'success',
      data: {
        brand: {
          id: brand._id,
          name: brand.name,
          plan: brand.plan
        },
        stats: {
          stores: storeCount,
          totalUsers: userCount,
          activeUsers: activeUserCount
        }
      }
    });
  } catch (error) {
    next(error);
  }
};
