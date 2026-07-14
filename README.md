# Pharma & Medical Marketing Email Generator Backend

A Node.js backend and CLI tool built to parse design tokens (colors, fonts, structures) from sample HTML email templates and generate new responsive email campaigns using clinical data from `emailData.json`. The output is generated as standard **MJML** and then compiled into highly compatible, responsive **HTML** for all major email clients (including Outlook desktop applications).

---

## Features

1. **Design Token Parser**: Extracts font families, brand colors, layout helpers, and structures using `cheerio`.
2. **Clinical Content Injection**: Dynamically maps claims, footnotes, references, glossaries, and image figures from `emailData.json` into the generated template.
3. **MJML Generation**: Employs Vercel AI SDK (`ai` + `@ai-sdk/azure`) to generate clean, native MJML code that mirrors the sample template's style and layout.
4. **Separate Mobile & Desktop Tables**: Preserves responsive table architectures. If a template has separate desktop (`mobile_hide` class) and mobile (`mobile_show` class) structures (like `table_2_design.html`), the LLM compiles both tables into MJML, transforming clinical text data (such as bar charts or dosage recommendations) into responsive table content.
5. **MJML to HTML Compilation**: Translates the generated MJML into production-ready HTML using the official `mjml` library.
6. **Dual Entry Points**: Fully featured Express REST API for web-based flows and a CLI tool for direct terminal operations.

---

## Getting Started

### 1. Configuration
Copy `.env.example` to `.env` and fill in your Azure OpenAI credentials:
```env
PORT=3000
AZURE_RESOURCE_NAME=your-azure-resource-name
AZURE_DEPLOYMENT_NAME=your-azure-openai-deployment-name
AZURE_API_KEY=your-azure-openai-api-key
```

### 2. Command Line Interface (CLI)
You can run the generator directly from your terminal:

*   **Generate email for a single template**:
    ```bash
    node src/cli.js --template ProjectID_00597.html
    ```
*   **Generate emails for all templates in the workspace**:
    ```bash
    node src/cli.js --all
    ```
*   **Specify a custom data source**:
    ```bash
    node src/cli.js --template table_2_design.html --data emailData.json
    node src/cli.js --template ProjectID_00707.html --data emailData.json
    ```

Generated files will be saved in the `output/` directory (e.g. `output/table_2_design_69cce96162b02acf0ceba2ab.mjml` and `.html`).

### 3. Express REST API
Start the Express server:
```bash
npm start
```

The API endpoints will be available at `http://localhost:3000/api`:

*   `GET /api/templates`: List all available sample templates in the workspace.
*   `POST /api/extract-tokens`: Extract style tokens for a specific template.
    *   *Body*: `{ "template": "ProjectID_00597.html" }`
*   `POST /api/generate`: Generate MJML/HTML for a single template.
    *   *Body*: `{ "template": "table_2_design.html", "dataFile": "emailData.json" }`
*   `POST /api/generate-all`: Bulk-generate emails for all templates in the workspace.
    *   *Body*: `{ "dataFile": "emailData.json" }` (optional)
