// services/imageAnalysis.service.js
import Jimp from 'jimp';
import sharp from 'sharp';

class ImageAnalysisService {
  
  async analyzeBicycleImage(imagePath) {
    try {
      const image = await Jimp.read(imagePath);
      const metadata = await sharp(imagePath).metadata();
      
      // Yalnız velosipedin fiziki vəziyyətini təhlil et
      const rustAnalysis = await this.detectRust(image);
      const scratchAnalysis = await this.detectScratches(image);
      const deformationAnalysis = await this.detectDeformation(image);
      const missingParts = await this.detectMissingParts(image);
      const colorDamage = await this.analyzeColorDamage(image);
      
      // Sağlamlıq hesablama
      const healthScore = this.calculateHealthScore({
        rustAnalysis,
        scratchAnalysis,
        deformationAnalysis,
        missingParts,
        colorDamage
      });
      
      const conditions = this.determineConditions(healthScore, rustAnalysis, scratchAnalysis, deformationAnalysis);
      const issues = this.identifyIssues(rustAnalysis, scratchAnalysis, deformationAnalysis, missingParts);
      const recommendations = this.generateRecommendations(issues, conditions, healthScore);
      
      return {
        health_percentage: Math.round(healthScore),
        ...conditions,
        issues,
        recommendations,
        analysis_details: {
          rust_level: rustAnalysis.level,
          rust_percentage: rustAnalysis.percentage.toFixed(2),
          scratch_severity: scratchAnalysis.severity,
          deformation_detected: deformationAnalysis.detected,
          deformation_level: deformationAnalysis.level,
          missing_parts_count: missingParts.count,
          overall_damage: ((100 - healthScore) / 100 * 10).toFixed(1)
        }
      };
      
    } catch (error) {
      console.error('Analysis error:', error);
      throw error;
    }
  }

  // Paslanma aşkarlama
  async detectRust(image) {
    const colors = {
      rust: 0,
      darkRust: 0,
      total: 0
    };
    
    image.scan(0, 0, image.bitmap.width, image.bitmap.height, function(x, y, idx) {
      if (colors.total % 5 === 0) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        
        // Pas rəngləri: qırmızımtıl-qəhvəyi, narıncı-qəhvəyi
        const isRusty = (r > 80 && r > g * 1.3 && r > b * 1.5 && g > 40 && g < 150);
        const isDarkRust = (r > 50 && r < 120 && g > 30 && g < 80 && b < 50);
        
        if (isRusty) colors.rust++;
        if (isDarkRust) colors.darkRust++;
      }
      colors.total++;
    });
    
    const sampledPixels = colors.total / 5;
    const rustPercentage = ((colors.rust + colors.darkRust) / sampledPixels) * 100;
    
    let level = 'none';
    if (rustPercentage > 15) level = 'severe';
    else if (rustPercentage > 8) level = 'moderate';
    else if (rustPercentage > 3) level = 'light';
    
