import { Router } from 'express';
import * as auditController from '../controllers/audit.controller';
import financialAuditController from '../controllers/financial-audit.controller';
import { authenticateToken } from '../middleware/auth';
import { validateBrandAccess } from '../middleware/brandPermission';

const router = Router();

/**
 * AUDITORÍA FINANCIERA Y CONTABILIDAD PROFESIONAL
 * Rutas para reportes, reconciliación y trazabilidad
 */

// ⭐ RUTAS DE COMPROBANTES/RECIBOS
// Nota: Las rutas más específicas deben ir primero
router.get('/receipts/stats', authenticateToken, validateBrandAccess, auditController.getReceiptStats);
router.get('/receipts/date-range', authenticateToken, validateBrandAccess, auditController.getReceiptsByDateRange);
router.get('/receipts/:receiptNumber/:storeId', authenticateToken, validateBrandAccess, auditController.getReceipt);

// Reconciliación contable
router.get('/reconciliation', authenticateToken, validateBrandAccess, financialAuditController.getFinancialReconciliation);

// Reporte de cambios y devoluciones
router.get('/returns-and-refunds', authenticateToken, validateBrandAccess, financialAuditController.getReturnsAndRefundsReport);

// Reporte completo de auditoría
router.get('/trail', authenticateToken, validateBrandAccess, financialAuditController.getComprehensiveAuditTrail);

// Reporte de integridad contable
router.get('/integrity', authenticateToken, validateBrandAccess, financialAuditController.getAccountingIntegrityReport);

// Exportar datos de auditoría
router.get('/export', authenticateToken, validateBrandAccess, financialAuditController.exportAuditDataForExternal);

export default router;
