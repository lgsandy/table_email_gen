import path from 'path';
import fs from 'fs-extra';
import { EmailGeneratorService } from './services/generator.js';
import config, { validateConfig } from './config/index.js';

const showUsage = () => {
  console.log(`
Usage Options:
  node src/cli.js --template <file_name> [--data <data_file>]  Generate email for a single template
  node src/cli.js --all [--data <data_file>]                 Generate emails for all templates in the workspace
  node src/cli.js --help                                     Show this usage guide

Arguments:
  --template    Name of the HTML template file in the root workspace directory
  --data        Name of the JSON data file in the root workspace directory (default: emailData.json)
  --all         Processes all .html files (excluding output directory, node_modules) in the workspace
`);
};

const run = async () => {
  const args = process.argv.slice(2);
  
  if (args.includes('--help') || args.includes('-h') || args.length === 0) {
    showUsage();
    process.exit(0);
  }

  // Validate configurations first
  if (!validateConfig()) {
    console.error('[Error] Azure OpenAI configuration is missing. Please set environment variables in a .env file.');
    process.exit(1);
  }

  let template = null;
  let runAll = false;
  let dataFile = 'emailData.json';

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--template') {
      template = args[i + 1];
      i++;
    } else if (args[i] === '--all') {
      runAll = true;
    } else if (args[i] === '--data') {
      dataFile = args[i + 1];
      i++;
    }
  }

  const generatorService = new EmailGeneratorService();
  const dataPath = path.join(config.workspaceDir, dataFile);

  if (!await fs.pathExists(dataPath)) {
    console.error(`[Error] Data file not found: ${dataPath}`);
    process.exit(1);
  }

  if (runAll) {
    console.log('--- Bulk Email Generation Started ---');
    try {
      const files = await fs.readdir(config.workspaceDir);
      const templates = files.filter(f => {
        return f.endsWith('.html') && 
               f !== 'index.html' && 
               !f.startsWith('node_modules') &&
               f !== 'package.json';
      });

      console.log(`Found ${templates.length} templates in the workspace: ${templates.join(', ')}`);

      for (const t of templates) {
        console.log(`\nProcessing: ${t}`);
        const templatePath = path.join(config.workspaceDir, t);
        try {
          const result = await generatorService.generateEmail(templatePath, dataPath);
          console.log(`[Success] Compiled template: ${t}`);
          console.log(`  MJML output: ${result.mjmlFile} (${result.mjmlSize} bytes)`);
          console.log(`  HTML output: ${result.htmlFile} (${result.htmlSize} bytes)`);
        } catch (err) {
          console.error(`[Failed] Error generating email for template ${t}:`, err.message);
        }
      }
      console.log('\n--- Bulk Email Generation Completed ---');
    } catch (err) {
      console.error('Error listing templates:', err);
      process.exit(1);
    }
  } else if (template) {
    console.log(`--- Single Email Generation Started ---`);
    console.log(`Template: ${template}`);
    console.log(`Data Source: ${dataFile}`);

    const templatePath = path.join(config.workspaceDir, template);
    if (!await fs.pathExists(templatePath)) {
      console.error(`[Error] Template file not found: ${templatePath}`);
      process.exit(1);
    }

    try {
      const result = await generatorService.generateEmail(templatePath, dataPath);
      console.log('\n--- Single Email Generation Completed ---');
      console.log(`[Success] Email generated successfully!`);
      console.log(`  MJML output: ${result.mjmlFile} (${result.mjmlSize} bytes)`);
      console.log(`  HTML output: ${result.htmlFile} (${result.htmlSize} bytes)`);
    } catch (err) {
      console.error('[Error] Generation failed:', err.message);
      process.exit(1);
    }
  } else {
    console.error('[Error] Invalid command usage. Specify either --template <file> or --all.');
    showUsage();
    process.exit(1);
  }
};

run().catch(err => {
  console.error('[Fatal Error] CLI script crashed:', err);
  process.exit(1);
});
