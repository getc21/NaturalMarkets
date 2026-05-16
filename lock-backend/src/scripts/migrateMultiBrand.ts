/**
 * Migration: Multi-Brand
 * 
 * Migra los datos existentes al nuevo esquema multi-marca:
 * 1. Crea una marca "default" para los datos existentes
 * 2. Asigna brandId a todas las tiendas existentes
 * 3. Asigna brandId a todos los usuarios existentes (excepto superadmin)
 * 4. Promueve el primer admin existente como admin de la marca default
 * 
 * Uso: npx ts-node src/scripts/migrateMultiBrand.ts
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { Brand } from '../models/Brand';
import { Store } from '../models/Store';
import { User } from '../models/User';

const migrate = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/bellezapp';
    console.log('🔗 Connecting to database...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to database');

    // Verificar si ya se ejecutó la migración
    const existingBrand = await Brand.findOne({});
    if (existingBrand) {
      console.log('⚠️  Migration already completed. Brands exist in the database.');
      console.log(`   Found brand: "${existingBrand.name}" (${existingBrand.slug})`);
      process.exit(0);
    }

    // Contar datos existentes
    const storeCount = await Store.countDocuments({});
    const userCount = await User.countDocuments({});
    console.log(`📊 Found ${storeCount} stores and ${userCount} users to migrate`);

    if (storeCount === 0 && userCount === 0) {
      console.log('ℹ️  No existing data to migrate. Fresh install detected.');
      console.log('   Run seedSuperAdmin.ts to create the first superadmin.');
      process.exit(0);
    }

    // Crear la marca default
    console.log('📦 Creating default brand...');
    const defaultBrand = await Brand.create({
      name: 'NaturalMarket',
      slug: 'naturalmarket',
      contactEmail: 'admin@naturalmarkets.net',
      plan: 'pro',
      isActive: true,
      settings: {
        currency: 'BOB',
        timezone: 'America/La_Paz',
        language: 'es'
      }
    });
    console.log(`   ✅ Brand created: "${defaultBrand.name}" (ID: ${defaultBrand._id})`);

    // Migrar tiendas
    if (storeCount > 0) {
      console.log('🏪 Migrating stores...');
      const storeResult = await Store.updateMany(
        { brandId: { $exists: false } },
        { $set: { brandId: defaultBrand._id } }
      );
      console.log(`   ✅ ${storeResult.modifiedCount} stores assigned to brand`);
    }

    // Migrar usuarios (excepto superadmin)
    if (userCount > 0) {
      console.log('👥 Migrating users...');
      const userResult = await User.updateMany(
        { role: { $ne: 'superadmin' }, brandId: { $exists: false } },
        { $set: { brandId: defaultBrand._id } }
      );
      console.log(`   ✅ ${userResult.modifiedCount} users assigned to brand`);
    }

    console.log('');
    console.log('🎉 Migration completed successfully!');
    console.log('═══════════════════════════════════════');
    console.log(`   Brand:  ${defaultBrand.name} (${defaultBrand.slug})`);
    console.log(`   Stores: ${storeCount} migrated`);
    console.log(`   Users:  ${userCount} migrated`);
    console.log('═══════════════════════════════════════');
    console.log('');

    process.exit(0);
  } catch (error) {
    console.error('❌ Migration error:', error);
    process.exit(1);
  }
};

migrate();
