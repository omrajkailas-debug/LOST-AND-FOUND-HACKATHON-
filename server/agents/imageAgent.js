import fs from 'node:fs';
import path from 'node:path';

export async function analyzeImage({ imagePath, description = '', category = '', brand = '', color = '', characteristics = '' }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const prompt = `Analyze this campus lost-and-found item. Return strict JSON with object, category, primary_color, secondary_color, visible_features, description, confidence.`;
      const absolutePath = imagePath?.startsWith('/uploads/')
        ? path.join(process.cwd(), 'uploads', path.basename(imagePath))
        : imagePath;
      const parts = [{ text: prompt }];
      if (absolutePath && fs.existsSync(absolutePath)) {
        const ext = path.extname(absolutePath).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
        parts.push({ inlineData: { mimeType: mime, data: fs.readFileSync(absolutePath).toString('base64') } });
      }
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.0-flash'}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({ contents: [{ parts }] })
      });
      if (res.ok) {
        const data = await res.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const clean = text.replace(/```json|```/g, '').trim();
        return JSON.parse(clean);
      }
    } catch {}
  }
  const objectName = description.match(/^[^.]+/)?.[0]?.slice(0, 80) || category || 'Unidentified item';
  return {
    object: objectName,
    category: category || 'Other',
    primary_color: color || 'Unknown',
    secondary_color: '',
    visible_features: characteristics ? characteristics.split(',').map(v => v.trim()).filter(Boolean) : [],
    description: description || `A ${color || ''} ${category || 'item'}${brand ? ` by ${brand}` : ''}`.trim(),
    confidence: 0.72
  };
}
