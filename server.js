import express from 'express';
import cors from 'cors';
import diagnosticRoutes from './routes/diagnostic.routes.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Routes
app.use('/api/bicycle', diagnosticRoutes);

// Ana səhifə
app.get('/', (req, res) => {
  res.json({
    message: 'Bicycle Diagnostic API',
    version: '1.0.0',
    endpoints: {
      diagnose: 'POST /api/bicycle/diagnose',
      getHistory: 'GET /api/bicycle/history',
      getDiagnostic: 'GET /api/bicycle/diagnostic/:id'
    }
  });
});

// Xəta handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: err.message || 'Server error'
  });
});

app.listen(PORT, () => {
  console.log(`🚴 Server işləyir: http://localhost:${PORT}`);
});
