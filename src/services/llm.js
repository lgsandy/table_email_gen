import { createAzure } from '@ai-sdk/azure';
import config from '../config/index.js';

let azureInstance = null;

/**
 * Get or initialize the Azure OpenAI provider instance.
 */
export const getAzureProvider = () => {
  if (!azureInstance) {
    if (!config.azureResourceName || !config.azureApiKey) {
      throw new Error(
        'Azure OpenAI configuration is incomplete. ' +
        'Please ensure AZURE_RESOURCE_NAME and AZURE_API_KEY are configured.'
      );
    }
    azureInstance = createAzure({
      resourceName: config.azureResourceName,
      apiKey: config.azureApiKey,
    });
  }
  return azureInstance;
};

/**
 * Retrieve the configured Azure model instance.
 */
export const getModel = () => {
  const provider = getAzureProvider();
  if (!config.azureDeploymentName) {
    throw new Error('AZURE_DEPLOYMENT_NAME is not configured in environment.');
  }
  return provider(config.azureDeploymentName);
};
