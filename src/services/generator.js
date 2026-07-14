import fs from 'fs-extra';
import path from 'path';
import { generateText } from 'ai';
import mjml2html from 'mjml';
import { getModel } from './llm.js';
import { TemplateParserService } from './parser.js';
import config from '../config/index.js';

export class EmailGeneratorService {
  constructor() {
    this.parser = new TemplateParserService();
  }

  /**
   * Generates a new email (MJML and compiled HTML) based on a template and a data payload.
   * @param {string} templatePath Path to the sample template HTML file
   * @param {string} dataPath Path to the emailData.json file
   * @returns {Promise<Object>} Paths to the generated MJML and HTML files
   */
  async generateEmail(templatePath, dataPath) {
    // 1. Load and parse the template design tokens
    console.log(`Parsing template design tokens from: ${templatePath}...`);
    const designTokens = await this.parser.parseTemplate(templatePath);
    const templateName = path.basename(templatePath, '.html');

    // 2. Load the input data
    console.log(`Loading email data from: ${dataPath}...`);
    if (!await fs.pathExists(dataPath)) {
      throw new Error(`Data file not found: ${dataPath}`);
    }
    const dataContent = await fs.readJson(dataPath);
    
    // We assume dataContent is an array, take the first element for now
    const emailData = Array.isArray(dataContent) ? dataContent[0] : dataContent;
    const assetId = emailData.asset_id || 'new_email';

    // 3. Construct prompt & request LLM (Azure OpenAI) to write MJML
    console.log(`Calling Azure OpenAI model to generate MJML for ${templateName}...`);
    const model = getModel();

    const systemPrompt = `You are a specialist in creating high-quality pharma and medical marketing emails in MJML (Mailjet Markup Language).
Your goal is to output clean, well-formatted, responsive MJML code that mimics the design tokens, layouts, fonts, brand styles, and structures of the provided sample template, but incorporates the clinical content and data from the provided JSON.

CRITICAL INSTRUCTIONS:
1. Your response MUST consist ONLY of the raw, valid MJML code beginning with <mjml> and ending with </mjml>. 
2. Do NOT wrap your output in markdown code blocks (e.g. do NOT use \`\`\`xml or \`\`\`mjml).
3. Do NOT provide any pre-text, post-text, explanations, comments, or notes outside the <mjml> tags.
4. Ensure the design tokens (brand colors, fonts, margins, headers, footers, logo placements) match the sample email exactly.
5. If the sample email includes a table layout (or hasSeparateTableDesign is true), you MUST generate a responsive table design with BOTH desktop and mobile versions:
   - Define custom CSS rules to toggle desktop/mobile visibility. These toggle rules AND every @media query MUST be placed in a NON-INLINE <mj-style> block (i.e. plain <mj-style> ... </mj-style> WITHOUT the inline="inline" attribute). NEVER put media queries or these display-toggle rules inside <mj-style inline="inline">: MJML inlines those rules into each element's style attribute and silently DROPS the @media query, which leaves .mobile_show elements permanently display:none (invisible on every device) and .mobile_hide elements always visible. Use a separate <mj-style inline="inline"> block ONLY for simple font/color rules that are safe to inline. The toggle rules to place in the non-inline block are:
     - .mobile_hide { display: inherit !important; }
     - .mobile_show { display: none !important; }
     - Inside @media (max-width:480px):
       - .mobile_hide { display: none !important; }
       - .mobile_show { display: block !important; width: 100% !important; }
   - The desktop table (marked with css-class="mobile_hide" or class="mobile_hide") must have the exact same structure, styling, and number of columns as the desktop table in the template (e.g., a 3-column table with "Adverse reaction | Severity | Dose modification" or "Adherence | BIKTARVY® | DTG + 2 NRTIs").
   - The mobile table (marked with css-class="mobile_show" or class="mobile_show") MUST match the mobile table design in the template EXACTLY:
     * It must stack the items by rendering full-width colored header rows for each main category/adverse reaction (e.g., background-color: #01315F, color: #ffffff).
     * Under each category header, it must render a 2-column table with headers matching the template's column headers (e.g., "Severity" and "Dose modification" or "Regimen" and "Eficacia") and the corresponding values.
     * Keep all borders, padding, font-sizes, background colors, and line-heights of the headers and rows identical to the original template's mobile table design.
6. Make sure all footnotes, references, and glossaries are populated at the bottom of the email in the same styling as the template.
7. You MUST replace the content-related figure or chart images from the template with the component images provided in the JSON data. For example, in a template with two main data/chart images, the first chart image must be replaced with the first component's image_url, and the second chart image must be replaced with the second component's image_url. Do NOT duplicate them, and do NOT keep the original template chart images. Keep only the general header background/banner images, brand logos, and footer logos from the original template.
8. If the template was in Spanish or another language, and the input data is in English, translate the clinical content appropriately to match the recipient's language in the template (e.g., use Spanish headers and salutations like "Estimado Dr./Dra", but clinical terms can be kept or translated as appropriate for professional accuracy).
9. Always append units (such as 'px' or '%') to size-related attributes in MJML tags (e.g. use <mj-body width="600px"> instead of width="600", and width="150px" inside <mj-image>, etc.). IMPORTANT EXCEPTION: the width attribute of <mj-image> MUST be in px (e.g. width="600px") — MJML rejects percentage widths on <mj-image> and drops them, which makes the image collapse to its tiny intrinsic size. For a full-width image, either OMIT the width attribute entirely (mj-image fills its container by default) or set an explicit px width (e.g. width="600px"). NEVER write width="100%" (or any % value) on an <mj-image>.
10. While placing the email content data, you MUST follow this exact section order:
    - Section 1: All elements of 'key_claims' (render their 'content' property values).
    - Section 2: All elements of 'supporting_claims' (render their 'content' property values).
    - Section 3: All elements of 'reusable_text' / 'reusable_texts' (render their 'content' property values).
    - Section 4: All components from the 'components' array, structured based on whether the component is a chart/figure or not. Classify a component as a CHART/FIGURE if EITHER of these is true (case-insensitive):
        (a) its 'component_type' matches "Data chart", "data graphics", "pie chart", "barchart", "figure", or "Illustration"; OR
        (b) its 'content' or 'name' text clearly describes a chart or figure — e.g. it contains phrases like "bar chart", "pie chart", "line chart", "y-axis", "x-axis", "axis", "data series", "p-value"/"p-values", "%)", or otherwise reads as OCR of a graphic. This overrides a misleading 'component_type' value: a component labeled "logo" whose content is actually a bar chart MUST be treated as a chart/figure, NOT as a logo.
      * If the component is a CHART/FIGURE:
        - Render as a full-width column (100% width).
        - If the component's 'content' description is a long structural OCR text (describing axes, bars, series details, or p-values) that duplicates or matches the key/supporting claims or reusable text already displayed in Sections 1-3, do NOT repeat it as a paragraph of standard body text. Instead, only use it as the alt text attribute of the component image, and render only the component's 'image_url' image in the section.
        - If it is not duplicate, render the component's 'content' text first, then the 'image_url' image.
      * Otherwise (a genuine small brand/logo image whose 'content' does NOT describe a chart, e.g. an actual "logo"):
        - Render in a 2-column layout with a 70% width column on the left and a 30% width column on the right.
        - First column (70%): Place the component's 'content' text.
        - Second column (30%): Place the component's 'image_url' image.
10b. To give a content element a filled/banner background (for example a colored key-claim bar with white or cream text on a red fill), you MUST use the "container-background-color" attribute on <mj-text>, <mj-image>, <mj-table>, and <mj-divider> — these components do NOT support a plain "background-color" attribute and MJML silently drops it, leaving unstyled text on a white background. Reserve "background-color" for <mj-section>, <mj-column>, <mj-wrapper>, and <mj-button>, which do support it. Example for a red key-claim banner: <mj-text container-background-color="#CF0A2C" color="#ffffff" font-weight="700" align="center" padding="5px 25px">...</mj-text>.
11. Strictly follow MJML nesting rules: <mj-section> and <mj-wrapper> can ONLY be placed inside <mj-body> or at the top level of the body. Do NOT nest <mj-section> or <mj-wrapper> inside <mj-column> or inside other <mj-section> elements. Inside <mj-column>, you can only place content components like <mj-text>, <mj-image>, <mj-divider>, <mj-spacer>, <mj-button>, or <mj-raw>.
12. Flatten nested HTML layout tables: Do NOT use nested <mj-section> or <mj-wrapper> tags. Instead, flatten the layout into sequential <mj-section> elements at the top level of the <mj-body>, and use <mj-column> tags side-by-side inside the section to represent columns. To add margins, adjust the padding attribute of the <mj-section> or <mj-column> directly (e.g. padding="0px 20px") instead of using helper empty columns or nested sections.
13. Do NOT add any extra sections, safety information, drug warnings, nurse educator callouts, or closing signature blocks that are not present in the input JSON ('emailData.json'). Do NOT hallucinate any content. Any clinical information, references, footnotes, or safety warnings must come strictly and exclusively from the input JSON data. Remove any drug-specific safety information or text paragraphs from the original template that are not in the JSON data, retaining only the template's branding elements, general layout spacers, and salutations.`;

    const userPrompt = `Here is the parsed design token metadata and structure of the sample email:
${JSON.stringify({
  title: designTokens.title,
  fonts: designTokens.fonts,
  colors: designTokens.colors,
  structure: designTokens.structure,
  styleRules: designTokens.styles
}, null, 2)}

Here is the minified body HTML of the sample email to understand the layout details:
---
${designTokens.bodyHtml}
---

Here is the JSON data containing the clinical claims, components (with image URLs), footnotes, references, and glossary to inject:
---
${JSON.stringify(emailData, null, 2)}
---

Generate the complete, responsive MJML code that reflects this data and matches the sample's design structure closely.`;

    const { text } = await generateText({
      model,
      system: systemPrompt,
      prompt: userPrompt
    });

    // Clean up the model output
    let mjmlCode = text.trim();
    if (mjmlCode.startsWith('```')) {
      mjmlCode = mjmlCode.replace(/^```(mjml|xml|html)?/i, '').replace(/```$/i, '').trim();
    }

    // Double check it starts with <mjml>
    if (!mjmlCode.startsWith('<mjml>')) {
      // Find the first index of <mjml>
      const idx = mjmlCode.indexOf('<mjml>');
      if (idx !== -1) {
        mjmlCode = mjmlCode.substring(idx);
      }
    }

    // Safety net: hoist @media queries and mobile/desktop toggle rules out of any
    // inline <mj-style> block into a non-inline one. MJML inlines the rules inside
    // <mj-style inline="inline"> into element style attributes and silently drops
    // @media queries, which would leave .mobile_show blocks permanently hidden and
    // .mobile_hide blocks permanently visible on every device.
    mjmlCode = this.hoistResponsiveStyles(mjmlCode);

    // Safety net: MJML rejects percentage widths on <mj-image> and drops the
    // attribute, collapsing the image to its tiny intrinsic size. Strip any
    // percentage width from <mj-image> tags so the image stays fluid (full
    // container width), which is the intended behaviour for width="100%".
    mjmlCode = this.fixImageWidths(mjmlCode);

    // Safety net: on content-level components (mj-text, mj-image, mj-table,
    // mj-divider) MJML has NO `background-color` attribute — the cell/banner
    // background is set with `container-background-color`. A `background-color`
    // on these is silently dropped, so a colored banner (e.g. a red key-claim
    // bar) loses its fill and only the text color remains. Rename it.
    mjmlCode = this.fixContainerBackgrounds(mjmlCode);

    // 4. Save the generated MJML file
    const outputDir = config.outputDir;
    await fs.ensureDir(outputDir);

    const baseName = `${templateName}_${assetId}`;
    const mjmlFilePath = path.join(outputDir, `${baseName}.mjml`);
    const htmlFilePath = path.join(outputDir, `${baseName}.html`);

    await fs.writeFile(mjmlFilePath, mjmlCode, 'utf-8');
    console.log(`Saved MJML file to: ${mjmlFilePath}`);

    // 5. Compile MJML to HTML
    console.log(`Compiling MJML to HTML using mjml library...`);
    let htmlContent = '';
    try {
      const compilationResult = mjml2html(mjmlCode, {
        keepComments: false,
        validationLevel: 'soft'
      });

      if (compilationResult.errors && compilationResult.errors.length > 0) {
        console.warn(`[MJML Compiler Warning]: Compilation completed with errors:`, compilationResult.errors);
      }

      htmlContent = compilationResult.html;
    } catch (err) {
      console.error('MJML Compilation failed. Generating fallback plain text or basic HTML.', err);
      throw new Error(`Failed to compile MJML to HTML: ${err.message}`);
    }

    // 6. Save the compiled HTML file
    await fs.writeFile(htmlFilePath, htmlContent, 'utf-8');
    console.log(`Saved compiled HTML file to: ${htmlFilePath}`);

    return {
      mjmlFile: mjmlFilePath,
      htmlFile: htmlFilePath,
      mjmlSize: mjmlCode.length,
      htmlSize: htmlContent.length
    };
  }

