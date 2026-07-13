import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load environment variables from .env
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '../../');

const config = {
  port: process.env.PORT || 3000,
  azureResourceName: process.env.AZURE_RESOURCE_NAME || '',
  azureApiKey: process.env.AZURE_API_KEY || '',
  azureDeploymentName: process.env.AZURE_DEPLOYMENT_NAME || '',
  workspaceDir: projectRoot,
  outputDir: path.join(projectRoot, 'output')
};

// Check if critical Azure credentials are provided
export const validateConfig = () => {
  const missing = [];
  if (!config.azureResourceName) missing.push('AZURE_RESOURCE_NAME');
  if (!config.azureApiKey) missing.push('AZURE_API_KEY');
  if (!config.azureDeploymentName) missing.push('AZURE_DEPLOYMENT_NAME');
  
  if (missing.length > 0) {
    console.warn(`[Config Warning]: Missing environment variables: ${missing.join(', ')}`);
    console.warn('[Config Warning]: Please ensure they are set in the .env file or environment.');
    return false;
  }
  return true;
};

export default config;
