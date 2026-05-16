import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { Secret, SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { User } from '../models/User';
import { AppError } from '../middleware/errorHandler';

// Token expiration settings
const ACCESS_TOKEN_EXPIRY = '24h';    // Access token: 24 hours
const REFRESH_TOKEN_EXPIRY = '7d';    // Refresh token: 7 days

const getSecret = (): Secret => process.env.JWT_SECRET || 'your-secret-key';
const getRefreshSecret = (): Secret => process.env.JWT_REFRESH_SECRET || (process.env.JWT_SECRET || 'your-secret-key') + '_refresh';

const generateAccessToken = (payload: any): string => {
  return jwt.sign(payload, getSecret(), { expiresIn: ACCESS_TOKEN_EXPIRY } as SignOptions);
};

const generateRefreshToken = (payload: any): string => {
  return jwt.sign(payload, getRefreshSecret(), { expiresIn: REFRESH_TOKEN_EXPIRY } as SignOptions);
};

export const register = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { username, email, firstName, lastName, password, role, stores, brandId } = req.body;

    // En modo multi-marca, el registro directo solo permite crear usuarios
    // con brandId. Registros de admin/superadmin se hacen por otros medios.
    if (role === 'superadmin') {
      return next(new AppError('Cannot register as superadmin', 403));
    }

    // Check if user exists
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return next(new AppError('Email or username already registered', 400));
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const user = await User.create({
      username,
      email,
      firstName,
      lastName,
      passwordHash,
      role: role || 'cashier',
      brandId: brandId,
      stores: stores || []
    });

    // Generate tokens
    const tokenPayload: any = { id: user._id, email: user.email, role: user.role };
    if (user.brandId) tokenPayload.brandId = user.brandId;
    const token = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken({ id: user._id });

    // Store refresh token
    user.refreshToken = refreshToken;
    await user.save();

    res.status(201).json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          brandId: user.brandId
        },
        token,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { username, password } = req.body;

    // Find user by username OR email
    const user = await User.findOne({
      $or: [{ username }, { email: username }]
    }).select('+passwordHash').populate('stores').populate('brandId', 'name slug logo maxStores');
    if (!user) {
      return next(new AppError('Invalid credentials', 401));
    }

    // Check password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return next(new AppError('Invalid credentials', 401));
    }

    // Verificar que el usuario esté activo
    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated', 403));
    }

    // Verificar que la marca esté activa (excepto superadmin)
    if (user.role !== 'superadmin' && user.brandId) {
      const brand = user.brandId as any;
      if (brand && brand.isActive === false) {
        return next(new AppError('Your brand has been deactivated. Contact support.', 403));
      }
    }

    // Update last login
    user.lastLoginAt = new Date();
    await user.save();

    // Generate tokens
    const tokenPayload: any = { id: user._id, email: user.email, role: user.role, username: user.username };
    // Guardar el ID de la marca (no el objeto populado) en el token
    if (user.brandId) {
      const brandIdValue = typeof user.brandId === 'object' && (user.brandId as any)._id 
        ? (user.brandId as any)._id 
        : user.brandId;
      tokenPayload.brandId = brandIdValue;
    }
    const token = generateAccessToken(tokenPayload);
    const refreshToken = generateRefreshToken({ id: user._id });

    // Store refresh token in DB
    user.refreshToken = refreshToken;
    await user.save();

    res.json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          brand: user.brandId, // Objeto populado con name, slug, logo
          stores: user.stores
        },
        token,
        refreshToken
      }
    });
  } catch (error) {
    next(error);
  }
};

// Refresh token → new access token
export const refreshAccessToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return next(new AppError('Refresh token is required', 400));
    }

    // Verify refresh token
    let decoded: any;
    try {
      decoded = jwt.verify(refreshToken, getRefreshSecret());
    } catch (error) {
      return next(new AppError('Invalid or expired refresh token', 401));
    }

    // Find user with matching refresh token
    const user = await User.findById(decoded.id)
      .select('+refreshToken')
      .populate('stores')
      .populate('brandId', 'name slug logo settings maxStores');

    if (!user || user.refreshToken !== refreshToken) {
      return next(new AppError('Invalid refresh token', 401));
    }

    if (!user.isActive) {
      return next(new AppError('Account deactivated', 403));
    }

    // Generate new access token
    const tokenPayload: any = { id: user._id, email: user.email, role: user.role, username: user.username };
    if (user.brandId) {
      const brandIdValue = typeof user.brandId === 'object' && (user.brandId as any)._id 
        ? (user.brandId as any)._id 
        : user.brandId;
      tokenPayload.brandId = brandIdValue;
    }
    const newAccessToken = generateAccessToken(tokenPayload);

    // Optionally rotate refresh token for extra security
    const newRefreshToken = generateRefreshToken({ id: user._id });
    user.refreshToken = newRefreshToken;
    await user.save();

    res.json({
      status: 'success',
      data: {
        token: newAccessToken,
        refreshToken: newRefreshToken,
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          brand: user.brandId,
          stores: user.stores,
          isActive: user.isActive
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// Logout → invalidate refresh token
export const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user?.id;
    if (userId) {
      await User.findByIdAndUpdate(userId, { refreshToken: null });
    }

    res.json({
      status: 'success',
      message: 'Logged out successfully'
    });
  } catch (error) {
    next(error);
  }
};

export const getProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const userId = (req as any).user.id;
    const user = await User.findById(userId)
      .populate('stores')
      .populate('brandId', 'name slug logo settings maxStores');

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    res.json({
      status: 'success',
      data: {
        user: {
          id: user._id,
          username: user.username,
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          role: user.role,
          brand: user.brandId,
          stores: user.stores,
          isActive: user.isActive
        }
      }
    });
  } catch (error) {
    next(error);
  }
};