  /**
   * Rename `background-color` to `container-background-color` on content-level
   * MJML components that do not support `background-color` (`mj-text`,
   * `mj-image`, `mj-table`, `mj-divider`). On these, `background-color` is not a
   * valid attribute and is dropped during compilation, so a colored cell/banner
   * loses its fill. `container-background-color` fills the surrounding cell,
   * which is the intended banner behaviour. Components that DO support
   * `background-color` (mj-section, mj-column, mj-wrapper, mj-button, mj-hero)
   * are left untouched. Tags that already declare `container-background-color`
   * are skipped to avoid producing a duplicate attribute.
   * @param {string} mjml Generated MJML source
   * @returns {string} MJML with container backgrounds corrected
   */
  fixContainerBackgrounds(mjml) {
    const tagRegex = /<mj-(?:text|image|table|divider)\b[^>]*>/gi;
    return mjml.replace(tagRegex, (tag) => {
      if (/\bcontainer-background-color\s*=/i.test(tag)) {
        return tag; // already set explicitly; don't clobber or duplicate
      }
      return tag.replace(/\bbackground-color(\s*=)/i, 'container-background-color$1');
    });
  }

  /**
   * Remove percentage `width` attributes from `<mj-image>` tags. MJML only
   * accepts px widths on `<mj-image>`; a percentage value is rejected and
   * silently dropped during compilation, leaving the image at its intrinsic
   * (often tiny) size. Dropping the attribute lets the image stay fluid and
   * fill its container width, which is what `width="100%"` was meant to do.
   * @param {string} mjml Generated MJML source
   * @returns {string} MJML with percentage mj-image widths removed
   */
  fixImageWidths(mjml) {
    return mjml.replace(/<mj-image\b[^>]*>/gi, (tag) =>
      tag.replace(/\s+width=(["'])\s*\d+(?:\.\d+)?%\s*\1/i, '')
    );
  }

  /**
   * Move @media queries and .mobile_hide/.mobile_show toggle rules out of any
   * `<mj-style inline="inline">` block into a single non-inline `<mj-style>` block.
   * These rules must NOT be inlined: MJML drops @media queries during inlining, and
   * an inlined `.mobile_show { display:none }` can never be flipped back on mobile.
   * @param {string} mjml Generated MJML source
   * @returns {string} MJML with responsive rules preserved in a non-inline block
   */
  hoistResponsiveStyles(mjml) {
    const inlineBlockRegex = /<mj-style\s+inline=["']inline["']\s*>([\s\S]*?)<\/mj-style>/gi;
    const hoisted = [];

    let changed = false;
    let newMjml = mjml.replace(inlineBlockRegex, (fullMatch, css) => {
      const { keptCss, movedCss } = this.splitInlineCss(css);
      if (!movedCss.trim()) {
        return fullMatch; // nothing responsive in this block, leave it untouched
      }
      changed = true;
      hoisted.push(movedCss.trim());
      // Drop the inline block entirely if nothing inlinable remains
      return keptCss.trim() ? `<mj-style inline="inline">\n${keptCss.trim()}\n</mj-style>` : '';
    });

    if (!changed) {
      return mjml;
    }

    const hoistedBlock = `<mj-style>\n${hoisted.join('\n')}\n</mj-style>`;

    if (/<\/mj-head>/i.test(newMjml)) {
      return newMjml.replace(/<\/mj-head>/i, `${hoistedBlock}\n</mj-head>`);
    }
    // No <mj-head>: create one right after the opening <mjml> tag.
    return newMjml.replace(/<mjml[^>]*>/i, (openTag) => `${openTag}\n<mj-head>\n${hoistedBlock}\n</mj-head>`);
  }

  /**
   * Split a block of CSS into rules safe to inline (`keptCss`) and responsive rules
   * that must stay in a non-inline stylesheet (`movedCss`): every @media query plus
   * any rule whose selector references .mobile_hide or .mobile_show. Source order is
   * preserved so later @media overrides win over the base toggle rules.
   * @param {string} css Raw CSS text from an inline mj-style block
   * @returns {{ keptCss: string, movedCss: string }}
   */
  splitInlineCss(css) {
    let keptCss = '';
    let movedCss = '';
    let i = 0;
    const n = css.length;

    // Walk the top-level CSS, matching braces so nested @media contents stay intact.
    const readBalancedBlock = (openBraceIndex) => {
      let depth = 1;
      let j = openBraceIndex + 1;
      while (j < n && depth > 0) {
        if (css[j] === '{') depth++;
        else if (css[j] === '}') depth--;
        j++;
      }
      return j; // index just past the matching closing brace
    };

    while (i < n) {
      const rest = css.slice(i);

      // Preserve leading whitespace/comments that aren't part of a rule.
      const openRel = rest.indexOf('{');
      if (openRel === -1) {
        keptCss += rest;
        break;
      }

      const selector = rest.slice(0, openRel);
      const openAbs = i + openRel;
      const end = readBalancedBlock(openAbs);
      const rule = css.slice(i, end);

      if (/@media/i.test(selector) || /\.mobile_hide|\.mobile_show/i.test(selector)) {
        movedCss += rule.trim() + '\n';
      } else {
        keptCss += rule.trim() + '\n';
      }
      i = end;
    }

    return { keptCss, movedCss };
  }
}
