import { Response, NextFunction } from 'express';
import { User } from '../models/User';
import { Store } from '../models/Store';
import { AppError } from '../middleware/errorHandler';
import { AuthRequest } from '../middleware/auth';
import bcrypt from 'bcryptjs';

export const getAllUsers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role, isActive, storeId, page = 1, limit = 50 } = req.query;
    const filter: any = {};

    if (isActive !== undefined) filter.isActive = isActive === 'true';
    if (storeId) filter.stores = storeId;

    // Filtrar por marca: admin solo ve usuarios de su marca
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      filter.brandId = req.user.brandId;
    }

    // Filtrar por rol
    if (req.user?.role !== 'superadmin') {
      // No mostrar superadmins ni admins de otras marcas
      if (role) {
        // Si pidió un rol específico, usarlo (pero nunca superadmin)
        filter.role = role === 'superadmin' ? 'NONE' : role;
      } else {
        // Excluir superadmin del listado
        filter.role = { $ne: 'superadmin' };
      }
    } else {
      // Superadmin puede filtrar por cualquier rol
      if (role) filter.role = role;
    }

    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit as string) || 50));
    const skip = (pageNum - 1) * limitNum;

    const [users, total] = await Promise.all([
      User.find(filter)
        .populate('stores', 'name')
        .select('-passwordHash')
        .skip(skip)
        .limit(limitNum)
        .lean(), // ✅ .lean() para mejor rendimiento
      User.countDocuments(filter)
    ]);

    res.json({
      status: 'success',
      results: users.length,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      },
      data: { users }
    });
  } catch (error) {
    console.error('UserController.getAllUsers - Error:', error);
    next(error);
  }
};

export const getUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await User.findById(req.params.id).populate('stores').populate('brandId', 'name slug').select('-passwordHash');

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Verificar que el usuario pertenece a la misma marca
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (user.brandId && user.brandId.toString() !== req.user.brandId) {
        return next(new AppError('User not found', 404));
      }
    }

    res.json({
      status: 'success',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
};

export const createUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { password, ...userData } = req.body;

    // Si no es superadmin, forzar brandId del usuario actual
    if (req.user?.role !== 'superadmin') {
      userData.brandId = req.user?.brandId;
      // Admin no puede crear superadmins ni otros admins
      if (userData.role === 'superadmin') {
        return next(new AppError('You cannot create a superadmin user', 403));
      }
    }
    
    const passwordHash = await bcrypt.hash(password, 10);
    
    const user = await User.create({
      ...userData,
      passwordHash
    });

    const userResponse = user.toObject();
    delete (userResponse as any).passwordHash;

    res.status(201).json({
      status: 'success',
      data: { user: userResponse }
    });
  } catch (error) {
    next(error);
  }
};

export const updateUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { password, ...updateData } = req.body;

    if (password) {
      updateData.passwordHash = await bcrypt.hash(password, 10);
    }

    // No permitir cambiar brandId ni role a superadmin si no es superadmin
    if (req.user?.role !== 'superadmin') {
      delete updateData.brandId;
      if (updateData.role === 'superadmin') {
        return next(new AppError('You cannot assign superadmin role', 403));
      }
    }

    // Verificar que el usuario a editar pertenece a la misma marca
    const existingUser = await User.findById(req.params.id);
    if (!existingUser) {
      return next(new AppError('User not found', 404));
    }
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (existingUser.brandId && existingUser.brandId.toString() !== req.user.brandId) {
        return next(new AppError('User not found', 404));
      }
    }

    const user = await User.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true
    }).select('-passwordHash');

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    res.json({
      status: 'success',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
};

export const deleteUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    // Verificar pertenencia a la marca antes de eliminar
    const existingUser = await User.findById(req.params.id);
    if (!existingUser) {
      return next(new AppError('User not found', 404));
    }
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (existingUser.brandId && existingUser.brandId.toString() !== req.user.brandId) {
        return next(new AppError('User not found', 404));
      }
    }

    await User.findByIdAndDelete(req.params.id);

    // Cambiar de 204 a 200 para devolver un response body
    res.status(200).json({
      status: 'success',
      message: 'Usuario eliminado exitosamente',
      data: { deletedUser: { id: existingUser._id, email: existingUser.email } }
    });
  } catch (error) {
    console.error('UserController.deleteUser - Error:', error);
    next(error);
  }
};

export const assignStoreToUser = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { userId, storeId } = req.body;

    const user = await User.findById(userId);
    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Verificar que el usuario y la tienda pertenecen a la misma marca
    if (req.user?.role !== 'superadmin' && req.user?.brandId) {
      if (user.brandId && user.brandId.toString() !== req.user.brandId) {
        return next(new AppError('User not found', 404));
      }
      const store = await Store.findById(storeId);
      if (!store || store.brandId.toString() !== req.user.brandId) {
        return next(new AppError('Store not found', 404));
      }
    }

    if (!user.stores.includes(storeId)) {
      user.stores.push(storeId);
      await user.save();
    }

    res.json({
      status: 'success',
      data: { user }
    });
  } catch (error) {
    next(error);
  }
};
