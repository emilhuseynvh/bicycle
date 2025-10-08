import db from '../config/database.js';
import imageAnalysisService from '../services/imageAnalysis.service.js';

class DiagnosticController {
  
  async diagnose(req, res) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No image uploaded'
        });
      }

      const imagePath = req.file.path;
      const analysis = await imageAnalysisService.analyzeBicycleImage(imagePath);
      
      // Verilənlər bazasına yaz
      const sql = `
        INSERT INTO diagnostics (
          image_path, health_percentage, frame_condition, 
          wheel_condition, brake_condition, chain_condition, 
          tire_condition, issues, recommendations, brightness, 
          contrast, sharpness, rust_percentage
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.run(sql, [
        imagePath,
        analysis.health_percentage,
        analysis.frame_condition,
        analysis.wheel_condition,
        analysis.brake_condition,
        analysis.chain_condition,
        analysis.tire_condition,
        JSON.stringify(analysis.issues),
        analysis.recommendations,
        analysis.analysis_details.brightness,
        analysis.analysis_details.contrast,
        analysis.analysis_details.sharpness,
        analysis.analysis_details.rust_percentage
      ], function(err) {
        if (err) {
          console.error('DB xətası:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to save data'
          });
        }
        
        res.json({
          success: true,
          data: {
            id: this.lastID,
            ...analysis,
            image_url: `http://localhost:3000/${imagePath}`
          }
        });
      });
      
    } catch (error) {
      console.error('Diaqnostic error:', error);
      res.status(500).json({
        success: false,
        message: 'Analysis error: ' + error.message
      });
    }
  }

  async getDiagnostic(req, res) {
    const { id } = req.params;
    
    db.get('SELECT * FROM diagnostics WHERE id = ?', [id], (err, row) => {
      if (err) {
        return res.status(500).json({
          success: false,
          message: 'Database error'
        });
      }
      
      if (!row) {
        return res.status(404).json({
          success: false,
          message: 'Diagnostic not found'
        });
      }
      
      res.json({
        success: true,
        data: {
          ...row,
          issues: JSON.parse(row.issues),
          image_url: `http://localhost:3000/${row.image_path}`
        }
      });
    });
  }

  async getHistory(req, res) {
    const limit = req.query.limit || 20;
    
    db.all(
      'SELECT * FROM diagnostics ORDER BY created_at DESC LIMIT ?',
      [limit],
      (err, rows) => {
        if (err) {
          return res.status(500).json({
            success: false,
            message: 'Database error'
          });
        }
        
        res.json({
          success: true,
          data: rows.map(row => ({
            id: row.id,
            health_percentage: row.health_percentage,
            image_url: `http://localhost:3000/${row.image_path}`,
            created_at: row.created_at
          }))
        });
      }
    );
  }
}

export default new DiagnosticController();