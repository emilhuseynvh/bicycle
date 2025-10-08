import express from 'express';
import upload from '../config/multer.js';
import diagnosticController from '../controllers/diagnostic.controller.js';

const router = express.Router();

router.post('/diagnose', upload.single('image'), diagnosticController.diagnose);
router.get('/diagnostic/:id', diagnosticController.getDiagnostic);
router.get('/history', diagnosticController.getHistory);

export default router;