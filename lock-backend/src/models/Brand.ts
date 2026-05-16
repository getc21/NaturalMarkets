import mongoose, { Document, Schema } from 'mongoose';

export interface IBrand extends Document {
  name: string;
  slug: string;
  logo?: string;
  contactEmail: string;
  phone?: string;
  address?: string;
  maxStores: number;
  plan: 'basic' | 'pro' | 'enterprise';
  isActive: boolean;
  settings: {
    currency: string;
    timezone: string;
    language: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const brandSchema = new Schema<IBrand>(
  {
    name: {
      type: String,
      required: [true, 'Brand name is required'],
      trim: true
    },
    slug: {
      type: String,
      required: [true, 'Brand slug is required'],
      unique: true,
      trim: true,
      lowercase: true
    },
    logo: {
      type: String,
      trim: true
    },
    contactEmail: {
      type: String,
      required: [true, 'Contact email is required'],
      trim: true,
      lowercase: true
    },
    phone: {
      type: String,
      trim: true
    },
    address: {
      type: String,
      trim: true
    },
    maxStores: {
      type: Number,
      default: 3,
      min: [1, 'Must allow at least 1 store']
    },
    plan: {
      type: String,
      enum: ['basic', 'pro', 'enterprise'],
      default: 'basic'
    },
    isActive: {
      type: Boolean,
      default: true
    },
    settings: {
      currency: {
        type: String,
        default: 'BOB'
      },
      timezone: {
        type: String,
        default: 'America/La_Paz'
      },
      language: {
        type: String,
        default: 'es'
      }
    }
  },
  {
    timestamps: true
  }
);

// Index para búsquedas rápidas
brandSchema.index({ isActive: 1 });
// slug index already defined via `unique: true` in schema field

export const Brand = mongoose.model<IBrand>('Brand', brandSchema);
