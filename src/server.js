import express from 'express';
import config, { validateConfig } from './config/index.js';
import emailRouter from './controllers/emailController.js';

const app = express();

// Standard middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Register routes
app.use('/api', emailRouter);

// Basic health check route
app.get('/health', (req, res) => {
  res.json({ status: 'UP', timestamp: new Date() });
});

// Validate environmental variables at start
validateConfig();

app.listen(config.port, () => {
  console.log(`==================================================`);
  console.log(`Pharma Email Generator Backend running on port: ${config.port}`);
  console.log(`Workspace directory: ${config.workspaceDir}`);
  console.log(`Output directory: ${config.outputDir}`);
  console.log(`==================================================`);
});
