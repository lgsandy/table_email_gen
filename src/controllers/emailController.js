import express from 'express';
import path from 'path';
import fs from 'fs-extra';
import { EmailGeneratorService } from '../services/generator.js';
import { TemplateParserService } from '../services/parser.js';
import config from '../config/index.js';

const router = express.Router();
const generatorService = new EmailGeneratorService();
const parserService = new TemplateParserService();

// Helper to list all sample HTML templates in workspace
const getSampleTemplates = async () => {
  const files = await fs.readdir(config.workspaceDir);
  return files.filter(f => {
    return f.endsWith('.html') && 
           f !== 'index.html' && 
           !f.startsWith('node_modules') &&
           f !== 'package.json';
  });
};

/**
 * GET /api/templates
 * List all available sample templates.
 */
router.get('/templates', async (req, res) => {
  try {
    const templates = await getSampleTemplates();
    res.json({ success: true, templates });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/extract-tokens
 * Extract style tokens from a specific template.
 */
router.post('/extract-tokens', async (req, res) => {
  const { template } = req.body;
  if (!template) {
    return res.status(400).json({ success: false, error: 'template name is required' });
  }

  try {
    const templatePath = path.join(config.workspaceDir, template);
    const tokens = await parserService.parseTemplate(templatePath);
    res.json({ success: true, template, tokens });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/generate
 * Generate new email for a template using emailData.json.
 */
router.post('/generate', async (req, res) => {
  const { template, dataFile = 'emailData.json' } = req.body;
  if (!template) {
    return res.status(400).json({ success: false, error: 'template name is required' });
  }

  try {
    const templatePath = path.join(config.workspaceDir, template);
    const dataPath = path.join(config.workspaceDir, dataFile);

    const result = await generatorService.generateEmail(templatePath, dataPath);
    res.json({
      success: true,
      message: 'Email generated successfully',
      result
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/generate-all
 * Generate new emails for all available templates using emailData.json.
 */
router.post('/generate-all', async (req, res) => {
  const { dataFile = 'emailData.json' } = req.body;

  try {
    const templates = await getSampleTemplates();
    const dataPath = path.join(config.workspaceDir, dataFile);
    const results = [];

    for (const template of templates) {
      console.log(`Generating email for template: ${template}`);
      const templatePath = path.join(config.workspaceDir, template);
      try {
        const result = await generatorService.generateEmail(templatePath, dataPath);
        results.push({ template, success: true, result });
      } catch (err) {
        console.error(`Error generating for ${template}:`, err);
        results.push({ template, success: false, error: err.message });
      }
    }

    res.json({
      success: true,
      message: `Processed ${templates.length} templates`,
      results
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
