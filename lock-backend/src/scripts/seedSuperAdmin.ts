/**
 * Seed SuperAdmin Script
 * 
 * Crea el usuario superadmin inicial del sistema.
 * Ejecutar una sola vez después de configurar la base de datos.
 * 
 * Uso: npx ts-node src/scripts/seedSuperAdmin.ts
 */

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { User } from '../models/User';

const SUPERADMIN_DATA = {
  username: process.env.SUPERADMIN_USERNAME || 'superadmin',
  email: process.env.SUPERADMIN_EMAIL || 'superadmin@synergyapp.com',
  firstName: 'Super',
  lastName: 'Admin',
  password: process.env.SUPERADMIN_PASSWORD || 'SuperAdmin2026!',
  role: 'superadmin'
};

const seedSuperAdmin = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/bellezapp';
    console.log('🔗 Connecting to database...');
    await mongoose.connect(mongoUri);
    console.log('✅ Connected to database');

    // Verificar si ya existe un superadmin
    const existingSuperAdmin = await User.findOne({ role: 'superadmin' });
    if (existingSuperAdmin) {
      console.log('⚠️  SuperAdmin already exists:');
      console.log(`   Username: ${existingSuperAdmin.username}`);
      console.log(`   Email: ${existingSuperAdmin.email}`);
      console.log('   Skipping creation. Delete existing superadmin first if you want to recreate.');
      process.exit(0);
    }

    // Verificar duplicados de username/email
    const existingUser = await User.findOne({
      $or: [{ email: SUPERADMIN_DATA.email }, { username: SUPERADMIN_DATA.username }]
    });
    if (existingUser) {
      console.error(`❌ A user with username "${SUPERADMIN_DATA.username}" or email "${SUPERADMIN_DATA.email}" already exists.`);
      process.exit(1);
    }

    // Crear superadmin
    const passwordHash = await bcrypt.hash(SUPERADMIN_DATA.password, 10);
    const superAdmin = await User.create({
      username: SUPERADMIN_DATA.username,
      email: SUPERADMIN_DATA.email,
      firstName: SUPERADMIN_DATA.firstName,
      lastName: SUPERADMIN_DATA.lastName,
      passwordHash,
      role: 'superadmin',
      isActive: true,
      stores: []
    });

    console.log('');
    console.log('🎉 SuperAdmin created successfully!');
    console.log('═══════════════════════════════════════');
    console.log(`   ID:       ${superAdmin._id}`);
    console.log(`   Username: ${SUPERADMIN_DATA.username}`);
    console.log(`   Email:    ${SUPERADMIN_DATA.email}`);
    console.log(`   Password: ${SUPERADMIN_DATA.password}`);
    console.log('═══════════════════════════════════════');
    console.log('⚠️  IMPORTANT: Change the password after first login!');
    console.log('');

    process.exit(0);
  } catch (error) {
    console.error('❌ Error creating superadmin:', error);
    process.exit(1);
  }
};

seedSuperAdmin();
