import { site } from "@/content/site";

/**
 * Logo REFIT Surface pour l'en-tête noir des e-mails : image PNG hébergée sur le site
 * (les messageries n'affichent pas le SVG), blanc sur fond #0d0e0f, 360 px affichée en 180 px.
 * Générée à partir des tracés du logo du site.
 */
export const emailLogoHtml = `<img src="${site.url}/brand/logo-email.png" width="180" height="61" alt="REFIT Surface" style="display:block;width:180px;height:61px;border:0;outline:none;text-decoration:none;color:#ffffff;font-size:20px;font-weight:bold;">`;