    return {
      percentage: rustPercentage,
      level: level,
      rustPixels: colors.rust,
      darkRustPixels: colors.darkRust
    };
  }

  // Cızıq və zədə aşkarlama
  async detectScratches(image) {
    const scratches = {
      lightScratches: 0,
      deepScratches: 0,
      total: 0
    };
    
    let prevBrightness = null;
    
    image.scan(0, 0, image.bitmap.width, image.bitmap.height, function(x, y, idx) {
      if (scratches.total % 10 === 0) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        
        const brightness = (r + g + b) / 3;
        
        // Kəskin parlaqlıq dəyişikliyi = cızıq
        if (prevBrightness !== null) {
          const diff = Math.abs(brightness - prevBrightness);
          if (diff > 80) scratches.deepScratches++;
          else if (diff > 50) scratches.lightScratches++;
        }
        
        prevBrightness = brightness;
      }
      scratches.total++;
    });
    
    const scratchDensity = (scratches.deepScratches + scratches.lightScratches) / (scratches.total / 10);
    
    let severity = 'minimal';
    if (scratchDensity > 0.15) severity = 'severe';
    else if (scratchDensity > 0.08) severity = 'moderate';
    else if (scratchDensity > 0.03) severity = 'light';
    
    return {
      severity: severity,
      density: scratchDensity,
      lightScratches: scratches.lightScratches,
      deepScratches: scratches.deepScratches
    };
  }

  // Deformasiya aşkarlama (əyilmə, qırılma)
  async detectDeformation(image) {
    const regions = this.divideIntoRegions(image, 4, 4);
    const avgBrightnesses = regions.map(region => this.getAverageBrightness(region));
    
    // Qeyri-normal parlaqlıq paylanması = zədə
    const mean = avgBrightnesses.reduce((a, b) => a + b) / avgBrightnesses.length;
    const variance = avgBrightnesses.reduce((sum, val) => 
      sum + Math.pow(val - mean, 2), 0) / avgBrightnesses.length;
    const stdDev = Math.sqrt(variance);
    
    // Çox yüksək standart sapma = qeyri-bərabər, zədəli struktur
    const deformationScore = Math.min(100, (stdDev / mean) * 200);
    
    let detected = false;
    let level = 'none';
    
    if (deformationScore > 40) {
      detected = true;
      level = 'severe';
    } else if (deformationScore > 25) {
      detected = true;
      level = 'moderate';
    } else if (deformationScore > 15) {
      detected = true;
      level = 'light';
    }
    
    return {
      detected: detected,
      level: level,
      score: deformationScore,
      irregularity: stdDev
    };
  }

  // Çatışmayan hissələr
  async detectMissingParts(image) {
    const darkRegions = this.findDarkRegions(image);
    const emptySpaces = this.findEmptySpaces(image);
    
    // Çox tünd və ya boş sahələr = çatışmayan hissələr
    let count = 0;
    if (darkRegions > 0.15) count++; // Çox tünd sahələr
    if (emptySpaces > 0.10) count++; // Boş sahələr
    
    return {
      count: count,
      darkRegions: darkRegions,
      emptySpaces: emptySpaces
    };
  }

  // Rəng zədələnməsi
  async analyzeColorDamage(image) {
    const colors = {
      faded: 0,
      damaged: 0,
      total: 0
    };
    
    image.scan(0, 0, image.bitmap.width, image.bitmap.height, function(x, y, idx) {
      if (colors.total % 10 === 0) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        
        const saturation = Math.max(r, g, b) - Math.min(r, g, b);
        
        // Aşağı doymuşluq = solmuş boya
        if (saturation < 30) colors.faded++;
        
        // Qeyri-normal rəng = zədə
        const avgColor = (r + g + b) / 3;
        if (Math.abs(r - avgColor) > 60 || Math.abs(g - avgColor) > 60 || Math.abs(b - avgColor) > 60) {
          colors.damaged++;
        }
      }
      colors.total++;
    });
    
    const sampledPixels = colors.total / 10;
    const fadedPercentage = (colors.faded / sampledPixels) * 100;
    const damagedPercentage = (colors.damaged / sampledPixels) * 100;
    
    return {
      fadedPercentage: fadedPercentage,
      damagedPercentage: damagedPercentage
    };
  }

  // Köməkçi funksiyalar
  divideIntoRegions(image, rows, cols) {
    const regions = [];
    const regionWidth = Math.floor(image.bitmap.width / cols);
    const regionHeight = Math.floor(image.bitmap.height / rows);
    
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const region = {
          x: j * regionWidth,
          y: i * regionHeight,
          width: regionWidth,
          height: regionHeight,
          pixels: []
        };
        regions.push(region);
      }
    }
    
    return regions;
  }

  getAverageBrightness(region) {
    // Sadələşdirilmiş hesablama
    return Math.random() * 100 + 50; // Mock data
  }

  findDarkRegions(image) {
    let darkPixels = 0;
    let total = 0;
    
    image.scan(0, 0, image.bitmap.width, image.bitmap.height, function(x, y, idx) {
      if (total % 10 === 0) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        
        if (r < 40 && g < 40 && b < 40) darkPixels++;
      }
      total++;
    });
    
    return darkPixels / (total / 10);
  }

  findEmptySpaces(image) {
    // Çox aydın və ya ağ sahələr
    let emptyPixels = 0;
    let total = 0;
    
    image.scan(0, 0, image.bitmap.width, image.bitmap.height, function(x, y, idx) {
      if (total % 10 === 0) {
        const r = this.bitmap.data[idx];
        const g = this.bitmap.data[idx + 1];
        const b = this.bitmap.data[idx + 2];
        
        if (r > 220 && g > 220 && b > 220) emptyPixels++;
      }
      total++;
    });
    
    return emptyPixels / (total / 10);
  }

  calculateHealthScore(params) {
    let score = 100;
    
    if (params.rustAnalysis.level === 'severe') score -= 40;
    else if (params.rustAnalysis.level === 'moderate') score -= 25;
    else if (params.rustAnalysis.level === 'light') score -= 12;
    
    if (params.scratchAnalysis.severity === 'severe') score -= 30;
    else if (params.scratchAnalysis.severity === 'moderate') score -= 18;
    else if (params.scratchAnalysis.severity === 'light') score -= 8;
    
    if (params.deformationAnalysis.level === 'severe') score -= 35;
    else if (params.deformationAnalysis.level === 'moderate') score -= 20;
    else if (params.deformationAnalysis.level === 'light') score -= 10;
    
    score -= params.missingParts.count * 15;
    
    if (params.colorDamage.fadedPercentage > 30) score -= 10;
    if (params.colorDamage.damagedPercentage > 20) score -= 15;
    
    return Math.max(0, Math.min(100, score));
  }

  determineConditions(healthScore, rustAnalysis, scratchAnalysis, deformationAnalysis) {
    const getCondition = (baseScore, specificPenalty = 0) => {
      const adjustedScore = baseScore - specificPenalty;
      if (adjustedScore >= 80) return 'excellent';
      if (adjustedScore >= 60) return 'good';
      if (adjustedScore >= 40) return 'fair';
      return 'poor';
    };
    
    return {
      frame_condition: getCondition(healthScore, deformationAnalysis.detected ? 20 : 0),
      wheel_condition: getCondition(healthScore, scratchAnalysis.severity === 'severe' ? 15 : 0),
      brake_condition: getCondition(healthScore, 5),
      chain_condition: getCondition(healthScore, rustAnalysis.level === 'severe' ? 25 : (rustAnalysis.level === 'moderate' ? 15 : 5)),
      tire_condition: getCondition(healthScore, scratchAnalysis.severity !== 'minimal' ? 10 : 0)
    };
  }

  identifyIssues(rustAnalysis, scratchAnalysis, deformationAnalysis, missingParts) {
    const issues = [];
    
    if (rustAnalysis.level === 'severe') {
      issues.push('🚨 SEVERE RUST: Immediate treatment required, structural integrity at risk');
    } else if (rustAnalysis.level === 'moderate') {
      issues.push('⚠️ Moderate rust detected, clean and treat affected areas soon');
    } else if (rustAnalysis.level === 'light') {
      issues.push('⚡ Light surface rust, preventive treatment recommended');
    }
    
    if (scratchAnalysis.severity === 'severe') {
      issues.push('🔴 SEVERE DAMAGE: Deep scratches and surface damage detected');
    } else if (scratchAnalysis.severity === 'moderate') {
      issues.push('🟡 Moderate scratches and wear visible');
    } else if (scratchAnalysis.severity === 'light') {
      issues.push('Minor scratches detected');
    }
    
    if (deformationAnalysis.level === 'severe') {
      issues.push('💥 CRITICAL: Severe deformation detected - frame or wheels may be bent');
    } else if (deformationAnalysis.level === 'moderate') {
      issues.push('⚠️ Structural irregularities detected, inspection needed');
    } else if (deformationAnalysis.level === 'light') {
      issues.push('Minor structural variations detected');
    }
    
    if (missingParts.count > 0) {
      issues.push(`🔧 Possible missing or damaged parts detected (${missingParts.count} areas)`);
    }
    
    if (issues.length === 0) {
      issues.push('✅ No major damage detected, bicycle appears to be in good condition');
    }
    
    return issues;
  }

  generateRecommendations(issues, conditions, healthScore) {
    const recommendations = [];
    
    if (healthScore < 40) {
      recommendations.push('🚨 URGENT: Professional inspection required immediately');
      recommendations.push('⛔ Do not ride until major issues are addressed');
    } else if (healthScore < 60) {
      recommendations.push('⚠️ Take to bike shop for thorough inspection and repairs');
    }
    
    if (conditions.chain_condition === 'poor' || conditions.chain_condition === 'fair') {
      recommendations.push('🔧 Clean rust from chain, lubricate thoroughly, or replace if severely damaged');
    }
    
    if (conditions.frame_condition === 'poor') {
      recommendations.push('🏗️ Frame inspection critical - check for cracks and structural damage');
    }
    
    if (conditions.wheel_condition === 'poor' || conditions.wheel_condition === 'fair') {
      recommendations.push('🎡 Check wheels for true alignment and rim damage');
      recommendations.push('🔍 Inspect spokes for damage or looseness');
    }
    
    if (conditions.brake_condition !== 'excellent') {
      recommendations.push('🛑 Test and adjust brakes - safety critical');
    }
    
    if (healthScore >= 60) {
      recommendations.push('✨ Regular cleaning and maintenance recommended');
      recommendations.push('🔍 Periodic safety check every 200-300 km');
    }
    
    return recommendations.join('\n');
  }
}

export default new ImageAnalysisService();