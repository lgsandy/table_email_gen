import fs from 'fs-extra';
import * as cheerio from 'cheerio';

/**
 * Service to extract design tokens and structure from a sample HTML email.
 */
export class TemplateParserService {
  /**
   * Parse a sample HTML file to extract styling and structural metadata.
   * @param {string} filePath Absolute path to the template HTML file
   * @returns {Promise<Object>} Design tokens and metadata
   */
  async parseTemplate(filePath) {
    if (!await fs.pathExists(filePath)) {
      throw new Error(`Template file not found: ${filePath}`);
    }

    const htmlContent = await fs.readFile(filePath, 'utf-8');
    const $ = cheerio.load(htmlContent);
    
    const title = $('title').text() || '';
    const fonts = this.extractFonts($);
    const colors = this.extractColors(htmlContent);
    const styles = this.extractStyles($);
    const structure = this.analyzeStructure($);
    
    this.truncateLongTexts($);
    const bodyHtml = this.cleanHtml($('body').html() || '');

    const designTokens = {
      title,
      fonts,
      colors,
      styles,
      structure,
      bodyHtml
    };

    return designTokens;
  }

  /**
   * Traverse DOM and truncate text nodes longer than 50 characters.
   */
  truncateLongTexts($) {
    $('*').contents().each((i, node) => {
      if (node.type === 'text') {
        const text = node.data.trim();
        if (text.length > 50) {
          node.data = ' ' + text.substring(0, 40) + '... [TRUNCATED] ';
        }
      }
    });
  }

  /**
   * Extract font families from stylesheet rules.
   */
  extractFonts($) {
    const fonts = new Set();
    $('style').each((i, el) => {
      const css = $(el).text();
      const matches = css.match(/font-family\s*:\s*([^;}\n]+)/gi);
      if (matches) {
        matches.forEach(m => {
          const parts = m.split(':');
          if (parts[1]) {
            fonts.add(parts[1].trim().replace(/['"]/g, ''));
          }
        });
      }
    });

    // Fallback search in inline styles
    $('[style*="font-family"]').each((i, el) => {
      const style = $(el).attr('style');
      const matches = style.match(/font-family\s*:\s*([^;]+)/i);
      if (matches && matches[1]) {
        fonts.add(matches[1].trim().replace(/['"]/g, ''));
      }
    });

    return Array.from(fonts);
  }

  /**
   * Extract hex, rgb, or named colors from the file content.
   */
  extractColors(htmlContent) {
    const hexColors = htmlContent.match(/#([0-9a-f]{3,8})\b/gi) || [];
    const rgbColors = htmlContent.match(/rgba?\([^)]+\)/gi) || [];
    
    const uniqueColors = new Set([
      ...hexColors.map(c => c.toLowerCase()),
      ...rgbColors.map(c => c.toLowerCase())
    ]);

    return Array.from(uniqueColors);
  }

  /**
   * Extract style block rules.
   */
  extractStyles($) {
    let styleRules = '';
    $('style').each((i, el) => {
      styleRules += $(el).text() + '\n';
    });
    return styleRules.trim();
  }

  /**
   * Analyze the structural elements of the template.
   */
  analyzeStructure($) {
    const hasDesktopTable = $('.mobile_hide, .desktop-view, td[class*="mob_hide"], td[class*="mob_none"]').length > 0;
    const hasMobileTable = $('.mobile_show, .mobile-view, td[class*="mobile_show"]').length > 0;
    
    // Check for images
    const images = [];
    $('img').each((i, el) => {
      const src = $(el).attr('src');
      if (src && !src.includes('chervon') && !src.includes('arrow')) {
        images.push({
          src,
          alt: $(el).attr('alt') || '',
          width: $(el).attr('width') || ''
        });
      }
    });

    // Check for logo or signature layouts
    const hasFooter = $('table').last().text().includes('©') || $('body').text().includes('©') || $('body').text().includes('Registered Trademark');

    return {
      hasSeparateTableDesign: hasDesktopTable && hasMobileTable,
      hasDesktopTable,
      hasMobileTable,
      images,
      hasFooter
    };
  }

  /**
   * Minify HTML content by removing consecutive whitespace and space between tags.
   */
  cleanHtml(html) {
    return html
      .replace(/\s+/g, ' ')
      .replace(/>\s+</g, '><')
      .trim();
  }
}
