import rateLimit from 'express-rate-limit';

// Rate limiter para login: 10 intentos por IP+username cada 15 minutos
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // máximo 10 intentos por ventana
  message: {
    status: 'error',
    message: 'Demasiados intentos de inicio de sesión. Intenta de nuevo en 15 minutos.',
  },
  standardHeaders: true, // Devolver info en headers `RateLimit-*`
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Usar username como key para evitar bloqueo masivo por IP compartida
    const username = req.body?.username || 'unknown';
    return `login-${username}`;
  },
  // Desactivar validación de IP para keyGenerator custom que no usa req.ip
  validate: { xForwardedForHeader: false, ip: false },
});

// Rate limiter para registro: 3 intentos por IP cada hora
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hora
  max: 5,
  message: {
    status: 'error',
    message: 'Demasiados intentos de registro. Intenta de nuevo en 1 hora.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiter general para API: 200 requests por minuto por IP
export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minuto
  max: 200,
  message: {
    status: 'error',
    message: 'Demasiadas solicitudes. Intenta de nuevo en un momento.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
